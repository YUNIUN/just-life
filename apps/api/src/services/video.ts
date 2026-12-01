import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

/** 视频时长上限：3 分钟 */
export const MAX_VIDEO_DURATION_MS = 3 * 60 * 1000
/** 原始视频文件大小上限：500MB */
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024

export type VideoInfo = {
  durationMs: number
  width: number
  height: number
}

type ProbeOutput = {
  streams?: { width?: number; height?: number }[]
  format?: { duration?: string }
}

/** 用 ffprobe 读取时长与首条视频轨分辨率 */
export async function probeVideo(inputPath: string): Promise<VideoInfo> {
  const { stdout } = await execFileAsync(
    'ffprobe',
    [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height:format=duration',
      '-of',
      'json',
      inputPath,
    ],
    { timeout: 30_000, maxBuffer: 4 * 1024 * 1024 },
  )

  const parsed = JSON.parse(stdout) as ProbeOutput
  const stream = parsed.streams?.[0]
  const durationSeconds = Number(parsed.format?.duration)

  if (
    !stream?.width ||
    !stream?.height ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    throw new Error('无法读取视频信息')
  }

  return {
    durationMs: Math.round(durationSeconds * 1000),
    width: stream.width,
    height: stream.height,
  }
}

/** 转码为 H.264 + AAC 的 MP4（保留原声，faststart 便于边下边播） */
export function transcodeVideo(
  inputPath: string,
  outputPath: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'ffmpeg',
      [
        '-y',
        '-i',
        inputPath,
        '-map',
        '0:v:0',
        '-map',
        '0:a?',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '23',
        '-vf',
        "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-movflags',
        '+faststart',
        '-map_metadata',
        '-1',
        outputPath,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    )

    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => {
      // 只留最后一段，避免长视频日志占满内存
      stderr = (stderr + chunk.toString()).slice(-4000)
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) {
        resolve()
      } else {
        reject(new Error(`ffmpeg 转码失败：${stderr}`))
      }
    })
  })
}

/** 抽取一帧作为封面 */
export function extractPoster(
  inputPath: string,
  outputPath: string,
  seekSeconds: number,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'ffmpeg',
      [
        '-y',
        '-ss',
        String(seekSeconds),
        '-i',
        inputPath,
        '-frames:v',
        '1',
        '-vf',
        'scale=480:-2',
        '-c:v',
        'libwebp',
        '-quality',
        '80',
        outputPath,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    )

    let stderr = ''
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-2000)
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) {
        resolve()
      } else {
        reject(new Error(`封面生成失败：${stderr}`))
      }
    })
  })
}
