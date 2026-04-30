import {
  CreateWebWorkerMLCEngine,
  deleteModelAllInfoInCache,
  hasModelInCache,
  type InitProgressReport,
  type MLCEngineInterface,
} from "@mlc-ai/web-llm";
import {
  SYSTEM_PROMPT_QUERY,
  SYSTEM_PROMPT_TRANSFORM,
  SYSTEM_PROMPT_VIZ,
  buildQueryUserMessage,
  buildTransformUserMessage,
  buildVizUserMessage,
} from "./prompts";
import { validateTransformPlan, type TransformPlan } from "./transform";

export type { TransformPlan } from "./transform";
export { applyTransform } from "./transform";

export type ModelOption = {
  id: string;
  label: string;
};

export const MODELS: readonly ModelOption[] = [
  { id: "Qwen3.5-2B-q4f16_1-MLC", label: "Qwen3.5 2B (q4f16)" },
  { id: "Qwen3.5-0.8B-q4f16_1-MLC", label: "Qwen3.5 0.8B (q4f16)" },
  { id: "Qwen3.5-0.8B-q4f32_1-MLC", label: "Qwen3.5 0.8B (q4f32)" },
];

export const DEFAULT_MODEL_ID = MODELS[0].id;

export type ProgressHandler = (report: InitProgressReport) => void;

export type QueryPlan = {
  query: string;
  rationale: string;
};

export type ChartSpec = {
  type: "bar" | "line" | "pie" | "doughnut";
  labels: string[];
  datasets: { label: string; data: number[] }[];
};

export type VizPlan =
  | { kind: "chart"; chart: ChartSpec; summary: string }
  | { kind: "table"; columns: string[]; rows: (string | number)[][]; summary: string }
  | { kind: "kpi"; value: number | string; label: string; delta?: number; summary: string }
  | { kind: "text"; summary: string };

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

function sliceBalancedObject(text: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (inString) {
      if (c === "\\") escape = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

function extractJson<T>(raw: string, label: string): T {
  // Strip closed <think>...</think> blocks first, then any unclosed <think>... tail.
  const stripped = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<think>[\s\S]*$/i, "")
    .trim();
  const fenced = stripped.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fenced ? fenced[1] : stripped;

  const attempts: string[] = [];
  let lastError: unknown = null;
  // Anchor on `{"` (or `{` followed by whitespace + `"`) so GraphQL SDL braces
  // like `type Product { id: ID! ... }` are skipped automatically.
  const pattern = /\{\s*"/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(candidate)) !== null) {
    const slice = sliceBalancedObject(candidate, match.index);
    if (!slice) continue;
    attempts.push(slice);
    try {
      return JSON.parse(slice) as T;
    } catch (err) {
      lastError = err;
    }
  }

  console.group(`[ergo-proxy] ${label}: could not extract JSON from LLM reply`);
  console.log("raw:", raw);
  console.log("stripped:", stripped);
  console.log("candidate:", candidate);
  console.log(`attempts (${attempts.length}):`, attempts);
  if (lastError) console.error("last parse error:", lastError);
  console.groupEnd();
  throw new Error(
    attempts.length > 0
      ? `LLM JSON parse failed after ${attempts.length} attempt(s): ${(lastError as Error)?.message ?? "unknown"}`
      : `LLM did not return a JSON object starting with '{"...'. Got: ${raw.slice(0, 200)}`,
  );
}

export type StreamHandler = (accumulated: string, delta: string) => void;

async function completeStream(
  engine: MLCEngineInterface,
  system: string,
  user: string,
  onChunk?: StreamHandler,
): Promise<string> {
  const stream = await engine.chat.completions.create({
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature: 0.1,
    max_tokens: 1024,
    extra_body: { enable_thinking: false },
    stream: true,
  });
  let accumulated = "";
  for await (const chunk of stream) {
    const delta = chunk.choices?.[0]?.delta?.content ?? "";
    if (!delta) continue;
    accumulated += delta;
    onChunk?.(accumulated, delta);
  }
  return accumulated;
}

export async function planQuery(
  engine: MLCEngineInterface,
  userRequest: string,
  onChunk?: StreamHandler,
): Promise<QueryPlan> {
  const raw = await completeStream(
    engine,
    SYSTEM_PROMPT_QUERY,
    buildQueryUserMessage(userRequest),
    onChunk,
  );
  console.debug("[ergo-proxy] planQuery raw reply:", raw);
  const plan = extractJson<QueryPlan>(raw, "planQuery");
  if (typeof plan.query !== "string" || !plan.query.trim()) {
    console.warn("[ergo-proxy] planQuery: missing 'query' field", plan);
    throw new Error("LLM did not return a 'query' string.");
  }
  if (typeof plan.rationale !== "string") plan.rationale = "";
  return plan;
}

function validateVizPlan(plan: Record<string, unknown>): VizPlan {
  // Backwards tolerance: if the LLM forgets `kind` but emits `chart`, assume chart.
  if (typeof plan.kind !== "string" && plan.chart) {
    plan.kind = "chart";
  }
  if (typeof plan.summary !== "string") plan.summary = "";

  switch (plan.kind) {
    case "chart": {
      const chart = plan.chart as ChartSpec | undefined;
      if (!chart || !Array.isArray(chart.labels) || !Array.isArray(chart.datasets)) {
        throw new Error("Invalid chart spec.");
      }
      return plan as VizPlan;
    }
    case "table": {
      if (!Array.isArray(plan.columns) || !Array.isArray(plan.rows)) {
        throw new Error("Invalid table spec.");
      }
      return plan as VizPlan;
    }
    case "kpi": {
      if (plan.value === undefined || typeof plan.label !== "string") {
        throw new Error("Invalid kpi spec.");
      }
      return plan as VizPlan;
    }
    case "text":
      return plan as VizPlan;
    default:
      throw new Error(`Unknown visualization kind: ${String(plan.kind)}`);
  }
}

export async function planTransform(
  engine: MLCEngineInterface,
  userRequest: string,
  data: unknown,
  onChunk?: StreamHandler,
): Promise<TransformPlan> {
  const raw = await completeStream(
    engine,
    SYSTEM_PROMPT_TRANSFORM,
    buildTransformUserMessage(userRequest, data),
    onChunk,
  );
  console.debug("[ergo-proxy] planTransform raw reply:", raw);
  const plan = extractJson<Record<string, unknown>>(raw, "planTransform");
  try {
    return validateTransformPlan(plan);
  } catch (err) {
    console.warn("[ergo-proxy] planTransform: validation failed", plan);
    throw err;
  }
}

export async function planVisualization(
  engine: MLCEngineInterface,
  userRequest: string,
  data: unknown,
  onChunk?: StreamHandler,
): Promise<VizPlan> {
  const raw = await completeStream(
    engine,
    SYSTEM_PROMPT_VIZ,
    buildVizUserMessage(userRequest, data),
    onChunk,
  );
  console.debug("[ergo-proxy] planVisualization raw reply:", raw);
  const plan = extractJson<Record<string, unknown>>(raw, "planVisualization");
  try {
    return validateVizPlan(plan);
  } catch (err) {
    console.warn("[ergo-proxy] planVisualization: validation failed", plan);
    throw err;
  }
}
