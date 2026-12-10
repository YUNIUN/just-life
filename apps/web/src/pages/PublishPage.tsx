import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  entriesApi,
  geoApi,
  uploadsApi,
  weatherApi,
  type CreateEntryInput,
} from '@/api/client'
import iconLocation from '@/assets/icon_location.png'
import iconMood from '@/assets/icon_mood.png'
import { moods, type Mood } from '@/data/placeholder'

const moodOptions = Object.entries(moods) as [Mood, (typeof moods)[Mood]][]

const MAX_MEDIA = 9
const MAX_IMAGE_SIZE = 10 * 1024 * 1024
const MAX_VIDEO_SIZE = 500 * 1024 * 1024
const MAX_VIDEO_DURATION_MS = 3 * 60 * 1000

type UploadItem = {
  id: string
  file: File
  previewUrl: string
  kind: 'image' | 'video'
  status: 'ready' | 'uploading' | 'processing' | 'done'
  progress?: number
  key?: string
  posterKey?: string
  posterUrl?: string
  width?: number
  height?: number
  durationMs?: number
}

// 选视频时先在本地读时长，超限直接跳过，不用等上传
function formatDuration(ms?: number) {
  if (!ms) return ''
  const total = Math.round(ms / 1000)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function readVideoDuration(file: File) {
  return new Promise<number>((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      const duration = video.duration
      URL.revokeObjectURL(url)
      if (Number.isFinite(duration)) {
        resolve(Math.round(duration * 1000))
      } else {
        reject(new Error('无法读取视频时长'))
      }
    }
    video.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('无法读取视频'))
    }
    video.src = url
  })
}

