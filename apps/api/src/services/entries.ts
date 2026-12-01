import type { comments, entries, entryImages } from '../db/schema.js'
import { getObjectUrl } from '../storage.js'

type EntryRow = typeof entries.$inferSelect
type ImageRow = typeof entryImages.$inferSelect
type CommentRow = typeof comments.$inferSelect

export type EntryImageView = {
  kind: 'image' | 'video'
  url: string
  thumbUrl: string | null
  width: number | null
  height: number | null
  durationMs: number | null
}

export type CommentView = {
  id: string
  content: string
  createdAt: string
}

export type EntryView = {
  id: string
  content: string
  entryDate: string
  mood: string
  weather: string | null
  location: string | null
  createdAt: string
  images: EntryImageView[]
  comments: CommentView[]
}

export function toCommentView(comment: CommentRow): CommentView {
  return {
    id: comment.id,
    content: comment.content,
    createdAt: comment.createdAt.toISOString(),
  }
}

export async function toEntryView(
  entry: EntryRow,
  images: ImageRow[],
  entryComments: CommentRow[] = [],
): Promise<EntryView> {
  return {
    id: entry.id,
    content: entry.content,
    entryDate: entry.entryDate,
    mood: entry.mood,
    weather: entry.weather,
    location: entry.location,
    createdAt: entry.createdAt.toISOString(),
    images: await Promise.all(
      images.map(async (image) => ({
        kind: image.kind === 'video' ? ('video' as const) : ('image' as const),
        url: await getObjectUrl(image.storageKey),
        thumbUrl: image.thumbKey ? await getObjectUrl(image.thumbKey) : null,
        width: image.width,
        height: image.height,
        durationMs: image.durationMs,
      })),
    ),
    comments: entryComments.map(toCommentView),
  }
}

// 上传接口固定生成 {uuid}.webp 与 {uuid}-thumb.webp，这里按约定推导
export function thumbKeyFor(storageKey: string): string | null {
  return storageKey.endsWith('.webp')
    ? storageKey.replace(/\.webp$/, '-thumb.webp')
    : null
}
