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
import type { ChartSpec } from "./llm/client";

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

export function renderChart(canvas: HTMLCanvasElement, spec: ChartSpec): void {
  current?.destroy();
  // Chart.js mutates the arrays it receives via Object.defineProperty with
  // `enumerable: false`, which Svelte 5's $state proxies refuse. Hand it
  // plain copies so it can wire its own array hooks freely.
  const labels = [...spec.labels];
  const datasets = spec.datasets.map((ds, i) => ({
    label: ds.label,
    data: [...ds.data],
    backgroundColor:
      spec.type === "pie" || spec.type === "doughnut"
        ? labels.map((_, idx) => PALETTE[idx % PALETTE.length])
        : PALETTE[i % PALETTE.length],
    borderColor: PALETTE[i % PALETTE.length],
    borderWidth: 2,
    fill: spec.type === "line" ? false : undefined,
    tension: spec.type === "line" ? 0.3 : undefined,
  }));

  const config: ChartConfiguration = {
    type: spec.type,
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: "#e6e9ef" } },
      },
      scales:
        spec.type === "pie" || spec.type === "doughnut"
          ? {}
          : {
              x: { ticks: { color: "#8a93a4" }, grid: { color: "#2a2f3a" } },
              y: { ticks: { color: "#8a93a4" }, grid: { color: "#2a2f3a" } },
            },
    },
  };

  current = new Chart(canvas, config);
}
