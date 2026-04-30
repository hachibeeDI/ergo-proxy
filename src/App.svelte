<script lang="ts">
  import type { MLCEngineInterface } from "@mlc-ai/web-llm";
  import { runQuery } from "./graphql/server";
  import { SCHEMA_SDL } from "./graphql/schema";
  import {
    DEFAULT_MODEL_ID,
    MODELS,
    loadEngine,
    planQuery,
    planVisualization,
    type VizPlan,
  } from "./llm/client";
  import { isSpeechSupported, startSpeech, type SpeechSession } from "./speech";
  import Controls from "./lib/Controls.svelte";
  import Messages, { type Message, type Role } from "./lib/Messages.svelte";
  import ChartCard from "./lib/ChartCard.svelte";

  type StatusKind = "" | "ready" | "error";

  let engine: MLCEngineInterface | null = $state(null);
  let busy = $state(false);
  let status = $state("モデルを読み込んでいません");
  let statusKind = $state<StatusKind>("");
  let messages = $state<Message[]>([]);
  let textInput = $state("");
  let viz = $state<VizPlan | null>(null);
  let recording = $state(false);
  let selectedModel = $state(DEFAULT_MODEL_ID);

  let speechSession: SpeechSession | null = null;
  const speechSupported = isSpeechSupported();

  const ready = $derived(engine !== null && !busy);
  const canLoad = $derived(engine === null && !busy);
  const modelLocked = $derived(engine !== null || busy);

  function pushMessage(role: Role, text: string): void {
    messages = [...messages, { role, text }];
  }

  function setStatus(text: string, kind: StatusKind = ""): void {
    status = text;
    statusKind = kind;
  }

  async function handleRequest(userText: string): Promise<void> {
    if (!engine || busy) return;
    busy = true;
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
      viz = await planVisualization(engine, userText, result.data);
      pushMessage("assistant", viz.summary);
      setStatus("完了", "ready");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      pushMessage("system", `エラー: ${message}`);
      setStatus(`エラー: ${message}`, "error");
    } finally {
      busy = false;
    }
  }

  async function handleLoad(): Promise<void> {
    busy = true;
    const label = MODELS.find((m) => m.id === selectedModel)?.label ?? selectedModel;
    setStatus(`${label} を読み込み中…`);
    try {
      engine = await loadEngine(selectedModel, (report) => {
        setStatus(`読み込み中: ${report.text}`);
      });
      setStatus("モデル準備完了。話すか入力してください。", "ready");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setStatus(`読み込み失敗: ${message}`, "error");
    } finally {
      busy = false;
    }
  }

  function handleSend(): void {
    const text = textInput.trim();
    if (!text) return;
    textInput = "";
    void handleRequest(text);
  }

  function handleMic(): void {
    if (speechSession) {
      speechSession.stop();
      return;
    }
    recording = true;
    setStatus("聞いています…");
    speechSession = startSpeech({
      onPartial: (text) => setStatus(`聞き取り中: ${text}`),
      onFinal: (text) => void handleRequest(text),
      onError: (msg) => setStatus(msg, "error"),
      onEnd: () => {
        speechSession = null;
        recording = false;
      },
    });
  }
</script>

<main id="app">
  <header>
    <h1>Ergo Proxy</h1>
    <p class="tagline">Speak → Gemma decides → GraphQL → Chart</p>
    <div class="status {statusKind}">{status}</div>
  </header>

  <Controls
    models={MODELS}
    bind:selectedModel
    {modelLocked}
    {canLoad}
    {ready}
    {speechSupported}
    {recording}
    bind:text={textInput}
    onLoad={handleLoad}
    onMic={handleMic}
    onSend={handleSend}
  />

  <section class="output">
    <Messages {messages} />
    <ChartCard {viz} />
  </section>

  <details class="schema-details">
    <summary>GraphQL Schema (LLM へ渡している内容)</summary>
    <pre>{SCHEMA_SDL}</pre>
  </details>
</main>
