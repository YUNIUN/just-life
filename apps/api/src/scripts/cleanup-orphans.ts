import { readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { eq, isNull } from 'drizzle-orm'
import { db, pool } from '../db/client.js'
import { entries, entryImages, users } from '../db/schema.js'
import { bucket, storage } from '../storage.js'

/**
 * 清理 MinIO 中「没有任何有效记录引用」的对象。
 *
 * 引用来源：
 * - 未删除日记的 entry_images.storage_key / thumb_key
 * - 用户的 avatar_key / cover_key
 *
 * 安全策略：
 * - 只处理 u/ 前缀；
 * - 宽限期内的新对象不动（默认 24 小时，避免误删「刚上传还没发布」的文件）；
 * - --dry-run 只打印不删除。
 */
const GRACE_HOURS = Number(process.env.ORPHAN_GRACE_HOURS ?? 24)
const GRACE_MS = GRACE_HOURS * 60 * 60 * 1000
const DRY_RUN = process.argv.includes('--dry-run')
const KEY_PREFIX = 'u/'
const TEMP_PREFIX = 'just-life-video-'

type Orphan = { key: string; size: number; lastModified?: Date }

async function collectReferencedKeys() {
  const referenced = new Set<string>()

  const media = await db
    .select({
      storageKey: entryImages.storageKey,
      thumbKey: entryImages.thumbKey,
    })
    .from(entryImages)
    .innerJoin(entries, eq(entries.id, entryImages.entryId))
    .where(isNull(entries.deletedAt))

  for (const item of media) {
    referenced.add(item.storageKey)
    if (item.thumbKey) referenced.add(item.thumbKey)
  }

  const profiles = await db
    .select({ avatarKey: users.avatarKey, coverKey: users.coverKey })
    .from(users)

  for (const profile of profiles) {
    if (profile.avatarKey) referenced.add(profile.avatarKey)
    if (profile.coverKey) referenced.add(profile.coverKey)
  }

  return referenced
}

async function findOrphans(referenced: Set<string>) {
  const orphans: Orphan[] = []

  for await (const object of storage.listObjectsV2(bucket, '', true)) {
    if (!object.name?.startsWith(KEY_PREFIX)) continue
    if (referenced.has(object.name)) continue
    if (
      object.lastModified &&
      Date.now() - object.lastModified.getTime() < GRACE_MS
    ) {
      continue
    }
    orphans.push({
      key: object.name,
      size: object.size ?? 0,
      lastModified: object.lastModified,
    })
  }

  return orphans
}

async function cleanupTempDirs() {
  const base = tmpdir()
  let entriesInTmp: string[]

  try {
    entriesInTmp = await readdir(base)
  } catch {
    return
  }

  for (const name of entriesInTmp) {
    if (!name.startsWith(TEMP_PREFIX)) continue
    const path = join(base, name)
    try {
      const info = await stat(path)
      if (Date.now() - info.mtimeMs < GRACE_MS) continue
      if (DRY_RUN) {
        console.log(`[dry-run] 临时目录可清理：${path}`)
      } else {
        await rm(path, { recursive: true, force: true })
        console.log(`已清理临时目录：${path}`)
      }
    } catch {
      // 目录可能已被并发清理，忽略
    }
  }
}

async function main() {
  const referenced = await collectReferencedKeys()
  const orphans = await findOrphans(referenced)

  const totalBytes = orphans.reduce((sum, item) => sum + item.size, 0)
  console.log(
    `引用对象 ${referenced.size} 个；待清理孤儿 ${orphans.length} 个，共 ${(
      totalBytes /
      1024 /
      1024
    ).toFixed(2)} MB（宽限期 ${GRACE_HOURS} 小时）`,
  )

  for (const orphan of orphans.slice(0, 20)) {
    console.log(`  ${orphan.key}`)
  }
  if (orphans.length > 20) {
    console.log(`  …其余 ${orphans.length - 20} 个省略`)
  }

  if (DRY_RUN) {
    console.log('dry-run：未删除任何对象')
  } else if (orphans.length > 0) {
    const results = await storage.removeObjects(
      bucket,
      orphans.map((item) => item.key),
    )
    const failures = results.flatMap((item) =>
      item?.Error ? [item.Error] : [],
    )
    if (failures.length > 0) {
      console.error(`删除失败 ${failures.length} 个：`)
      for (const error of failures.slice(0, 10)) {
        console.error(`  ${error.Key}: ${error.Code} ${error.Message}`)
      }
    } else {
      console.log(`已删除 ${orphans.length} 个孤儿对象`)
    }
  }

  await cleanupTempDirs()
}

main()
  .catch((error) => {
    console.error('清理失败：', error)
    process.exitCode = 1
  })
  .finally(() => void pool.end())
