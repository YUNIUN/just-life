import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'

const weatherQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
})

// WMO 天气码，Open-Meteo 只返回数字，文案由我们映射
const WEATHER_TEXT: Record<number, string> = {
  0: '晴',
  1: '晴间多云',
  2: '多云',
  3: '阴',
  45: '雾',
  48: '雾凇',
  51: '小毛毛雨',
  53: '毛毛雨',
  55: '大毛毛雨',
  56: '冻毛毛雨',
  57: '强冻毛毛雨',
  61: '小雨',
  63: '中雨',
  65: '大雨',
  66: '冻雨',
  67: '强冻雨',
  71: '小雪',
  73: '中雪',
  75: '大雪',
  77: '雪粒',
  80: '小阵雨',
  81: '阵雨',
  82: '强阵雨',
  85: '小阵雪',
  86: '大阵雪',
  95: '雷阵雨',
  96: '雷阵雨伴冰雹',
  99: '强雷阵雨伴冰雹',
}

const CACHE_TTL = 10 * 60 * 1000
const cache = new Map<string, { text: string; expiresAt: number }>()

export const weatherRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', { preHandler: [app.authenticate] }, async (request, reply) => {
    const parsed = weatherQuerySchema.safeParse(request.query)
    if (!parsed.success) {
      return reply.code(400).send({
        error: { code: 'VALIDATION_ERROR', message: '经纬度不合法' },
      })
    }

    // 约 1km 精度做 key，同一地点 10 分钟内复用结果
    const cacheKey = `${parsed.data.lat.toFixed(2)},${parsed.data.lng.toFixed(2)}`
    const cached = cache.get(cacheKey)
    if (cached && cached.expiresAt > Date.now()) {
      return { data: { text: cached.text } }
    }

    const url = new URL('https://api.open-meteo.com/v1/forecast')
    url.searchParams.set('latitude', String(parsed.data.lat))
    url.searchParams.set('longitude', String(parsed.data.lng))
    url.searchParams.set('current', 'temperature_2m,weather_code')
    url.searchParams.set('timezone', 'auto')

    let text = ''

    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(8000),
      })
      if (response.ok) {
        const body = (await response.json()) as {
          current?: { temperature_2m?: number; weather_code?: number }
        }
        const temperature = body.current?.temperature_2m
        const code = body.current?.weather_code

        if (typeof temperature === 'number' && typeof code === 'number') {
          text = `${WEATHER_TEXT[code] ?? '未知'} · ${Math.round(temperature)}°`
        }
      }
    } catch (error) {
      request.log.warn({ err: error }, 'open-meteo request failed')
    }

    if (!text) {
      return reply.code(502).send({
        error: { code: 'UPSTREAM_ERROR', message: '天气获取失败' },
      })
    }

    if (cache.size > 500) cache.clear()
    cache.set(cacheKey, { text, expiresAt: Date.now() + CACHE_TTL })

    return { data: { text } }
  })
}
