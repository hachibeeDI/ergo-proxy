<script lang="ts">
  import { renderChart } from "../chart";
  import type { ChartSpec } from "../llm/client";

  type Props = { chart: ChartSpec; summary: string };
  let { chart, summary }: Props = $props();

  let canvas: HTMLCanvasElement | undefined = $state();

  $effect(() => {
    if (canvas) renderChart(canvas, chart);
  });
</script>

<div class="card chart-card">
  <h2>可視化 (chart)</h2>
  <canvas id="chart" bind:this={canvas}></canvas>
  <pre id="chart-summary">{summary}</pre>
</div>
