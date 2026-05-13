import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import NewsImageGrid from '../components/NewsImageGrid'
import type { NewsArticle } from './newsTypes'
import { apiUrl } from '../api'
import './news.css'

function friendlyFetchError(message: string) {
  const m = message.toLowerCase()
  if (message.includes('Missing DB_USER') || message.includes('DB_PASSWORD')) {
    return 'تعذر الاتصال بقاعدة البيانات: أنشئ ملف backend/.env (انسخ من .env.example) واضبط DB_USER وDB_PASSWORD لمستخدم SQL Server، ثم أعد تشغيل خادم الـ API.'
  }
  if (m.includes('login failed')) {
    return 'فشل تسجيل الدخول إلى SQL Server: صحّح DB_PASSWORD (أو المستخدم) في ملف backend/.env ليطابق إعدادات المثيل، ثم أعد تشغيل خادم الـ API.'
  }
  return message
}

export default function NewsHome() {
  const [articles, setArticles] = useState<NewsArticle[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const r = await fetch(apiUrl('/api/news'))
        const body = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(body.error || r.statusText)
        if (!cancelled) setArticles(body as NewsArticle[])
      } catch (e) {
        if (!cancelled) {
          const raw = e instanceof Error ? e.message : 'تعذر تحميل الأخبار'
          setError(friendlyFetchError(raw))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const featured = articles[0]
  const rest = articles.slice(1)

  return (
    <div className="news-layout">
      <section className="news-page-head">
        <p className="news-kicker">تغطية مباشرة</p>
        <h1 className="news-page-title">الصفحة الرئيسية للأخبار</h1>
        <p className="news-lead">
          أحدث الخط الزمني مع بطاقات منسّقة ومعرض يصل إلى خمس صور لكل خبر.
        </p>
      </section>

      {loading && (
        <div className="news-skeleton" aria-busy="true">
          <div className="news-skeleton__hero" />
          <div className="news-skeleton__cards">
            <span /><span /><span />
          </div>
        </div>
      )}

      {error && (
        <div className="news-alert news-alert--error" role="alert">
          <strong>تعذر التحميل</strong>
          <p>{error}</p>
        </div>
      )}

      {!loading && !error && !featured && (
        <div className="news-alert news-alert--neutral">
          <p>لا توجد أخبار بعد. استخدم لوحة «إضافة خبر» أو أدرج بيانات في جدول News.</p>
          <Link className="news-pill news-pill--accent" to="/dashboard">
            الانتقال إلى لوحة الإضافة
          </Link>
        </div>
      )}

      {!loading && featured && (
        <article className="news-feature">
          <div className="news-feature__content">
            <div className="news-feature__badge">مميز</div>
            <h2 className="news-feature__title">{featured.title}</h2>
            <p className="news-feature__meta">
              <time dateTime={featured.publishedAt}>
                {new Date(featured.publishedAt).toLocaleString('ar', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
            </p>
            {featured.summary && <p className="news-feature__summary">{featured.summary}</p>}
            {featured.body && <p className="news-feature__body">{featured.body}</p>}
            <div className="news-feature__foot">
              <Link className="news-pill" to={`/news/${featured.id}`}>
                قراءة التفاصيل
              </Link>
            </div>
          </div>
          <div className="news-feature__visual">
            <NewsImageGrid
              imageSlots={featured.imageSlots}
              altBase={featured.title}
              variant="bento"
            />
          </div>
        </article>
      )}

      {rest.length > 0 && (
        <section className="news-more">
          <div className="news-more__head">
            <h2 className="news-section-title">أخبار أخرى</h2>
            <span className="news-more__count">{rest.length}</span>
          </div>
          <div className="news-cards">
            {rest.map((a) => (
              <Link key={a.id} className="news-card" to={`/news/${a.id}`}>
                {a.images[0] && (
                  <div className="news-card__media">
                    <img src={apiUrl(a.images[0])} alt="" loading="lazy" />
                  </div>
                )}
                <div className="news-card__body">
                  <h3 className="news-card__title">{a.title}</h3>
                  {a.summary && <p className="news-card__excerpt">{a.summary}</p>}
                  <div className="news-card__meta">
                    <time dateTime={a.publishedAt}>
                      {new Date(a.publishedAt).toLocaleDateString('ar')}
                    </time>
                    {a.images.length > 0 && (
                      <span className="news-card__shots">{a.images.length} صور</span>
                    )}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
