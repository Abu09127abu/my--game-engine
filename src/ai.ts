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
}

export interface GeminiSceneResponse {
  reply: string;
  sceneObjects?: GeneratedSceneObject[];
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
{"reply":"short answer","sceneObjects":[{"name":"Object","kind":"box","position":[0,0.5,0],"rotation":[0,0,0],"scale":[1,1,1],"color":"#e87842","visible":true}]}

kind must be box, sphere, plane, cylinder, cone, or torus.
Return sceneObjects as [] when no scene change is requested. Do not add markdown fences.`,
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
    const parsed = JSON.parse(cleaned) as GeminiSceneResponse;
    if (!parsed.reply) parsed.reply = "Done.";
    if (!Array.isArray(parsed.sceneObjects)) parsed.sceneObjects = [];
    return parsed;
  } catch {
    throw new Error("Gemini returned an invalid scene response. Try a simpler request.");
  }
}
