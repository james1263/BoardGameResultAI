import { memo, type KeyboardEvent, type MouseEvent } from 'react'
import type { PersonalApi } from '../lib/personalApi'
import { getDisplayScore, type LibraryGame } from '../lib/libraryTypes'
import { formatNumber, formatPlayers } from '../lib/gameFormat'
import CoverImage from './CoverImage'
import { BrainIcon, PairIcon, PersonIcon } from './Icons'
import StatusButtons from './StatusButtons'
import '../styles/card-compact.css'
import '../styles/card-icons.css'
import '../styles/game-expansions.css'
import '../styles/card-row.css'
import '../styles/card-list.css'
import { useHasExpansion } from '../lib/useGameExpansions'

function stop(event: MouseEvent | KeyboardEvent) {
  event.stopPropagation()
}

// 人數只留數字（拿掉結尾的「人」），沒資料顯示 —
function shortPlayers(players: number[]): string {
  const text = formatPlayers(players).replace(/\s*人\s*$/, '')
  return text.includes('未') || text === '' ? '—' : text
}

function GameCard({
  game,
  isNew,
  coverVersion,
  personal,
  isAdmin = false,
  showInfo = true,
  showCategory = true,
  onOpen,
}: {
  game: LibraryGame
  isNew: boolean
  coverVersion: number
  personal: PersonalApi
  isAdmin?: boolean
  showInfo?: boolean
  showCategory?: boolean
  onOpen: (game: LibraryGame) => void
  // 只用來讓卡片在「想玩／已玩人數要不要同步」改變時重畫
  countsKey?: boolean
}) {
  const hasExpansion = useHasExpansion(game.bggName)
  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    // 只處理卡片本身的按鍵；愛心／勾勾按鈕自己的 Enter 不要被搶走
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onOpen(game)
    }
  }

  const timeText = game.bggTime == null ? '—' : `${game.bggTime}分`
  const difficultyText =
    game.bggDifficulty == null ? '—' : formatNumber(game.bggDifficulty)

  return (
    <article
      className={`game-card ${isNew ? 'is-new' : ''} ${showInfo ? '' : 'no-info'}`}
      role="button"
      tabIndex={0}
      aria-label={`開啟 ${game.name} 的詳細資料`}
      onClick={() => onOpen(game)}
      onKeyDown={handleKeyDown}
    >
      <div className={`game-art game-art-${game.id}`}>
        <CoverImage
          key={`${game.coverSlug}-${coverVersion}`}
          version={coverVersion}
          slug={game.coverSlug}
          alt={game.name}
          className="cover-image"
          fallback={
            <span className="game-emoji" aria-hidden="true">
              🎲
            </span>
          }
        />
        {!game.referenceOnly && (
          <span
            style={{ display: 'contents' }}
            onClick={stop}
            onKeyDown={stop}
          >
            <StatusButtons bggName={game.bggName} personal={personal} />
          </span>
        )}
        {game.referenceOnly ? (
          <span className="new-badge" style={{ background: '#7a7f75' }}>
            僅供參考
          </span>
        ) : (
          isNew && <span className="new-badge">NEW</span>
        )}
        {showCategory && (
          <span className="game-category">
            {game.category.length > 0 ? game.category.join('、') : '尚未分類'}
          </span>
        )}
      </div>

      {!showInfo && (
        <div className="game-row">
          <div className="game-row-main">
            <h3>
              {game.name}
              {game.referenceOnly && <span className="game-row-tag">僅供參考</span>}
              {!game.referenceOnly && isNew && <span className="game-row-tag new">NEW</span>}
            </h3>
            <p className="game-row-facts">
              <span><PairIcon /> {shortPlayers(game.bestPlayers)}</span>
              <span><PersonIcon /> {shortPlayers(game.recommendPlayers)}</span>
              <span>◷ {timeText}</span>
              <span><BrainIcon /> {difficultyText}</span>
            </p>
          </div>
          {!game.referenceOnly && (
            <span
              style={{ display: 'contents' }}
              onClick={stop}
              onKeyDown={stop}
            >
              <StatusButtons bggName={game.bggName} personal={personal} />
            </span>
          )}
        </div>
      )}

      {showInfo && (
        <div className="game-info">
          <h3>
            {game.name}
            {hasExpansion && <span className="ge-badge">含擴</span>}
            {game.referenceOnly && (
              <span className="game-row-tag lv-tag">僅供參考</span>
            )}
            {!game.referenceOnly && isNew && (
              <span className="game-row-tag new lv-tag">NEW</span>
            )}
          </h3>

          <div className="game-facts">
            <span>
              <span data-col="best" title="最佳人數" aria-label="最佳人數">
                <PairIcon /> {shortPlayers(game.bestPlayers)}
              </span>
              <span data-col="recommend" title="推薦人數" aria-label="推薦人數">
                <PersonIcon /> {shortPlayers(game.recommendPlayers)}
              </span>
            </span>
            <span>
              <span data-col="time" title="遊戲時間（分鐘）">◷ {timeText}</span>
              <span data-col="difficulty" title="BGG 難度" aria-label="BGG 難度">
                <BrainIcon /> {difficultyText}
              </span>
            </span>
          </div>

          {isAdmin && (
            <p className="game-admin-line">
              RE {formatNumber(game.rankingEngine)}｜綜合{' '}
              {formatNumber(getDisplayScore(game.scoreRank))}
            </p>
          )}
        </div>
      )}

      {showInfo && !game.referenceOnly && (
        <span className="lv-actions" onClick={stop} onKeyDown={stop}>
          <StatusButtons bggName={game.bggName} personal={personal} />
        </span>
      )}
    </article>
  )
}

// 打勾一款遊戲時，只重畫那一張卡片，其他卡片不動
export default memo(GameCard, (prev, next) =>
  prev.game === next.game &&
  prev.isNew === next.isNew &&
  prev.coverVersion === next.coverVersion &&
  prev.isAdmin === next.isAdmin &&
  prev.showInfo === next.showInfo &&
  prev.showCategory === next.showCategory &&
  prev.countsKey === next.countsKey &&
  prev.personal.canEdit === next.personal.canEdit &&
  prev.personal.getEntry(prev.game.bggName) === next.personal.getEntry(next.game.bggName),
)
