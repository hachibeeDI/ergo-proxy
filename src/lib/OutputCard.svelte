<script lang="ts">
  import type { VizPlan } from "../llm/client";
  import ChartCard from "./ChartCard.svelte";
  import TableCard from "./TableCard.svelte";
  import KpiCard from "./KpiCard.svelte";

  type Props = { viz: VizPlan | null };
  let { viz }: Props = $props();
</script>

{#if viz === null}
  <div class="card empty-card">
    <h2>可視化</h2>
    <p class="muted">まだ結果がありません。話すか入力してください。</p>
  </div>
{:else if viz.kind === "chart"}
  <ChartCard chart={viz.chart} summary={viz.summary} />
{:else if viz.kind === "table"}
  <TableCard columns={viz.columns} rows={viz.rows} summary={viz.summary} />
{:else if viz.kind === "kpi"}
  <KpiCard value={viz.value} label={viz.label} delta={viz.delta} summary={viz.summary} />
{:else if viz.kind === "text"}
  <div class="card text-card">
    <h2>可視化 (text)</h2>
    <pre class="summary">{viz.summary}</pre>
  </div>
{/if}
