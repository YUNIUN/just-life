import cookie from '@fastify/cookie'
import cors from '@fastify/cors'
import jwt from '@fastify/jwt'
import multipart from '@fastify/multipart'
import rateLimit from '@fastify/rate-limit'
import Fastify, {
  type FastifyError,
  type FastifyReply,
  type FastifyRequest,
} from 'fastify'
import { config } from './config.js'
import { ACCESS_COOKIE } from './lib/cookies.js'
import { authRoutes } from './routes/auth.js'
import { entriesRoutes } from './routes/entries.js'
import { geoRoutes } from './routes/geo.js'
import { healthRoutes } from './routes/health.js'
import { meRoutes } from './routes/me.js'
import { uploadsRoutes } from './routes/uploads.js'
import { weatherRoutes } from './routes/weather.js'

export async function buildApp() {
  const app = Fastify({
    logger: true,
    trustProxy: config.TRUST_PROXY,
  })

  await app.register(cors, {
    origin: config.CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  })
  await app.register(cookie)
  await app.register(multipart, {
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  })
  await app.register(jwt, {
    secret: config.JWT_SECRET,
    cookie: { cookieName: ACCESS_COOKIE, signed: false },
  })
  await app.register(rateLimit, {
    global: false,
    errorResponseBuilder: (_request, context) => {
      const error = new Error('请求过于频繁，请稍后再试') as Error & {
        statusCode?: number
      }
      error.statusCode = context.statusCode
      return error
    },
  })

  app.decorate(
    'authenticate',
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        await request.jwtVerify()
      } catch {
        reply.code(401).send({
          error: { code: 'UNAUTHORIZED', message: '请先登录' },
        })
      }
    },
  )

  app.setNotFoundHandler((_request, reply) =>
    reply.code(404).send({
      error: { code: 'NOT_FOUND', message: '接口不存在' },
    }),
  )

  app.setErrorHandler((error: FastifyError, request, reply) => {
    request.log.error(error)
    const status = error.statusCode ?? 500
    const code =
      status === 413
        ? 'FILE_TOO_LARGE'
        : status === 429
          ? 'RATE_LIMITED'
          : status >= 500
            ? 'INTERNAL_ERROR'
            : 'REQUEST_ERROR'

    reply.code(status).send({
      error: { code, message: error.message },
    })
  })

  await app.register(healthRoutes, { prefix: '/api/health' })
  await app.register(authRoutes, { prefix: '/api/auth' })
  await app.register(meRoutes, { prefix: '/api/me' })
  await app.register(entriesRoutes, { prefix: '/api/entries' })
  await app.register(uploadsRoutes, { prefix: '/api/uploads' })
  await app.register(geoRoutes, { prefix: '/api/geo' })
  await app.register(weatherRoutes, { prefix: '/api/weather' })

  return app
}
