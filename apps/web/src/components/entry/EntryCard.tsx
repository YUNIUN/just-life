import { useEffect, useRef, useState } from 'react'
import type { EntryDto } from '@/api/client'
import iconComment from '@/assets/icon_comment.png'
import { moods } from '@/data/placeholder'
import { formatCommentDay, formatEntryTime } from '@/utils/date'
import { ImageGrid } from './ImageGrid'

const LONG_PRESS_MS = 450

type EntryCardProps = {
  entry: EntryDto
  onDelete: (id: string) => void
  onComment: (id: string) => void
  onDeleteComment: (entryId: string, commentId: string) => void
}

export function EntryCard({
  entry,
  onDelete,
  onComment,
  onDeleteComment,
}: EntryCardProps) {
  const mood = moods[entry.mood as keyof typeof moods] ?? moods.good
  const { date, time } = formatEntryTime(entry.createdAt)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [commentMenuId, setCommentMenuId] = useState<string | null>(null)
  const pressTimer = useRef<number | null>(null)
  const longPressed = useRef(false)

  const clearPress = () => {
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current)
      pressTimer.current = null
    }
  }

  const startPress = (id: string) => {
    clearPress()
    longPressed.current = false
    pressTimer.current = window.setTimeout(() => {
      pressTimer.current = null
      longPressed.current = true
      setCommentMenuId(id)
    }, LONG_PRESS_MS)
  }

  useEffect(() => clearPress, [])

  // 点到这条评论以外的任何地方（其它卡片、空白处）就收起删除按钮
  useEffect(() => {
    if (commentMenuId === null) return

    const handlePointerDown = (event: PointerEvent) => {
      const row = (event.target as Element | null)?.closest?.(
        '[data-comment-row]',
      )
      if (row?.getAttribute('data-comment-row') === commentMenuId) return
      setCommentMenuId(null)
    }

    document.addEventListener('pointerdown', handlePointerDown, true)
    return () =>
      document.removeEventListener('pointerdown', handlePointerDown, true)
  }, [commentMenuId])

  return (
    <article className="flex gap-3 px-3 py-3">
      <img
        src={mood.src}
        alt={`心情：${mood.label}`}
        className="size-10 shrink-0"
      />

      <div className="min-w-0 flex-1">
        {entry.weather && (
          <p className="text-sm font-bold text-ink/75">{entry.weather}</p>
        )}

        <div className="mt-2">
          {entry.content && (
            <p className="whitespace-pre-line text-[15px] leading-7 text-ink/90">
              {entry.content}
            </p>
          )}
          {entry.images.length > 0 && <ImageGrid images={entry.images} />}
        </div>

        <div className="mt-2 flex items-center gap-2">
          <time className="shrink-0 text-xs text-ink/55">
            {date} · {time}
          </time>

          {entry.location && (
            <span className="min-w-0 flex-1 truncate text-xs text-ink/45">
              {entry.location}
            </span>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-2">
            <div
              className={`flex items-center gap-3 overflow-hidden whitespace-nowrap transition-all duration-300 ${
                actionsOpen ? 'max-w-40 opacity-100' : 'max-w-0 opacity-0'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setActionsOpen(false)
                  onComment(entry.id)
                }}
                className="flex items-center gap-1 text-xs text-ink/60 transition-colors hover:text-ink"
              >
                <img
                  src={iconComment}
                  alt=""
                  className="size-4 [filter:brightness(0)] dark:[filter:none]"
                />
                评论
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionsOpen(false)
                  onDelete(entry.id)
                }}
                className="flex items-center gap-1 text-xs text-red-500 transition-opacity hover:opacity-70"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  className="size-4"
                >
                  <path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12" />
                </svg>
                删除
              </button>
            </div>

            <button
              type="button"
              aria-label="更多操作"
              aria-expanded={actionsOpen}
              onClick={() => setActionsOpen((open) => !open)}
              className="grid size-6 place-items-center rounded-md transition-colors hover:bg-ink/5"
            >
              <svg viewBox="0 0 24 24" fill="currentColor" className="size-5">
                <circle cx="5" cy="12" r="1.6" />
                <circle cx="12" cy="12" r="1.6" />
                <circle cx="19" cy="12" r="1.6" />
              </svg>
            </button>
          </div>
        </div>

        {entry.comments.length > 0 && (
          <div className="mt-2 space-y-1 rounded-lg bg-ink/[0.04] px-3 py-2">
            {[...entry.comments]
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
              .map((comment) => (
                <div
                  key={comment.id}
                  data-comment-row={comment.id}
                  className="flex items-start gap-2"
                >
                  <p
                    className="min-w-0 flex-1 select-none text-[13px] leading-relaxed text-ink/75"
                    onPointerDown={() => startPress(comment.id)}
                    onPointerUp={clearPress}
                    onPointerLeave={clearPress}
                    onPointerCancel={clearPress}
                    onContextMenu={(event) => event.preventDefault()}
                    onClick={() => {
                      // 长按刚触发时的这次 click 不作为「点击关闭」处理
                      if (longPressed.current) {
                        longPressed.current = false
                        return
                      }
                      if (commentMenuId !== null) setCommentMenuId(null)
                    }}
                  >
                    <span className="font-semibold text-ink/45">
                      {formatCommentDay(comment.createdAt)}：
                    </span>
                    {comment.content}
                  </p>

                  {commentMenuId === comment.id && (
                    <button
                      type="button"
                      onClick={() => {
                        setCommentMenuId(null)
                        onDeleteComment(entry.id, comment.id)
                      }}
                      className="mt-0.5 shrink-0 rounded-md px-2 py-0.5 text-xs text-red-500 transition-colors hover:bg-red-500/10"
                    >
                      删除
                    </button>
                  )}
                </div>
              ))}
          </div>
        )}
      </div>
    </article>
  )
}
