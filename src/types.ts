export type PrimitiveKind = "box" | "sphere" | "plane" | "cylinder" | "cone" | "torus";
export type SceneObjectKind = PrimitiveKind | "model";
export type CameraMode = "fps" | "tps" | "topdown" | "custom";
export type ComponentKind = "camera" | "rigidbody" | "collider" | "character-controller" | "audio" | "health" | "script";

export interface PhysicsConfig {
  enabled: boolean;
  gravity: number;
  mass: number;
  friction: number;
  restitution: number;
  collider: "box" | "sphere" | "capsule";
  isKinematic: boolean;
}

export interface ScriptConfig {
  enabled: boolean;
  name: string;
  code: string;
}

export interface SceneComponent {
  id: string;
  kind: ComponentKind;
  enabled: boolean;
  physics?: PhysicsConfig;
  script?: ScriptConfig;
  cameraMode?: CameraMode;
  speed?: number;
  jumpSpeed?: number;
  health?: number;
  maxHealth?: number;
  audioUrl?: string;
  volume?: number;
}

export interface CameraConfig {
  mode: CameraMode;
  fieldOfView: number;
  near: number;
  far: number;
  smooth: number;
  offset: [number, number, number];
  sensitivity: number;
}

export interface ModelAnimation {
  id: string;
  name: string;
  clipName: string;
  startTime: number;
  duration: number;
  trigger: "always" | "walk" | "jump" | "timer" | "manual";
  loop: boolean;
  speed: number;
  enabled: boolean;
}

export interface PBRMaterial {
  id: string;
  name: string;
  color: string;
  metalness: number;
  roughness: number;
  emissive: string;
  emissiveIntensity: number;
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
  tintColor?: string;
  animations?: ModelAnimation[];
  animationClipNames?: string[];
  animationFileUrl?: string;
  animationFileName?: string;
  materialId?: string;
  parentId?: string;
  components?: SceneComponent[];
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
  camera?: CameraConfig;
  materials?: PBRMaterial[];
}
