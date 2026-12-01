import { Client } from 'pg'
import { config } from '../config.js'

/**
 * 启动时确保数据库存在，并启用项目所需的扩展。
 * PostgreSQL 的 UTF8 编码即可完整存储 emoji（不存在 MySQL 的 utf8mb4）。
 */
export async function ensureDatabase() {
  const url = new URL(config.DATABASE_URL)
  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, ''))

  if (!databaseName) {
    throw new Error('DATABASE_URL 缺少数据库名')
  }

  const maintenanceUrl = new URL(url)
  maintenanceUrl.pathname = '/postgres'

  const maintenance = new Client({
    connectionString: maintenanceUrl.toString(),
  })
  await maintenance.connect()

  try {
    const existing = await maintenance.query(
      'select 1 from pg_database where datname = $1',
      [databaseName],
    )

    if (existing.rowCount === 0) {
      const identifier = maintenance.escapeIdentifier(databaseName)
      await maintenance.query(
        `create database ${identifier} encoding 'UTF8' template template0`,
      )
    }
  } finally {
    await maintenance.end()
  }

  const target = new Client({ connectionString: config.DATABASE_URL })
  await target.connect()

  try {
    await target.query('create extension if not exists citext')
    await target.query('create extension if not exists pgcrypto')
  } finally {
    await target.end()
  }
}
