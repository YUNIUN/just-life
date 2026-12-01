import { Client } from 'minio'
import { config } from './config.js'

export const storage = new Client({
  endPoint: config.MINIO_ENDPOINT,
  port: config.MINIO_PORT,
  useSSL: config.MINIO_USE_SSL,
  accessKey: config.MINIO_ACCESS_KEY,
  secretKey: config.MINIO_SECRET_KEY,
  region: config.MINIO_REGION,
})

export const bucket = config.MINIO_BUCKET

const PRESIGN_EXPIRY_SECONDS = 7 * 24 * 60 * 60

export function getObjectUrl(key: string) {
  return storage.presignedGetObject(bucket, key, PRESIGN_EXPIRY_SECONDS)
}

export async function ensureBucket() {
  const exists = await storage.bucketExists(bucket)
  if (!exists) {
    await storage.makeBucket(bucket)
  }
}
