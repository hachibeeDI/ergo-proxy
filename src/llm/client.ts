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

const MODEL_ID = "gemma-2-2b-it-q4f16_1-MLC";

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

let enginePromise: Promise<MLCEngineInterface> | null = null;

export function loadEngine(onProgress: ProgressHandler): Promise<MLCEngineInterface> {
  if (enginePromise) return enginePromise;
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  enginePromise = CreateWebWorkerMLCEngine(worker, MODEL_ID, {
    initProgressCallback: onProgress,
  });
  return enginePromise;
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
