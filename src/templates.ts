import type { PrimitiveKind, Project, SceneObject } from "./types";

export const templates = [
  { id: "horror", name: "Horror Game", category: "Horror", description: "A foggy woodland scene with a lonely cabin." },
  { id: "forest", name: "Forest Survival", category: "Adventure", description: "A quiet clearing ready for a survival loop." },
  { id: "hospital", name: "Abandoned Hospital", category: "Horror", description: "A stark, empty room with a clinical atmosphere." },
  { id: "haunted-house", name: "Haunted House", category: "Horror", description: "A small house interior to make your own." },
  { id: "open-world", name: "Open World Adventure", category: "Adventure", description: "A broad starting ground for exploration." },
  { id: "fps", name: "First Person Shooter", category: "Action", description: "A simple arena for first-person gameplay." },
  { id: "third-person", name: "Third Person Adventure", category: "Adventure", description: "A bright platform for a character adventure." },
  { id: "puzzle", name: "Puzzle Game", category: "Puzzle", description: "A clean space for building a playable puzzle." },
  { id: "empty", name: "Empty 3D World", category: "Starter", description: "A camera, a light, and a blank canvas." },
  { id: "custom", name: "Custom Starter Template", category: "Starter", description: "A minimal scene you can shape from scratch." },
] as const;

const makeObject = (
  name: string,
  kind: PrimitiveKind,
  position: [number, number, number],
  color: string,
  scale: [number, number, number] = [1, 1, 1],
): SceneObject => ({
  id: crypto.randomUUID(),
  name,
  kind,
  position,
  rotation: [0, 0, 0],
  scale,
  color,
  visible: true,
});

export function createStarterScene(templateId: string): SceneObject[] {
  const ground = makeObject("Ground", "plane", [0, -0.06, 0], "#38444a", [24, 1, 24]);
  const cabin = makeObject("Cabin", "box", [0, 1, -5], "#70533b", [3, 2, 2.5]);
  const trees = [
    makeObject("Pine Tree", "cone", [-5, 1.7, -3], "#315748", [1.4, 3.4, 1.4]),
    makeObject("Pine Tree 2", "cone", [5, 1.7, -6], "#294a42", [1.6, 3.4, 1.6]),
    makeObject("Pine Tree 3", "cone", [4, 1.7, 3], "#3b604c", [1.2, 3.4, 1.2]),
  ];

  if (templateId === "empty" || templateId === "custom" || templateId === "puzzle") {
    return [makeObject("Ground", "plane", [0, -0.06, 0], "#48515b", [12, 1, 12])];
  }
  if (templateId === "hospital") {
    return [
      makeObject("Hospital Floor", "plane", [0, -0.06, 0], "#9aa2a4", [14, 1, 14]),
      makeObject("Back Wall", "box", [0, 2, -7], "#c5c6bf", [14, 4, 0.25]),
      makeObject("Bed", "box", [0, 0.7, 0], "#d9d4c8", [2, 0.5, 3]),
    ];
  }
  if (templateId === "open-world" || templateId === "forest") {
    return [ground, ...trees, makeObject("Supply Crate", "box", [1, 0.5, 0], "#a8753c", [1, 1, 1])];
  }
  if (templateId === "fps") {
    return [
      makeObject("Arena Floor", "plane", [0, -0.06, 0], "#525b68", [18, 1, 18]),
      makeObject("Target", "box", [0, 1, -7], "#c34f43", [1, 2, 0.3]),
      makeObject("Cover", "box", [-3, 0.7, -2], "#67788b", [2, 1.4, 1]),
    ];
  }
  if (templateId === "third-person") {
    return [
      makeObject("Island", "cylinder", [0, -0.5, 0], "#56795c", [8, 1, 8]),
      makeObject("Goal", "torus", [0, 1.1, -5], "#ef9e55", [1.2, 1.2, 1.2]),
      ...trees.slice(0, 2),
    ];
  }
  if (templateId === "horror" || templateId === "haunted-house") {
    return [
      ground,
      ...trees,
      cabin,
      makeObject("Cabin Door", "box", [0, 0.9, -3.72], "#34251f", [0.9, 1.8, 0.12]),
      makeObject("Hanging Light", "sphere", [0, 3.2, -4], "#d88b55", [0.35, 0.35, 0.35]),
      makeObject("Fog Marker", "plane", [0, 0.05, 2], "#71817b", [10, 1, 10]),
    ];
  }
  return [ground, ...trees, cabin];
}

export function createProject(name: string, description: string, templateId: string): Project {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    name: name.trim(),
    description: description.trim(),
    templateId,
    createdAt: now,
    updatedAt: now,
    scene: createStarterScene(templateId),
    camera: {
      mode: "custom",
      fieldOfView: 48,
      near: 0.1,
      far: 1000,
      smooth: 0.12,
      offset: [0, 2.2, 7],
      sensitivity: 0.002,
    },
  };
}
