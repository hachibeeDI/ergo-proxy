<script lang="ts">
  type Props = {
    value: number | string;
    label: string;
    delta?: number;
    summary: string;
  };
  let { value, label, delta, summary }: Props = $props();

  const formattedValue = $derived(
    typeof value === "number" ? value.toLocaleString("ja-JP") : value,
  );
  const deltaPct = $derived(typeof delta === "number" ? `${(delta * 100).toFixed(1)}%` : null);
  const deltaDir = $derived(
    typeof delta === "number" ? (delta > 0 ? "up" : delta < 0 ? "down" : "flat") : null,
  );
</script>

<div class="card kpi-card">
  <h2>可視化 (kpi)</h2>
  <div class="value">{formattedValue}</div>
  <div class="meta">
    <span class="label">{label}</span>
    {#if deltaPct && deltaDir}
      <span class="delta {deltaDir}">
        {deltaDir === "up" ? "▲" : deltaDir === "down" ? "▼" : "—"} {deltaPct}
      </span>
    {/if}
  </div>
  <pre class="summary">{summary}</pre>
</div>
