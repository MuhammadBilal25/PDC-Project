import {
  BarElement, CategoryScale, Chart as ChartJS, Filler, Legend, LinearScale, LineElement, PointElement, Tooltip,
} from 'chart.js'
import { Bar, Line } from 'react-chartjs-2'

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Tooltip, Legend, Filler)
ChartJS.defaults.font.family = 'Inter, system-ui, sans-serif'
ChartJS.defaults.color = '#5b6474'

const base = (yTitle, xTitle) => ({
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 300 },
  plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } } },
  scales: {
    x: { title: { display: !!xTitle, text: xTitle }, grid: { display: false } },
    y: { beginAtZero: true, title: { display: !!yTitle, text: yTitle }, grid: { color: '#eef0f4' } },
  },
})

export function LineChart({ labels, datasets, yTitle, xTitle, height = 260 }) {
  return (
    <div style={{ height }}>
      <Line options={base(yTitle, xTitle)} data={{
        labels,
        datasets: datasets.map((d) => ({ borderWidth: 2, pointRadius: 3, tension: 0.2, backgroundColor: d.color, borderColor: d.color, ...d })),
      }} />
    </div>
  )
}

export function BarChart({ labels, datasets, yTitle, xTitle, height = 260, stacked = false }) {
  const o = base(yTitle, xTitle)
  if (stacked) { o.scales.x.stacked = true; o.scales.y.stacked = true }
  return (
    <div style={{ height }}>
      <Bar options={o} data={{ labels, datasets: datasets.map((d) => ({ borderRadius: 4, backgroundColor: d.color, ...d })) }} />
    </div>
  )
}
