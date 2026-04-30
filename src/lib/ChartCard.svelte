<script lang="ts">
  import { renderChart } from "../chart";
  import type { VizPlan } from "../llm/client";

  type Props = { viz: VizPlan | null };
  let { viz }: Props = $props();

  let canvas: HTMLCanvasElement | undefined = $state();

  $effect(() => {
    if (viz && canvas) renderChart(canvas, viz);
  });
</script>

<div class="card chart-card">
  <h2>可視化</h2>
  <canvas id="chart" bind:this={canvas}></canvas>
  <pre id="chart-summary">{viz?.summary ?? ""}</pre>
</div>
