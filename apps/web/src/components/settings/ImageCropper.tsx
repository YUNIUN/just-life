import { useEffect, useState } from 'react'
import Cropper, { type Area } from 'react-easy-crop'

const MIN_ZOOM = 1
const MAX_ZOOM = 4

type ImageCropperProps = {
  file: File
  /** 宽高比，例如头像 1、封面 16/9 */
  aspect: number
  /** 输出图片宽度，高度按 aspect 计算 */
  outputWidth: number
  title: string
  busy?: boolean
  onCancel: () => void
  onConfirm: (file: File) => void
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = src
  })
}

async function cropToFile(
  src: string,
  area: Area,
  outputWidth: number,
  aspect: number,
) {
  const image = await loadImage(src)
  const canvas = document.createElement('canvas')
  canvas.width = outputWidth
  canvas.height = Math.round(outputWidth / aspect)

  const context = canvas.getContext('2d')
  if (!context) throw new Error('浏览器不支持图片裁剪')

  context.imageSmoothingQuality = 'high'
  context.drawImage(
    image,
    area.x,
    area.y,
    area.width,
    area.height,
    0,
    0,
    canvas.width,
    canvas.height,
  )

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.92),
  )
  if (!blob) throw new Error('图片处理失败')

  return new File([blob], 'cropped.jpg', { type: 'image/jpeg' })
}

export function ImageCropper({
  file,
  aspect,
  outputWidth,
  title,
  busy = false,
  onCancel,
  onConfirm,
}: ImageCropperProps) {
  const [url, setUrl] = useState('')
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(MIN_ZOOM)
  const [area, setArea] = useState<Area | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file)
    setUrl(objectUrl)
    setCrop({ x: 0, y: 0 })
    setZoom(MIN_ZOOM)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file])

  const handleConfirm = async () => {
    if (!area) return
    setError('')
    try {
      onConfirm(await cropToFile(url, area, outputWidth, aspect))
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片处理失败')
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-black">
      <header className="flex items-center justify-between px-2 pb-2 pt-[calc(0.5rem+var(--app-safe-top))] text-white">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-md px-3 py-2 text-sm text-white/80 transition-colors hover:bg-white/10 disabled:opacity-40"
        >
          取消
        </button>
        <span className="text-sm font-medium">{title}</span>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={busy || !area}
          className="rounded-md px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-white/10 disabled:opacity-40"
        >
          {busy ? '上传中' : '使用'}
        </button>
      </header>

      <div className="relative flex-1">
        {url && (
          <Cropper
            image={url}
            crop={crop}
            zoom={zoom}
            aspect={aspect}
            cropShape="rect"
            showGrid={false}
            objectFit="contain"
            minZoom={MIN_ZOOM}
            maxZoom={MAX_ZOOM}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={(_area, areaPixels) => setArea(areaPixels)}
          />
        )}
      </div>

      <div className="relative z-10 flex flex-col gap-3 px-6 pb-[max(24px,env(safe-area-inset-bottom))]">
        <input
          type="range"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          step={0.01}
          value={zoom}
          onChange={(event) => setZoom(Number(event.target.value))}
          aria-label="缩放"
          className="h-6 w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:size-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white [&::-moz-range-track]:h-1 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-white/25 [&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-white/25 [&::-webkit-slider-thumb]:mt-[-6px] [&::-webkit-slider-thumb]:size-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white"
        />
        <p className="text-center text-xs text-white/50">
          {error || '拖动图片移动，双指或滑块缩放'}
        </p>
      </div>
    </div>
  )
}
