import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { apiUrl } from '../api'
import './auth.css'

type UserRow = {
  id: number
  username: string
  fullName: string | null
  role: string
  createdAt: string
  isActive: boolean
}

export default function DashboardUsers() {
  const { token, user: me } = useAuth()

  const [list, setList] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [listErr, setListErr] = useState<string | null>(null)

  const [editId, setEditId] = useState<number | null>(null)
  const [username, setUsername] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<'admin' | 'editor'>('editor')
  const [isActive, setIsActive] = useState(true)

  const [saving, setSaving] = useState(false)
  const [formErr, setFormErr] = useState<string | null>(null)
  const [formOk, setFormOk] = useState<string | null>(null)

  const formRef = useRef<HTMLDivElement>(null)

  const headers = { Authorization: `Bearer ${token}` }

  const loadList = useCallback(async () => {
    setLoading(true)
    setListErr(null)
    try {
      const r = await fetch(apiUrl('/api/users'), { headers })
      const data = await r.json().catch(() => [])
      if (!r.ok) throw new Error(data.error || r.statusText)
      setList(data as UserRow[])
    } catch (e) {
      setListErr(e instanceof Error ? e.message : 'تعذر التحميل')
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => { loadList() }, [loadList])

  function resetForm() {
    setEditId(null)
    setUsername('')
    setFullName('')
    setPassword('')
    setRole('editor')
    setIsActive(true)
    setFormErr(null)
    setFormOk(null)
  }

  function startEdit(u: UserRow) {
    setEditId(u.id)
    setUsername(u.username)
    setFullName(u.fullName ?? '')
    setPassword('')
    setRole(u.role as 'admin' | 'editor')
    setIsActive(u.isActive)
    setFormErr(null)
    setFormOk(null)
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (saving) return
    setSaving(true)
    setFormErr(null)
    setFormOk(null)

    try {
      let r: Response
      if (editId !== null) {
        r = await fetch(apiUrl(`/api/users/${editId}`), {
          method: 'PUT',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: fullName.trim() || null,
            role,
            isActive,
            password: password || undefined,
          }),
        })
      } else {
        if (!username.trim() || !password) {
          setFormErr('اسم المستخدم وكلمة المرور مطلوبان')
          setSaving(false)
          return
        }
        r = await fetch(apiUrl('/api/users'), {
          method: 'POST',
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: username.trim(), password, fullName: fullName.trim() || null, role }),
        })
      }
      const body = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(body.error || r.statusText)
      setFormOk(editId !== null ? '✓ تم تحديث المستخدم' : '✓ تم إنشاء المستخدم')
      resetForm()
      await loadList()
    } catch (err) {
      setFormErr(err instanceof Error ? err.message : 'حدث خطأ')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm('حذف هذا المستخدم نهائياً؟')) return
    try {
      const r = await fetch(apiUrl(`/api/users/${id}`), { method: 'DELETE', headers })
      const body = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(body.error || r.statusText)
      if (editId === id) resetForm()
      await loadList()
    } catch (err) {
      setListErr(err instanceof Error ? err.message : 'فشل الحذف')
    }
  }

  const isEditing = editId !== null

  return (
    <div className="users-page">
      <div className="users-head">
        <h1>إدارة المستخدمين</h1>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Link className="users-mini" to="/dashboard">← الأخبار</Link>
          <Link className="users-mini" to="/">الرئيسية</Link>
        </div>
      </div>

      {/* ─── نموذج الإضافة / التحرير ─── */}
      <div className="users-form-card" ref={formRef}>
        <h2>{isEditing ? `تحرير المستخدم: ${username}` : 'إضافة مستخدم جديد'}</h2>

        {formErr && <div className="users-alert users-alert--err">{formErr}</div>}
        {formOk  && <div className="users-alert users-alert--ok">{formOk}</div>}

        <form className="users-form" onSubmit={handleSubmit}>
          {!isEditing && (
            <label>
              اسم المستخدم <span style={{ color: 'red' }}>*</span>
              <input value={username} onChange={(e) => setUsername(e.target.value)}
                placeholder="username" required disabled={isEditing} />
            </label>
          )}

          <label>
            الاسم الكامل
            <input value={fullName} onChange={(e) => setFullName(e.target.value)}
              placeholder="محمد أحمد" />
          </label>

          <label>
            كلمة المرور {!isEditing && <span style={{ color: 'red' }}>*</span>}
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder={isEditing ? 'اتركها فارغة للإبقاء على القديمة' : 'كلمة مرور قوية'}
              required={!isEditing} />
          </label>

          <label>
            الصلاحية
            <select value={role} onChange={(e) => setRole(e.target.value as 'admin' | 'editor')}>
              <option value="editor">محرر</option>
              <option value="admin">مدير</option>
            </select>
          </label>

          {isEditing && (
            <label style={{ flexDirection: 'row', alignItems: 'center', gap: '0.5rem' }}>
              <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
              الحساب مفعّل
            </label>
          )}

          <div className="users-form-actions users-form-full">
            <button type="submit" className="users-btn users-btn--primary" disabled={saving}>
              {saving ? 'جاري الحفظ…' : isEditing ? 'حفظ التعديلات' : 'إنشاء المستخدم'}
            </button>
            {isEditing && (
              <button type="button" className="users-btn users-btn--ghost" onClick={resetForm}>
                إلغاء
              </button>
            )}
          </div>
        </form>
      </div>

      {/* ─── جدول المستخدمين ─── */}
      {loading && <p style={{ color: 'var(--text-muted)' }}>جاري التحميل…</p>}
      {listErr && <div className="users-alert users-alert--err">{listErr}</div>}

      {!loading && list.length > 0 && (
        <div className="users-table-wrap">
          <table className="users-table">
            <thead>
              <tr>
                <th>#</th>
                <th>اسم المستخدم</th>
                <th>الاسم الكامل</th>
                <th>الصلاحية</th>
                <th>الحالة</th>
                <th>تاريخ الإنشاء</th>
                <th>الإجراءات</th>
              </tr>
            </thead>
            <tbody>
              {list.map((u) => (
                <tr key={u.id} className={editId === u.id ? 'users-row--active' : ''}>
                  <td style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>{u.id}</td>
                  <td style={{ fontWeight: 600 }}>
                    {u.username}
                    {u.id === me?.id && <span style={{ color: 'var(--news-accent)', fontSize: '0.78rem', marginRight: '0.4rem' }}>(أنت)</span>}
                  </td>
                  <td>{u.fullName ?? <span style={{ color: 'var(--text-muted)' }}>—</span>}</td>
                  <td>
                    <span className={`users-role users-role--${u.role}`}>
                      {u.role === 'admin' ? 'مدير' : 'محرر'}
                    </span>
                  </td>
                  <td>
                    <span className={`users-status users-status--${u.isActive ? 'on' : 'off'}`} />
                    {' '}{u.isActive ? 'مفعّل' : 'معطّل'}
                  </td>
                  <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {new Date(u.createdAt).toLocaleDateString('ar')}
                  </td>
                  <td style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                    <button type="button" className="users-mini" onClick={() => startEdit(u)}>تحرير</button>
                    {u.id !== me?.id && (
                      <button type="button" className="users-mini users-mini--danger"
                        onClick={() => void handleDelete(u.id)}>
                        حذف
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && list.length === 0 && !listErr && (
        <p style={{ color: 'var(--text-muted)' }}>لا يوجد مستخدمون بعد.</p>
      )}
    </div>
  )
}