function todayString() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(now.getDate()).padStart(2, '0')}`
}

// 发表时用于取天气的兜底定位：被拒或超时都只是拿不到天气，不影响发布
function currentCoords() {
  return new Promise<{ lat: number; lng: number } | null>((resolve) => {
    if (!('geolocation' in navigator)) {
      resolve(null)
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        }),
      () => resolve(null),
      { timeout: 8000, maximumAge: 10 * 60 * 1000 },
    )
  })
}

export function PublishPage() {
  const navigate = useNavigate()
  const [content, setContent] = useState('')
  const [location, setLocation] = useState('')
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    null,
  )
  const [locating, setLocating] = useState(false)
  const [manualInput, setManualInput] = useState(false)
  const [locationError, setLocationError] = useState('')
  // 不主动选就是「不错」，与 entries.mood 的默认值一致
  const [mood, setMood] = useState<Mood>('good')
  const [images, setImages] = useState<UploadItem[]>([])
  const [imageError, setImageError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const imageInputRef = useRef<HTMLInputElement>(null)
  const previewUrls = useRef<string[]>([])
  const nextImageId = useRef(0)

  useEffect(
    () => () => {
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url))
    },
    [],
  )

  const canPublish =
    !submitting && (content.trim().length > 0 || images.length > 0)

  const handlePublish = async () => {
    if (!canPublish) return

    setSubmitError('')
    setSubmitting(true)
    try {
      // 每次发布都取一次天气快照，与图片上传并行；没坐标就先定位一次，取不到就不带，不阻塞发布
      const weatherPromise = (async () => {
        const point = coords ?? (await currentCoords())
        if (!point) return null
        try {
          const result = await weatherApi.current(point.lat, point.lng)
          return result.text
        } catch {
          return null
        }
      })()

      const uploaded: CreateEntryInput['images'] = []

      for (const image of images) {
        if (image.key) {
          uploaded.push({
            key: image.key,
            kind: image.kind,
            posterKey: image.posterKey,
            width: image.width,
            height: image.height,
            durationMs: image.durationMs,
          })
          continue
        }

        if (image.kind === 'image') {
          setImages((prev) =>
            prev.map((item) =>
              item.id === image.id ? { ...item, status: 'uploading' } : item,
            ),
          )
          const result = await uploadsApi.image(image.file)
          setImages((prev) =>
            prev.map((item) =>
              item.id === image.id
                ? {
                    ...item,
                    status: 'done',
                    key: result.key,
                    width: result.width,
                    height: result.height,
                  }
                : item,
            ),
          )
          uploaded.push({
            key: result.key,
            kind: 'image',
            width: result.width,
            height: result.height,
          })
          continue
        }

        // 视频：先显示上传进度，上传完成后等待服务端转码
        setImages((prev) =>
          prev.map((item) =>
            item.id === image.id
              ? { ...item, status: 'uploading', progress: 0 }
              : item,
          ),
        )
        const result = await uploadsApi.video(image.file, {
          onProgress: (percent) =>
            setImages((prev) =>
              prev.map((item) =>
                item.id === image.id ? { ...item, progress: percent } : item,
              ),
            ),
          onUploaded: () =>
            setImages((prev) =>
              prev.map((item) =>
                item.id === image.id
                  ? { ...item, status: 'processing' }
                  : item,
              ),
            ),
        })
        setImages((prev) =>
          prev.map((item) =>
            item.id === image.id
              ? {
                  ...item,
                  status: 'done',
                  key: result.key,
                  posterKey: result.posterKey,
                  posterUrl: result.posterUrl,
                  width: result.width,
                  height: result.height,
                  durationMs: result.durationMs,
                }
              : item,
          ),
        )
        uploaded.push({
          key: result.key,
          kind: 'video',
          posterKey: result.posterKey,
          width: result.width,
          height: result.height,
          durationMs: result.durationMs,
        })
      }

      await entriesApi.create({
        content: content.trim(),
        mood,
        weather: await weatherPromise,
        location: location || null,
        entryDate: todayString(),
        images: uploaded,
      })

      // replace 掉发布页的历史记录，返回首页后再触发系统返回手势不会回到发布页
      navigate('/', { replace: true })
    } catch (error) {
      setImages((prev) =>
        prev.map((item) =>
          item.status === 'uploading' || item.status === 'processing'
            ? { ...item, status: 'ready', progress: undefined }
            : item,
        ),
      )
      setSubmitError(
        error instanceof Error ? error.message : '发表失败，请重试',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const addFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (picked.length === 0) return

    const room = MAX_MEDIA - images.length
    if (room <= 0) {
      setImageError(`最多添加 ${MAX_MEDIA} 个图片或视频`)
      return
    }

    const problems = new Set<string>()
    const items: UploadItem[] = []
    let hasVideo = images.some((item) => item.kind === 'video')

    const makeItem = (
      file: File,
      kind: UploadItem['kind'],
      durationMs?: number,
    ): UploadItem => {
      const previewUrl = URL.createObjectURL(file)
      previewUrls.current.push(previewUrl)
      return {
        id: String(nextImageId.current++),
        file,
        previewUrl,
        kind,
        status: 'ready',
        durationMs,
      }
    }

    for (const file of picked) {
      if (items.length >= room) {
        problems.add(`最多添加 ${MAX_MEDIA} 个图片或视频`)
        break
      }

      if (file.type.startsWith('video/')) {
        if (hasVideo) {
          problems.add('每条日记只能添加 1 段视频')
          continue
        }
        if (file.size > MAX_VIDEO_SIZE) {
          problems.add('视频不能超过 500MB')
          continue
        }
        try {
          const durationMs = await readVideoDuration(file)
          if (durationMs > MAX_VIDEO_DURATION_MS) {
            problems.add('视频不能超过 3 分钟')
            continue
          }
          hasVideo = true
          items.push(makeItem(file, 'video', durationMs))
        } catch {
          // 浏览器读不出元数据（如部分 HEVC）时仍允许上传，交给服务端校验
          hasVideo = true
          items.push(makeItem(file, 'video'))
        }
      } else if (file.type.startsWith('image/')) {
        if (file.size > MAX_IMAGE_SIZE) {
          problems.add('图片不能超过 10MB')
          continue
        }
        items.push(makeItem(file, 'image'))
      } else {
        problems.add('仅支持图片或视频')
      }
    }

    setImageError(problems.size ? `${[...problems].join('；')}，已跳过` : '')
    if (items.length > 0) setImages((prev) => [...prev, ...items])
  }

  const removeImage = (id: string) => {
    setImageError('')
    setImages((prev) => {
      const target = prev.find((image) => image.id === id)
      if (target) {
        URL.revokeObjectURL(target.previewUrl)
        previewUrls.current = previewUrls.current.filter(
          (url) => url !== target.previewUrl,
        )
      }
      return prev.filter((image) => image.id !== id)
    })
  }

  const fallbackToManual = (message: string) => {
    setLocating(false)
    setManualInput(true)
    setLocationError(message)
  }

  const startLocating = () => {
    setLocationError('')

    if (!('geolocation' in navigator)) {
      fallbackToManual('当前环境不支持定位，请手动输入')
      return
    }

    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          const result = await geoApi.reverse(
            position.coords.latitude,
            position.coords.longitude,
          )
          setLocation(result.location)
          setCoords({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          })
          setLocating(false)
        } catch {
          fallbackToManual('地点解析失败，请手动输入')
        }
      },
      (error) => {
        fallbackToManual(
          error.code === 1
            ? '定位权限被拒绝，请手动输入'
            : '定位失败，请手动输入',
        )
      },
      { timeout: 10000, maximumAge: 60000 },
    )
  }

  const closeLocation = () => {
    setLocation('')
    setCoords(null)
    setLocating(false)
    setManualInput(false)
    setLocationError('')
  }

  // 进页面就自动定位一次，免得每次发表都要等定位和逆地理编码
  const autoLocateStarted = useRef(false)
  useEffect(() => {
    if (autoLocateStarted.current) return
    autoLocateStarted.current = true
    startLocating()
  }, [])

  return (
    <div className="min-h-dvh bg-surface">
      <header className="flex items-center justify-between px-4 pb-3 pt-[calc(0.75rem+var(--app-safe-top))]">
        <Link to="/" className="text-[15px] text-ink">
          取消
        </Link>
        <button
          type="button"
          onClick={handlePublish}
          disabled={!canPublish}
          className="rounded-md bg-ink px-4 py-1.5 text-sm text-surface transition-opacity disabled:bg-ink/5 disabled:text-ink/30"
        >
          {submitting ? '发表中' : '发表'}
        </button>
      </header>

      <div className="px-4">
        <textarea
          rows={4}
          value={content}
          onChange={(event) => setContent(event.target.value)}
          maxLength={2000}
          placeholder="这一刻的想法..."
          className="w-full resize-none bg-transparent pt-2 text-[15px] leading-7 outline-none placeholder:text-ink/30"
        />

        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {images.map((image) => (
            <div
              key={image.id}
              className="relative aspect-square overflow-hidden rounded-md bg-ink/5"
            >
              {image.kind === 'video' && !image.posterUrl ? (
                <video
                  src={image.previewUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="size-full object-cover"
                />
              ) : (
                <img
                  src={image.posterUrl ?? image.previewUrl}
                  alt=""
                  className="size-full object-cover"
                />
              )}

              {image.kind === 'video' && (
                <>
                  <span className="absolute inset-0 grid place-items-center">
                    <svg
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      className="size-8 text-white drop-shadow"
                    >
                      <path d="M8 5v14l11-7z" />
                    </svg>
                  </span>
                  {image.durationMs ? (
                    <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1 text-[10px] text-white">
                      {formatDuration(image.durationMs)}
                    </span>
                  ) : null}
                </>
              )}

              {image.status === 'uploading' && (
                <span className="absolute inset-0 grid place-items-center bg-ink/40 text-[11px] text-white">
                  上传中 {image.progress ?? 0}%
                </span>
              )}
              {image.status === 'processing' && (
                <span className="absolute inset-0 grid place-items-center bg-ink/40 px-1 text-center text-[11px] text-white">
                  处理中…
                </span>
              )}
              <button
                type="button"
                onClick={() => removeImage(image.id)}
                aria-label={image.kind === 'video' ? '移除视频' : '移除图片'}
                className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-black/50 text-white"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  className="size-3"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
          ))}

          {images.length < MAX_MEDIA && (
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              aria-label="添加图片或视频"
              className="grid aspect-square place-items-center rounded-md bg-ink/5 text-ink/40 transition-colors hover:bg-ink/10"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                className="size-7"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          )}
        </div>

        <input
          ref={imageInputRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={(event) => void addFiles(event)}
        />

        {imageError && (
          <p className="mt-2 text-xs text-red-500">{imageError}</p>
        )}

        {images.some((image) => image.status === 'processing') && (
          <p className="mt-2 text-xs text-ink/50">
            视频转码中，3 分钟的视频可能需要 1–3 分钟，请保持页面打开
          </p>
        )}

        {submitError && (
          <p className="mt-2 text-xs text-red-500">{submitError}</p>
        )}

        <div className="mt-10 border-y border-ink/10 divide-y divide-ink/10">
          <div>
            {manualInput ? (
              <div className="flex items-center gap-3 py-4 text-[15px]">
                <img
                  src={iconLocation}
                  alt=""
                  className="size-5 [filter:brightness(0)] dark:[filter:none]"
                />
                <input
                  autoFocus
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                  maxLength={100}
                  placeholder="输入所在位置"
                  aria-label="所在位置"
                  className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-ink/30"
                />
                <button
                  type="button"
                  onClick={closeLocation}
                  className="shrink-0 text-xs text-ink/40"
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={location ? closeLocation : startLocating}
                disabled={locating}
                className="flex w-full items-center gap-3 py-4 text-left text-[15px]"
              >
                <img
                  src={iconLocation}
                  alt=""
                  className="size-5 [filter:brightness(0)] dark:[filter:none]"
                />
                <span
                  className={`flex-1 ${locating ? 'text-ink/40' : ''}`}
                >
                  {locating ? '定位中…' : location || '所在位置'}
                </span>
                {location ? (
                  <span className="text-xs text-ink/40">关闭</span>
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    className="size-4 text-ink/30"
                  >
                    <path d="m9 6 6 6-6 6" />
                  </svg>
                )}
              </button>
            )}
            {locationError && (
              <p className="pb-2 text-xs text-red-500">{locationError}</p>
            )}
          </div>

          <div className="py-4">
            <div className="flex items-center gap-3 text-[15px]">
              <img
                src={iconMood}
                alt=""
                className="size-5 [filter:brightness(0)] dark:[filter:none]"
              />
              <span className="flex-1">今日心情</span>
              <span className="text-sm text-ink/50">{moods[mood].label}</span>
            </div>
            <div
              role="radiogroup"
              aria-label="今日心情"
              className="mt-3 grid grid-cols-5 gap-1"
            >
              {moodOptions.map(([key, option]) => {
                const selected = key === mood
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setMood(key)}
                    className={`flex flex-col items-center gap-1 rounded-lg py-2 transition-colors ${
                      selected
                        ? 'bg-ink/5 ring-1 ring-ink/20'
                        : 'opacity-60 hover:bg-ink/5'
                    }`}
                  >
                    <img src={option.src} alt="" className="size-9" />
                    <span className="text-[11px] text-ink/70">
                      {option.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
