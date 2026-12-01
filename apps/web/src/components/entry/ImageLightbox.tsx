import { useEffect, useRef, useState } from 'react'
import type { EntryImage } from '@/api/client'
import { pushBackHandler } from '@/native/androidBack'

type ImageLightboxProps = {
  images: EntryImage[]
  index: number
  onClose: () => void
  onIndexChange: (index: number) => void
}

export function ImageLightbox({
  images,
  index,
  onClose,
  onIndexChange,
}: ImageLightboxProps) {
  const [closing, setClosing] = useState(false)
  const closingRef = useRef(false)

  useEffect(() => {
    const { documentElement, body } = document
    const prevHtmlOverflow = documentElement.style.overflow
    const prevBodyOverflow = body.style.overflow
    documentElement.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    return () => {
      documentElement.style.overflow = prevHtmlOverflow
      body.style.overflow = prevBodyOverflow
    }
  }, [])

  const closeLightbox = () => {
    if (closingRef.current) return
    closingRef.current = true
    setClosing(true)
    window.setTimeout(onClose, 200)
  }

  // 安卓返回：与点击遮罩一致，带退出动画关闭灯箱
  useEffect(() => {
    return pushBackHandler(closeLightbox)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeLightbox()
      if (closingRef.current) return
      if (event.key === 'ArrowLeft') {
        onIndexChange((index - 1 + images.length) % images.length)
      }
      if (event.key === 'ArrowRight') {
        onIndexChange((index + 1) % images.length)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [index, images.length, onClose, onIndexChange])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="图片预览"
      onClick={closeLightbox}
      className={`fixed inset-0 z-[60] flex items-center justify-center bg-black/85 p-4 transition-opacity duration-200 [animation:lightbox-fade-in_200ms_ease-out] ${
        closing ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        className={`flex max-h-full max-w-3xl items-center justify-center transition duration-200 [animation:lightbox-zoom-in_200ms_ease-out] ${
          closing ? 'scale-95 opacity-0' : 'opacity-100'
        }`}
      >
        {images[index].kind === 'video' ? (
          <video
            key={images[index].url}
            src={images[index].url}
            poster={images[index].thumbUrl ?? undefined}
            controls
            playsInline
            preload="metadata"
            className="max-h-[80vh] max-w-full rounded-lg bg-black ring-1 ring-white/15"
          />
        ) : (
          <img
            src={images[index].url}
            alt={`第 ${index + 1} 张图片`}
            className="max-h-[80vh] max-w-full rounded-lg object-contain ring-1 ring-white/15"
          />
        )}
      </div>

      {images.length > 1 && (
        <>
          <button
            type="button"
            aria-label="上一张"
            onClick={(event) => {
              event.stopPropagation()
              onIndexChange((index - 1 + images.length) % images.length)
            }}
            className="absolute top-1/2 left-3 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-2xl text-white transition-colors hover:bg-white/25"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="下一张"
            onClick={(event) => {
              event.stopPropagation()
              onIndexChange((index + 1) % images.length)
            }}
            className="absolute top-1/2 right-3 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/15 text-2xl text-white transition-colors hover:bg-white/25"
          >
            ›
          </button>
        </>
      )}
    </div>
  )
}
