import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { NewsArticle } from './newsTypes'
import { apiUrl } from '../api'
import { useAuth } from '../context/AuthContext'
import './news.css'

const PAGE_SIZE = 10
const emptyFiles = (): (File | null)[] => [null, null, null, null, null]
const emptySlots = (): (string | null)[] => [null, null, null, null, null]

function mapNetworkError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e)
  const m = msg.toLowerCase()
  if (m.includes('failed to fetch') || m.includes('networkerror') || m.includes('network request failed') || msg === 'Load failed')
    return 'تعذر الاتصال بخادم الـ API. تأكد أن الباكند يعمل على المنفذ 3001.'
  return msg
}

export default function DashboardNews() {
  const { token } = useAuth()

  /* ─── حالة النموذج ─── */
  const [editId, setEditId] = useState<number | null>(null)
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [body, setBody] = useState('')
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [files, setFiles] = useState<(File | null)[]>(emptyFiles())
  const [existingSlots, setExistingSlots] = useState<(string | null)[]>(emptySlots())
  const [previews, setPreviews] = useState<(string | null)[]>(emptySlots())
  const [fileKey, setFileKey] = useState(0)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [formSuccess, setFormSuccess] = useState<string | null>(null)

  /* ─── حالة القائمة ─── */
  const [list, setList] = useState<NewsArticle[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  const formRef = useRef<HTMLDivElement>(null)
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
  const pagedList = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const authHeader = useCallback((): Record<string, string> =>
    token ? { Authorization: `Bearer ${token}` } : {}
  , [token])

  /* ─── تحميل القائمة ─── */
  const loadList = useCallback(async () => {
    setListLoading(true)
    setListError(null)
    try {
      const r = await fetch(apiUrl('/api/news'))
      const data = await r.json().catch(() => [])
      if (!r.ok) throw new Error(data.error || r.statusText)
      setList(data as NewsArticle[])
    } catch (e) {
      setListError(mapNetworkError(e))
    } finally {
      setListLoading(false)
    }
  }, [])

  useEffect(() => { loadList() }, [loadList])

  /* ─── معاينة الصور المحلية ─── */
  useEffect(() => {
    const urls = files.map((f) => (f ? URL.createObjectURL(f) : null))
    setPreviews(urls)
    return () => { urls.forEach((u) => { if (u) URL.revokeObjectURL(u) }) }
  }, [files])

  /* ─── إعادة ضبط النموذج ─── */
  function resetForm() {
    setEditId(null)
    setTitle('')
    setSummary('')
    setBody('')
    setYoutubeUrl('')
    setFiles(emptyFiles())
    setExistingSlots(emptySlots())
    setFileKey((k) => k + 1)
    setFormError(null)
    setFormSuccess(null)
  }

  /* ─── بدء التحرير ─── */
  function startEdit(article: NewsArticle) {
    setEditId(article.id)
    setTitle(article.title)
    setSummary(article.summary ?? '')
    setBody(article.body ?? '')
    setYoutubeUrl(article.youtubeUrl ?? '')
    setFiles(emptyFiles())
    const slots = [...article.imageSlots] as (string | null)[]
    while (slots.length < 5) slots.push(null)
    setExistingSlots(slots)
    setFileKey((k) => k + 1)
    setFormError(null)
    setFormSuccess(null)
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  /* ─── حذف خبر ─── */
  async function handleDelete(id: number) {
    if (!window.confirm('حذف هذا الخبر نهائياً؟')) return
    setListError(null)
    try {
      const r = await fetch(apiUrl(`/api/news/${id}`), { method: 'DELETE', headers: authHeader() })
      if (!r.ok && r.status !== 404) {
        const b = await r.json().catch(() => ({}))
        throw new Error(b.error || r.statusText)
      }
      if (editId === id) resetForm()
      await loadList()
      setPage((p) => Math.min(p, Math.max(1, Math.ceil((list.length - 1) / PAGE_SIZE))))
    } catch (e) {
      setListError(mapNetworkError(e))
    }
  }

  /* ─── إرسال النموذج (إضافة أو تحرير) ─── */
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const t = title.trim()
    if (!t || saving) return
    setSaving(true)
    setFormError(null)
    setFormSuccess(null)

    const fd = new FormData()
    fd.append('title', t)
    fd.append('summary', summary.trim())
    fd.append('body', body.trim())
    fd.append('youtubeUrl', youtubeUrl.trim())

    for (let i = 0; i < 5; i++) {
      const f = files[i]
      if (f) {
        fd.append(`image${i + 1}`, f)
      } else {
        const existing = existingSlots[i]
        if (existing) fd.append(`path${i + 1}`, existing)
      }
    }

    try {
      const url = editId !== null ? apiUrl(`/api/news/${editId}`) : apiUrl('/api/news')
      const method = editId !== null ? 'PUT' : 'POST'
      const r = await fetch(url, { method, body: fd, headers: authHeader() })
      const resBody = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(mapNetworkError(new Error(resBody.error || r.statusText)))
      setFormSuccess(editId !== null ? '✓ تم تحديث الخبر بنجاح' : '✓ تم نشر الخبر بنجاح')
      resetForm()
      await loadList()
    } catch (err) {
      setFormError(mapNetworkError(err))
    } finally {
      setSaving(false)
    }
  }

  const isEditing = editId !== null

  return (
    <div className="news-layout dash dash--wide">

      {/* ─── الرأس ─── */}
      <div className="dash__head" ref={formRef}>
        <p className="news-kicker">لوحة التحكم</p>
        <h1 className="news-page-title">إدارة الأخبار</h1>
        <div className="dash__toolbar">
          <Link className="dash__link" to="/">← العودة للأخبار</Link>
        </div>
      </div>

      {/* ─── عمودان ─── */}
      <div className="dash__cols">

        {/* ── عمود النموذج ── */}
        <section className="dash__form-col">
          <div className="dash__section-head">
            <h2 className="dash__section-title">
              {isEditing ? `تحرير الخبر #${editId}` : 'إضافة خبر جديد'}
            </h2>
            {isEditing && (
              <button type="button" className="dash__btn dash__btn--ghost dash__btn--sm" onClick={resetForm}>
                ✕ إلغاء
              </button>
            )}
          </div>

          <form className="dash__form" onSubmit={handleSubmit} encType="multipart/form-data">
            {formError && <div className="dash__alert dash__alert--err" role="alert">{formError}</div>}
            {formSuccess && <div className="dash__alert dash__alert--ok" role="status">{formSuccess}</div>}

            <label className="dash__label" htmlFor="d-title">
              العنوان <span className="dash__req">*</span>
            </label>
            <input id="d-title" className="dash__input" value={title}
              onChange={(e) => setTitle(e.target.value)} maxLength={500}
              placeholder="عنوان واضح ومختصر" required />

            <label className="dash__label" htmlFor="d-summary">المقدّم</label>
            <input id="d-summary" className="dash__input" value={summary}
              onChange={(e) => setSummary(e.target.value)} maxLength={1000}
              placeholder="سطر يظهر في البطاقات" />

            <label className="dash__label" htmlFor="d-body">النص الكامل</label>
            <textarea id="d-body" className="dash__textarea" value={body}
              onChange={(e) => setBody(e.target.value)} rows={5}
              placeholder="تفاصيل الخبر…" />

            <label className="dash__label" htmlFor="d-youtube">
              رابط يوتيوب
              <span className="dash__hint"> (اختياري)</span>
            </label>
            <input id="d-youtube" className="dash__input" value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..." />

            <fieldset className="dash__fieldset">
              <legend className="dash__legend">الصور (حتى 5)</legend>
              <div className="dash__slots">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={`${fileKey}-${i}`} className="dash__slot">
                    <span className="dash__img-label">صورة {i + 1}</span>

                    {/* صورة موجودة عند التحرير */}
                    {existingSlots[i] && !files[i] && (
                      <div className="dash__existing-thumb">
                        <img src={apiUrl(existingSlots[i]!)} alt="" />
                        <button type="button" className="dash__thumb-remove"
                          onClick={() => setExistingSlots((p) => { const n = [...p]; n[i] = null; return n })}>
                          ✕
                        </button>
                      </div>
                    )}

                    <input type="file" className="dash__file" accept="image/*"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null
                        setFiles((p) => { const n = [...p]; n[i] = f; return n })
                      }} />

                    {previews[i] && (
                      <div className="dash__preview">
                        <img src={previews[i]!} alt="" />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </fieldset>

            <div className="dash__actions">
              <button type="submit" className="dash__btn dash__btn--primary"
                disabled={saving || !title.trim()}>
                {saving ? 'جاري الحفظ…' : isEditing ? 'حفظ التعديلات' : 'نشر الخبر'}
              </button>
              <button type="button" className="dash__btn dash__btn--ghost" onClick={resetForm}>
                {isEditing ? 'إلغاء التحرير' : 'مسح الحقول'}
              </button>
            </div>
          </form>
        </section>

        {/* ── عمود القائمة ── */}
        <section className="dash__list-col">
          <div className="dash__section-head">
            <h2 className="dash__section-title">
              الأخبار {list.length > 0 && <span className="dash__count">{list.length}</span>}
            </h2>
            <button type="button" className="dash__btn dash__btn--ghost dash__btn--sm"
              onClick={loadList} disabled={listLoading}>
              ↻ تحديث
            </button>
          </div>

          {listLoading && (
            <div className="dash__skeleton">
              {[1, 2, 3].map((n) => <div key={n} className="dash__skel-row" />)}
            </div>
          )}

          {listError && <div className="dash__alert dash__alert--err">{listError}</div>}

          {!listLoading && !listError && list.length === 0 && (
            <p className="dash__muted">لا توجد أخبار بعد.</p>
          )}

          {!listLoading && list.length > 0 && (
            <>
              <div className="dash__table-wrap">
                <table className="dash__table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>العنوان</th>
                      <th>التاريخ</th>
                      <th>صور</th>
                      <th>يوتيوب</th>
                      <th>الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedList.map((a) => (
                      <tr key={a.id} className={editId === a.id ? 'dash__row--active' : ''}>
                        <td className="dash__td-id">{a.id}</td>
                        <td className="dash__table-title" title={a.title}>{a.title}</td>
                        <td className="dash__td-date">
                          {new Date(a.publishedAt).toLocaleDateString('ar')}
                        </td>
                        <td className="dash__td-imgs">
                          {a.images.length > 0
                            ? <span className="dash__img-badge">{a.images.length}</span>
                            : <span className="dash__muted">—</span>}
                        </td>
                        <td className="dash__td-yt">
                          {a.youtubeUrl
                            ? <span className="dash__yt-badge" title={a.youtubeUrl}>▶</span>
                            : <span className="dash__muted">—</span>}
                        </td>
                        <td className="dash__table-actions">
                          <Link className="dash__mini" to={`/news/${a.id}`} target="_blank">
                            عرض
                          </Link>
                          <button type="button" className="dash__mini dash__mini--edit"
                            onClick={() => startEdit(a)}>
                            تحرير
                          </button>
                          <button type="button" className="dash__mini dash__mini--danger"
                            onClick={() => void handleDelete(a.id)}>
                            حذف
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* ─── الترقيم ─── */}
              {totalPages > 1 && (
                <div className="dash__pagination">
                  <button className="dash__page-btn" disabled={page === 1}
                    onClick={() => setPage(1)} title="الأولى">«</button>
                  <button className="dash__page-btn" disabled={page === 1}
                    onClick={() => setPage((p) => p - 1)} title="السابقة">‹</button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1)
                    .filter((n) => Math.abs(n - page) <= 2)
                    .map((n) => (
                      <button key={n}
                        className={`dash__page-btn ${n === page ? 'dash__page-btn--active' : ''}`}
                        onClick={() => setPage(n)}>
                        {n}
                      </button>
                    ))}

                  <button className="dash__page-btn" disabled={page === totalPages}
                    onClick={() => setPage((p) => p + 1)} title="التالية">›</button>
                  <button className="dash__page-btn" disabled={page === totalPages}
                    onClick={() => setPage(totalPages)} title="الأخيرة">»</button>
                </div>
              )}
            </>
          )}
        </section>

      </div>
    </div>
  )
}
