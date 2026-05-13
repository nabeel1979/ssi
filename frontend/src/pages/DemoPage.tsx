import { useCallback, useEffect, useState } from 'react'
import '../App.css'

type Item = {
  Id: number
  Name: string
  CreatedAt: string
}

type Contact = {
  Id: number
  Email: string
  Phone: string
  CreatedAt: string
}

type Health = {
  status: string
  database?: string
  message?: string
}

export default function DemoPage() {
  const [items, setItems] = useState<Item[]>([])
  const [contacts, setContacts] = useState<Contact[]>([])
  const [health, setHealth] = useState<Health | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [saving, setSaving] = useState(false)
  const [savingContact, setSavingContact] = useState(false)

  const loadHealth = useCallback(async () => {
    const r = await fetch('/api/health')
    setHealth(await r.json())
  }, [])

  const loadItems = useCallback(async () => {
    setError(null)
    const r = await fetch('/api/items')
    if (!r.ok) {
      const body = await r.json().catch(() => ({}))
      throw new Error(body.error || r.statusText)
    }
    const data: Item[] = await r.json()
    setItems(data)
  }, [])

  const loadContacts = useCallback(async () => {
    const r = await fetch('/api/contacts')
    if (!r.ok) {
      const body = await r.json().catch(() => ({}))
      throw new Error(body.error || r.statusText)
    }
    const data: Contact[] = await r.json()
    setContacts(data)
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        await Promise.all([loadHealth(), loadItems(), loadContacts()])
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'تعذر تحميل البيانات')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [loadHealth, loadItems, loadContacts])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || saving) return
    setSaving(true)
    setError(null)
    try {
      const r = await fetch('/api/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed }),
      })
      const body = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(body.error || r.statusText)
      setName('')
      await Promise.all([loadItems(), loadHealth()])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'فشل الحفظ')
    } finally {
      setSaving(false)
    }
  }

  async function handleContactSubmit(e: React.FormEvent) {
    e.preventDefault()
    const em = email.trim()
    const ph = phone.trim()
    if (!em || !ph || savingContact) return
    setSavingContact(true)
    setError(null)
    try {
      const r = await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: em, phone: ph }),
      })
      const body = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(body.error || r.statusText)
      setEmail('')
      setPhone('')
      await Promise.all([loadContacts(), loadHealth()])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'فشل حفظ جهة الاتصال')
    } finally {
      setSavingContact(false)
    }
  }

  return (
    <main className="app">
      <header className="app__header">
        <h1>تطبيق ويب + SQL Server</h1>
        <p className="app__subtitle">
          واجهة React، خادم Node (Express)، وقاعدة بيانات Microsoft SQL Server
        </p>
        {health && (
          <p
            className={
              health.status === 'ok' ? 'app__badge app__badge--ok' : 'app__badge app__badge--warn'
            }
          >
            الخادم: {health.status}
            {health.database && ` · قاعدة البيانات: ${health.database}`}
            {health.message && ` — ${health.message}`}
          </p>
        )}
      </header>

      <section className="app__panel">
        <h2>إضافة عنصر</h2>
        <form className="app__form" onSubmit={handleSubmit}>
          <label htmlFor="name">الاسم</label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="مثال: مهمة جديدة"
            maxLength={200}
            autoComplete="off"
          />
          <button type="submit" disabled={saving || !name.trim()}>
            {saving ? 'جاري الحفظ…' : 'حفظ'}
          </button>
        </form>
      </section>

      <section className="app__panel">
        <h2>البريد ورقم الهاتف</h2>
        <form className="app__form" onSubmit={handleContactSubmit}>
          <label htmlFor="email">البريد الإلكتروني</label>
          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
            maxLength={320}
            autoComplete="email"
          />
          <label htmlFor="phone">رقم الهاتف</label>
          <input
            id="phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="مثال: 966501234567"
            maxLength={50}
            autoComplete="tel"
          />
          <button type="submit" disabled={savingContact || !email.trim() || !phone.trim()}>
            {savingContact ? 'جاري الحفظ…' : 'حفظ جهة الاتصال'}
          </button>
        </form>
      </section>

      <section className="app__panel">
        <h2>القائمة</h2>
        {loading && <p className="app__muted">جاري التحميل…</p>}
        {error && <p className="app__error">{error}</p>}
        {!loading && !error && items.length === 0 && (
          <p className="app__muted">لا توجد عناصر بعد. أضف واحداً من النموذج أعلاه.</p>
        )}
        {!loading && items.length > 0 && (
          <ul className="app__list">
            {items.map((row) => (
              <li key={row.Id}>
                <span className="app__list-name">{row.Name}</span>
                <time className="app__list-time" dateTime={row.CreatedAt}>
                  {new Date(row.CreatedAt).toLocaleString('ar')}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="app__panel">
        <h2>جهات الاتصال (البريد والهاتف)</h2>
        {!loading && !error && contacts.length === 0 && (
          <p className="app__muted">لا توجد سجلات بعد.</p>
        )}
        {!loading && contacts.length > 0 && (
          <ul className="app__list app__list--contacts">
            {contacts.map((row) => (
              <li key={row.Id}>
                <div className="app__contact-main">
                  <span className="app__list-name">{row.Email}</span>
                  <span className="app__contact-phone">{row.Phone}</span>
                </div>
                <time className="app__list-time" dateTime={row.CreatedAt}>
                  {new Date(row.CreatedAt).toLocaleString('ar')}
                </time>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
