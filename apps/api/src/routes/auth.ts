import { eq } from 'drizzle-orm'
import type { FastifyPluginAsync, FastifyReply } from 'fastify'
import { z } from 'zod'
import { config } from '../config.js'
import { db } from '../db/client.js'
import { users } from '../db/schema.js'
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  cookieOptions,
} from '../lib/cookies.js'
import {
  createTokenPair,
  hashPassword,
  refreshSession,
  revokeRefreshToken,
  verifyPassword,
  type TokenPair,
} from '../services/auth.js'
import { toProfile } from '../services/profile.js'

const usernameSchema = z
  .string()
  .regex(/^[a-zA-Z0-9_]{3,20}$/, '用户名需为 3–20 位字母、数字或下划线')

const passwordSchema = z
  .string()
  .min(8, '密码至少 8 位')
  .max(128, '密码不能超过 128 位')

const credentialsSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
})

function sendError(
  reply: FastifyReply,
  status: number,
  code: string,
  message: string,
) {
  return reply.code(status).send({ error: { code, message } })
}

function isUniqueViolation(error: unknown) {
  let current: unknown = error

  for (let depth = 0; depth < 3 && current; depth += 1) {
    if (
      typeof current === 'object' &&
      current !== null &&
      'code' in current &&
      (current as { code?: unknown }).code === '23505'
    ) {
      return true
    }
    current =
      typeof current === 'object' && current !== null && 'cause' in current
        ? (current as { cause?: unknown }).cause
        : undefined
  }

  return false
}

function setAuthCookies(reply: FastifyReply, tokens: TokenPair) {
  reply.setCookie(ACCESS_COOKIE, tokens.accessToken, {
    ...cookieOptions,
    maxAge: config.ACCESS_TOKEN_TTL,
  })
  reply.setCookie(REFRESH_COOKIE, tokens.refreshToken, {
    ...cookieOptions,
    maxAge: config.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
  })
}

export const authRoutes: FastifyPluginAsync = async (app) => {
  app.post(
    '/register',
    {
      config: { rateLimit: { max: 5, timeWindow: '1 hour' } },
    },
    async (request, reply) => {
      const parsed = credentialsSchema.safeParse(request.body)
      if (!parsed.success) {
        return sendError(
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? '参数不合法',
        )
      }

      const { username, password } = parsed.data
      const passwordHash = await hashPassword(password)

      try {
        const [user] = await db
          .insert(users)
          .values({ username, passwordHash })
          .returning()

        if (!user) {
          return sendError(reply, 500, 'INTERNAL_ERROR', '创建用户失败')
        }

        const tokens = await createTokenPair(app, user.id)
        setAuthCookies(reply, tokens)

        return reply.code(201).send({
          data: { user: await toProfile(user) },
        })
      } catch (error) {
        if (isUniqueViolation(error)) {
          return sendError(reply, 409, 'USERNAME_TAKEN', '用户名已被使用')
        }
        throw error
      }
    },
  )

  app.post(
    '/login',
    {
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const parsed = credentialsSchema.safeParse(request.body)
      if (!parsed.success) {
        return sendError(
          reply,
          400,
          'VALIDATION_ERROR',
          parsed.error.issues[0]?.message ?? '参数不合法',
        )
      }

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.username, parsed.data.username))
        .limit(1)

      if (
        !user ||
        !(await verifyPassword(user.passwordHash, parsed.data.password))
      ) {
        return sendError(reply, 401, 'INVALID_CREDENTIALS', '用户名或密码错误')
      }

      const tokens = await createTokenPair(app, user.id)
      setAuthCookies(reply, tokens)

      return { data: { user: await toProfile(user) } }
    },
  )

  app.post(
    '/refresh',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const token = request.cookies[REFRESH_COOKIE]
      if (!token) {
        return sendError(reply, 401, 'INVALID_REFRESH_TOKEN', '缺少刷新令牌')
      }

      const tokens = await refreshSession(app, token)
      if (!tokens) {
        return sendError(
          reply,
          401,
          'INVALID_REFRESH_TOKEN',
          '刷新令牌无效或已过期',
        )
      }

      setAuthCookies(reply, tokens)
      return reply.code(204).send()
    },
  )

  app.post(
    '/logout',
    {
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const token = request.cookies[REFRESH_COOKIE]
      if (token) {
        await revokeRefreshToken(token)
      }

      reply.clearCookie(ACCESS_COOKIE, { path: '/' })
      reply.clearCookie(REFRESH_COOKIE, { path: '/' })
      return reply.code(204).send()
    },
  )
}
