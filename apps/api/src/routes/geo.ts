import type { FastifyPluginAsync } from 'fastify'
import { z } from 'zod'

const reverseQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
})

type BigDataCloudResponse = {
  principalSubdivision?: string
  city?: string
  locality?: string
}

// 从大到小取层级，去重后拼成「浙江省杭州市西湖区」；直辖市常见省市同名
function joinLocation(parts: (string | undefined)[]): string {
  const filled = parts.filter((part): part is string => Boolean(part))
  const unique = filled.filter(
    (part, index) =>
      !filled
        .slice(0, index)
        .some((prev) => prev.includes(part) || part.includes(prev)),
  )
  return unique.join('')
}

export const geoRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/reverse',
    { preHandler: [app.authenticate] },
    async (request, reply) => {
      const parsed = reverseQuerySchema.safeParse(request.query)
      if (!parsed.success) {
        return reply.code(400).send({
          error: { code: 'VALIDATION_ERROR', message: '经纬度不合法' },
        })
      }

      const url = new URL(
        'https://api.bigdatacloud.net/data/reverse-geocode-client',
      )
      url.searchParams.set('latitude', String(parsed.data.lat))
      url.searchParams.set('longitude', String(parsed.data.lng))
      // 必须用 zh-Hans，zh / zh-CN 会混出繁体地名
      url.searchParams.set('localityLanguage', 'zh-Hans')

      let location = ''

      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(5000),
        })
        if (response.ok) {
          const body = (await response.json()) as BigDataCloudResponse
          location = joinLocation([
            body.principalSubdivision,
            body.city,
            body.locality,
          ])
        }
      } catch (error) {
        request.log.warn({ err: error }, 'reverse geocode failed')
      }

      if (!location) {
        return reply.code(502).send({
          error: { code: 'UPSTREAM_ERROR', message: '地点解析失败' },
        })
      }

      return { data: { location: location.slice(0, 100) } }
    },
  )
}
