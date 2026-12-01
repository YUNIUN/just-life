import type { FastifyPluginAsync } from 'fastify'

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async () => ({
    data: {
      status: 'ok',
      uptime: process.uptime(),
    },
  }))
}
