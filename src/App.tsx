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
import type { ModelAnimation, Project, PrimitiveKind, SceneObject, SceneObjectKind } from "./types";
import { projectStorage } from "./storage";
import { createProject, templates } from "./templates";
import { askGemini, type GeminiMessage } from "./ai";

type ViewMode = "dashboard" | "editor";
type TransformMode = "translate" | "rotate" | "scale";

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
  const [primitiveMenu, setPrimitiveMenu] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [geminiKey, setGeminiKey] = useState(() => sessionStorage.getItem("ironcat-gemini-key") ?? "");
  const [aiMessages, setAiMessages] = useState<GeminiMessage[]>([]);
  const modelInputRef = useRef<HTMLInputElement>(null);
  const selectedObject = project.scene.find((object) => object.id === selection) ?? null;

  const changeObject = (id: string, change: Partial<SceneObject>) => {
    onChange({ ...project, scene: project.scene.map((object) => object.id === id ? { ...object, ...change } : object) });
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
      const object = {
        ...initialObject("model", project.scene.filter((item) => item.kind === "model").length),
        name: file.name.replace(/\.(glb|gltf)$/i, ""),
        modelName: file.name,
        modelUrl: String(reader.result),
        animations: [],
      };
      onChange({ ...project, scene: [...project.scene, object] });
      setSelection(object.id);
      onNotice(`Imported ${file.name}`);
    };
    reader.onerror = () => onNotice("Could not read the selected model.");
    reader.readAsDataURL(file);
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
      const result = await askGemini(geminiKey.trim(), prompt, aiMessages, sceneSummary);
      setAiMessages((messages) => [...messages, { role: "assistant", content: result.reply }]);
      if (result.sceneObjects?.length) {
        const generated = result.sceneObjects.map((item, index): SceneObject => ({
          id: crypto.randomUUID(),
          name: item.name || `AI Object ${index + 1}`,
          kind: item.kind,
          position: item.position,
          rotation: item.rotation,
          scale: item.scale,
          color: item.color,
          visible: item.visible,
        }));
        onChange({ ...project, scene: [...project.scene, ...generated] });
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
          <ThreeViewport sceneObjects={project.scene} selection={selection} mode={transformMode} playing={playing} onSelect={setSelection} onTransform={(id, transform) => {
            const scene = project.scene.map((object) => object.id === id ? { ...object, ...transform } : object);
            onChange({ ...project, scene });
          }} />
          {playing && <div className="play-overlay"><span>▶</span> PLAY MODE PREVIEW <button onClick={() => setPlaying(false)}>Stop</button></div>}
          <div className="viewport-footer"><span><span className="axis-x">X</span> WORLD SPACE</span><span>GRID&nbsp; 1 m</span><span>WEBGL</span></div>
        </section>
        {aiOpen && <aside className="ai-assistant-panel">
          <div className="panel-title"><span><Bot size={13} /> GEMINI ASSISTANT</span><button className="tiny-icon-button" onClick={() => setAiOpen(false)} aria-label="Close AI"><X size={15} /></button></div>
          <label className="ai-key-row"><span>SESSION API KEY</span><input type="password" value={geminiKey} onChange={(event) => {
            setGeminiKey(event.target.value);
            sessionStorage.setItem("ironcat-gemini-key", event.target.value);
          }} placeholder="AIza..." /></label>
          <div className="ai-messages">
            {aiMessages.length === 0 ? <div className="ai-empty"><WandSparkles size={20} /><b>Build with Gemini</b><span>Try: “Add a cabin, 6 pine trees, fog, and red lights.”</span></div> :
              aiMessages.map((message, index) => <div key={index} className={`ai-message ai-message-${message.role}`}><span>{message.role === "assistant" ? "GEMINI" : "YOU"}</span><p>{message.content}</p></div>)}
          </div>
          <form className="ai-compose" onSubmit={(event) => { event.preventDefault(); void runGemini(); }}>
            <input value={aiPrompt} onChange={(event) => setAiPrompt(event.target.value)} placeholder="Describe a scene or ask for dialogue..." disabled={aiBusy} />
            <button type="submit" disabled={aiBusy || !aiPrompt.trim()} title="Send"><Send size={14} /></button>
          </form>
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
              <label className="property-row"><span>Material color</span><input className="color-input" type="color" value={selectedObject.color} onChange={(event) => changeObject(selectedObject.id, { color: event.target.value })} /></label>
              <label className="property-row"><span>Visible</span><input type="checkbox" checked={selectedObject.visible} onChange={(event) => changeObject(selectedObject.id, { visible: event.target.checked })} /></label>
            </InspectorSection>
            {selectedObject.kind === "model" && <InspectorSection title="Model Animations" icon={<Play size={13} />}>
              <div className="model-file-row"><span>{selectedObject.modelName || "No model imported"}</span></div>
              {(selectedObject.animations ?? []).map((animation) => <div className="animation-row" key={animation.id}>
                <input value={animation.name} aria-label="Animation name" onChange={(event) => {
                  const animations = (selectedObject.animations ?? []).map((item) => item.id === animation.id ? { ...item, name: event.target.value } : item);
                  changeObject(selectedObject.id, { animations });
                }} />
                <input value={animation.clipName} aria-label="Animation clip name" onChange={(event) => {
                  const animations = (selectedObject.animations ?? []).map((item) => item.id === animation.id ? { ...item, clipName: event.target.value } : item);
                  changeObject(selectedObject.id, { animations });
                }} />
                <label title="Enabled"><input type="checkbox" checked={animation.enabled} onChange={(event) => {
                  const animations = (selectedObject.animations ?? []).map((item) => item.id === animation.id ? { ...item, enabled: event.target.checked } : item);
                  changeObject(selectedObject.id, { animations });
                }} /></label>
                <button title="Remove animation" onClick={() => changeObject(selectedObject.id, { animations: (selectedObject.animations ?? []).filter((item) => item.id !== animation.id) })}><X size={12} /></button>
              </div>)}
              <button className="add-animation-button" onClick={() => {
                const clipName = window.prompt("GLTF animation clip name");
                if (!clipName?.trim()) return;
                const animation: ModelAnimation = { id: crypto.randomUUID(), name: clipName.trim(), clipName: clipName.trim(), loop: true, speed: 1, enabled: true };
                changeObject(selectedObject.id, { animations: [...(selectedObject.animations ?? []), animation] });
              }}><Plus size={13} /> Add animation</button>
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

function ThreeViewport({ sceneObjects, selection, mode, playing, onSelect, onTransform }: {
  sceneObjects: SceneObject[]; selection: string | null; mode: TransformMode; playing: boolean; onSelect: (id: string | null) => void;
  onTransform: (id: string, transform: Pick<SceneObject, "position" | "rotation" | "scale">) => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<{ scene: THREE.Scene; camera: THREE.PerspectiveCamera; renderer: THREE.WebGLRenderer; controls: OrbitControls; transform: TransformControls; objects: Map<string, THREE.Object3D>; mixers: Map<string, THREE.AnimationMixer>; modelUrls: Map<string, string>; loadingModels: Set<string> } | null>(null);
  const latestRef = useRef({ onSelect, onTransform });
  latestRef.current = { onSelect, onTransform };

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
    const loadingModels = new Set<string>();
    apiRef.current = { scene, camera, renderer, controls, transform, objects, mixers, modelUrls, loadingModels };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const click = (event: PointerEvent) => {
      if (transform.dragging) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(Array.from(objects.values()));
      latestRef.current.onSelect(hits[0]?.object.userData.objectId as string | undefined ?? null);
    };
    renderer.domElement.addEventListener("pointerdown", click);
    let frame = 0;
    const clock = new THREE.Clock();
    const render = () => {
      frame = requestAnimationFrame(render);
      const delta = clock.getDelta();
      for (const mixer of mixers.values()) mixer.update(delta);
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
      renderer.domElement.removeEventListener("pointerdown", click);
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
    const activeIds = new Set(sceneObjects.map((object) => object.id));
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
        api.loadingModels.delete(id);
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
            const mixer = new THREE.AnimationMixer(group);
            api.mixers.set(item.id, mixer);
            group.userData.animationClips = gltf.animations;
            for (const animation of item.animations ?? []) {
              const clip = gltf.animations.find((candidate) => candidate.name === animation.clipName);
              if (clip && animation.enabled) {
                const action = mixer.clipAction(clip);
                action.setLoop(animation.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
                action.timeScale = animation.speed;
                action.play();
              }
            }
          }, undefined, () => {
            api.loadingModels.delete(item.id);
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
      if (item.kind === "model") {
        const mixer = api.mixers.get(item.id);
        const clips = object.userData.animationClips as THREE.AnimationClip[] | undefined;
        if (mixer && clips) {
          const signature = JSON.stringify(item.animations ?? []);
          if (object.userData.animationSignature !== signature) {
            object.userData.animationSignature = signature;
            mixer.stopAllAction();
            for (const animation of item.animations ?? []) {
              const clip = clips.find((candidate) => candidate.name === animation.clipName);
              if (clip && animation.enabled) {
                const action = mixer.clipAction(clip);
                action.setLoop(animation.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
                action.timeScale = animation.speed;
                action.play();
              }
            }
          }
        }
      }
      object.traverse((child) => {
        if (child instanceof THREE.Mesh) (child.material as THREE.MeshStandardMaterial).color?.set(item.color);
      });
    }
    const selected = selection ? objects.get(selection) : undefined;
    if (selected) api.transform.attach(selected);
    else api.transform.detach();
    api.transform.setMode(mode);
    api.controls.enabled = !playing && !api.transform.dragging;
  }, [sceneObjects, selection, mode, playing]);

  return <div className="viewport-canvas" ref={mountRef} />;
}
