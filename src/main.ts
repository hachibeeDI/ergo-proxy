import type { MLCEngineInterface } from "@mlc-ai/web-llm";
import { renderChart } from "./chart";
import { runQuery } from "./graphql/server";
import { SCHEMA_SDL } from "./graphql/schema";
import { loadEngine, planQuery, planVisualization } from "./llm/client";
import { isSpeechSupported, startSpeech, type SpeechSession } from "./speech";

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
};

const statusEl = $<HTMLDivElement>("status");
const loadBtn = $<HTMLButtonElement>("load-model");
const micBtn = $<HTMLButtonElement>("mic");
const sendBtn = $<HTMLButtonElement>("send");
const inputEl = $<HTMLInputElement>("text-input");
const messagesEl = $<HTMLOListElement>("messages");
const chartCanvas = $<HTMLCanvasElement>("chart");
const chartSummaryEl = $<HTMLPreElement>("chart-summary");
const schemaDisplayEl = $<HTMLPreElement>("schema-display");

schemaDisplayEl.textContent = SCHEMA_SDL;

if (!isSpeechSupported()) {
  micBtn.title = "このブラウザは Web Speech API 非対応です";
}

let engine: MLCEngineInterface | null = null;
let busy = false;
let speechSession: SpeechSession | null = null;

type Role = "user" | "assistant" | "system" | "query";
function pushMessage(role: Role, text: string): void {
  const li = document.createElement("li");
  li.className = role;
  li.textContent = text;
  messagesEl.appendChild(li);
  messagesEl.scrollTop = messagesEl.scrollHeight;
}

function setStatus(text: string, kind: "" | "ready" | "error" = ""): void {
  statusEl.textContent = text;
  statusEl.className = `status${kind ? ` ${kind}` : ""}`;
}

function setBusy(value: boolean): void {
  busy = value;
  sendBtn.disabled = value || !engine;
  micBtn.disabled = value || !engine || !isSpeechSupported();
  inputEl.disabled = value || !engine;
}

async function handleRequest(userText: string): Promise<void> {
  if (!engine || busy) return;
  setBusy(true);
  pushMessage("user", userText);

  try {
    setStatus("LLM がクエリを生成中…");
    const plan = await planQuery(engine, userText);
    pushMessage("query", `# ${plan.rationale}\n${plan.query}`);

    setStatus("GraphQL を実行中…");
    const result = await runQuery(plan.query);
    if (result.errors?.length) {
      throw new Error(`GraphQL: ${result.errors.map((e) => e.message).join("; ")}`);
    }
    pushMessage("system", `← ${JSON.stringify(result.data).slice(0, 200)}`);

    setStatus("LLM が可視化を計画中…");
    const viz = await planVisualization(engine, userText, result.data);
    renderChart(chartCanvas, viz);
    chartSummaryEl.textContent = viz.summary;
    pushMessage("assistant", viz.summary);
    setStatus("完了", "ready");
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    pushMessage("system", `エラー: ${message}`);
    setStatus(`エラー: ${message}`, "error");
  } finally {
    setBusy(false);
  }
}

loadBtn.addEventListener("click", async () => {
  loadBtn.disabled = true;
  setStatus("Gemma を読み込み中…");
  try {
    engine = await loadEngine((report) => {
      setStatus(`読み込み中: ${report.text}`);
    });
    setStatus("モデル準備完了。話すか入力してください。", "ready");
    sendBtn.disabled = false;
    inputEl.disabled = false;
    micBtn.disabled = !isSpeechSupported();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    setStatus(`読み込み失敗: ${message}`, "error");
    loadBtn.disabled = false;
  }
});

sendBtn.addEventListener("click", () => {
  const text = inputEl.value.trim();
  if (!text) return;
  inputEl.value = "";
  void handleRequest(text);
});

inputEl.addEventListener("keydown", (ev) => {
  if (ev.key === "Enter" && !ev.shiftKey) {
    ev.preventDefault();
    sendBtn.click();
  }
});

micBtn.addEventListener("click", () => {
  if (speechSession) {
    speechSession.stop();
    return;
  }
  micBtn.classList.add("recording");
  setStatus("聞いています…");
  speechSession = startSpeech({
    onPartial: (text) => setStatus(`聞き取り中: ${text}`),
    onFinal: (text) => void handleRequest(text),
    onError: (msg) => setStatus(msg, "error"),
    onEnd: () => {
      speechSession = null;
      micBtn.classList.remove("recording");
    },
  });
});
