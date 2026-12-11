import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownUp, ArrowLeft, Box, Check, ChevronDown, CircleHelp, Copy, Cuboid,
  FolderOpen, Grid2X2, Home, Layers3, MoreHorizontal, Plus, Search, Settings2, Sparkles,
  Trash2, Triangle, X, Save, Play, RotateCcw, RotateCw, Move3D, Rotate3D, Scaling,
  Bot, WandSparkles, Send,
} from "lucide-react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import type {
  CameraConfig, CameraMode, ComponentKind, ModelAnimation, Project, PrimitiveKind,
  PBRMaterial, SceneComponent, SceneObject, SceneObjectKind,
} from "./types";
import { projectStorage } from "./storage";
import { createProject, templates } from "./templates";
import { askGemini, type GeminiMessage } from "./ai";

type ViewMode = "dashboard" | "editor";
type TransformMode = "translate" | "rotate" | "scale";
const PREVIEW_PLAYER_ID = "__ironcat_preview_player__";

const templateFor = (id: string) => templates.find((template) => template.id === id) ?? templates[9];
const formatDate = (time: number) => new Date(time).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
const humanSize = (value: number) => value < 1024 * 1024 ? `${Math.max(1, Math.round(value / 1024))} KB` : `${(value / 1024 / 1024).toFixed(1)} MB`;
const initialObject = (kind: SceneObjectKind, index: number): SceneObject => ({
  id: crypto.randomUUID(),
  name: kind === "model" ? `3D Model ${index + 1}` : `${kind[0].toUpperCase()}${kind.slice(1)} ${index + 1}`,
  kind,
  position: [0, 0.5, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
  color: "#e87842",
  visible: true,
  ...(kind === "model" ? { animations: [] } : {}),
});

export default function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<Project | null>(null);
  const [mode, setMode] = useState<ViewMode>("dashboard");
  const [query, setQuery] = useState("");
  const [sortNewest, setSortNewest] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [storageUsage, setStorageUsage] = useState<number | null>(null);
  const [busy, setBusy] = useState(true);
  const saveTimer = useRef<number | undefined>(undefined);

  const refreshProjects = useCallback(async () => {
    try {
      const list = await projectStorage.list();
      setProjects(list.sort((a, b) => b.updatedAt - a.updatedAt));
      const estimate = await navigator.storage?.estimate();
      setStorageUsage(estimate?.usage ?? null);
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not load local projects.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { void refreshProjects(); }, [refreshProjects]);

  useEffect(() => {
    if (!activeProject) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(async () => {
      try {
        const updated = { ...activeProject, updatedAt: Date.now() };
        await projectStorage.save(updated);
        setActiveProject(updated);
        await refreshProjects();
      } catch (error) {
        setNotice(error instanceof Error ? `Save failed: ${error.message}` : "Project save failed.");
      }
    }, 350);
    return () => window.clearTimeout(saveTimer.current);
  }, [activeProject?.scene, activeProject?.name, activeProject?.description, refreshProjects]); // Persist editor changes without blocking input.

  const openProject = async (project: Project) => {
    setActiveProject(project);
    setMode("editor");
    try {
      await projectStorage.save({ ...project, updatedAt: Date.now() });
      await refreshProjects();
    } catch (error) {
      setNotice(error instanceof Error ? `Could not open project: ${error.message}` : "Could not open project.");
    }
  };

  const saveProject = async () => {
    if (!activeProject) return;
    try {
      const updated = { ...activeProject, updatedAt: Date.now() };
      await projectStorage.save(updated);
      setActiveProject(updated);
      await refreshProjects();
      setNotice("All changes saved locally");
    } catch (error) {
      setNotice(error instanceof Error ? `Save failed: ${error.message}` : "Project save failed.");
    }
  };

  const createNewProject = async (name: string, description: string, templateId: string) => {
    try {
      const project = createProject(name, description, templateId);
      await projectStorage.save(project);
      setCreateOpen(false);
      await refreshProjects();
      await openProject(project);
    } catch (error) {
      setNotice(error instanceof Error ? `Project creation failed: ${error.message}` : "Project creation failed.");
    }
  };

  const renameProject = async (project: Project) => {
    const name = window.prompt("Project name", project.name)?.trim();
    if (!name || name === project.name) return;
    try {
      const renamed = { ...project, name, updatedAt: Date.now() };
      await projectStorage.save(renamed);
      if (activeProject?.id === project.id) setActiveProject(renamed);
      await refreshProjects();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not rename project.");
    }
  };

  const duplicateProject = async (project: Project) => {
    try {
      const copy: Project = {
        ...project,
        id: crypto.randomUUID(),
        name: `${project.name} Copy`,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        scene: project.scene.map((object) => ({ ...object, id: crypto.randomUUID() })),
      };
      await projectStorage.save(copy);
      await refreshProjects();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not duplicate project.");
    }
  };

  const deleteProject = async (project: Project) => {
    if (!window.confirm(`Permanently delete "${project.name}" from this browser?`)) return;
    try {
      await projectStorage.remove(project.id);
      if (activeProject?.id === project.id) {
        setActiveProject(null);
        setMode("dashboard");
      }
      await refreshProjects();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not delete project.");
    }
  };

  const filteredProjects = useMemo(() => {
    const matching = projects.filter((project) => `${project.name} ${project.description} ${templateFor(project.templateId).name}`.toLowerCase().includes(query.toLowerCase()));
    return matching.sort((a, b) => sortNewest ? b.updatedAt - a.updatedAt : a.name.localeCompare(b.name));
  }, [projects, query, sortNewest]);

  if (mode === "editor" && activeProject) {
    return (
      <Editor
        project={activeProject}
        notice={notice}
        onNotice={setNotice}
        onChange={setActiveProject}
        onSave={saveProject}
        onBack={() => { setMode("dashboard"); setNotice(""); }}
      />
    );
  }

  return (
    <main className="dashboard">
      <header className="topbar">
        <button className="brand" onClick={() => setMode("dashboard")} aria-label="IRONCAT Engine home">
          <span className="brand-mark"><span /></span><span>IRONCAT<span className="brand-light"> ENGINE</span></span>
        </button>
        <nav className="topnav" aria-label="Main navigation">
          <button className="nav-active"><Home size={15} /> Home</button>
          <button onClick={() => document.getElementById("projects")?.scrollIntoView({ behavior: "smooth" })}><FolderOpen size={15} /> Projects</button>
          <button onClick={() => setCreateOpen(true)}><Grid2X2 size={15} /> Templates</button>
        </nav>
        <div className="topbar-right">
          <span className="local-badge"><span className="status-dot" /> LOCAL WORKSPACE</span>
          <button className="icon-button" title="Settings are stored locally"><Settings2 size={17} /></button>
          <div className="avatar">IC</div>
        </div>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR CREATIVE WORKSPACE</div>
          <h1>Create worlds.<br /><span>Build games.</span> Control everything.</h1>
          <p>A complete 3D game development studio in your browser.<br />Your projects stay on this device. Your worlds are yours.</p>
          <div className="hero-actions">
            <button className="primary-button" onClick={() => setCreateOpen(true)}><Plus size={17} /> Create new project</button>
            <button className="secondary-button" onClick={() => document.getElementById("projects")?.scrollIntoView({ behavior: "smooth" })}><FolderOpen size={16} /> Open a project</button>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="art-glow" />
          <div className="art-grid" />
          <div className="art-ring ring-one" /><div className="art-ring ring-two" />
          <div className="art-cube"><div className="cube-top" /><div className="cube-front" /><div className="cube-side" /></div>
          <div className="art-tag"><span className="status-dot" /> ENGINE READY <span>v0.1</span></div>
          <div className="art-coordinate">SCENE_01&nbsp;&nbsp;·&nbsp;&nbsp;0, 0, 0</div>
        </div>
        <div className="hero-bottom"><span>BUILT FOR WORLDS WORTH GETTING LOST IN.</span><span>LOCAL-FIRST · NO ACCOUNT REQUIRED</span></div>
      </section>

      <section className="projects-section" id="projects">
        <div className="section-heading">
          <div><div className="eyebrow">YOUR WORKSPACE</div><h2>Projects <span className="count-pill">{projects.length}</span></h2></div>
          <button className="primary-button small-button" onClick={() => setCreateOpen(true)}><Plus size={16} /> New project</button>
        </div>
        <div className="project-tools">
          <label className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search projects..." /></label>
          <button className="sort-button" onClick={() => setSortNewest(!sortNewest)}><ArrowDownUp size={15} /> {sortNewest ? "Recently modified" : "Name"} <ChevronDown size={14} /></button>
        </div>

        {notice && <div className="notice" role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss message"><X size={15} /></button></div>}
        {busy ? <div className="loading-state"><div className="loading-spinner" /> Loading local projects…</div> : filteredProjects.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon"><Cuboid size={25} /></div>
            <h3>{query ? "No matching projects" : "Your next world starts here."}</h3>
            <p>{query ? "Try another search term." : "Create a project to begin building. Projects are saved privately on this device."}</p>
            {!query && <button className="primary-button" onClick={() => setCreateOpen(true)}><Plus size={16} /> Create your first project</button>}
          </div>
        ) : (
          <div className="project-grid">
            {filteredProjects.map((project, index) => (
              <ProjectCard key={project.id} project={project} index={index} onOpen={() => void openProject(project)} onRename={() => void renameProject(project)} onDuplicate={() => void duplicateProject(project)} onDelete={() => void deleteProject(project)} />
            ))}
          </div>
        )}
      </section>

      <footer className="dashboard-footer">
        <div className="footer-brand"><span className="brand-mark small-mark"><span /></span> IRONCAT ENGINE <span className="footer-version">EARLY ACCESS</span></div>
        <div className="storage-meter"><span>LOCAL STORAGE</span><div className="meter-track"><div style={{ width: storageUsage ? `${Math.min(100, storageUsage / (1024 * 1024 * 1024) * 100)}%` : "0%" }} /></div><span>{storageUsage === null ? "Usage unavailable" : `${humanSize(storageUsage)} used`}</span></div>
        <button className="footer-help"><CircleHelp size={15} /> Help & feedback</button>
      </footer>
      {createOpen && <CreateProjectModal onClose={() => setCreateOpen(false)} onCreate={(name, description, templateId) => void createNewProject(name, description, templateId)} />}
    </main>
  );
}

function ProjectCard({ project, index, onOpen, onRename, onDuplicate, onDelete }: {
  project: Project; index: number; onOpen: () => void; onRename: () => void; onDuplicate: () => void; onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const template = templateFor(project.templateId);
  return (
    <article className="project-card">
      <button className={`project-thumbnail thumb-${index % 5}`} onClick={onOpen} aria-label={`Open ${project.name}`}>
        <span className="thumb-grid" /><span className="thumb-orb" /><span className="thumb-scene">{template.category.toUpperCase()} / WORLD 01</span>
        <span className="thumb-object">{project.templateId === "hospital" ? "＋" : "◇"}</span>
      </button>
      <div className="project-card-body">
        <div className="project-title-row"><div><h3>{project.name}</h3><span className="project-template">{template.name}</span></div>
          <div className="menu-anchor">
            <button className="icon-button card-menu-button" onClick={() => setMenuOpen(!menuOpen)} aria-label="Project actions"><MoreHorizontal size={18} /></button>
            {menuOpen && <div className="action-menu">
              <button onClick={() => { setMenuOpen(false); onRename(); }}>Rename</button>
              <button onClick={() => { setMenuOpen(false); onDuplicate(); }}><Copy size={14} /> Duplicate</button>
              <button className="danger-menu-item" onClick={() => { setMenuOpen(false); onDelete(); }}><Trash2 size={14} /> Delete</button>
            </div>}
          </div>
        </div>
        <div className="project-meta"><span><span className="meta-dot" /> Edited {formatDate(project.updatedAt)}</span><span>{project.scene.length} objects</span></div>
        <button className="open-editor-button" onClick={onOpen}>Open editor <ArrowLeft className="open-arrow" size={14} /></button>
      </div>
    </article>
  );
}

function CreateProjectModal({ onClose, onCreate }: {
  onClose: () => void; onCreate: (name: string, description: string, templateId: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [templateId, setTemplateId] = useState("horror");
  const selectedTemplate = templateFor(templateId);
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="create-modal" role="dialog" aria-modal="true" aria-labelledby="create-title">
        <div className="modal-heading"><div><div className="eyebrow">NEW PROJECT · 01 / 01</div><h2 id="create-title">Start building</h2><p>Choose a name and a starting world. You can change anything later.</p></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={19} /></button></div>
        <label className="form-label">PROJECT NAME<input autoFocus maxLength={60} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. The Hollow" /></label>
        <label className="form-label">DESCRIPTION <span className="optional-label">OPTIONAL</span><textarea maxLength={180} rows={2} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What are you building?" /></label>
        <div className="template-label-row"><span className="form-label-title">CHOOSE A STARTER TEMPLATE</span><span className="optional-label">ALL EDITABLE</span></div>
        <div className="template-grid">
          {templates.map((template, index) => <button key={template.id} className={`template-card ${templateId === template.id ? "template-selected" : ""}`} onClick={() => setTemplateId(template.id)}>
            <span className={`template-preview template-preview-${index % 5}`}><span className="template-preview-grid" /><span className="template-preview-shape">{index === 2 ? "＋" : "◇"}</span>{templateId === template.id && <span className="template-check"><Check size={12} /></span>}</span>
            <span className="template-name">{template.name}</span><span className="template-category">{template.category}</span>
          </button>)}
        </div>
        <div className="selected-template-note"><Sparkles size={14} /><span><b>{selectedTemplate.name}:</b> {selectedTemplate.description}</span></div>
        <div className="modal-bottom"><span><span className="status-dot" /> Saved locally on this device</span><div><button className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={!name.trim()} onClick={() => onCreate(name, description, templateId)}><Plus size={15} /> Create project</button></div></div>
      </section>
    </div>
  );
}

function Editor({ project, notice, onNotice, onChange, onSave, onBack }: {
  project: Project; notice: string; onNotice: (message: string) => void; onChange: (project: Project) => void; onSave: () => void; onBack: () => void;
}) {
  const [selection, setSelection] = useState<string | null>(project.scene[0]?.id ?? null);
  const [transformMode, setTransformMode] = useState<TransformMode>("translate");
  const [playing, setPlaying] = useState(false);
  const [previewPaused, setPreviewPaused] = useState(false);
  const [interactionText, setInteractionText] = useState("");
  const [primitiveMenu, setPrimitiveMenu] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [geminiKey, setGeminiKey] = useState(() => localStorage.getItem("ironcat-gemini-key") ?? "");
  const [geminiModel, setGeminiModel] = useState(() => localStorage.getItem("ironcat-gemini-model") ?? "gemini-2.0-flash");
  const [customGeminiModels, setCustomGeminiModels] = useState<Array<{ id: string; name: string }>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("ironcat-custom-gemini-models") ?? "[]") as unknown;
      return Array.isArray(saved) ? saved.filter((model): model is { id: string; name: string } =>
        !!model && typeof model.id === "string" && /^gemini-[A-Za-z0-9._-]{1,80}$/.test(model.id)
        && typeof model.name === "string" && model.name.trim().length > 0) : [];
    } catch {
      return [];
    }
  });
  const [modelNameDraft, setModelNameDraft] = useState("");
  const [modelIdDraft, setModelIdDraft] = useState("");
  const [aiAutosave, setAiAutosave] = useState(() => localStorage.getItem("ironcat-ai-autosave") !== "false");
  const [aiSavedAt, setAiSavedAt] = useState(() => localStorage.getItem(`ironcat-ai-saved:${project.id}`) ?? "");
  const [aiMessages, setAiMessages] = useState<GeminiMessage[]>(() => {
    try {
      const saved = localStorage.getItem(`ironcat-ai-chat:${project.id}`);
      return saved ? JSON.parse(saved) as GeminiMessage[] : [];
    } catch {
      return [];
    }
  });
  const [componentMenu, setComponentMenu] = useState(false);
  const [animationNameDraft, setAnimationNameDraft] = useState("");
  const [animationClipDraft, setAnimationClipDraft] = useState("");
  const [animationStartDraft, setAnimationStartDraft] = useState(0);
  const [animationDurationDraft, setAnimationDurationDraft] = useState(0);
  const [animationTriggerDraft, setAnimationTriggerDraft] = useState<ModelAnimation["trigger"]>("always");
  const modelInputRef = useRef<HTMLInputElement>(null);
  const animationInputRef = useRef<HTMLInputElement>(null);
  const selectedObject = project.scene.find((object) => object.id === selection) ?? null;
  const selectedMaterial = selectedObject?.materialId ? project.materials?.find((material) => material.id === selectedObject.materialId) ?? null : null;
  const playerObject = project.scene.find((object) => object.components?.some((component) => component.kind === "character-controller" && component.enabled));

  useEffect(() => {
    localStorage.setItem("ironcat-gemini-key", geminiKey);
  }, [geminiKey]);

  useEffect(() => {
    localStorage.setItem("ironcat-gemini-model", geminiModel);
  }, [geminiModel]);

  useEffect(() => {
    localStorage.setItem("ironcat-custom-gemini-models", JSON.stringify(customGeminiModels));
  }, [customGeminiModels]);

  useEffect(() => {
    localStorage.setItem("ironcat-ai-autosave", String(aiAutosave));
  }, [aiAutosave]);

  useEffect(() => {
    if (!aiAutosave) return;
    localStorage.setItem(`ironcat-ai-chat:${project.id}`, JSON.stringify(aiMessages));
    const timestamp = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    localStorage.setItem(`ironcat-ai-saved:${project.id}`, timestamp);
    setAiSavedAt(timestamp);
  }, [aiMessages, aiAutosave, project.id]);

  const changeObject = (id: string, change: Partial<SceneObject>) => {
    onChange({ ...project, scene: project.scene.map((object) => object.id === id ? { ...object, ...change } : object) });
  };
  const addCustomGeminiModel = () => {
    const name = modelNameDraft.trim();
    const id = modelIdDraft.trim();
    if (!name) {
      onNotice("Enter a display name for this Gemini model.");
      return;
    }
    if (!/^gemini-[A-Za-z0-9._-]{1,80}$/.test(id)) {
      onNotice("Gemini model ID must start with gemini- and contain only letters, numbers, dots, underscores or hyphens.");
      return;
    }
    if (customGeminiModels.some((model) => model.id === id)) {
      onNotice("That Gemini model ID is already saved.");
      return;
    }
    setCustomGeminiModels((models) => [...models, { id, name: name.slice(0, 60) }]);
    setGeminiModel(id);
    setModelNameDraft("");
    setModelIdDraft("");
    onNotice(`Saved Gemini model "${name}".`);
  };
  const changeComponent = (componentId: string, change: Partial<SceneComponent>) => {
    if (!selectedObject) return;
    changeObject(selectedObject.id, {
      components: (selectedObject.components ?? []).map((component) =>
        component.id === componentId ? { ...component, ...change } : component,
      ),
    });
  };
  const addObject = (kind: PrimitiveKind) => {
    const object = initialObject(kind, project.scene.filter((item) => item.kind === kind).length);
    onChange({ ...project, scene: [...project.scene, object] });
    setSelection(object.id);
    setPrimitiveMenu(false);
  };
  const removeSelected = () => {
    if (!selectedObject) return;
    onChange({ ...project, scene: project.scene.filter((object) => object.id !== selectedObject.id) });
    setSelection(project.scene.find((object) => object.id !== selectedObject.id)?.id ?? null);
  };
  const importModel = (file: File) => {
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      onNotice("Please choose a GLB or GLTF 3D model.");
      return;
    }
    if (file.size > 80 * 1024 * 1024) {
      onNotice("This model is larger than the 80 MB browser limit.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      new GLTFLoader().load(url, (gltf) => {
        const defaultName = file.name.replace(/\.(glb|gltf)$/i, "");
        const name = window.prompt("Name this model", defaultName)?.trim() || defaultName;
        const object = {
          ...initialObject("model", project.scene.filter((item) => item.kind === "model").length),
          name,
          modelName: file.name,
          modelUrl: url,
          animationClipNames: gltf.animations.map((clip) => clip.name),
          animations: [],
        };
        onChange({ ...project, scene: [...project.scene, object] });
        setSelection(object.id);
        onNotice(`Imported ${file.name} · ${gltf.animations.length} animation clip(s)`);
      }, undefined, (error) => {
        onNotice(`Could not load 3D model: ${error instanceof Error ? error.message : String(error)}`);
      });
    };
    reader.onerror = () => onNotice("Could not read the selected model.");
    reader.readAsDataURL(file);
  };
  const importAnimationFile = (file: File) => {
    if (!selectedObject || selectedObject.kind !== "model") {
      onNotice("Select an imported 3D model first.");
      return;
    }
    if (!/\.glb$/i.test(file.name)) {
      onNotice("Animation files must be .glb.");
      return;
    }
    if (file.size > 80 * 1024 * 1024) {
      onNotice("This animation file is larger than the 80 MB browser limit.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      new GLTFLoader().load(url, (gltf) => {
        changeObject(selectedObject.id, {
          animationFileUrl: url,
          animationFileName: file.name,
          animationClipNames: gltf.animations.map((clip) => clip.name),
        });
        onNotice(`Animation file attached: ${file.name} · ${gltf.animations.length} clip(s)`);
      }, undefined, (error) => {
        onNotice(`Could not load animation GLB: ${error instanceof Error ? error.message : String(error)}`);
      });
    };
    reader.onerror = () => onNotice("Could not read the animation file.");
    reader.readAsDataURL(file);
  };
  const addAnimationClip = () => {
    if (!selectedObject || selectedObject.kind !== "model") return;
    const clipName = animationClipDraft.trim();
    if (!clipName) {
      onNotice("Choose or enter a GLB animation clip name first.");
      return;
    }
    const animation: ModelAnimation = {
      id: crypto.randomUUID(),
      name: animationNameDraft.trim() || clipName,
      clipName,
      startTime: Math.max(0, animationStartDraft),
      duration: Math.max(0, animationDurationDraft),
      trigger: animationTriggerDraft,
      loop: true,
      speed: 1,
      enabled: true,
    };
    changeObject(selectedObject.id, { animations: [...(selectedObject.animations ?? []), animation] });
    setAnimationNameDraft("");
    setAnimationClipDraft("");
  };
  const createPbrMaterial = () => {
    if (!selectedObject) return;
    const name = window.prompt("Material name", `${selectedObject.name} Material`)?.trim();
    if (!name) return;
    const material: PBRMaterial = {
      id: crypto.randomUUID(),
      name,
      color: selectedObject.kind === "model" ? selectedObject.tintColor ?? "#ffffff" : selectedObject.color,
      metalness: 0,
      roughness: 0.7,
      emissive: "#000000",
      emissiveIntensity: 0,
    };
    onChange({
      ...project,
      materials: [...(project.materials ?? []), material],
      scene: project.scene.map((object) => object.id === selectedObject.id ? { ...object, materialId: material.id } : object),
    });
  };
  const changeMaterial = (id: string, change: Partial<PBRMaterial>) => {
    onChange({ ...project, materials: (project.materials ?? []).map((material) => material.id === id ? { ...material, ...change } : material) });
  };
  const addComponent = (kind: ComponentKind) => {
    if (!selectedObject) return;
    const id = crypto.randomUUID();
    const component: SceneComponent = {
      id,
      kind,
      enabled: true,
      ...(kind === "rigidbody" ? { physics: { enabled: true, gravity: 9.81, mass: 1, friction: 0.5, restitution: 0.1, collider: "box", isKinematic: false } } : {}),
      ...(kind === "collider" ? { physics: { enabled: true, gravity: 0, mass: 0, friction: 0.5, restitution: 0, collider: "box", isKinematic: true } } : {}),
      ...(kind === "character-controller" ? { speed: 4, jumpSpeed: 6 } : {}),
      ...(kind === "camera" ? { cameraMode: "tps", speed: 4 } : {}),
      ...(kind === "health" ? { health: 100, maxHealth: 100 } : {}),
      ...(kind === "audio" ? { volume: 0.8 } : {}),
      ...(kind === "script" ? { script: { enabled: true, name: "PlayerController", code: "// Safe sandbox API. Replace Walk/Jump with your GLB clip names.\nupdate = (dt, controls, engine) => {\n  if (controls.w) engine.playAnimation(\"Walk\");\n  if (controls.space) engine.playAnimation(\"Jump\");\n};" } } : {}),
    };
    changeObject(selectedObject.id, { components: [...(selectedObject.components ?? []), component] });
    setComponentMenu(false);
  };
  const runGemini = async () => {
    const prompt = aiPrompt.trim();
    if (!prompt) return;
    if (!geminiKey.trim()) {
      onNotice("Enter a Gemini API key to use the AI assistant.");
      return;
    }
    setAiBusy(true);
    setAiMessages((messages) => [...messages, { role: "user", content: prompt }]);
    setAiPrompt("");
    try {
      const sceneSummary = project.scene.map((object) =>
        `${object.name} (${object.kind}) at ${object.position.join(",")}`,
      ).join("; ");
      const selectedContext = selectedObject
        ? `Selected object: ${selectedObject.name}; type: ${selectedObject.kind}; model file: ${selectedObject.modelName ?? "none"}; attached animation file: ${selectedObject.animationFileName ?? "none"}; available animation clips: ${(selectedObject.animationClipNames ?? []).join(", ") || "none"}; configured animations: ${(selectedObject.animations ?? []).map((animation) => animation.name).join(", ") || "none"}; assigned material: ${selectedMaterial?.name ?? "default"}; available shared materials: ${(project.materials ?? []).map((material) => material.name).join(", ") || "none"}; position: ${selectedObject.position.join(",")};`
        : "No object is selected.";
      const result = await askGemini(geminiKey.trim(), geminiModel, prompt, aiMessages, `${sceneSummary}\n${selectedContext}`);
      setAiMessages((messages) => [...messages, { role: "assistant", content: result.reply }]);
      const generatedMaterials: PBRMaterial[] = [];
      const generated = (result.sceneObjects ?? []).map((item, index): SceneObject => {
        const materialId = item.material ? crypto.randomUUID() : undefined;
        if (item.material && materialId) generatedMaterials.push({ id: materialId, ...item.material });
        return {
          id: crypto.randomUUID(),
          name: item.name || `AI Object ${index + 1}`,
          kind: item.kind,
          position: item.position,
          rotation: item.rotation,
          scale: item.scale,
          color: item.color,
          visible: item.visible,
          materialId,
        };
      });
      const nextMaterials = [...(project.materials ?? []), ...generatedMaterials];
      let nextScene = [...project.scene, ...generated];
      if (result.selectedMaterial) {
        const selectedMaterialIndex = selectedObject?.materialId
          ? nextMaterials.findIndex((material) => material.id === selectedObject.materialId)
          : -1;
        if (selectedMaterialIndex >= 0) {
          nextMaterials[selectedMaterialIndex] = { ...nextMaterials[selectedMaterialIndex], ...result.selectedMaterial };
        } else {
          const createdMaterial: PBRMaterial = { id: crypto.randomUUID(), ...result.selectedMaterial };
          nextMaterials.push(createdMaterial);
          if (selectedObject) {
            nextScene = nextScene.map((object) => object.id === selectedObject.id ? { ...object, materialId: createdMaterial.id } : object);
          }
        }
      }
      if (generated.length || generatedMaterials.length || result.selectedMaterial) {
        onChange({
          ...project,
          scene: nextScene,
          materials: nextMaterials,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Gemini request failed.";
      setAiMessages((messages) => [...messages, { role: "assistant", content: `Error: ${message}` }]);
      onNotice(message);
    } finally {
      setAiBusy(false);
    }
  };
  const generateNpcDialogue = async () => {
    if (!selectedObject) return;
    if (!geminiKey.trim()) {
      onNotice("Enter a Gemini API key to generate NPC dialogue.");
      setAiOpen(true);
      return;
    }
    const npc = selectedObject.npcAi;
    if (!npc) return;
    setAiBusy(true);
    try {
      const result = await askGemini(
        geminiKey.trim(),
        geminiModel,
        `Write one in-character horror game greeting and one short player response suggestion.
Personality: ${npc.personality}
Greeting style: ${npc.greeting}
Knowledge: ${npc.knowledge}`,
        [],
        "NPC dialogue generation",
      );
      changeObject(selectedObject.id, { npcAi: { ...npc, greeting: result.reply } });
      onNotice("Gemini generated NPC dialogue.");
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "NPC dialogue generation failed.");
    } finally {
      setAiBusy(false);
    }
  };
  const numericInput = (label: string, values: number[], onUpdate: (index: number, value: number) => void) => (
    <div className="vector-row"><span>{label}</span><div>{values.map((value, index) => <label key={index} className={`vector-value vector-${"xyz"[index]}`}><span>{"XYZ"[index]}</span><input type="number" step="0.1" value={Number(value.toFixed(2))} onChange={(event) => onUpdate(index, Number(event.target.value))} /></label>)}</div></div>
  );

  if (playing) {
    return (
      <main className="game-preview">
        <ThreeViewport
          sceneObjects={project.scene}
          materials={project.materials}
          selection={playerObject?.id ?? null}
          mode={transformMode}
          playing={!previewPaused}
          gamePreview
          cameraConfig={project.camera}
          onNotice={onNotice}
          onSelect={setSelection}
          onInteract={setInteractionText}
          onTransform={() => undefined}
        />
        <header className="game-preview-top">
          <div className="preview-game-name"><span className="preview-live-dot" />{project.name}<span>PLAYTEST</span></div>
          <div className="preview-camera-name">{project.camera?.mode?.toUpperCase() ?? "CUSTOM"} CAMERA</div>
          <div className="preview-actions">
            <button onClick={() => setPreviewPaused(!previewPaused)}>{previewPaused ? <Play size={14} /> : <span className="pause-symbol">Ⅱ</span>}{previewPaused ? "Resume" : "Pause"}</button>
            <button className="preview-exit" onClick={() => { document.exitPointerLock?.(); setPlaying(false); setPreviewPaused(false); setInteractionText(""); }}>Exit preview</button>
          </div>
        </header>
        <div className="preview-crosshair" aria-hidden="true"><i /><i /></div>
        <div className="preview-controls-hint"><b>CLICK SCENE</b> Capture mouse <span>·</span> <b>W A S D</b> Move <span>·</span> <b>SPACE</b> Jump <span>·</span> <b>F</b> Interact <span>·</span> <b>ESC</b> Release cursor</div>
        {interactionText && <div className="preview-dialogue"><span>INTERACTION</span><p>{interactionText}</p><button onClick={() => setInteractionText("")}>Close</button></div>}
        {previewPaused && <div className="preview-pause-card"><span>PAUSED</span><p>Playtest is paused.</p><button onClick={() => setPreviewPaused(false)}><Play size={14} /> Resume game</button></div>}
        {project.scene.length === 0 && <div className="preview-empty">Add objects to this scene to start your playtest.</div>}
      </main>
    );
  }

  return (
    <main className="editor">
      <header className="editor-topbar">
        <button className="editor-brand" onClick={onBack}><span className="brand-mark small-mark"><span /></span><span>IRONCAT</span><span className="editor-separator">/</span><span className="editor-project-name">{project.name}</span></button>
        <div className="editor-menu"><button>File</button><button>Edit</button><button>Create</button><button>GameObject</button><button>Assets</button><button>View</button><button>Help</button></div>
        <div className="editor-actions"><button className="save-button" onClick={onSave}><Save size={14} /> Save</button><span className="editor-save-status">{notice || "Local project"}</span><button className={`play-button ${playing ? "play-active" : ""}`} onClick={() => setPlaying(!playing)}>{playing ? <span className="stop-square" /> : <Play size={14} fill="currentColor" />} {playing ? "Stop" : "Play"}</button></div>
      </header>
      <div className="editor-toolbar">
        <div className="toolbar-left"><button className="toolbar-tool active-tool" title="Select"><Move3D size={16} /></button>
          <button className={transformMode === "translate" ? "toolbar-tool active-tool" : "toolbar-tool"} title="Move" onClick={() => setTransformMode("translate")}><Move3D size={16} /></button>
          <button className={transformMode === "rotate" ? "toolbar-tool active-tool" : "toolbar-tool"} title="Rotate" onClick={() => setTransformMode("rotate")}><Rotate3D size={16} /></button>
          <button className={transformMode === "scale" ? "toolbar-tool active-tool" : "toolbar-tool"} title="Scale" onClick={() => setTransformMode("scale")}><Scaling size={16} /></button>
          <span className="toolbar-divider" /><button className="toolbar-tool" title="Undo"><RotateCcw size={15} /></button><button className="toolbar-tool" title="Redo"><RotateCw size={15} /></button>
        </div>
        <div className="scene-title"><span className="scene-status-dot" /> Main Scene</div>
        <div className="toolbar-right">
          <button className={`ai-toolbar-button ${aiOpen ? "ai-toolbar-active" : ""}`} onClick={() => setAiOpen(!aiOpen)} title="Gemini AI assistant"><WandSparkles size={15} /> AI</button>
          <select className="camera-mode-select" value={project.camera?.mode ?? "custom"} onChange={(event) => onChange({
            ...project,
            camera: { ...(project.camera ?? { mode: "custom", fieldOfView: 48, near: 0.1, far: 1000, smooth: 0.12, offset: [0, 2.2, 7], sensitivity: 0.002 }), mode: event.target.value as CameraMode },
          })} title="Camera mode">
            <option value="fps">FPS Camera</option>
            <option value="tps">TPS Camera</option>
            <option value="topdown">Top Down</option>
            <option value="custom">Custom Orbit</option>
          </select>
          <div className="add-menu-anchor"><button className="add-object-button" onClick={() => setPrimitiveMenu(!primitiveMenu)}><Plus size={15} /> Create <ChevronDown size={13} /></button>
            {primitiveMenu && <div className="action-menu primitive-menu">
              <button onClick={() => modelInputRef.current?.click()}><Cuboid size={14} /> Import 3D model</button>
              {(["box", "sphere", "plane", "cylinder", "cone", "torus"] as PrimitiveKind[]).map((kind) => <button key={kind} onClick={() => addObject(kind)}><Box size={14} /> {kind[0].toUpperCase() + kind.slice(1)}</button>)}
            </div>}
          </div>
          <input ref={modelInputRef} type="file" accept=".glb,.gltf,model/gltf-binary,model/gltf+json" hidden onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) importModel(file);
            event.target.value = "";
          }} />
        </div>
      </div>
      <div className="editor-workspace">
        <aside className="hierarchy-panel">
          <div className="panel-title"><span>HIERARCHY</span><button className="tiny-icon-button" onClick={() => addObject("box")} title="Add object"><Plus size={15} /></button></div>
          <div className="scene-tree-root"><ChevronDown size={13} /><Layers3 size={14} /><span>Main Scene</span></div>
          {project.scene.map((object) => <button key={object.id} className={`scene-tree-item ${selection === object.id ? "tree-selected" : ""}`} onClick={() => setSelection(object.id)}><span className="tree-indent" /><Box size={14} /><span>{object.name}</span><span className={`tree-eye ${object.visible ? "" : "muted-eye"}`} onClick={(event) => { event.stopPropagation(); changeObject(object.id, { visible: !object.visible }); }}>◉</span></button>)}
          <div className="hierarchy-footer">{project.scene.length} OBJECTS · 1 SCENE</div>
        </aside>
        <section className="viewport-panel">
          <div className="viewport-label"><span><Grid2X2 size={13} /> PERSPECTIVE</span><span>SHADING: LIT</span></div>
          <ThreeViewport sceneObjects={project.scene} materials={project.materials} selection={selection} mode={transformMode} playing={playing} cameraConfig={project.camera} onNotice={onNotice} onSelect={setSelection} onTransform={(id, transform) => {
            const scene = project.scene.map((object) => object.id === id ? { ...object, ...transform } : object);
            onChange({ ...project, scene });
          }} />
          {playing && <div className="play-overlay"><span>▶</span> PLAY MODE PREVIEW <button onClick={() => setPlaying(false)}>Stop</button></div>}
          <div className="viewport-footer"><span><span className="axis-x">X</span> WORLD SPACE</span><span>GRID&nbsp; 1 m</span><span>WEBGL</span></div>
        </section>
        {aiOpen && <aside className="ai-assistant-panel">
          <div className="panel-title"><span><Bot size={13} /> GEMINI ASSISTANT</span><button className="tiny-icon-button" onClick={() => setAiOpen(false)} aria-label="Close AI"><X size={15} /></button></div>
          <label className="ai-key-row"><span>LOCAL API KEY · STORED ON THIS DEVICE</span><input type="password" value={geminiKey} onChange={(event) => {
            setGeminiKey(event.target.value);
          }} placeholder="AIza..." /></label>
          <div className="ai-settings-row">
            <label><span>AI MODEL</span><select value={geminiModel} onChange={(event) => setGeminiModel(event.target.value)}>
              <option value="gemini-2.0-flash">Gemini 2.0 Flash</option>
              <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
              <option value="gemini-2.5-pro">Gemini 2.5 Pro</option>
              {customGeminiModels.map((model) => <option key={model.id} value={model.id}>{model.name} — {model.id}</option>)}
            </select></label>
            <label className="ai-autosave-toggle"><input type="checkbox" checked={aiAutosave} onChange={(event) => setAiAutosave(event.target.checked)} /> Auto-save chat</label>
          </div>
          <div className="ai-model-registry">
            <span className="ai-registry-title">ADD CUSTOM GEMINI MODEL</span>
            <div className="ai-model-draft">
              <input aria-label="Custom model display name" value={modelNameDraft} onChange={(event) => setModelNameDraft(event.target.value)} placeholder="Display name" maxLength={60} />
              <input aria-label="Custom Gemini model ID" value={modelIdDraft} onChange={(event) => setModelIdDraft(event.target.value)} placeholder="gemini-model-id" maxLength={88} />
              <button type="button" onClick={addCustomGeminiModel} title="Save model">+</button>
            </div>
            {customGeminiModels.map((model) => <div className="ai-model-saved" key={model.id}>
              <span>{model.name} <small>{model.id}</small></span>
              <button type="button" title={`Remove ${model.name}`} onClick={() => {
                setCustomGeminiModels((models) => models.filter((saved) => saved.id !== model.id));
                if (geminiModel === model.id) setGeminiModel("gemini-2.0-flash");
              }}>×</button>
            </div>)}
          </div>
          <div className="ai-selected-context">
            <Cuboid size={12} />
            <span>{selectedObject ? `Selected: ${selectedObject.name}${selectedObject.modelName ? ` · ${selectedObject.modelName}` : ""}` : "No 3D object selected"}</span>
          </div>
          <div className="ai-messages">
            {aiMessages.length === 0 ? <div className="ai-empty"><WandSparkles size={20} /><b>Build with Gemini</b><span>Ask for scene objects or a PBR material. Import models or attach animation GLBs with the buttons below. Gemini receives file and clip metadata, not the binary file. Generated code is never auto-run.</span></div> :
              aiMessages.map((message, index) => <div key={index} className={`ai-message ai-message-${message.role}`}><span>{message.role === "assistant" ? "GEMINI" : "YOU"}</span><p>{message.content}</p></div>)}
          </div>
          <form className="ai-compose" onSubmit={(event) => { event.preventDefault(); void runGemini(); }}>
            <button type="button" className="ai-upload-button" title="Import model to scene" aria-label="Import model to scene" onClick={() => modelInputRef.current?.click()}><Cuboid size={14} /></button>
            <button type="button" className="ai-upload-button" title={selectedObject?.kind === "model" ? "Attach animation GLB to selected model" : "Select a model before attaching animation"} aria-label="Attach animation GLB" disabled={selectedObject?.kind !== "model"} onClick={() => animationInputRef.current?.click()}><Play size={13} /></button>
            <input value={aiPrompt} onChange={(event) => setAiPrompt(event.target.value)} placeholder="Describe a scene or ask for dialogue..." disabled={aiBusy} />
            <button type="submit" disabled={aiBusy || !aiPrompt.trim()} title="Send"><Send size={14} /></button>
          </form>
          <div className="ai-chat-footer">
            <span>{aiSavedAt ? `Saved ${aiSavedAt}` : aiAutosave ? "Auto-save ready" : "Auto-save off"}</span>
            <button onClick={() => { setPreviewPaused(false); setPlaying(true); }}>Play preview</button>
            <button onClick={() => {
              setAiMessages([]);
              localStorage.removeItem(`ironcat-ai-chat:${project.id}`);
              localStorage.removeItem(`ironcat-ai-saved:${project.id}`);
              setAiSavedAt("");
              onNotice("AI chat history cleared.");
            }}>Clear chat</button>
          </div>
        </aside>}
        <aside className="inspector-panel">
          <div className="panel-title"><span>INSPECTOR</span><button className="tiny-icon-button"><MoreHorizontal size={16} /></button></div>
          {selectedObject ? <>
            <div className="inspector-object-heading"><div className="inspector-object-icon"><Box size={18} /></div><div><input value={selectedObject.name} onChange={(event) => changeObject(selectedObject.id, { name: event.target.value })} /><span>{selectedObject.kind.toUpperCase()} OBJECT</span></div><button className="tiny-icon-button delete-object" onClick={removeSelected} title="Delete object"><Trash2 size={15} /></button></div>
            <InspectorSection title="Transform" icon={<Move3D size={14} />}>
              {numericInput("Position", selectedObject.position, (index, value) => {
                const next = [...selectedObject.position] as SceneObject["position"]; next[index] = value; changeObject(selectedObject.id, { position: next });
              })}
              {numericInput("Rotation", selectedObject.rotation, (index, value) => {
                const next = [...selectedObject.rotation] as SceneObject["rotation"]; next[index] = value; changeObject(selectedObject.id, { rotation: next });
              })}
              {numericInput("Scale", selectedObject.scale, (index, value) => {
                const next = [...selectedObject.scale] as SceneObject["scale"]; next[index] = value; changeObject(selectedObject.id, { scale: next });
              })}
            </InspectorSection>
            <InspectorSection title="Mesh Renderer" icon={<Triangle size={13} />}>
              <label className="property-row"><span>{selectedObject.kind === "model" ? "Texture tint" : "Object tint"}</span><input className="color-input" type="color" value={selectedObject.kind === "model" ? selectedObject.tintColor ?? "#ffffff" : selectedObject.color} disabled={!!selectedMaterial} onChange={(event) => changeObject(selectedObject.id, selectedObject.kind === "model" ? { tintColor: event.target.value } : { color: event.target.value })} /></label>
              <label className="property-row"><span>Visible</span><input type="checkbox" checked={selectedObject.visible} onChange={(event) => changeObject(selectedObject.id, { visible: event.target.checked })} /></label>
            </InspectorSection>
            <InspectorSection title="PBR Materials" icon={<Sparkles size={13} />}>
              <label className="component-field"><span>Assigned material</span><select value={selectedObject.materialId ?? ""} onChange={(event) => changeObject(selectedObject.id, { materialId: event.target.value || undefined })}>
                <option value="">Default material</option>
                {(project.materials ?? []).map((material) => <option key={material.id} value={material.id}>{material.name}</option>)}
              </select></label>
              <button className="add-animation-button" onClick={createPbrMaterial}><Plus size={13} /> Create &amp; assign material</button>
              {selectedMaterial && <>
                <label className="material-name-field"><span>Material name</span><input value={selectedMaterial.name} onChange={(event) => changeMaterial(selectedMaterial.id, { name: event.target.value })} /></label>
                <label className="property-row"><span>Base color</span><input className="color-input" type="color" value={selectedMaterial.color} onChange={(event) => changeMaterial(selectedMaterial.id, { color: event.target.value })} /></label>
                <label className="material-slider"><span>Metalness <b>{selectedMaterial.metalness.toFixed(2)}</b></span><input type="range" min="0" max="1" step="0.01" value={selectedMaterial.metalness} onChange={(event) => changeMaterial(selectedMaterial.id, { metalness: Number(event.target.value) })} /></label>
                <label className="material-slider"><span>Roughness <b>{selectedMaterial.roughness.toFixed(2)}</b></span><input type="range" min="0" max="1" step="0.01" value={selectedMaterial.roughness} onChange={(event) => changeMaterial(selectedMaterial.id, { roughness: Number(event.target.value) })} /></label>
                <label className="property-row"><span>Emissive</span><input className="color-input" type="color" value={selectedMaterial.emissive} onChange={(event) => changeMaterial(selectedMaterial.id, { emissive: event.target.value })} /></label>
                <label className="material-slider"><span>Glow <b>{selectedMaterial.emissiveIntensity.toFixed(1)}</b></span><input type="range" min="0" max="5" step="0.1" value={selectedMaterial.emissiveIntensity} onChange={(event) => changeMaterial(selectedMaterial.id, { emissiveIntensity: Number(event.target.value) })} /></label>
              </>}
            </InspectorSection>
            {selectedObject.kind === "model" && <InspectorSection title="Model Animations" icon={<Play size={13} />}>
              <div className="model-file-row"><span>{selectedObject.modelName || "No model imported"}</span></div>
              <div className="model-file-row animation-source"><span>{selectedObject.animationFileName || "No separate animation GLB"}</span><button onClick={() => animationInputRef.current?.click()}><Plus size={12} /> Attach GLB</button></div>
              <datalist id={`animation-clips-${selectedObject.id}`}>
                {(selectedObject.animationClipNames ?? []).map((clipName) => <option key={clipName} value={clipName} />)}
              </datalist>
              <input ref={animationInputRef} type="file" accept=".glb" hidden onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) importAnimationFile(file);
                event.target.value = "";
              }} />
              {(selectedObject.animations ?? []).map((animation) => <div className="animation-clip-card" key={animation.id}>
                <div className="animation-clip-head">
                  <input value={animation.name} aria-label="Animation display name" placeholder="Animation name" onChange={(event) => {
                    const animations = (selectedObject.animations ?? []).map((item) => item.id === animation.id ? { ...item, name: event.target.value } : item);
                    changeObject(selectedObject.id, { animations });
                  }} />
                  <button title="Remove animation" onClick={() => changeObject(selectedObject.id, { animations: (selectedObject.animations ?? []).filter((item) => item.id !== animation.id) })}><Trash2 size={12} /></button>
                </div>
                <label className="animation-config-field"><span>GLB clip</span><input list={`animation-clips-${selectedObject.id}`} value={animation.clipName} onChange={(event) => {
                  const animations = (selectedObject.animations ?? []).map((item) => item.id === animation.id ? { ...item, clipName: event.target.value } : item);
                  changeObject(selectedObject.id, { animations });
                }} /></label>
                <div className="animation-config-grid">
                  <label><span>Trigger</span><select value={animation.trigger ?? "always"} onChange={(event) => {
                    const animations = (selectedObject.animations ?? []).map((item) => item.id === animation.id ? { ...item, trigger: event.target.value as ModelAnimation["trigger"] } : item);
                    changeObject(selectedObject.id, { animations });
                  }}><option value="always">Always</option><option value="walk">Walking</option><option value="jump">Jumping</option><option value="timer">Timeline</option><option value="manual">Script/manual</option></select></label>
                  <label><span>Start (s)</span><input type="number" min="0" step="0.1" value={animation.startTime ?? 0} onChange={(event) => {
                    const animations = (selectedObject.animations ?? []).map((item) => item.id === animation.id ? { ...item, startTime: Math.max(0, Number(event.target.value)) } : item);
                    changeObject(selectedObject.id, { animations });
                  }} /></label>
                  <label><span>Length (s, 0 = full)</span><input type="number" min="0" step="0.1" value={animation.duration ?? 0} onChange={(event) => {
                    const animations = (selectedObject.animations ?? []).map((item) => item.id === animation.id ? { ...item, duration: Math.max(0, Number(event.target.value)) } : item);
                    changeObject(selectedObject.id, { animations });
                  }} /></label>
                  <label><span>Speed</span><input type="number" min="0.05" max="5" step="0.05" value={animation.speed} onChange={(event) => {
                    const animations = (selectedObject.animations ?? []).map((item) => item.id === animation.id ? { ...item, speed: Math.max(0.05, Number(event.target.value)) } : item);
                    changeObject(selectedObject.id, { animations });
                  }} /></label>
                </div>
                <div className="animation-clip-options"><label><input type="checkbox" checked={animation.loop} onChange={(event) => {
                  const animations = (selectedObject.animations ?? []).map((item) => item.id === animation.id ? { ...item, loop: event.target.checked } : item);
                  changeObject(selectedObject.id, { animations });
                }} /> Loop</label><label><input type="checkbox" checked={animation.enabled} onChange={(event) => {
                  const animations = (selectedObject.animations ?? []).map((item) => item.id === animation.id ? { ...item, enabled: event.target.checked } : item);
                  changeObject(selectedObject.id, { animations });
                }} /> Enabled</label></div>
              </div>)}
              <div className="animation-draft">
                <b>NEW TIMELINE CLIP</b>
                <input value={animationNameDraft} onChange={(event) => setAnimationNameDraft(event.target.value)} placeholder="Display name, e.g. Walk" />
                <input list={`animation-clips-${selectedObject.id}`} value={animationClipDraft} onChange={(event) => setAnimationClipDraft(event.target.value)} placeholder="Choose GLB clip name" />
                <div className="animation-config-grid">
                  <label><span>Trigger</span><select value={animationTriggerDraft} onChange={(event) => setAnimationTriggerDraft(event.target.value as ModelAnimation["trigger"])}><option value="always">Always</option><option value="walk">Walking</option><option value="jump">Jumping</option><option value="timer">Timeline</option><option value="manual">Script/manual</option></select></label>
                  <label><span>Start (s)</span><input type="number" min="0" step="0.1" value={animationStartDraft} onChange={(event) => setAnimationStartDraft(Number(event.target.value))} /></label>
                  <label><span>Length (s)</span><input type="number" min="0" step="0.1" value={animationDurationDraft} onChange={(event) => setAnimationDurationDraft(Number(event.target.value))} /></label>
                </div>
                <button className="add-animation-button" onClick={addAnimationClip}><Plus size={13} /> Add named animation</button>
              </div>
            </InspectorSection>}
            <InspectorSection title="Gemini NPC AI" icon={<Bot size={13} />}>
              <label className="property-row"><span>Enable NPC AI</span><input type="checkbox" checked={selectedObject.npcAi?.enabled ?? false} onChange={(event) => changeObject(selectedObject.id, {
                npcAi: {
                  enabled: event.target.checked,
                  provider: "gemini",
                  personality: selectedObject.npcAi?.personality ?? "Mysterious and unsettling",
                  greeting: selectedObject.npcAi?.greeting ?? "Don't go into the woods.",
                  knowledge: selectedObject.npcAi?.knowledge ?? "The cabin, the missing hikers, and the forest.",
                  voiceMode: selectedObject.npcAi?.voiceMode ?? "text",
                },
              })} /></label>
              {selectedObject.npcAi && <>
                <label className="npc-field"><span>Personality</span><input value={selectedObject.npcAi.personality} onChange={(event) => changeObject(selectedObject.id, { npcAi: { ...selectedObject.npcAi!, personality: event.target.value } })} /></label>
                <label className="npc-field"><span>Knowledge</span><textarea rows={2} value={selectedObject.npcAi.knowledge} onChange={(event) => changeObject(selectedObject.id, { npcAi: { ...selectedObject.npcAi!, knowledge: event.target.value } })} /></label>
                <label className="npc-field"><span>Greeting / dialogue</span><textarea rows={3} value={selectedObject.npcAi.greeting} onChange={(event) => changeObject(selectedObject.id, { npcAi: { ...selectedObject.npcAi!, greeting: event.target.value } })} /></label>
                <button className="generate-npc-button" disabled={aiBusy} onClick={() => void generateNpcDialogue()}><WandSparkles size={13} /> Generate dialogue with Gemini</button>
              </>}
            </InspectorSection>
            <InspectorSection title="Runtime Camera" icon={<Grid2X2 size={13} />}>
              <label className="component-field"><span>Mode</span><select value={project.camera?.mode ?? "custom"} onChange={(event) => onChange({ ...project, camera: { ...(project.camera ?? { mode: "custom", fieldOfView: 48, near: 0.1, far: 1000, smooth: 0.12, offset: [0, 2.2, 7], sensitivity: 0.002 }), mode: event.target.value as CameraMode } })}><option value="fps">FPS</option><option value="tps">TPS</option><option value="topdown">Top Down</option><option value="custom">Custom Orbit</option></select></label>
              <label className="component-field"><span>Field of view</span><input type="number" min="20" max="140" value={project.camera?.fieldOfView ?? 48} onChange={(event) => onChange({ ...project, camera: { ...(project.camera ?? { mode: "custom", fieldOfView: 48, near: 0.1, far: 1000, smooth: 0.12, offset: [0, 2.2, 7], sensitivity: 0.002 }), fieldOfView: Number(event.target.value) } })} /></label>
              <label className="component-field"><span>Smoothing</span><input type="range" min="0.02" max="0.5" step="0.01" value={project.camera?.smooth ?? 0.12} onChange={(event) => onChange({ ...project, camera: { ...(project.camera ?? { mode: "custom", fieldOfView: 48, near: 0.1, far: 1000, smooth: 0.12, offset: [0, 2.2, 7], sensitivity: 0.002 }), smooth: Number(event.target.value) } })} /></label>
            </InspectorSection>
            <InspectorSection title="Hierarchy Parent" icon={<Layers3 size={13} />}>
              <label className="npc-field"><span>Parent object</span><select value={selectedObject.parentId ?? ""} onChange={(event) => changeObject(selectedObject.id, { parentId: event.target.value || undefined })}>
                <option value="">Scene Root</option>
                {project.scene.filter((object) => object.id !== selectedObject.id).map((object) => <option key={object.id} value={object.id}>{object.name}</option>)}
              </select></label>
              {selectedObject.parentId && <div className="parent-note">This object moves and transforms with its parent.</div>}
            </InspectorSection>
            <InspectorSection title="Components" icon={<Cuboid size={13} />}>
              {(selectedObject.components ?? []).map((component) => <div className="component-card" key={component.id}>
                <div className="component-card-title"><label><input type="checkbox" checked={component.enabled} onChange={(event) => changeComponent(component.id, { enabled: event.target.checked })} /> {component.kind}</label><button title="Remove component" onClick={() => changeObject(selectedObject.id, { components: (selectedObject.components ?? []).filter((item) => item.id !== component.id) })}><X size={12} /></button></div>
                {component.kind === "character-controller" && <>
                  <label className="component-field"><span>Move speed</span><input type="number" min="0" step="0.1" value={component.speed ?? 4} onChange={(event) => changeComponent(component.id, { speed: Number(event.target.value) })} /></label>
                  <label className="component-field"><span>Jump speed</span><input type="number" min="0" step="0.1" value={component.jumpSpeed ?? 6} onChange={(event) => changeComponent(component.id, { jumpSpeed: Number(event.target.value) })} /></label>
                </>}
                {component.physics && <div className="physics-fields">
                  <label><span>Gravity</span><input type="number" step="0.1" value={component.physics.gravity} onChange={(event) => changeComponent(component.id, { physics: { ...component.physics!, gravity: Number(event.target.value) } })} /></label>
                  <label><span>Mass</span><input type="number" min="0" step="0.1" value={component.physics.mass} onChange={(event) => changeComponent(component.id, { physics: { ...component.physics!, mass: Number(event.target.value) } })} /></label>
                  <label><span>Collider</span><select value={component.physics.collider} onChange={(event) => changeComponent(component.id, { physics: { ...component.physics!, collider: event.target.value as "box" | "sphere" | "capsule" } })}><option value="box">Box</option><option value="sphere">Sphere</option><option value="capsule">Capsule</option></select></label>
                  <label><span>Kinematic</span><input type="checkbox" checked={component.physics.isKinematic} onChange={(event) => changeComponent(component.id, { physics: { ...component.physics!, isKinematic: event.target.checked } })} /></label>
                </div>}
                {component.kind === "health" && <div className="component-field-grid">
                  <label><span>Health</span><input type="number" min="0" value={component.health ?? 100} onChange={(event) => changeComponent(component.id, { health: Number(event.target.value) })} /></label>
                  <label><span>Max</span><input type="number" min="1" value={component.maxHealth ?? 100} onChange={(event) => changeComponent(component.id, { maxHealth: Number(event.target.value) })} /></label>
                </div>}
                {component.kind === "camera" && <label className="component-field"><span>Camera mode</span><select value={component.cameraMode ?? "tps"} onChange={(event) => changeComponent(component.id, { cameraMode: event.target.value as CameraMode })}><option value="fps">FPS</option><option value="tps">TPS</option><option value="topdown">Top Down</option><option value="custom">Custom</option></select></label>}
                {component.kind === "audio" && <label className="component-field"><span>Volume</span><input type="range" min="0" max="1" step="0.05" value={component.volume ?? 0.8} onChange={(event) => changeComponent(component.id, { volume: Number(event.target.value) })} /></label>}
                {component.script && <label className="script-editor"><span>JavaScript sandbox</span><textarea rows={8} value={component.script.code} spellCheck={false} onChange={(event) => changeComponent(component.id, { script: { ...component.script!, code: event.target.value } })} /></label>}
              </div>)}
              <div className="component-add-anchor">
                <button className="add-component-button" onClick={() => setComponentMenu(!componentMenu)}><Plus size={14} /> Add component</button>
                {componentMenu && <div className="action-menu component-menu">
                  {(["camera", "rigidbody", "collider", "character-controller", "audio", "health", "script"] as ComponentKind[]).map((kind) => <button key={kind} onClick={() => addComponent(kind)}>{kind}</button>)}
                </div>}
              </div>
            </InspectorSection>
          </> : <div className="no-selection"><Box size={22} /><span>Select an object to inspect its properties.</span></div>}
        </aside>
      </div>
      <div className="editor-bottom"><button className="bottom-tab active-bottom-tab">Project</button><button className="bottom-tab">Console</button><span className="bottom-path">Assets&nbsp; / &nbsp;Scene</span><span className="bottom-sync"><span className="status-dot" /> AUTO-SAVE ON</span></div>
    </main>
  );
}

