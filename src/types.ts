export type PrimitiveKind = "box" | "sphere" | "plane" | "cylinder" | "cone" | "torus";
export type SceneObjectKind = PrimitiveKind | "model";

export interface ModelAnimation {
  id: string;
  name: string;
  clipName: string;
  loop: boolean;
  speed: number;
  enabled: boolean;
}

export interface NpcAIConfig {
  enabled: boolean;
  provider: "gemini";
  personality: string;
  greeting: string;
  knowledge: string;
  voiceMode: "text" | "text-and-voice";
}

export interface SceneObject {
  id: string;
  name: string;
  kind: SceneObjectKind;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
  visible: boolean;
  modelUrl?: string;
  modelName?: string;
  animations?: ModelAnimation[];
  npcAi?: NpcAIConfig;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  templateId: string;
  createdAt: number;
  updatedAt: number;
  scene: SceneObject[];
}
