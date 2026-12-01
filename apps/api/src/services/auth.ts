import { createHash, randomBytes } from 'node:crypto'
import argon2 from 'argon2'
import { and, eq, gt, isNull } from 'drizzle-orm'
import type { FastifyInstance } from 'fastify'
import { config } from '../config.js'
import { db } from '../db/client.js'
import { refreshTokens, type User } from '../db/schema.js'

export type PublicUser = {
  id: string
  username: string
  nickname: string
}

export type TokenPair = {
  accessToken: string
  refreshToken: string
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    username: user.username,
    nickname: user.nickname,
  }
}

export function hashPassword(password: string) {
  return argon2.hash(password, { type: argon2.argon2id })
}

export function verifyPassword(hash: string, password: string) {
  return argon2.verify(hash, password)
}

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export async function createTokenPair(
  app: FastifyInstance,
  userId: string,
): Promise<TokenPair> {
  const accessToken = app.jwt.sign(
    { sub: userId },
    { expiresIn: config.ACCESS_TOKEN_TTL },
  )
  const refreshToken = randomBytes(32).toString('base64url')

  await db.insert(refreshTokens).values({
    userId,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(
      Date.now() + config.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    ),
  })

  return { accessToken, refreshToken }
}

/**
 * 刷新会话：复用同一个 refresh token 并顺延有效期，不轮换。
 *
 * 不轮换是为了兼容 Android WebView 等客户端：它不一定会把刷新响应里的
 * Set-Cookie 持久化，如果旧 token 被撤销，下次启动就会带着失效 token 请求，
 * 表现为「过一段时间就掉登录」。复用同一个值后，即使新 Cookie 丢失，
 * 客户端手里的旧 token 仍然有效。
 */
export async function refreshSession(
  app: FastifyInstance,
  token: string,
): Promise<TokenPair | null> {
  const [record] = await db
    .select()
    .from(refreshTokens)
    .where(
      and(
        eq(refreshTokens.tokenHash, hashToken(token)),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, new Date()),
      ),
    )
    .limit(1)

  if (!record) return null

  await db
    .update(refreshTokens)
    .set({
      expiresAt: new Date(
        Date.now() + config.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
      ),
    })
    .where(eq(refreshTokens.id, record.id))

  const accessToken = app.jwt.sign(
    { sub: record.userId },
    { expiresIn: config.ACCESS_TOKEN_TTL },
  )

  return { accessToken, refreshToken: token }
}

export async function revokeRefreshToken(token: string) {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(refreshTokens.tokenHash, hashToken(token)),
        isNull(refreshTokens.revokedAt),
      ),
    )
}
