import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { supabase } from '../lib/supabase'
import { askConfirm, askInput } from '../lib/askConfirm'
import SectionHelp from './SectionHelp'
import SearchToggle from './SearchToggle'
import { FilterIcon } from './ToolIcons'
import '../styles/sort-sheet.css'

type Member = {
    user_id: string
    nickname: string
    contact_name: string | null
    is_vip: boolean
    vip_source: string | null
    vip_joined_at: string | null
    created_at: string
}

const SOURCE_LABEL: Record<string, string> = {
    password: '輸入密碼',
    checkin: '聚會報到',
    admin: '管理者授予',
}

type MemberFilter = 'all' | 'vip' | 'normal'
const FILTER_ORDER: MemberFilter[] = ['all', 'vip', 'normal']
const FILTER_LABEL: Record<MemberFilter, string> = {
    all: '全部',
    vip: 'VIP',
    normal: '一般',
}

// toolSlot：管理中心標題列上的位置。有傳（就算還是 null）＝搜尋與篩選圖示放進標題列；沒傳＝照舊放在清單上方
export default function MemberAdmin({ toolSlot }: { toolSlot?: HTMLElement | null } = {}) {
    const [members, setMembers] = useState<Member[]>([])
    const [search, setSearch] = useState('')
    const [filter, setFilter] = useState<MemberFilter>('all')
    const [filterOpen, setFilterOpen] = useState(false)
    const [loading, setLoading] = useState(false)
    const [message, setMessage] = useState('')
    const [busyId, setBusyId] = useState<string | null>(null)
    const [newCode, setNewCode] = useState('')
    const [codeMessage, setCodeMessage] = useState('')
    const [lockCount, setLockCount] = useState(0)

    const load = useCallback(async () => {
        setLoading(true)
        const [m, l] = await Promise.all([
            supabase.rpc('admin_list_members'),
            supabase.rpc('admin_vip_lock_info'),
        ])
        setLoading(false)
        if (m.error) {
            setMessage('讀取失敗：' + m.error.message)
            return
        }
        setMessage('')
        setMembers((m.data ?? []) as Member[])
        setLockCount(l.error ? 0 : Number(l.data ?? 0))
    }, [])

    useEffect(() => {
        void load()
    }, [load])

    const vipCount = members.filter((m) => m.is_vip).length

    const shown = useMemo(() => {
        const keyword = search.trim().toLocaleLowerCase()
        return members.filter((m) => {
            if (filter === 'vip' && !m.is_vip) return false
            if (filter === 'normal' && m.is_vip) return false
            if (!keyword) return true
            return (
                m.nickname.toLocaleLowerCase().includes(keyword) ||
                (m.contact_name ?? '').toLocaleLowerCase().includes(keyword)
            )
        })
    }, [members, search, filter])

    async function toggleVip(member: Member) {
        const next = !member.is_vip
        if (!next && !(await askConfirm(`確定要移除「${member.nickname}」的 VIP 資格嗎？`))) {
            return
        }
        setBusyId(member.user_id)
        const { error } = await supabase.rpc('admin_set_vip', {
            p_user: member.user_id,
            p_on: next,
        })
        setBusyId(null)
        if (error) {
            setMessage('更新失敗：' + error.message)
            return
        }
        await load()
    }

    async function deleteMember(member: Member) {
        const typed = await askInput(
            `這會永久刪除「${member.nickname}」的帳號、評分、遊玩紀錄與集點兌換紀錄，無法復原。\n\n請輸入暱稱 ${member.nickname} 確認：`,
            { placeholder: member.nickname, confirmText: '刪除帳號', danger: true },
        )
        if (typed === null) return
        if (typed.trim() !== member.nickname) {
            setMessage('暱稱輸入不符，已取消刪除。')
            return
        }
        setBusyId(member.user_id)
        const { error } = await supabase.rpc('admin_delete_member', {
            p_user: member.user_id,
        })
        setBusyId(null)
        if (error) {
            setMessage('刪除失敗：' + error.message)
            return
        }
        setMessage('')
        await load()
    }

    async function saveCode(event: FormEvent) {
        event.preventDefault()
        const code = newCode.trim()
        if (code.length < 4) {
            setCodeMessage('密碼至少 4 個字。')
            return
        }
        if (
            !(await askConfirm(
                '換密碼後，舊密碼立刻失效（已經是 VIP 的人不受影響）。確定嗎？',
            ))
        ) {
            return
        }
        const { error } = await supabase.rpc('admin_set_vip_code', { p_code: code })
        if (error) {
            setCodeMessage('更改失敗：' + error.message)
            return
        }
        setNewCode('')
        setCodeMessage('密碼已更新。')
    }

    async function clearLock() {
        if (!(await askConfirm('要清除所有人的輸入錯誤紀錄、解除鎖定嗎？'))) return
        const { error } = await supabase.rpc('admin_clear_vip_lock')
        if (error) {
            setMessage('解除失敗：' + error.message)
            return
        }
        await load()
    }

    // 由右到左：搜尋（最右）、篩選
    const tools = (
        <>
            <button
                type="button"
                className={`ui-iconbtn${filter !== 'all' ? ' is-on has-dot' : ''}`}
                aria-label="篩選"
                aria-haspopup="dialog"
                aria-expanded={filterOpen}
                onClick={() => setFilterOpen(true)}
            >
                <FilterIcon />
            </button>
            <SearchToggle
                value={search}
                onChange={setSearch}
                placeholder="搜尋暱稱或 LINE／FB 名字"
            />
        </>
    )

    return (
        <div className="ma-body">
            <p className="ma-summary">
                已設定暱稱的玩家 {members.length} 位，其中 VIP {vipCount} 位。
            </p>

            {toolSlot === undefined ? (
                <div className="ui-toolrow ui-stog-host">{tools}</div>
            ) : toolSlot ? (
                createPortal(tools, toolSlot)
            ) : null}


            {filterOpen &&
                createPortal(
                    <div className="ui-sheet-backdrop" onClick={() => setFilterOpen(false)}>
                        <div
                            className="ui-sheet"
                            role="dialog"
                            aria-modal="true"
                            aria-label="篩選"
                            onClick={(event) => event.stopPropagation()}
                        >
                            <div className="ui-sheet-head">
                                <h3>篩選</h3>
                                <button
                                    type="button"
                                    className="ui-sheet-x"
                                    aria-label="關閉"
                                    onClick={() => setFilterOpen(false)}
                                >
                                    ×
                                </button>
                            </div>
                            <p className="ui-sheet-label">身分</p>
                            <div className="ui-sheet-opts">
                                {FILTER_ORDER.map((key) => (
                                    <button
                                        key={key}
                                        type="button"
                                        className={`ui-sheet-opt ${filter === key ? 'on' : ''}`}
                                        aria-pressed={filter === key}
                                        onClick={() => {
                                            setFilter(key)
                                            setFilterOpen(false)
                                        }}
                                    >
                                        {FILTER_LABEL[key]}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>,
                    document.body,
                )}

            {message && <p className="pd-error">{message}</p>}
            {loading && <p className="ma-note">載入中…</p>}

            <ul className="ma-list">
                {shown.map((m) => (
                    <li key={m.user_id} className="ma-row">
                        <div className="ma-who">
                            <strong>{m.nickname}</strong>
                            <span>{m.contact_name || '（未填聯絡方式）'}</span>
                        </div>
                        <div className="ma-status">
                            {m.is_vip ? (
                                <span className="vip-tag">
                                    VIP · {SOURCE_LABEL[m.vip_source ?? ''] ?? '—'}
                                </span>
                            ) : (
                                <span className="ma-normal">一般會員</span>
                            )}
                        </div>
                        <button
                            type="button"
                            className="ma-btn"
                            disabled={busyId === m.user_id}
                            onClick={() => void toggleVip(m)}
                        >
                            {m.is_vip ? '移除 VIP' : '設為 VIP'}
                        </button>
                        <button
                            type="button"
                            className="ma-btn"
                            disabled={busyId === m.user_id}
                            onClick={() => void deleteMember(m)}
                        >
                            刪除帳號
                        </button>
                    </li>
                ))}
                {!loading && shown.length === 0 && (
                    <li className="ma-note">沒有符合的成員。</li>
                )}
            </ul>

            <div className="ma-code">
                <SectionHelp
                    tag="h3"
                    noteClass="ma-note"
                    title="VIP 通關密碼"
                    help="輸入錯誤滿 10 次會全站鎖定 15 分鐘。換密碼後舊密碼立刻失效，已經是 VIP 的人不受影響。"
                />
                <p className={`ma-note ${lockCount >= 10 ? 'ma-warn' : ''}`}>
                    最近 15 分鐘全站輸入錯誤 {lockCount} 次{lockCount >= 10 ? '（已全站鎖定）' : ''}。
                </p>
                {lockCount > 0 && (
                    <button type="button" className="ma-btn" onClick={() => void clearLock()}>
                        解除鎖定
                    </button>
                )}
                <form onSubmit={saveCode}>
                    <div className="ma-code-row">
                        <input
                            type="text"
                            value={newCode}
                            onChange={(event) => setNewCode(event.target.value)}
                            placeholder="新密碼（至少 4 個字）"
                            autoComplete="off"
                            maxLength={40}
                        />
                        <button type="submit" className="ma-btn">
                            更換密碼
                        </button>
                    </div>
                    {codeMessage && <p className="ma-note">{codeMessage}</p>}
                </form>
            </div>
        </div>
    )
}