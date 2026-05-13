import { useCallback, useEffect, useState } from 'react'
import { apiUrl } from '../api'

type Props = {
  imageSlots: (string | null)[]
  altBase: string
  variant?: 'strip' | 'bento'
}

type LightboxProps = {
  images: string[]
  index: number
  altBase: string
  onClose: () => void
}

function Lightbox({ images, index: initialIndex, altBase, onClose }: LightboxProps) {
  const [idx, setIdx] = useState(initialIndex)
  const total = images.length

  const prev = useCallback(() => setIdx((i) => (i - 1 + total) % total), [total])
  const next = useCallback(() => setIdx((i) => (i + 1) % total), [total])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft') prev()
      if (e.key === 'ArrowRight') next()
    }
    window.addEventListener('keydown', handler)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', handler)
      document.body.style.overflow = ''
    }
  }, [onClose, prev, next])

  return (
    <div className="lb-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label="عرض الصورة">
      {/* زر الإغلاق */}
      <button className="lb-close" onClick={onClose} aria-label="إغلاق">✕</button>

      {/* عداد الصور */}
      {total > 1 && (
        <div className="lb-counter">{idx + 1} / {total}</div>
      )}

      {/* الصورة */}
      <div className="lb-content" onClick={(e) => e.stopPropagation()}>
        <img
          key={idx}
          src={apiUrl(images[idx])}
          alt={`${altBase} — صورة ${idx + 1}`}
          className="lb-img"
        />
      </div>

      {/* أسهم التنقل */}
      {total > 1 && (
        <>
          <button
            className="lb-nav lb-nav--prev"
            onClick={(e) => { e.stopPropagation(); prev() }}
            aria-label="الصورة السابقة">
            ‹
          </button>
          <button
            className="lb-nav lb-nav--next"
            onClick={(e) => { e.stopPropagation(); next() }}
            aria-label="الصورة التالية">
            ›
          </button>
        </>
      )}

      {/* نقاط الصور */}
      {total > 1 && (
        <div className="lb-dots" onClick={(e) => e.stopPropagation()}>
          {images.map((_, i) => (
            <button
              key={i}
              className={`lb-dot ${i === idx ? 'lb-dot--active' : ''}`}
              onClick={() => setIdx(i)}
              aria-label={`صورة ${i + 1}`}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/** يعرض صور الخبر؛ الخانات الفارغة تُخفى، والضغط يفتح عارض مع التنقل */
export default function NewsImageGrid({ imageSlots, altBase, variant = 'strip' }: Props) {
  const [lbIndex, setLbIndex] = useState<number | null>(null)

  const slots = [...imageSlots]
  while (slots.length < 5) slots.push(null)
  const filled = slots.slice(0, 5).filter((url): url is string => !!url)

  if (filled.length === 0) return null

  const rootClass = variant === 'bento' ? 'news-gallery news-gallery--bento' : 'news-gallery'

  return (
    <>
      <div className={rootClass} role="group" aria-label="معرض الصور">
        {filled.map((url, i) => (
          <div
            key={i}
            className="news-gallery__cell news-gallery__cell--zoom"
            onClick={() => setLbIndex(i)}
            role="button"
            tabIndex={0}
            aria-label={`تكبير صورة ${i + 1}`}
            onKeyDown={(e) => e.key === 'Enter' && setLbIndex(i)}>
            <img src={apiUrl(url)} alt={`${altBase} — صورة ${i + 1}`} loading="lazy" />
            <span className="news-gallery__zoom-hint">🔍</span>
          </div>
        ))}
      </div>

      {lbIndex !== null && (
        <Lightbox
          images={filled}
          index={lbIndex}
          altBase={altBase}
          onClose={() => setLbIndex(null)}
        />
      )}
    </>
  )
}
