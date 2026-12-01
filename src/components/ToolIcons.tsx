// 全站共用的「排序」與「篩選」圖示（和首頁一致：排序＝上下箭頭、篩選＝由寬到窄三條線）。
// 各畫面不要自己畫，一律用這裡的，才不會又不一致。
type IconProps = { className?: string; size?: number }

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
}

export function SortIcon({ className, size = 20 }: IconProps) {
  return (
    <svg {...base} className={className} width={size} height={size}>
      <path d="M8 5v14M8 19l-3-3M8 19l3-3" />
      <path d="M16 19V5M16 5l-3 3M16 5l3 3" />
    </svg>
  )
}

export function FilterIcon({ className, size = 20 }: IconProps) {
  return (
    <svg {...base} className={className} width={size} height={size}>
      <path d="M4 7h16M7 12h10M10 17h4" />
    </svg>
  )
}
