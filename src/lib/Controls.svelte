<script lang="ts">
  import type { ModelOption } from "../llm/client";

  type Props = {
    models: readonly ModelOption[];
    selectedModel: string;
    modelLocked: boolean;
    canLoad: boolean;
    onLoad: () => void;
  };

  let {
    models,
    selectedModel = $bindable(),
    modelLocked,
    canLoad,
    onLoad,
  }: Props = $props();
</script>

<section class="controls">
  <select bind:value={selectedModel} disabled={modelLocked} aria-label="モデル選択">
    {#each models as m (m.id)}
      <option value={m.id}>{m.label}</option>
    {/each}
  </select>
  <button type="button" disabled={!canLoad} onclick={onLoad}>モデルをロード</button>
</section>
