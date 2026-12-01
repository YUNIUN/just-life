import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { eq } from 'drizzle-orm'
import type {
  FastifyPluginAsync,
  FastifyReply,
  FastifyRequest,
} from 'fastify'
import sharp, { type OutputInfo } from 'sharp'
import { db } from '../db/client.js'
import { users } from '../db/schema.js'
import { toProfile } from '../services/profile.js'
import {
  MAX_VIDEO_BYTES,
  MAX_VIDEO_DURATION_MS,
  extractPoster,
  probeVideo,
  transcodeVideo,
} from '../services/video.js'
import { bucket, getObjectUrl, storage } from '../storage.js'

type ProfileImageSpec = {
  filename: string
  width: number
  height: number
  column: 'avatarKey' | 'coverKey'
}

async function storeProfileImage(
  request: FastifyRequest,
  reply: FastifyReply,
  spec: ProfileImageSpec,
) {
  const file = await request.file()
  if (!file) {
    return reply.code(400).send({
      error: { code: 'VALIDATION_ERROR', message: '请选择图片文件' },
    })
  }

  if (!file.mimetype.startsWith('image/')) {
    return reply.code(400).send({
      error: { code: 'VALIDATION_ERROR', message: '仅支持图片文件' },
    })
  }

  const buffer = await file.toBuffer()

  let processed: Buffer
  try {
    processed = await sharp(buffer)
      .rotate()
      .resize(spec.width, spec.height, { fit: 'cover' })
      .webp({ quality: 85 })
      .toBuffer()
  } catch {
    return reply.code(400).send({
      error: { code: 'VALIDATION_ERROR', message: '图片无法解析' },
    })
  }

  const key = `u/${request.user.sub}/${spec.filename}`
  await storage.putObject(bucket, key, processed, processed.length, {
    'Content-Type': 'image/webp',
  })

  const [user] = await db
    .update(users)
    .set({
      ...(spec.column === 'avatarKey'
        ? { avatarKey: key }
        : { coverKey: key }),
      updatedAt: new Date(),
    })
    .where(eq(users.id, request.user.sub))
    .returning()

  if (!user) {
    return reply.code(401).send({
      error: { code: 'UNAUTHORIZED', message: '登录已失效' },
    })
  }

  return { data: { user: await toProfile(user) } }
}

export const uploadsRoutes: FastifyPluginAsync = async (app) => {
  app.post(
    '/avatar',
    { preHandler: [app.authenticate] },
    async (request, reply) =>
      storeProfileImage(request, reply, {
        filename: 'avatar.webp',
        width: 512,
        height: 512,
        column: 'avatarKey',
      }),
  )

  app.post(
    '/cover',
    { preHandler: [app.authenticate] },
    async (request, reply) =>
      storeProfileImage(request, reply, {
        filename: 'cover.webp',
        width: 1280,
        height: 720,
        column: 'coverKey',
      }),
  )

  app.post(
    '/image',
    { preHandler: [app.authenticate] },
    async (request, reply) => {
      const file = await request.file()
      if (!file) {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: '请选择图片文件' },
        })
      }

      if (!file.mimetype.startsWith('image/')) {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: '仅支持图片文件' },
        })
      }

      const buffer = await file.toBuffer()

      let full: { data: Buffer; info: OutputInfo }
      let thumb: Buffer
      try {
        full = await sharp(buffer)
          .rotate()
          .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer({ resolveWithObject: true })
        thumb = await sharp(full.data)
          .resize(480, 480, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 70 })
          .toBuffer()
      } catch {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: '图片无法解析' },
        })
      }

      const now = new Date()
      const folder = `u/${request.user.sub}/${now.getFullYear()}/${String(
        now.getMonth() + 1,
      ).padStart(2, '0')}`
      const name = randomUUID()
      const key = `${folder}/${name}.webp`
      const thumbKey = `${folder}/${name}-thumb.webp`

      await storage.putObject(bucket, key, full.data, full.data.length, {
        'Content-Type': 'image/webp',
      })
      await storage.putObject(bucket, thumbKey, thumb, thumb.length, {
        'Content-Type': 'image/webp',
      })

      return {
        data: {
          key,
          thumbKey,
          url: await getObjectUrl(key),
          thumbUrl: await getObjectUrl(thumbKey),
          width: full.info.width,
          height: full.info.height,
        },
      }
    },
  )

  app.post(
    '/video',
    { preHandler: [app.authenticate] },
    async (request, reply) => {
      const file = await request.file({
        limits: { fileSize: MAX_VIDEO_BYTES },
      })
      if (!file) {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: '请选择视频文件' },
        })
      }

      if (!file.mimetype.startsWith('video/')) {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: '仅支持视频文件' },
        })
      }

      const workDir = await mkdtemp(join(tmpdir(), 'just-life-video-'))
      const inputPath = join(workDir, 'input')
      const outputPath = join(workDir, 'output.mp4')
      const posterPath = join(workDir, 'poster.webp')

      try {
        // 视频可能很大，必须流式落盘，不能整体读进内存
        await pipeline(file.file, createWriteStream(inputPath))

        let source
        try {
          source = await probeVideo(inputPath)
        } catch {
          return reply.code(400).send({
            error: { code: 'VALIDATION_ERROR', message: '视频无法解析' },
          })
        }

        if (source.durationMs > MAX_VIDEO_DURATION_MS) {
          return reply.code(400).send({
            error: {
              code: 'VALIDATION_ERROR',
              message: '视频不能超过 3 分钟',
            },
          })
        }

        try {
          await transcodeVideo(inputPath, outputPath)
          // 优先取 1 秒处，过短则取中点
          const seekSeconds = Math.min(1, source.durationMs / 2000)
          await extractPoster(outputPath, posterPath, seekSeconds)
        } catch (error) {
          request.log.error({ err: error }, 'video transcode failed')
          return reply.code(400).send({
            error: {
              code: 'VALIDATION_ERROR',
              message: '视频处理失败，请换一个视频试试',
            },
          })
        }

        const processed = await probeVideo(outputPath)
        const now = new Date()
        const folder = `u/${request.user.sub}/${now.getFullYear()}/${String(
          now.getMonth() + 1,
        ).padStart(2, '0')}`
        const name = randomUUID()
        const key = `${folder}/${name}.mp4`
        const posterKey = `${folder}/${name}-poster.webp`

        await storage.fPutObject(bucket, key, outputPath, {
          'Content-Type': 'video/mp4',
        })
        await storage.fPutObject(bucket, posterKey, posterPath, {
          'Content-Type': 'image/webp',
        })

        return {
          data: {
            key,
            posterKey,
            url: await getObjectUrl(key),
            posterUrl: await getObjectUrl(posterKey),
            width: processed.width,
            height: processed.height,
            durationMs: processed.durationMs,
          },
        }
      } finally {
        await rm(workDir, { recursive: true, force: true })
      }
    },
  )
}
