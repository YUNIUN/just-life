import { useEffect, useState } from 'react'
import { pushBackHandler } from '@/native/androidBack'

type CommentComposerProps = {
  open: boolean
  onSubmit: (content: string) => void
  onClose: () => void
}

export function CommentComposer({
  open,
  onSubmit,
  onClose,
}: CommentComposerProps) {
  const [draft, setDraft] = useState('')

  // 安卓返回：关闭评论输入（清空草稿）
  useEffect(() => {
    if (!open) return
    return pushBackHandler(() => {
      setDraft('')
      onClose()
    })
  }, [open, onClose])

  if (!open) return null

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault()
    const content = draft.trim()
    if (!content) return
    onSubmit(content)
    setDraft('')
  }

  const handleClose = () => {
    setDraft('')
    onClose()
  }

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-ink/10 bg-surface px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(0,0,0,0.08)]">
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') handleClose()
          }}
          aria-label="评论内容"
          placeholder="说点什么…"
          className="h-10 min-w-0 flex-1 rounded-full border border-ink/10 bg-ink/[0.03] px-4 text-base outline-none transition-colors placeholder:text-ink/30 focus:border-ink/30"
        />
        <button
          type="button"
          onClick={handleClose}
          className="shrink-0 text-sm text-ink/50 transition-opacity hover:opacity-70"
        >
          取消
        </button>
        <button
          type="submit"
          disabled={!draft.trim()}
          className="shrink-0 rounded-full bg-cream px-4 py-2 text-sm font-medium text-[#1f2328] transition-opacity hover:brightness-105 disabled:opacity-40"
        >
          发送
        </button>
      </form>
    </div>
  )
}
