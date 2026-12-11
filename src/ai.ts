export interface GeminiMessage {
  role: "assistant" | "user";
  content: string;
}

export interface GeneratedSceneObject {
  name: string;
  kind: "box" | "sphere" | "plane" | "cylinder" | "cone" | "torus";
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
  visible: boolean;
  material?: {
    name: string;
    color: string;
    metalness: number;
    roughness: number;
    emissive: string;
    emissiveIntensity: number;
  };
}

export interface GeminiSceneResponse {
  reply: string;
  sceneObjects?: GeneratedSceneObject[];
  selectedMaterial?: GeneratedSceneObject["material"];
}

function parseMaterial(value: unknown, fallbackColor: string): NonNullable<GeneratedSceneObject["material"]> {
  if (!value || typeof value !== "object") throw new Error("material must be an object");
  const material = value as Record<string, unknown>;
  const color = (candidate: unknown, fallback: string, label: string) => {
    if (candidate === undefined) return fallback;
    if (typeof candidate !== "string" || !/^#[0-9a-f]{6}$/i.test(candidate)) throw new Error(`${label} must be a hex color`);
    return candidate;
  };
  const unit = (candidate: unknown, label: string, max = 1) => {
    if (typeof candidate !== "number" || !Number.isFinite(candidate) || candidate < 0 || candidate > max) throw new Error(`${label} is outside its allowed range`);
    return candidate;
  };
  return {
    name: typeof material.name === "string" ? material.name.slice(0, 80) : "AI Material",
    color: color(material.color, fallbackColor, "material color"),
    metalness: unit(material.metalness, "metalness"),
    roughness: unit(material.roughness, "roughness"),
    emissive: color(material.emissive, "#000000", "emissive"),
    emissiveIntensity: unit(material.emissiveIntensity, "emissive intensity", 5),
  };
}

export async function askGemini(
  apiKey: string,
  modelId: string,
  prompt: string,
  history: GeminiMessage[],
  projectSummary: string,
): Promise<GeminiSceneResponse> {
  const body = {
    contents: [
      ...history.map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }],
      })),
      {
        role: "user",
        parts: [{
          text: `You are IRONCAT Engine AI. Current project scene: ${projectSummary}

User request: ${prompt}

Respond ONLY with valid JSON using this shape:
{"reply":"short answer","sceneObjects":[{"name":"Object","kind":"box","position":[0,0.5,0],"rotation":[0,0,0],"scale":[1,1,1],"color":"#e87842","visible":true,"material":{"name":"Wet steel","color":"#6c7d91","metalness":0.85,"roughness":0.22,"emissive":"#000000","emissiveIntensity":0}}],"selectedMaterial":{"name":"Wet steel","color":"#6c7d91","metalness":0.85,"roughness":0.22,"emissive":"#000000","emissiveIntensity":0}}

kind must be box, sphere, plane, cylinder, cone, or torus.
Material is optional. metalness and roughness must be 0..1, emissiveIntensity 0..5.
When the user asks to change the selected object's material, return selectedMaterial.
Return sceneObjects as [] when no scene change is requested. Never generate executable code or URLs. Do not add markdown fences.`,
        }],
      },
    ],
  };

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );

  if (!response.ok) {
    const error = await response.text();
    throw new Error(error || `Gemini returned HTTP ${response.status}`);
  }

  const data = await response.json() as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  const cleaned = text.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    const parsed = JSON.parse(cleaned) as unknown;
    if (!parsed || typeof parsed !== "object") throw new Error("response must be an object");
    const data = parsed as Record<string, unknown>;
    if (typeof data.reply !== "string") throw new Error("response is missing a text reply");
    const sceneObjects: GeneratedSceneObject[] = [];
    if (data.sceneObjects !== undefined && !Array.isArray(data.sceneObjects)) throw new Error("sceneObjects must be a list");
    if (Array.isArray(data.sceneObjects) && data.sceneObjects.length > 100) throw new Error("a response cannot create more than 100 objects");
    const kinds = new Set(["box", "sphere", "plane", "cylinder", "cone", "torus"]);
    for (const rawObject of (data.sceneObjects ?? []) as unknown[]) {
      if (!rawObject || typeof rawObject !== "object") throw new Error("scene object must be an object");
      const object = rawObject as Record<string, unknown>;
      const vector = (value: unknown, fallback: [number, number, number], label: string): [number, number, number] => {
        if (!Array.isArray(value) || value.length !== 3 || !value.every((part) => typeof part === "number" && Number.isFinite(part) && Math.abs(part) <= 10000)) {
          if (value === undefined) return fallback;
          throw new Error(`${label} must contain three finite numbers`);
        }
        return value as [number, number, number];
      };
      const color = (value: unknown, fallback: string, label: string) => {
        if (value === undefined) return fallback;
        if (typeof value !== "string" || !/^#[0-9a-f]{6}$/i.test(value)) throw new Error(`${label} must be a hex color`);
        return value;
      };
      if (typeof object.kind !== "string" || !kinds.has(object.kind)) throw new Error("scene object has an unsupported kind");
      if (object.visible !== undefined && typeof object.visible !== "boolean") throw new Error("visible must be boolean");
      const generated: GeneratedSceneObject = {
        name: typeof object.name === "string" ? object.name.slice(0, 80) : "AI Object",
        kind: object.kind as GeneratedSceneObject["kind"],
        position: vector(object.position, [0, 0.5, 0], "position"),
        rotation: vector(object.rotation, [0, 0, 0], "rotation"),
        scale: vector(object.scale, [1, 1, 1], "scale"),
        color: color(object.color, "#e87842", "color"),
        visible: object.visible === undefined ? true : object.visible,
      };
      if (object.material !== undefined) generated.material = parseMaterial(object.material, generated.color);
      sceneObjects.push(generated);
    }
    const selectedMaterial = data.selectedMaterial === undefined
      ? undefined
      : parseMaterial(data.selectedMaterial, "#e87842");
    return { reply: data.reply.slice(0, 4000), sceneObjects, selectedMaterial };
  } catch {
    throw new Error("Gemini returned invalid or unsafe scene data. Try a simpler request.");
  }
}
