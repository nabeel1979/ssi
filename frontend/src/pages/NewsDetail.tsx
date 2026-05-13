import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import NewsImageGrid from '../components/NewsImageGrid'
import type { NewsArticle } from './newsTypes'
import { apiUrl } from '../api'
import './news.css'

function toYoutubeEmbed(url: string): string {
  try {
    const u = new URL(url)
    let videoId = u.searchParams.get('v')
    if (!videoId && u.hostname === 'youtu.be') videoId = u.pathname.slice(1)
    if (!videoId && u.pathname.includes('/shorts/')) videoId = u.pathname.split('/shorts/')[1]
    if (videoId) return `https://www.youtube.com/embed/${videoId}`
  } catch { /* ignore */ }
  return url
}

function friendlyFetchError(message: string) {
  const m = message.toLowerCase()
  if (message.includes('Missing DB_USER') || message.includes('DB_PASSWORD')) {
    return 'تعذر الاتصال بقاعدة البيانات: راجع إعدادات backend/.env وأعد تشغيل الـ API.'
  }
  if (m.includes('login failed')) {
    return 'فشل تسجيل الدخول إلى SQL Server: صحّح DB_PASSWORD في ملف backend/.env ثم أعد تشغيل الـ API.'
  }
  return message
}

export default function NewsDetail() {
  const { id } = useParams<{ id: string }>()
  const [article, setArticle] = useState<NewsArticle | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      if (!id) return
      setLoading(true)
      setError(null)
      try {
        const r = await fetch(apiUrl(`/api/news/${encodeURIComponent(id)}`))
        const body = await r.json().catch(() => ({}))
        if (r.status === 404) {
          if (!cancelled) {
            setArticle(null)
            setError('الخبر غير موجود')
          }
          return
        }
        if (!r.ok) throw new Error(body.error || r.statusText)
        if (!cancelled) setArticle(body as NewsArticle)
      } catch (e) {
        if (!cancelled) {
          const raw = e instanceof Error ? e.message : 'تعذر تحميل الخبر'
          setError(friendlyFetchError(raw))
          setArticle(null)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id])

  return (
    <div className="news-layout news-layout--detail">
      <Link className="news-back" to="/">
        ← العودة للرئيسية
      </Link>

      {loading && (
        <div className="news-skeleton news-skeleton--detail" aria-busy="true">
          <div className="news-skeleton__line news-skeleton__line--lg" />
          <div className="news-skeleton__line" />
          <div className="news-skeleton__line" />
          <div className="news-skeleton__hero" />
        </div>
      )}

      {error && (
        <div className="news-alert news-alert--error" role="alert">
          <p>{error}</p>
        </div>
      )}

      {!loading && article && (
        <article className="news-article">
          <header className="news-article__head">
            <h1 className="news-article__title">{article.title}</h1>
            <p className="news-article__meta">
              <time dateTime={article.publishedAt}>
                {new Date(article.publishedAt).toLocaleString('ar', {
                  dateStyle: 'full',
                  timeStyle: 'short',
                })}
              </time>
            </p>
          </header>
          {article.summary && <p className="news-article__lead">{article.summary}</p>}
          {article.body && <div className="news-article__body">{article.body}</div>}
          <NewsImageGrid imageSlots={article.imageSlots} altBase={article.title} variant="strip" />
          {article.youtubeUrl && (
            <div className="news-yt-wrap">
              <iframe
                className="news-yt-frame"
                src={toYoutubeEmbed(article.youtubeUrl)}
                title="فيديو يوتيوب"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
          )}
        </article>
      )}
    </div>
  )
}
