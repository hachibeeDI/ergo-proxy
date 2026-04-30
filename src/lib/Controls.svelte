<script lang="ts">
  import type { ModelOption } from "../llm/client";

  type Props = {
    models: readonly ModelOption[];
    selectedModel: string;
    modelLocked: boolean;
    canLoad: boolean;
    ready: boolean;
    speechSupported: boolean;
    recording: boolean;
    text: string;
    onLoad: () => void;
    onMic: () => void;
    onSend: () => void;
  };

  let {
    models,
    selectedModel = $bindable(),
    modelLocked,
    canLoad,
    ready,
    speechSupported,
    recording,
    text = $bindable(),
    onLoad,
    onMic,
    onSend,
  }: Props = $props();

  function onKeyDown(ev: KeyboardEvent) {
    if (ev.key === "Enter" && !ev.shiftKey) {
      ev.preventDefault();
      onSend();
    }
  }
</script>

<section class="controls">
  <select bind:value={selectedModel} disabled={modelLocked} aria-label="モデル選択">
    {#each models as m (m.id)}
      <option value={m.id}>{m.label}</option>
    {/each}
  </select>
  <button type="button" disabled={!canLoad} onclick={onLoad}>モデルをロード</button>
  <button
    type="button"
    id="mic"
    class:recording
    disabled={!ready || !speechSupported}
    title={speechSupported ? "" : "このブラウザは Web Speech API 非対応です"}
    onclick={onMic}
  >
    🎙 話す
  </button>
  <input
    type="text"
    bind:value={text}
    placeholder="テキストでも質問できます (例: 2024年の月別売上をグラフで)"
    disabled={!ready}
    onkeydown={onKeyDown}
  />
  <button type="button" disabled={!ready} onclick={onSend}>送信</button>
</section>
