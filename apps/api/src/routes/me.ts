import { eq } from 'drizzle-orm'
import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'
import { db } from '../db/client.js'
import { users } from '../db/schema.js'
import { toProfile } from '../services/profile.js'

const updateProfileSchema = z.object({
  nickname: z
    .string()
    .trim()
    .min(1, '昵称不能为空')
    .max(30, '昵称不能超过 30 个字符'),
})

export const meRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', { preHandler: [app.authenticate] }, async (request, reply) => {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, request.user.sub))
      .limit(1)

    if (!user) {
      return reply.code(401).send({
        error: { code: 'UNAUTHORIZED', message: '登录已失效' },
      })
    }

    return { data: { user: await toProfile(user) } }
  })

  app.patch('/', { preHandler: [app.authenticate] }, async (request, reply) => {
    const parsed = updateProfileSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message ?? '参数不合法',
        },
      })
    }

    const [user] = await db
      .update(users)
      .set({ nickname: parsed.data.nickname, updatedAt: new Date() })
      .where(eq(users.id, request.user.sub))
      .returning()

    if (!user) {
      return reply.code(401).send({
        error: { code: 'UNAUTHORIZED', message: '登录已失效' },
      })
    }

    return { data: { user: await toProfile(user) } }
  })
}
