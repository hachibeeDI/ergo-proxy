import {
  CreateWebWorkerMLCEngine,
  type InitProgressReport,
  type MLCEngineInterface,
} from "@mlc-ai/web-llm";
import {
  SYSTEM_PROMPT_QUERY,
  SYSTEM_PROMPT_VIZ,
  buildQueryUserMessage,
  buildVizUserMessage,
} from "./prompts";

export type ModelOption = {
  id: string;
  label: string;
};

export const MODELS: readonly ModelOption[] = [
  { id: "gemma-2-2b-it-q4f16_1-MLC", label: "Gemma 2 2B (q4f16)" },
  { id: "Qwen3-1.7B-q4f16_1-MLC", label: "Qwen3 1.7B (q4f16)" },
  { id: "Qwen3.5-2B-q4f16_1-MLC", label: "Qwen3.5 2B (q4f16)" },
];

export const DEFAULT_MODEL_ID = MODELS[0].id;

export type ProgressHandler = (report: InitProgressReport) => void;

export type QueryPlan = {
  query: string;
  rationale: string;
};

export type VizPlan = {
  chart: {
    type: "bar" | "line" | "pie" | "doughnut";
    labels: string[];
    datasets: { label: string; data: number[] }[];
  };
  summary: string;
};

const engineCache = new Map<string, Promise<MLCEngineInterface>>();

export function loadEngine(
  modelId: string,
  onProgress: ProgressHandler,
): Promise<MLCEngineInterface> {
  const cached = engineCache.get(modelId);
  if (cached) return cached;
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const promise = CreateWebWorkerMLCEngine(worker, modelId, {
    initProgressCallback: onProgress,
  });
  engineCache.set(modelId, promise);
  return promise;
}

function extractJson<T>(raw: string): T {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : raw;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    throw new Error(`LLM did not return JSON. Got: ${raw.slice(0, 200)}`);
  }
  const slice = candidate.slice(start, end + 1);
  return JSON.parse(slice) as T;
}

async function complete(engine: MLCEngineInterface, system: string, user: string): Promise<string> {
  const reply = await engine.chat.completions.create({
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature: 0.1,
    max_tokens: 512,
  });
  const choice = reply.choices[0];
  return choice?.message?.content ?? "";
}

export async function planQuery(engine: MLCEngineInterface, userRequest: string): Promise<QueryPlan> {
  const raw = await complete(engine, SYSTEM_PROMPT_QUERY, buildQueryUserMessage(userRequest));
  const plan = extractJson<QueryPlan>(raw);
  if (typeof plan.query !== "string" || !plan.query.trim()) {
    throw new Error("LLM did not return a 'query' string.");
  }
  if (typeof plan.rationale !== "string") plan.rationale = "";
  return plan;
}

export async function planVisualization(
  engine: MLCEngineInterface,
  userRequest: string,
  data: unknown,
): Promise<VizPlan> {
  const raw = await complete(engine, SYSTEM_PROMPT_VIZ, buildVizUserMessage(userRequest, data));
  const plan = extractJson<VizPlan>(raw);
  if (!plan.chart || !Array.isArray(plan.chart.labels) || !Array.isArray(plan.chart.datasets)) {
    throw new Error("LLM returned an invalid chart spec.");
  }
  return plan;
}
