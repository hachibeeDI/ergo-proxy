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
  skipTransform?: boolean;
};

export type ChartSpec = {
  type: "bar" | "line" | "pie" | "doughnut";
  labels: string[];
  datasets: { label: string; data: number[] }[];
};

// VizPlan is the materialized output handed to the renderers — concrete labels
// and values resolved against the post-transform data.
export type VizPlan =
  | { kind: "chart"; chart: ChartSpec; summary: string }
  | { kind: "table"; columns: string[]; rows: (string | number)[][]; summary: string }
  | { kind: "kpi"; value: number | string; label: string; delta?: number; summary: string }
  | { kind: "text"; summary: string };

// VizSpec is what the LLM emits — only field names and chart settings, never
// concrete data. materializeViz turns a VizSpec + transformed data into a VizPlan.
export type VizSpec =
  | {
      kind: "chart";
      chartType: "bar" | "line" | "pie" | "doughnut";
      source: string;
      labelField: string;
      valueFields: string[];
      summary: string;
    }
  | {
      kind: "table";
      source: string;
      columns: string[];
      columnLabels?: string[];
      summary: string;
    }
  | {
      kind: "kpi";
      source: string;
      valueField: string;
      label: string;
      deltaField?: string;
      summary: string;
    }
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
  if (typeof plan.skipTransform !== "boolean") plan.skipTransform = false;
  return plan;
}

function validateVizSpec(spec: Record<string, unknown>): VizSpec {
  if (typeof spec.kind !== "string") {
    throw new Error("viz: missing 'kind'");
  }
  if (typeof spec.summary !== "string") spec.summary = "";

  switch (spec.kind) {
    case "chart": {
      if (typeof spec.chartType !== "string") throw new Error("chart: missing chartType");
      if (typeof spec.source !== "string") throw new Error("chart: missing source");
      if (typeof spec.labelField !== "string") throw new Error("chart: missing labelField");
      if (!Array.isArray(spec.valueFields) || spec.valueFields.length === 0)
        throw new Error("chart: missing valueFields");
      return spec as VizSpec;
    }
    case "table": {
      if (typeof spec.source !== "string") throw new Error("table: missing source");
      if (!Array.isArray(spec.columns) || spec.columns.length === 0)
        throw new Error("table: missing columns");
      return spec as VizSpec;
    }
    case "kpi": {
      if (typeof spec.source !== "string") throw new Error("kpi: missing source");
      if (typeof spec.valueField !== "string") throw new Error("kpi: missing valueField");
      if (typeof spec.label !== "string") throw new Error("kpi: missing label");
      return spec as VizSpec;
    }
    case "text":
      return spec as VizSpec;
    default:
      throw new Error(`Unknown viz kind: ${String(spec.kind)}`);
  }
}

function toNumber(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string") {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export function materializeViz(spec: VizSpec, data: unknown): VizPlan {
  if (spec.kind === "text") return { kind: "text", summary: spec.summary };

  if (typeof data !== "object" || data === null) {
    throw new Error("materializeViz: data is not an object");
  }
  const obj = data as Record<string, unknown>;
  const sourceValue = obj[spec.source];
  if (!Array.isArray(sourceValue)) {
    throw new Error(`materializeViz: source '${spec.source}' is not an array on data`);
  }
  const rows = sourceValue as Record<string, unknown>[];

  if (spec.kind === "chart") {
    const labels = rows.map((r) => String(r[spec.labelField] ?? ""));
    const datasets = spec.valueFields.map((field) => ({
      label: field,
      data: rows.map((r) => toNumber(r[field])),
    }));
    return {
      kind: "chart",
      chart: { type: spec.chartType, labels, datasets },
      summary: spec.summary,
    };
  }

  if (spec.kind === "table") {
    const headers =
      spec.columnLabels && spec.columnLabels.length === spec.columns.length
        ? spec.columnLabels
        : spec.columns;
    const tableRows: (string | number)[][] = rows.map((r) =>
      spec.columns.map((c) => {
        const v = r[c];
        if (typeof v === "number" || typeof v === "string") return v;
        return String(v ?? "");
      }),
    );
    return { kind: "table", columns: headers, rows: tableRows, summary: spec.summary };
  }

  // kpi
  const row = rows[0] ?? {};
  const rawValue = row[spec.valueField];
  const value =
    typeof rawValue === "number"
      ? rawValue
      : typeof rawValue === "string"
        ? rawValue
        : toNumber(rawValue);
  let delta: number | undefined;
  if (spec.deltaField) {
    const d = row[spec.deltaField];
    if (typeof d === "number") delta = d;
  }
  return {
    kind: "kpi",
    value,
    label: spec.label,
    ...(delta !== undefined ? { delta } : {}),
    summary: spec.summary,
  };
}

export async function planTransform(
  engine: MLCEngineInterface,
  userRequest: string,
  queryString: string,
  onChunk?: StreamHandler,
): Promise<TransformPlan> {
  const raw = await completeStream(
    engine,
    SYSTEM_PROMPT_TRANSFORM,
    buildTransformUserMessage(userRequest, queryString),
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
  queryString: string,
  transformPlan: TransformPlan,
  onChunk?: StreamHandler,
): Promise<VizSpec> {
  const raw = await completeStream(
    engine,
    SYSTEM_PROMPT_VIZ,
    buildVizUserMessage(userRequest, queryString, JSON.stringify(transformPlan)),
    onChunk,
  );
  console.debug("[ergo-proxy] planVisualization raw reply:", raw);
  const spec = extractJson<Record<string, unknown>>(raw, "planVisualization");
  try {
    return validateVizSpec(spec);
  } catch (err) {
    console.warn("[ergo-proxy] planVisualization: validation failed", spec);
    throw err;
  }
}
