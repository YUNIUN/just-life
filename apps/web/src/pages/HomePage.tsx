import { useEffect, useState } from 'react'
import { entriesApi, type EntryDto } from '@/api/client'
import { useAuth } from '@/auth/AuthContext'
import { CoverHeader } from '@/components/cover/CoverHeader'
import { CommentComposer } from '@/components/entry/CommentComposer'
import { EntryCard } from '@/components/entry/EntryCard'
import { SettingsDrawer } from '@/components/settings/SettingsDrawer'
import { moods } from '@/data/placeholder'
import { useTheme } from '@/hooks/useTheme'

type Entry = EntryDto

const moodKeys: string[] = Object.keys(moods)

function isValidEntry(value: unknown): value is Entry {
  if (!value || typeof value !== 'object') return false
  const entry = value as Record<string, unknown>

  const hasBaseFields =
    typeof entry.id === 'string' &&
    typeof entry.content === 'string' &&
    typeof entry.createdAt === 'string' &&
    typeof entry.mood === 'string' &&
    moodKeys.includes(entry.mood) &&
    Array.isArray(entry.images) &&
    entry.images.every(
      (image: unknown) =>
        !!image &&
        typeof image === 'object' &&
        typeof (image as Record<string, unknown>).url === 'string',
    )

  const hasValidComments =
    entry.comments === undefined ||
    (Array.isArray(entry.comments) &&
      entry.comments.every(
        (comment: unknown) =>
          !!comment &&
          typeof comment === 'object' &&
          typeof (comment as Record<string, unknown>).id === 'string' &&
          typeof (comment as Record<string, unknown>).createdAt === 'string' &&
          typeof (comment as Record<string, unknown>).content === 'string',
      ))

  return hasBaseFields && hasValidComments
}

export function HomePage() {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [theme, setTheme] = useTheme()
  const { user } = useAuth()
  const [list, setList] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [commentingId, setCommentingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  useEffect(() => {
    let active = true

    entriesApi
      .list()
      .then((data) => {
        if (active) setList(data.entries)
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(
            error instanceof Error ? error.message : '日记加载失败',
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const handleDelete = async () => {
    if (!deletingId) return

    setDeleteBusy(true)
    try {
      await entriesApi.remove(deletingId)
      setList((prev) => prev.filter((item) => item.id !== deletingId))
      setDeletingId(null)
    } catch (error) {
      window.alert(error instanceof Error ? error.message : '删除失败，请重试')
    } finally {
      setDeleteBusy(false)
    }
  }

  const handleAddComment = async (content: string) => {
    if (!commentingId) return

    const entryId = commentingId
    try {
      const { comment } = await entriesApi.addComment(entryId, content)
      setList((prev) =>
        prev.map((item) =>
          item.id === entryId
            ? { ...item, comments: [...item.comments, comment] }
            : item,
        ),
      )
      setCommentingId(null)
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : '评论失败，请稍后重试',
      )
    }
  }

  const handleDeleteComment = async (entryId: string, commentId: string) => {
    try {
      await entriesApi.removeComment(entryId, commentId)
      setList((prev) =>
        prev.map((item) =>
          item.id === entryId
            ? {
                ...item,
                comments: item.comments.filter(
                  (comment) => comment.id !== commentId,
                ),
              }
            : item,
        ),
      )
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : '删除评论失败，请稍后重试',
      )
    }
  }

  const handleExport = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      entries: list,
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `just-life-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const handleImport = async (file: File) => {
    try {
      const data = JSON.parse(await file.text()) as { entries?: unknown }
      if (!Array.isArray(data.entries)) throw new Error('invalid file')

      const imported = data.entries.filter(isValidEntry)
      if (imported.length === 0) throw new Error('no valid entries')

      if (
        !window.confirm(
          `将导入 ${imported.length} 条日记，并覆盖当前列表。继续？`,
        )
      ) {
        return
      }

      setList(imported)
      setSettingsOpen(false)
    } catch {
      window.alert('导入失败：请选择由本应用导出的 JSON 文件')
    }
  }

  return (
    <div className="min-h-dvh bg-surface">
      <CoverHeader
        onOpenSettings={() => setSettingsOpen(true)}
        nickname={user?.nickname}
        avatarUrl={user?.avatarUrl}
        coverUrl={user?.coverUrl}
      />
      <main className="pb-2 pt-16">
        <div className="mx-auto flex max-w-[600px] flex-col divide-y divide-ink/10">
          {loading && (
            <p className="px-3 py-10 text-center text-sm text-ink/40">
              加载中…
            </p>
          )}

          {!loading && loadError && (
            <p className="px-3 py-10 text-center text-sm text-red-500">
              {loadError}
            </p>
          )}

          {!loading && !loadError && list.length === 0 && (
            <p className="px-3 py-10 text-center text-sm text-ink/40">
              还没有记录，点右上角相机写下第一条吧
            </p>
          )}

          {list.map((entry) => (
            <EntryCard
              key={entry.id}
              entry={entry}
              onDelete={setDeletingId}
              onComment={setCommentingId}
              onDeleteComment={handleDeleteComment}
            />
          ))}
        </div>
      </main>

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        onThemeChange={setTheme}
        onExport={handleExport}
        onImport={handleImport}
      />

      <CommentComposer
        open={commentingId !== null}
        onSubmit={handleAddComment}
        onClose={() => setCommentingId(null)}
      />

      {deletingId && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/40 px-8">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="确认删除"
            className="w-full max-w-xs rounded-xl bg-surface p-5 text-center shadow-2xl"
          >
            <p className="text-[15px] font-semibold">删除这条记录？</p>
            <p className="mt-2 text-xs leading-relaxed text-ink/50">
              删除后不可恢复，日记里的图片也会一并删除。
            </p>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDeletingId(null)}
                disabled={deleteBusy}
                className="rounded-lg border border-ink/10 py-2.5 text-sm transition-colors hover:bg-ink/5 disabled:opacity-40"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                disabled={deleteBusy}
                className="rounded-lg bg-red-500 py-2.5 text-sm text-white transition-opacity disabled:opacity-60"
              >
                {deleteBusy ? '删除中' : '删除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
