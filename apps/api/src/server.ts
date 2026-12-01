import { buildApp } from './app.js'
import { config } from './config.js'
import { ensureDatabase } from './db/bootstrap.js'
import { pool } from './db/client.js'
import { runMigrations } from './db/migrate.js'
import { ensureBucket } from './storage.js'

await ensureDatabase()
await runMigrations()
await ensureBucket()

const app = await buildApp()

async function shutdown(signal: string) {
  app.log.info(`收到 ${signal}，正在关闭服务`)
  await app.close()
  await pool.end()
  process.exit(0)
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))

await app.listen({ port: config.PORT, host: '0.0.0.0' })
