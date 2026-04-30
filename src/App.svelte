<script lang="ts">
  import type { MLCEngineInterface } from "@mlc-ai/web-llm";
  import { runQuery } from "./graphql/server";
  import { SCHEMA_SDL } from "./graphql/schema";
  import {
    DEFAULT_MODEL_ID,
    MODELS,
    applyTransform,
    clearModelCache,
    isModelCached,
    loadEngine,
    materializeViz,
    planQuery,
    planTransform,
    planVisualization,
    type TransformPlan,
    type VizPlan,
  } from "./llm/client";
  import Controls from "./lib/Controls.svelte";
  import InputBar from "./lib/InputBar.svelte";
  import Messages, { type Message, type Role } from "./lib/Messages.svelte";
  import OutputCard from "./lib/OutputCard.svelte";
  import CacheStatus from "./lib/CacheStatus.svelte";

  type StatusKind = "" | "ready" | "error";

  let engine: MLCEngineInterface | null = $state(null);
  let busy = $state(false);
  let status = $state("モデルを読み込んでいません");
  let statusKind = $state<StatusKind>("");
  let messages = $state<Message[]>([]);
  let textInput = $state("");
  let viz = $state<VizPlan | null>(null);
  let selectedModel = $state(DEFAULT_MODEL_ID);
  let cached = $state<boolean | null>(null);

  const ready = $derived(engine !== null && !busy);
  const canLoad = $derived(engine === null && !busy);
  const modelLocked = $derived(engine !== null || busy);
  const selectedLabel = $derived(
    MODELS.find((m) => m.id === selectedModel)?.label ?? selectedModel,
  );

  $effect(() => {
    const modelId = selectedModel;
    cached = null;
    void isModelCached(modelId).then((result) => {
      if (modelId === selectedModel) cached = result;
    });
  });

  function pushMessage(role: Role, text: string, streaming = false): number {
    messages = [...messages, { role, text, streaming }];
    return messages.length - 1;
  }

  function updateMessage(index: number, text: string, streaming = false): void {
    const next = messages[index];
    if (!next) return;
    next.text = text;
    next.streaming = streaming;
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
      const queryIdx = pushMessage("query", "", true);
      const plan = await planQuery(engine, userText, (acc) => {
        updateMessage(queryIdx, acc, true);
      });
      updateMessage(queryIdx, `# ${plan.rationale}\n${plan.query}`, false);

      setStatus("GraphQL を実行中…");
      const result = await runQuery(plan.query);
      if (result.errors?.length) {
        throw new Error(`GraphQL: ${result.errors.map((e) => e.message).join("; ")}`);
      }
      pushMessage("system", `← ${JSON.stringify(result.data).slice(0, 200)}`);

      let transformPlan: TransformPlan;
      let transformed: unknown;
      if (plan.skipTransform) {
        pushMessage("system", "↻ planTransform skipped (query already answers as-is)");
        transformPlan = { source: "", ops: [], rationale: "クエリが整形済のためスキップ" };
        transformed = result.data;
      } else {
        setStatus("LLM が集計プランを生成中…");
        const transformIdx = pushMessage("query", "", true);
        transformPlan = await planTransform(engine, userText, plan.query, (acc) => {
          updateMessage(transformIdx, acc, true);
        });
        updateMessage(
          transformIdx,
          `# ${transformPlan.rationale}\n${JSON.stringify(transformPlan.ops)}`,
          false,
        );

        transformed = applyTransform(result.data, transformPlan);
        if (transformPlan.ops.length > 0) {
          pushMessage("system", `↻ ${JSON.stringify(transformed).slice(0, 200)}`);
        }
      }

      setStatus("LLM が可視化を計画中…");
      const vizIdx = pushMessage("assistant", "", true);
      const vizSpec = await planVisualization(
        engine,
        userText,
        plan.query,
        transformPlan,
        (acc) => {
          updateMessage(vizIdx, acc, true);
        },
      );
      viz = materializeViz(vizSpec, transformed);
      updateMessage(vizIdx, viz.summary || "(no summary)", false);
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
    setStatus(`${selectedLabel} を読み込み中…`);
    try {
      engine = await loadEngine(selectedModel, (report) => {
        setStatus(`読み込み中: ${report.text}`);
      });
      cached = true;
      setStatus("モデル準備完了。質問を入力してください。", "ready");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setStatus(`読み込み失敗: ${message}`, "error");
    } finally {
      busy = false;
    }
  }

  async function handleClearCache(): Promise<void> {
    const target = selectedModel;
    busy = true;
    setStatus(`${selectedLabel} のキャッシュを削除中…`);
    try {
      await clearModelCache(target);
      if (target === selectedModel) cached = false;
      setStatus("キャッシュを削除しました。", "ready");
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setStatus(`キャッシュ削除に失敗: ${message}`, "error");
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
</script>

<main id="app">
  <header>
    <h1>Ergo Proxy</h1>
    <p class="tagline">Text → LLM (query / transform / viz) → GraphQL → Output</p>
    <div class="status {statusKind}">{status}</div>
  </header>

  <Controls
    models={MODELS}
    bind:selectedModel
    {modelLocked}
    {canLoad}
    onLoad={handleLoad}
  />

  <CacheStatus modelLabel={selectedLabel} {cached} {busy} onClear={handleClearCache} />

  <InputBar {ready} bind:text={textInput} onSend={handleSend} />

  <section class="output">
    <Messages {messages} />
    <OutputCard {viz} />
  </section>

  <details class="schema-details">
    <summary>GraphQL Schema (LLM へ渡している内容)</summary>
    <pre>{SCHEMA_SDL}</pre>
  </details>
</main>
