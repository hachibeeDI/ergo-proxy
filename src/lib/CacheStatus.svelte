<script lang="ts">
  type Props = {
    modelLabel: string;
    cached: boolean | null;
    busy: boolean;
    onClear: () => void;
  };
  let { modelLabel, cached, busy, onClear }: Props = $props();
</script>

<div class="cache-status">
  <span class="label">
    {#if cached === null}
      <span class="muted">{modelLabel}: 確認中…</span>
    {:else if cached}
      <span class="ok">✓ {modelLabel} はブラウザにキャッシュ済み</span>
    {:else}
      <span class="muted">{modelLabel}: 未キャッシュ (初回ロード時にダウンロードします)</span>
    {/if}
  </span>
  <button type="button" class="clear" disabled={!cached || busy} onclick={onClear}>
    キャッシュを削除
  </button>
</div>
