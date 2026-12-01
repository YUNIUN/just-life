import { useState } from 'react'
import type { EntryImage } from '@/api/client'
import { ImageLightbox } from './ImageLightbox'

type ImageGridProps = {
  images: EntryImage[]
}

function formatDuration(ms: number | null) {
  if (!ms) return ''
  const total = Math.round(ms / 1000)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function ImageGrid({ images }: ImageGridProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  const columns =
    images.length === 1
      ? 'max-w-[72%] grid-cols-1'
      : images.length === 2 || images.length === 4
        ? 'grid-cols-2'
        : 'grid-cols-3'

  const ratio = images.length === 1 ? 'aspect-[4/3]' : 'aspect-square'

  return (
    <>
      <div className={`mt-3 grid gap-1.5 ${columns}`}>
        {images.map((image, index) => (
          <button
            key={index}
            type="button"
            aria-label={
              image.kind === 'video'
                ? `播放第 ${index + 1} 个视频`
                : `查看第 ${index + 1} 张图片`
            }
            onClick={() => setActiveIndex(index)}
            className={`${ratio} relative cursor-zoom-in overflow-hidden rounded-lg bg-ink/5 ring-1 ring-ink/10`}
          >
            <img
              src={image.thumbUrl ?? image.url}
              alt=""
              loading="lazy"
              className="size-full object-cover"
            />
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
          </button>
        ))}
      </div>

      {activeIndex !== null && (
        <ImageLightbox
          images={images}
          index={activeIndex}
          onClose={() => setActiveIndex(null)}
          onIndexChange={setActiveIndex}
        />
      )}
    </>
  )
}
