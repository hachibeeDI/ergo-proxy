import {
  CreateWebWorkerMLCEngine,
  deleteModelAllInfoInCache,
  hasModelInCache,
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

export function isModelCached(modelId: string): Promise<boolean> {
  return hasModelInCache(modelId);
}

export function clearModelCache(modelId: string): Promise<void> {
  return deleteModelAllInfoInCache(modelId);
}

function extractJson<T>(raw: string, label: string): T {
  const stripped = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  const fenced = stripped.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : stripped;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end < start) {
    console.group(`[ergo-proxy] ${label}: no JSON object found in LLM reply`);
    console.log("raw:", raw);
    console.log("stripped:", stripped);
    console.groupEnd();
    throw new Error(`LLM did not return JSON. Got: ${raw.slice(0, 200)}`);
  }
  const slice = candidate.slice(start, end + 1);
  try {
    return JSON.parse(slice) as T;
  } catch (err) {
    console.group(`[ergo-proxy] ${label}: JSON.parse failed`);
    console.log("raw:", raw);
    console.log("stripped:", stripped);
    console.log("candidate:", candidate);
    console.log("slice passed to JSON.parse:", slice);
    console.error(err);
    console.groupEnd();
    throw err;
  }
}

async function complete(engine: MLCEngineInterface, system: string, user: string): Promise<string> {
  const reply = await engine.chat.completions.create({
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature: 0.1,
    max_tokens: 1024,
  });
  const choice = reply.choices[0];
  return choice?.message?.content ?? "";
}

export async function planQuery(engine: MLCEngineInterface, userRequest: string): Promise<QueryPlan> {
  const raw = await complete(engine, SYSTEM_PROMPT_QUERY, buildQueryUserMessage(userRequest));
  console.debug("[ergo-proxy] planQuery raw reply:", raw);
  const plan = extractJson<QueryPlan>(raw, "planQuery");
  if (typeof plan.query !== "string" || !plan.query.trim()) {
    console.warn("[ergo-proxy] planQuery: missing 'query' field", plan);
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
  console.debug("[ergo-proxy] planVisualization raw reply:", raw);
  const plan = extractJson<VizPlan>(raw, "planVisualization");
  if (!plan.chart || !Array.isArray(plan.chart.labels) || !Array.isArray(plan.chart.datasets)) {
    console.warn("[ergo-proxy] planVisualization: invalid chart spec", plan);
    throw new Error("LLM returned an invalid chart spec.");
  }
  return plan;
}