function InspectorSection({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return <section className="inspector-section"><div className="inspector-section-title"><ChevronDown size={13} />{icon}<span>{title}</span><MoreHorizontal size={14} /></div>{children}</section>;
}

function ThreeViewport({ sceneObjects, materials = [], selection, mode, playing, gamePreview = false, cameraConfig, onNotice, onSelect, onInteract, onTransform }: {
  sceneObjects: SceneObject[]; materials?: PBRMaterial[]; selection: string | null; mode: TransformMode; playing: boolean; gamePreview?: boolean; cameraConfig?: CameraConfig; onNotice: (message: string) => void; onSelect: (id: string | null) => void; onInteract?: (text: string) => void;
  onTransform: (id: string, transform: Pick<SceneObject, "position" | "rotation" | "scale">) => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [assetRevision, setAssetRevision] = useState(0);
  const apiRef = useRef<{ scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; controls: OrbitControls; transform: TransformControls; objects: Map<string, THREE.Object3D>; mixers: Map<string, THREE.AnimationMixer>; modelUrls: Map<string, string>; animationUrls: Map<string, string>; loadingModels: Set<string>; physicsVelocity: Map<string, THREE.Vector3>; animationStates: Map<string, boolean>; scriptFrames: Map<string, HTMLIFrameElement> } | null>(null);
  const latestRef = useRef({ onSelect, onTransform, onInteract, onNotice, sceneObjects, materials, playing, cameraConfig, gamePreview, selection });
  latestRef.current = { onSelect, onTransform, onInteract, onNotice, sceneObjects, materials, playing, cameraConfig, gamePreview, selection };

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#171a20");
    scene.fog = new THREE.Fog("#171a20", 20, 55);
    const camera = new THREE.PerspectiveCamera(48, mount.clientWidth / mount.clientHeight, 0.1, 1000);
    camera.position.set(9, 8, 11);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);
    scene.add(new THREE.HemisphereLight("#bdcde8", "#33313a", 2.1));
    const sun = new THREE.DirectionalLight("#fff1d2", 3);
    sun.position.set(4, 9, 5);
    sun.castShadow = true;
    scene.add(sun);
    const grid = new THREE.GridHelper(40, 40, "#555d6c", "#303743");
    grid.position.y = -0.06;
    scene.add(grid);
    scene.add(new THREE.AxesHelper(1.7));
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0.6, 0);
    const transform = new TransformControls(camera, renderer.domElement);
    transform.addEventListener("dragging-changed", (event) => { controls.enabled = !event.value; });
    transform.addEventListener("mouseUp", () => {
      const object = transform.object as THREE.Object3D | undefined;
      const objectId = object?.userData.objectId as string | undefined;
      if (!object || !objectId) return;
      latestRef.current.onTransform(objectId, {
        position: [object.position.x, object.position.y, object.position.z],
        rotation: [object.rotation.x, object.rotation.y, object.rotation.z],
        scale: [object.scale.x, object.scale.y, object.scale.z],
      });
    });
    scene.add(transform.getHelper());
    const objects = new Map<string, THREE.Object3D>();
    const mixers = new Map<string, THREE.AnimationMixer>();
    const modelUrls = new Map<string, string>();
    const animationUrls = new Map<string, string>();
    const loadingModels = new Set<string>();
    const physicsVelocity = new Map<string, THREE.Vector3>();
    const animationStates = new Map<string, boolean>();
    const scriptFrames = new Map<string, HTMLIFrameElement>();
    apiRef.current = { scene, camera, renderer, controls, transform, objects, mixers, modelUrls, animationUrls, loadingModels, physicsVelocity, animationStates, scriptFrames };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const click = (event: PointerEvent) => {
      if (latestRef.current.gamePreview) {
        if (document.pointerLockElement !== renderer.domElement) void renderer.domElement.requestPointerLock();
        return;
      }
      if (transform.dragging) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(Array.from(objects.values()), true);
      latestRef.current.onSelect(hits[0]?.object.userData.objectId as string | undefined ?? null);
    };
    renderer.domElement.addEventListener("pointerdown", click);
    const keys = new Set<string>();
    const keyDown = (event: KeyboardEvent) => {
      if (!latestRef.current.gamePreview || !latestRef.current.playing) return;
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.code)) event.preventDefault();
      if (event.code === "KeyF" && event.repeat) return;
      keys.add(event.code);
      if (event.code === "KeyF") {
        const player = objects.get(latestRef.current.selection ?? PREVIEW_PLAYER_ID)
          ?? objects.get(PREVIEW_PLAYER_ID);
        const playerPosition = player?.getWorldPosition(new THREE.Vector3());
        const nearbyNpc = latestRef.current.sceneObjects.find((item) => {
          if (!item.npcAi?.enabled || !playerPosition) return false;
          const npcPosition = objects.get(item.id)?.getWorldPosition(new THREE.Vector3());
          return !!npcPosition && npcPosition.distanceTo(playerPosition) < 4;
        });
        if (nearbyNpc) latestRef.current.onInteract?.(nearbyNpc.npcAi?.greeting || `${nearbyNpc.name} has nothing to say.`);
      }
    };
    const keyUp = (event: KeyboardEvent) => keys.delete(event.code);
    const clearKeys = () => keys.clear();
    window.addEventListener("keydown", keyDown);
    window.addEventListener("keyup", keyUp);
    window.addEventListener("blur", clearKeys);
    let cameraYaw = 0;
    let cameraPitch = 0;
    let previewElapsed = 0;
    const mouseMove = (event: MouseEvent) => {
      if (!latestRef.current.gamePreview || document.pointerLockElement !== renderer.domElement) return;
      if (latestRef.current.cameraConfig?.mode === "topdown") return;
      const sensitivity = latestRef.current.cameraConfig?.sensitivity ?? 0.002;
      cameraYaw -= event.movementX * sensitivity;
      cameraPitch = THREE.MathUtils.clamp(cameraPitch - event.movementY * sensitivity, -1.35, 1.35);
    };
    document.addEventListener("mousemove", mouseMove);
    const scriptMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; objectId?: string; position?: number[]; rotation?: number[]; scale?: number[]; clipName?: string };
      const sourceFrame = Array.from(scriptFrames.entries()).find(([, frame]) => frame.contentWindow === event.source);
      const sourceObjectId = sourceFrame?.[0].split(":")[0];
      if (!data?.objectId || sourceObjectId !== data.objectId) return;
      if (data.type === "ironcat-script-error") {
        latestRef.current.onNotice(`Script error on ${data.objectId}: ${String((event.data as { message?: string }).message ?? "unknown error").slice(0, 300)}`);
        return;
      }
      if (data.type === "ironcat-script-play-animation" && data.clipName) {
        const mixer = mixers.get(data.objectId);
        const object = objects.get(data.objectId);
        const clips = object?.userData.animationClips as THREE.AnimationClip[] | undefined;
        const modelAnimations = latestRef.current.sceneObjects.find((item) => item.id === data.objectId)?.animations ?? [];
        const selectedAnimation = modelAnimations.find((animation) => animation.name === data.clipName || animation.clipName === data.clipName);
        const clipName = selectedAnimation?.clipName ?? data.clipName;
        const clip = clips?.find((candidate) => candidate.name === clipName);
        const action = mixer && clip ? mixer.clipAction(clip) : undefined;
        if (action && !action.isRunning()) action.reset().setLoop(THREE.LoopRepeat, Infinity).play();
        return;
      }
      if (data.type !== "ironcat-script") return;
      const runtimeObject = objects.get(data.objectId);
      if (!runtimeObject) return;
      const boundedVector = (value: number[] | undefined, minimum: number, maximum: number) =>
        Array.isArray(value) && value.length === 3 && value.every((part) => Number.isFinite(part) && part >= minimum && part <= maximum);
      const position = data.position;
      const rotation = data.rotation;
      const scale = data.scale;
      if (position && boundedVector(position, -10000, 10000)) runtimeObject.position.set(position[0], position[1], position[2]);
      if (rotation && boundedVector(rotation, -Math.PI * 200, Math.PI * 200)) runtimeObject.rotation.set(rotation[0], rotation[1], rotation[2]);
      if (scale && boundedVector(scale, 0.001, 1000)) runtimeObject.scale.set(scale[0], scale[1], scale[2]);
    };
    window.addEventListener("message", scriptMessage);
    let frame = 0;
    const clock = new THREE.Clock();
    const render = () => {
      frame = requestAnimationFrame(render);
      const delta = clock.getDelta();
      if (latestRef.current.gamePreview && latestRef.current.playing) previewElapsed += delta;
      if (latestRef.current.playing) {
        const runtimeObjects = latestRef.current.sceneObjects;
        const playerId = runtimeObjects.find((item) => item.components?.some((component) => component.kind === "character-controller" && component.enabled))?.id
          ?? (latestRef.current.gamePreview ? PREVIEW_PLAYER_ID : latestRef.current.selection);
        for (const item of runtimeObjects) {
          const runtimeObject = objects.get(item.id);
          if (!runtimeObject) continue;
          const controller = item.components?.find((component) => component.kind === "character-controller" && component.enabled);
          if (controller) {
            const speed = controller.speed ?? 4;
            const forward = (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0);
            const right = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
            if (forward || right) {
              const yaw = latestRef.current.gamePreview && latestRef.current.cameraConfig?.mode !== "topdown" ? cameraYaw : 0;
              const movement = new THREE.Vector3(right, 0, -forward).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
              runtimeObject.position.addScaledVector(movement, speed * delta);
              runtimeObject.rotation.y = Math.atan2(movement.x, -movement.z);
            }
            const velocity = physicsVelocity.get(item.id) ?? new THREE.Vector3();
            const ground = -0.06 + runtimeObject.scale.y * 0.5;
            if (runtimeObject.position.y <= ground + 0.01 && keys.has("Space")) velocity.y = controller.jumpSpeed ?? 6;
            velocity.y -= 9.81 * delta;
            runtimeObject.position.y += velocity.y * delta;
            if (runtimeObject.position.y < ground) {
              runtimeObject.position.y = ground;
              velocity.y = 0;
            }
            physicsVelocity.set(item.id, velocity);
          }
          for (const scriptComponent of item.components ?? []) {
            if (scriptComponent.kind !== "script" || !scriptComponent.enabled || !scriptComponent.script?.enabled) continue;
            const frame = apiRef.current?.scriptFrames.get(`${item.id}:${scriptComponent.id}`);
            frame?.contentWindow?.postMessage({
              type: "ironcat-script-run",
              dt: delta,
              controls: {
                w: keys.has("KeyW"), s: keys.has("KeyS"), a: keys.has("KeyA"), d: keys.has("KeyD"),
                space: keys.has("Space"), shift: keys.has("ShiftLeft"),
              },
            }, "*");
          }
          const rigidBody = item.components?.find((component) => component.enabled && component.physics && (component.kind === "rigidbody"));
          if (rigidBody?.physics && !rigidBody.physics.isKinematic) {
            let velocity = physicsVelocity.get(item.id) ?? new THREE.Vector3();
            velocity.y -= rigidBody.physics.gravity * delta;
            runtimeObject.position.addScaledVector(velocity, delta);
            const ground = -0.06 + runtimeObject.scale.y * 0.5;
            if (runtimeObject.position.y < ground) {
              runtimeObject.position.y = ground;
              velocity.y = -velocity.y * rigidBody.physics.restitution;
              if (Math.abs(velocity.y) < 0.08) velocity.y = 0;
            }
            physicsVelocity.set(item.id, velocity);
          }
        }
        if (latestRef.current.gamePreview) {
          for (const item of runtimeObjects) {
            if (item.kind !== "model") continue;
            const object = objects.get(item.id);
            const mixer = mixers.get(item.id);
            const clips = object?.userData.animationClips as THREE.AnimationClip[] | undefined;
            if (!object || !mixer || !clips) continue;
            const walking = keys.has("KeyW") || keys.has("KeyA") || keys.has("KeyS") || keys.has("KeyD");
            const jumping = keys.has("Space");
            for (const animation of item.animations ?? []) {
              const actionKey = `${item.id}:${animation.id}`;
              const startTime = Math.max(0, animation.startTime ?? 0);
              const duration = Math.max(0, animation.duration ?? 0);
              const withinTimeline = previewElapsed >= startTime && (duration === 0 || previewElapsed < startTime + duration);
              const triggered = animation.trigger === "walk" ? walking
                : animation.trigger === "jump" ? jumping
                  : animation.trigger === "manual" ? false
                    : withinTimeline;
              const active = animation.enabled && triggered && withinTimeline;
              const wasActive = animationStates.get(actionKey) ?? false;
              const clip = clips.find((candidate) => candidate.name === animation.clipName);
              if (!clip) continue;
              const action = mixer.clipAction(clip);
              if (active && !wasActive) {
                action.reset();
                action.setLoop(animation.loop ? THREE.LoopRepeat : THREE.LoopOnce, animation.loop ? Infinity : 1);
                action.clampWhenFinished = !animation.loop;
                action.fadeIn(0.15);
                action.play();
              } else if (!active && wasActive) {
                action.fadeOut(0.15);
              }
              if (active) action.timeScale = THREE.MathUtils.clamp(animation.speed || 1, 0.05, 5);
              animationStates.set(actionKey, active);
            }
          }
        }
        if (latestRef.current.gamePreview && playerId === PREVIEW_PLAYER_ID) {
          const player = objects.get(PREVIEW_PLAYER_ID);
          if (player) {
            const forward = (keys.has("KeyW") ? 1 : 0) - (keys.has("KeyS") ? 1 : 0);
            const right = (keys.has("KeyD") ? 1 : 0) - (keys.has("KeyA") ? 1 : 0);
            if (forward || right) {
              const yaw = latestRef.current.cameraConfig?.mode === "topdown" ? 0 : cameraYaw;
              const movement = new THREE.Vector3(right, 0, -forward).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
              player.position.addScaledVector(movement, 4 * delta);
            }
            const velocity = physicsVelocity.get(PREVIEW_PLAYER_ID) ?? new THREE.Vector3();
            if (player.position.y <= 0.72 && keys.has("Space")) velocity.y = 6;
            velocity.y -= 9.81 * delta;
            player.position.y += velocity.y * delta;
            if (player.position.y < 0.72) {
              player.position.y = 0.72;
              velocity.y = 0;
            }
            physicsVelocity.set(PREVIEW_PLAYER_ID, velocity);
            player.visible = (latestRef.current.cameraConfig?.mode ?? "custom") !== "fps";
          }
        }
        const cameraTarget = (playerId ? objects.get(playerId) : undefined) ?? (selection ? objects.get(selection) : undefined);
        const runtimeCamera = latestRef.current.cameraConfig ?? cameraConfig;
        const mode = runtimeCamera?.mode ?? "custom";
        if (cameraTarget) {
          const targetPosition = cameraTarget.getWorldPosition(new THREE.Vector3());
          const cameraDirection = new THREE.Vector3(
            -Math.sin(cameraYaw) * Math.cos(cameraPitch),
            Math.sin(cameraPitch),
            -Math.cos(cameraYaw) * Math.cos(cameraPitch),
          );
          if (mode === "fps") {
            const desired = targetPosition.clone().add(new THREE.Vector3(0, 1.55, 0));
            camera.position.lerp(desired, runtimeCamera?.smooth ?? 0.12);
            camera.lookAt(camera.position.clone().add(cameraDirection));
          } else if (mode === "tps" || mode === "custom") {
            const offset = new THREE.Vector3(...(runtimeCamera?.offset ?? [0, 2.2, 7])).applyAxisAngle(new THREE.Vector3(0, 1, 0), cameraYaw);
            const desired = targetPosition.clone().add(offset);
            camera.position.lerp(desired, runtimeCamera?.smooth ?? 0.12);
            camera.lookAt(targetPosition.clone().add(new THREE.Vector3(0, 1.1, 0)).add(cameraDirection.multiplyScalar(2)));
          } else if (mode === "topdown") {
            const desired = targetPosition.clone().add(new THREE.Vector3(0, 12, 0.01));
            camera.position.lerp(desired, runtimeCamera?.smooth ?? 0.12);
            camera.lookAt(targetPosition);
          }
        }
      }
      if (!latestRef.current.gamePreview || latestRef.current.playing) {
        for (const mixer of mixers.values()) mixer.update(delta);
      }
      controls.update();
      renderer.render(scene, camera);
    };
    render();
    const resize = () => {
      const width = mount.clientWidth; const height = mount.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(mount);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", clearKeys);
      window.removeEventListener("message", scriptMessage);
      for (const frame of scriptFrames.values()) frame.remove();
      renderer.domElement.removeEventListener("pointerdown", click);
      document.removeEventListener("mousemove", mouseMove);
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
      controls.dispose();
      transform.dispose();
      scene.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          materials.forEach((material) => material.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
      apiRef.current = null;
    };
  }, []);

  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;
    const { scene, objects } = api;
    if (cameraConfig) {
      api.camera.fov = cameraConfig.fieldOfView;
      api.camera.near = cameraConfig.near;
      api.camera.far = cameraConfig.far;
      api.camera.updateProjectionMatrix();
    }
    const activeIds = new Set(sceneObjects.map((object) => object.id));
    const hasPlayerController = sceneObjects.some((item) => item.components?.some((component) => component.kind === "character-controller" && component.enabled));
    if (gamePreview && !hasPlayerController) {
      activeIds.add(PREVIEW_PLAYER_ID);
      if (!objects.has(PREVIEW_PLAYER_ID)) {
        const avatar = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.32, 0.9, 4, 8),
          new THREE.MeshStandardMaterial({ color: "#d98a5d", roughness: 0.72 }),
        );
        avatar.name = "Playtest Player";
        avatar.userData.objectId = PREVIEW_PLAYER_ID;
        avatar.position.set(0, 0.72, 0);
        avatar.castShadow = true;
        objects.set(PREVIEW_PLAYER_ID, avatar);
        scene.add(avatar);
      }
    }
    for (const [id, object] of objects) {
      if (!activeIds.has(id)) {
        scene.remove(object);
        object.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.geometry.dispose();
            const materials = Array.isArray(child.material) ? child.material : [child.material];
            materials.forEach((material) => material.dispose());
          }
        });
        objects.delete(id);
        api.mixers.get(id)?.stopAllAction();
        api.mixers.delete(id);
        api.modelUrls.delete(id);
        api.animationUrls.delete(id);
        api.loadingModels.delete(id);
        api.loadingModels.delete(`${id}:animation`);
        for (const key of api.animationStates.keys()) {
          if (key.startsWith(`${id}:`)) api.animationStates.delete(key);
        }
        api.scriptFrames.get(id)?.remove();
        api.scriptFrames.delete(id);
      }
    }
    for (const item of sceneObjects) {
      let object = objects.get(item.id);
      if (!object && item.kind === "model") {
        if (item.modelUrl && api.modelUrls.get(item.id) !== item.modelUrl && !api.loadingModels.has(item.id)) {
          api.loadingModels.add(item.id);
          api.modelUrls.set(item.id, item.modelUrl);
          const loader = new GLTFLoader();
          loader.load(item.modelUrl, (gltf) => {
            api.loadingModels.delete(item.id);
            const currentItem = latestRef.current.sceneObjects.find((candidate) => candidate.id === item.id);
            if (apiRef.current !== api || !currentItem || currentItem.modelUrl !== item.modelUrl) {
              gltf.scene.traverse((child) => {
                if (child instanceof THREE.Mesh) {
                  child.geometry.dispose();
                  const loadedMaterials = Array.isArray(child.material) ? child.material : [child.material];
                  loadedMaterials.forEach((material) => material.dispose());
                }
              });
              return;
            }
            const group = gltf.scene;
            group.userData.objectId = item.id;
            group.traverse((child) => {
              if (child instanceof THREE.Mesh) {
                child.castShadow = true;
                child.receiveShadow = true;
              }
            });
            objects.set(item.id, group);
            scene.add(group);
            group.name = currentItem.name;
            group.position.set(...currentItem.position);
            group.rotation.set(...currentItem.rotation);
            group.scale.set(...currentItem.scale);
            group.visible = currentItem.visible;
            if (currentItem.parentId) {
              const parent = objects.get(currentItem.parentId);
              if (parent) parent.add(group);
            }
            const mixer = new THREE.AnimationMixer(group);
            api.mixers.set(item.id, mixer);
            const applyAnimationClips = (clips: THREE.AnimationClip[]) => {
              group.userData.animationClips = clips;
            };
            applyAnimationClips(gltf.animations);
            if (item.animationFileUrl) {
              api.animationUrls.set(item.id, item.animationFileUrl);
              void fetch(item.animationFileUrl).then((response) => response.arrayBuffer()).then((buffer) => {
                loader.parse(buffer, "", (animationGltf) => {
                  const currentItem = latestRef.current.sceneObjects.find((candidate) => candidate.id === item.id);
                  if (apiRef.current !== api) return;
                  if (currentItem?.animationFileUrl !== item.animationFileUrl) {
                    api.animationUrls.delete(item.id);
                    setAssetRevision((revision) => revision + 1);
                    return;
                  }
                  applyAnimationClips([...gltf.animations, ...animationGltf.animations]);
                }, (error) => {
                  api.animationUrls.delete(item.id);
                  if (apiRef.current === api) latestRef.current.onNotice(`Could not load attached animation GLB: ${error instanceof Error ? error.message : String(error)}`);
                });
              }).catch((error: unknown) => {
                api.animationUrls.delete(item.id);
                if (apiRef.current === api) latestRef.current.onNotice(`Could not load attached animation GLB: ${error instanceof Error ? error.message : "unknown error"}`);
              });
            }
            setAssetRevision((revision) => revision + 1);
          }, undefined, (error) => {
            api.loadingModels.delete(item.id);
            if (apiRef.current === api) latestRef.current.onNotice(`Could not load model "${item.modelName ?? item.name}": ${error instanceof Error ? error.message : String(error)}`);
          });
        }
      } else if (!object) {
        const geometry = item.kind === "sphere" ? new THREE.SphereGeometry(0.7, 32, 20)
          : item.kind === "plane" ? new THREE.PlaneGeometry(1, 1)
            : item.kind === "cylinder" ? new THREE.CylinderGeometry(0.6, 0.6, 1, 32)
              : item.kind === "cone" ? new THREE.ConeGeometry(0.7, 1.5, 32)
                : item.kind === "torus" ? new THREE.TorusGeometry(0.6, 0.2, 12, 32)
                  : new THREE.BoxGeometry(1, 1, 1);
        if (item.kind === "plane") geometry.rotateX(-Math.PI / 2);
        const material = new THREE.MeshStandardMaterial({ color: item.color, roughness: 0.74 });
        object = new THREE.Mesh(geometry, material);
        object.userData.objectId = item.id;
        object.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = true;
            child.receiveShadow = true;
          }
        });
        objects.set(item.id, object);
        scene.add(object);
      }
      if (!object) continue;
      object.name = item.name;
      object.position.set(...item.position);
      object.rotation.set(...item.rotation);
      object.scale.set(...item.scale);
      object.visible = item.visible;
      if (item.parentId) {
        const parent = objects.get(item.parentId);
        if (parent && parent !== object) parent.add(object);
      } else if (object.parent !== scene) {
        scene.add(object);
      }
      if (item.kind === "model") {
        const externalAnimationUrl = item.animationFileUrl;
        const animationLoadId = `${item.id}:animation`;
        if (externalAnimationUrl && api.animationUrls.get(item.id) !== externalAnimationUrl && !api.loadingModels.has(animationLoadId)) {
          api.loadingModels.add(animationLoadId);
          const loader = new GLTFLoader();
          loader.load(externalAnimationUrl, (animationGltf) => {
            api.loadingModels.delete(animationLoadId);
            const currentItem = latestRef.current.sceneObjects.find((candidate) => candidate.id === item.id);
            if (apiRef.current !== api || objects.get(item.id) !== object) return;
            if (currentItem?.animationFileUrl !== externalAnimationUrl) {
              setAssetRevision((revision) => revision + 1);
              return;
            }
            const existing = object.userData.animationClips as THREE.AnimationClip[] | undefined;
            object.userData.animationClips = [...(existing ?? []), ...animationGltf.animations];
            api.animationUrls.set(item.id, externalAnimationUrl);
            setAssetRevision((revision) => revision + 1);
          }, undefined, (error) => {
            api.loadingModels.delete(animationLoadId);
            if (apiRef.current === api) latestRef.current.onNotice(`Could not load attached animation file: ${error instanceof Error ? error.message : String(error)}`);
          });
        }
      }
      object.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const assignedMaterial = latestRef.current.materials.find((material) => material.id === item.materialId);
          const meshMaterials = Array.isArray(child.material) ? child.material : [child.material];
          for (const meshMaterial of meshMaterials) {
            if (meshMaterial instanceof THREE.MeshStandardMaterial) {
              const tint = assignedMaterial?.color ?? (item.kind === "model" ? item.tintColor : item.color);
              if (tint) meshMaterial.color.set(tint);
              if (assignedMaterial) {
                meshMaterial.metalness = assignedMaterial.metalness;
                meshMaterial.roughness = assignedMaterial.roughness;
                meshMaterial.emissive.set(assignedMaterial.emissive);
                meshMaterial.emissiveIntensity = assignedMaterial.emissiveIntensity;
              }
            }
          }
        }
      });
      const scripts = (item.components ?? []).filter((component) => component.kind === "script" && component.enabled && component.script?.enabled);
      for (const component of scripts) {
        const script = component.script!;
        let frame = api.scriptFrames.get(`${item.id}:${component.id}`);
        const signature = `${item.id}:${script.code}`;
        if (!frame || frame.dataset.signature !== signature) {
          frame?.remove();
          frame = document.createElement("iframe");
          frame.dataset.signature = signature;
          frame.sandbox.add("allow-scripts");
          frame.style.display = "none";
          const safeScript = script.code.replace(/<\/script/gi, "<\\/script");
          frame.srcdoc = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; connect-src 'none'; img-src 'none'; media-src 'none';"></head><body><script>
window.addEventListener("error",(event)=>parent.postMessage({type:"ironcat-script-error",objectId:${JSON.stringify(item.id)},message:String(event.message)},"*"));
</script><script>
const objectId=${JSON.stringify(item.id)};
const engine={
 setPosition:(x,y,z)=>parent.postMessage({type:"ironcat-script",objectId,position:[x,y,z]},"*"),
 setRotation:(x,y,z)=>parent.postMessage({type:"ironcat-script",objectId,rotation:[x,y,z]},"*"),
 setScale:(x,y,z)=>parent.postMessage({type:"ironcat-script",objectId,scale:[x,y,z]},"*"),
 playAnimation:(clipName)=>parent.postMessage({type:"ironcat-script-play-animation",objectId,clipName:String(clipName)},"*")
};
let update;
try{${safeScript}}catch(error){parent.postMessage({type:"ironcat-script-error",objectId,message:String(error)},"*")}
window.addEventListener("message",(event)=>{
 if(event.data?.type!=="ironcat-script-run"||typeof update!=="function") return;
 try{update(event.data.dt,event.data.controls,engine)}catch(error){parent.postMessage({type:"ironcat-script-error",objectId,message:String(error)},"*")}
});
</script></body></html>`;
          mountRef.current?.appendChild(frame);
          api.scriptFrames.set(`${item.id}:${component.id}`, frame);
        }
      }
    }
    const selected = selection ? objects.get(selection) : undefined;
    if (selected && !playing && !gamePreview) api.transform.attach(selected);
    else api.transform.detach();
    api.transform.setMode(mode);
    api.controls.enabled = !gamePreview && !playing && !api.transform.dragging;
  }, [sceneObjects, materials, selection, mode, playing, cameraConfig, gamePreview, assetRevision]);

  return <div className="viewport-canvas" ref={mountRef} />;
}
