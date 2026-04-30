<script lang="ts">
  import type { ModelOption } from "../llm/client";

  type Props = {
    models: readonly ModelOption[];
    selectedModel: string;
    modelLocked: boolean;
    canLoad: boolean;
    ready: boolean;
    text: string;
    onLoad: () => void;
    onSend: () => void;
  };

  let {
    models,
    selectedModel = $bindable(),
    modelLocked,
    canLoad,
    ready,
    text = $bindable(),
    onLoad,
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
  <input
    type="text"
    bind:value={text}
    placeholder="例: 2024年の月別売上をグラフで"
    disabled={!ready}
    onkeydown={onKeyDown}
  />
  <button type="button" disabled={!ready} onclick={onSend}>送信</button>
</section>
