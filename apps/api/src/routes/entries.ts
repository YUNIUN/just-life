import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { db } from '../db/client.js'
import { comments, entries, entryImages } from '../db/schema.js'
import { thumbKeyFor, toCommentView, toEntryView } from '../services/entries.js'
import { bucket, storage } from '../storage.js'

const MOODS = ['great', 'good', 'unclear', 'bad', 'terrible'] as const

const listQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})

const createEntrySchema = z.object({
  content: z.string().trim().max(2000, '正文不能超过 2000 字').default(''),
  mood: z.enum(MOODS, { error: '心情不合法' }).default('good'),
  weather: z.string().trim().max(32).nullish(),
  location: z.string().trim().max(100).nullish(),
  entryDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式应为 YYYY-MM-DD')
    .optional(),
  images: z
    .array(
      z.object({
        key: z.string().min(1),
        kind: z.enum(['image', 'video']).default('image'),
        posterKey: z.string().min(1).optional(),
        width: z.number().int().positive().optional(),
        height: z.number().int().positive().optional(),
        durationMs: z.number().int().positive().optional(),
      }),
    )
    .max(9, '图片和视频合计最多 9 个')
    .default([]),
})

type CreateEntryInput = z.infer<typeof createEntrySchema>

export const entriesRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', { preHandler: [app.authenticate] }, async (request, reply) => {
    const parsed = listQuerySchema.safeParse(request.query)
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '参数不合法' },
      })
    }

    const { cursor, limit } = parsed.data
    const conditions = [
      eq(entries.userId, request.user.sub),
      isNull(entries.deletedAt),
    ]

    if (cursor) {
      const [createdAt, id] = cursor.split('|')
      if (!createdAt || !id) {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: '游标不合法' },
        })
      }
      conditions.push(
        sql`(${entries.createdAt}, ${entries.id}) < (${createdAt}::timestamptz, ${id}::uuid)`,
      )
    }

    const rows = await db
      .select()
      .from(entries)
      .where(and(...conditions))
      .orderBy(desc(entries.createdAt), desc(entries.id))
      .limit(limit + 1)

    const page = rows.slice(0, limit)
    const entryIds = page.map((entry) => entry.id)

    const imageRows = entryIds.length
      ? await db
          .select()
          .from(entryImages)
          .where(inArray(entryImages.entryId, entryIds))
          .orderBy(entryImages.sortOrder)
      : []

    const commentRows = entryIds.length
      ? await db
          .select()
          .from(comments)
          .where(
            and(inArray(comments.entryId, entryIds), isNull(comments.deletedAt)),
          )
          .orderBy(comments.createdAt)
      : []

    const imagesByEntry = new Map<string, typeof imageRows>()
    for (const image of imageRows) {
      const list = imagesByEntry.get(image.entryId) ?? []
      list.push(image)
      imagesByEntry.set(image.entryId, list)
    }

    const commentsByEntry = new Map<string, typeof commentRows>()
    for (const comment of commentRows) {
      const list = commentsByEntry.get(comment.entryId) ?? []
      list.push(comment)
      commentsByEntry.set(comment.entryId, list)
    }

    const items = await Promise.all(
      page.map((entry) =>
        toEntryView(
          entry,
          imagesByEntry.get(entry.id) ?? [],
          commentsByEntry.get(entry.id) ?? [],
        ),
      ),
    )
    const last = rows.length > limit ? rows[limit - 1] : null

    return {
      data: {
        entries: items,
        nextCursor: last ? `${last.createdAt.toISOString()}|${last.id}` : null,
      },
    }
  })

  app.post('/', { preHandler: [app.authenticate] }, async (request, reply) => {
    const parsed = createEntrySchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? '参数不合法',
        },
      })
    }

    const input: CreateEntryInput = parsed.data
    if (!input.content && input.images.length === 0) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '正文和图片至少填一项' },
      })
    }

    if (input.images.filter((item) => item.kind === 'video').length > 1) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '每条日记只能添加 1 段视频' },
      })
    }

    const prefix = `u/${request.user.sub}/`
    for (const image of input.images) {
      if (!image.key.startsWith(prefix)) {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: '文件不属于当前用户' },
        })
      }
      if (
        image.kind === 'video' &&
        (!image.posterKey || !image.posterKey.startsWith(prefix))
      ) {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: '视频封面不合法' },
        })
      }
      try {
        await storage.statObject(bucket, image.key)
        if (image.kind === 'video' && image.posterKey) {
          await storage.statObject(bucket, image.posterKey)
        }
      } catch {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: '文件不存在或已过期' },
        })
      }
    }

    const entry = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(entries)
        .values({
          userId: request.user.sub,
          content: input.content,
          mood: input.mood,
          weather: input.weather || null,
          location: input.location || null,
          ...(input.entryDate ? { entryDate: input.entryDate } : {}),
        })
        .returning()

      if (!created) throw new Error('entry insert failed')

      if (input.images.length > 0) {
        await tx.insert(entryImages).values(
          input.images.map((image, index) => ({
            entryId: created.id,
            storageKey: image.key,
            kind: image.kind,
            thumbKey:
              image.kind === 'video'
                ? (image.posterKey ?? null)
                : thumbKeyFor(image.key),
            durationMs:
              image.kind === 'video' ? (image.durationMs ?? null) : null,
            width: image.width ?? null,
            height: image.height ?? null,
            sortOrder: index,
          })),
        )
      }

      return created
    })

    const images = await db
      .select()
      .from(entryImages)
      .where(eq(entryImages.entryId, entry.id))
      .orderBy(entryImages.sortOrder)

    return { data: { entry: await toEntryView(entry, images) } }
  })

  app.delete(
    '/:id',
    { preHandler: [app.authenticate] },
    async (request, reply) => {
      const parsed = z
        .object({ id: z.string().uuid() })
        .safeParse(request.params)
      if (!parsed.success) {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: '日记不存在' },
        })
      }

      const images = await db
        .select({
          storageKey: entryImages.storageKey,
          thumbKey: entryImages.thumbKey,
        })
        .from(entryImages)
        .where(eq(entryImages.entryId, parsed.data.id))

      const [deleted] = await db
        .update(entries)
        .set({ deletedAt: new Date() })
        .where(
          and(
            eq(entries.id, parsed.data.id),
            eq(entries.userId, request.user.sub),
            isNull(entries.deletedAt),
          ),
        )
        .returning({ id: entries.id })

      if (!deleted) {
        return reply.code(404).send({
          error: { code: 'NOT_FOUND', message: '日记不存在' },
        })
      }

      // 软删除后图片不再可达，直接从存储里清掉；失败只记日志，不影响删除结果
      const keys = images.flatMap((image) =>
        [image.storageKey, image.thumbKey].filter(
          (key): key is string => Boolean(key),
        ),
      )
      if (keys.length > 0) {
        try {
          await storage.removeObjects(bucket, keys)
        } catch (error) {
          request.log.warn({ err: error }, 'remove entry images failed')
        }
      }

      return reply.code(204).send()
    },
  )

  app.post(
    '/:id/comments',
    { preHandler: [app.authenticate] },
    async (request, reply) => {
      const params = z
        .object({ id: z.string().uuid() })
        .safeParse(request.params)
      const body = z
        .object({
          content: z
            .string()
            .trim()
            .min(1, '评论不能为空')
            .max(500, '评论不能超过 500 字'),
        })
        .safeParse(request.body)

      if (!params.success || !body.success) {
        const message =
          (body.success ? null : body.error.issues[0]?.message) ?? '参数不合法'
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message },
        })
      }

      const [entry] = await db
        .select({ id: entries.id })
        .from(entries)
        .where(
          and(
            eq(entries.id, params.data.id),
            eq(entries.userId, request.user.sub),
            isNull(entries.deletedAt),
          ),
        )
        .limit(1)

      if (!entry) {
        return reply.code(404).send({
          error: { code: 'NOT_FOUND', message: '日记不存在' },
        })
      }

      const [comment] = await db
        .insert(comments)
        .values({
          entryId: entry.id,
          userId: request.user.sub,
          content: body.data.content,
        })
        .returning()

      return { data: { comment: toCommentView(comment!) } }
    },
  )

  app.delete(
    '/:entryId/comments/:commentId',
    { preHandler: [app.authenticate] },
    async (request, reply) => {
      const parsed = z
        .object({ entryId: z.string().uuid(), commentId: z.string().uuid() })
        .safeParse(request.params)
      if (!parsed.success) {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: '评论不存在' },
        })
      }

      const [deleted] = await db
        .update(comments)
        .set({ deletedAt: new Date() })
        .where(
          and(
            eq(comments.id, parsed.data.commentId),
            eq(comments.entryId, parsed.data.entryId),
            eq(comments.userId, request.user.sub),
            isNull(comments.deletedAt),
          ),
        )
        .returning({ id: comments.id })

      if (!deleted) {
        return reply.code(404).send({
          error: { code: 'NOT_FOUND', message: '评论不存在' },
        })
      }

      return reply.code(204).send()
    },
  )
}
