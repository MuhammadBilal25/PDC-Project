import {
  BarElement, CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip,
} from 'chart.js'
import { Bar, Line } from 'react-chartjs-2'
import { usePalette } from '../theme'

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Tooltip, Legend, Filler)
ChartJS.defaults.font.family = "Geist, Inter, system-ui, sans-serif"

const base = (yTitle, xTitle, pal) => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 300 },
  color: pal.text,
  plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, color: pal.text } } },
  scales: {
    x: { title: { display: !!xTitle, text: xTitle, color: pal.text }, ticks: { color: pal.text }, grid: { display: false }, border: { color: pal.grid } },
    y: { beginAtZero: true, title: { display: !!yTitle, text: yTitle, color: pal.text }, ticks: { color: pal.text }, grid: { color: pal.grid }, border: { color: pal.grid } },
  },
})

/** Datasets may name a palette colour ('accent', 'c1', 'muted', ...) instead of a hex value. */
const paint = (c, pal) => (Array.isArray(c) ? c.map((x) => pal[x] || x) : pal[c] || c)

export function LineChart({ labels, datasets, yTitle, xTitle, height = 260 }) {
  const pal = usePalette()
  return (
    <div style={{ height }}>
      <Line options={base(yTitle, xTitle, pal)} data={{
        labels,
        datasets: datasets.map(({ color, ...d }) => ({ borderWidth: 2, pointRadius: 3, tension: 0.2, backgroundColor: paint(color, pal), borderColor: paint(color, pal), ...d })),
      }} />
    </div>
  )
}

export function BarChart({ labels, datasets, yTitle, xTitle, height = 260, stacked = false }) {
  const pal = usePalette()
  const o = base(yTitle, xTitle, pal)
  if (stacked) { o.scales.x.stacked = true; o.scales.y.stacked = true }
  return (
    <div style={{ height }}>
      <Bar options={o} data={{ labels, datasets: datasets.map(({ color, ...d }) => ({ borderRadius: 4, backgroundColor: paint(color, pal), ...d })) }} />
    </div>
  )
}
