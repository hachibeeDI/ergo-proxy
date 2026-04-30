import {
  Chart,
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  PieController,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  type ChartConfiguration,
} from "chart.js";
import type { VizPlan } from "./llm/client";

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  PieController,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
);

const PALETTE = ["#7ad7ff", "#b388ff", "#ffb86c", "#9be19b", "#ff7a7a", "#ffd166"];

let current: Chart | null = null;

export function renderChart(canvas: HTMLCanvasElement, viz: VizPlan): void {
  current?.destroy();
  const datasets = viz.chart.datasets.map((ds, i) => ({
    label: ds.label,
    data: ds.data,
    backgroundColor:
      viz.chart.type === "pie" || viz.chart.type === "doughnut"
        ? viz.chart.labels.map((_, idx) => PALETTE[idx % PALETTE.length])
        : PALETTE[i % PALETTE.length],
    borderColor: PALETTE[i % PALETTE.length],
    borderWidth: 2,
    fill: viz.chart.type === "line" ? false : undefined,
    tension: viz.chart.type === "line" ? 0.3 : undefined,
  }));

  const config: ChartConfiguration = {
    type: viz.chart.type,
    data: { labels: viz.chart.labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: "#e6e9ef" } },
      },
      scales:
        viz.chart.type === "pie" || viz.chart.type === "doughnut"
          ? {}
          : {
              x: { ticks: { color: "#8a93a4" }, grid: { color: "#2a2f3a" } },
              y: { ticks: { color: "#8a93a4" }, grid: { color: "#2a2f3a" } },
            },
    },
  };

  current = new Chart(canvas, config);
}
