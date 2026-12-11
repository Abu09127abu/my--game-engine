export type PrimitiveKind = "box" | "sphere" | "plane" | "cylinder" | "cone" | "torus";

export interface SceneObject {
  id: string;
  name: string;
  kind: PrimitiveKind;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
  visible: boolean;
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
