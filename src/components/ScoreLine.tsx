import '../styles/score-race.css'

// 分數折線圖：橫軸是第幾個計分項目，縱軸是到這一項為止的累計分數；每位玩家一條線，自己較粗。
// 玩家填完一項，線就多一個點（沒填的項目不畫點，線直接連到下一個填過的點）。
export type LineSeries = {
  id: number | string
  name: string
  color: string
  pts: { i: number; v: number }[] // i = 0 是起點（0 分），其餘 i = 第幾個項目
}

// mini：賽馬區左下角用的緊湊版——沒有標題與圖例（顏色對照排行列的圓點），只留軸線、刻度、折線與最後一點
export default function ScoreLine({
  series,
  k,
  selP,
  mini = false,
}: {
  series: LineSeries[]
  k: number
  selP: number | string | null
  mini?: boolean
}) {
  if (k === 0 || series.length === 0) return null
  const all = series.flatMap((s) => s.pts.map((p) => p.v))
  const lo = Math.min(0, ...all)
  const hi = Math.max(1, ...all)
  const W = mini ? 170 : 320
  const H = mini ? 120 : 170
  const L = mini ? 24 : 32
  const Rg = mini ? 8 : 12
  const T = mini ? 8 : 12
  const B = mini ? 16 : 20
  // 緊湊版項目很多時，橫軸只標部分數字，才不會擠在一起
  const tickEvery = mini ? Math.max(1, Math.ceil(k / 6)) : 1
  const x = (i: number) => L + (i * (W - L - Rg)) / k
  const y = (v: number) => T + ((hi - v) * (H - T - B)) / (hi - lo || 1)
  return (
    <section className={mini ? 'sl-root sl-mini' : 'sl-root'} aria-label="分數折線圖">
      {!mini && <h4 className="sr-title">分數折線圖</h4>}
      <svg className="sl-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="各計分項目累計分數走勢">
        <line x1={L} y1={T} x2={L} y2={y(lo)} className="sl-axis" />
        <line x1={L} y1={y(0)} x2={W - Rg} y2={y(0)} className="sl-axis" />
        <>
          <text x={L - 4} y={y(hi) + 3} textAnchor="end" className="sl-tick">
            {hi}
          </text>
          {lo < 0 && (
            <text x={L - 4} y={y(lo) + 3} textAnchor="end" className="sl-tick">
              {lo}
            </text>
          )}
          <text x={L - 4} y={y(0) + 3} textAnchor="end" className="sl-tick">
            0
          </text>
          {Array.from({ length: k }, (_, i) => i + 1)
            .filter((n) => n % tickEvery === 0 || n === k)
            .map((n) => (
              <text key={n} x={x(n)} y={H - 4} textAnchor="middle" className="sl-tick">
                {n}
              </text>
            ))}
        </>
        {series.map((s) => {
          const me = s.id === selP
          const last = s.pts[s.pts.length - 1]
          return (
            <g key={s.id}>
              {s.pts.length > 1 && (
                <polyline
                  points={s.pts.map((p) => `${x(p.i)},${y(p.v)}`).join(' ')}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={mini ? (me ? 2.4 : 1.4) : me ? 3.2 : 1.8}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}
              {!mini && s.pts.map((p) => <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={me ? 3.2 : 2.4} fill={s.color} />)}
              {last && <circle cx={x(last.i)} cy={y(last.v)} r={mini ? (me ? 3.2 : 2.5) : me ? 5 : 4} fill={s.color} />}
            </g>
          )
        })}
      </svg>
      {!mini && (
      <ul className="sl-legend">
        {series.map((s) => (
          <li key={s.id}>
            <span className="sl-dot" style={{ background: s.color }} />
            {s.name}
          </li>
        ))}
      </ul>
      )}
    </section>
  )
}
