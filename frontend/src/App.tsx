import { BrowserRouter, NavLink, Route, Routes, useNavigate } from 'react-router-dom'
import DashboardNews from './pages/DashboardNews'
import DashboardUsers from './pages/DashboardUsers'
import LoginPage from './pages/LoginPage'
import NewsDetail from './pages/NewsDetail'
import NewsHome from './pages/NewsHome'
import ProtectedRoute from './components/ProtectedRoute'
import { AuthProvider, useAuth } from './context/AuthContext'
import './App.css'

function SiteHeader() {
  const { user, logout, isAdmin } = useAuth()
  const navigate = useNavigate()

  function handleLogout() {
    logout()
    navigate('/login')
  }

  return (
    <header className="site-header">
      <NavLink className="site-header__brand" to="/">موقع الأخبار</NavLink>
      <nav className="site-header__nav">
        <NavLink to="/" end>الرئيسية</NavLink>
        {user && <NavLink to="/dashboard">لوحة الأخبار</NavLink>}
        {isAdmin && <NavLink to="/users">المستخدمون</NavLink>}
        {user ? (
          <span className="site-header__user">
            <span className="site-header__user-name">{user.fullName || user.username}</span>
            <button className="site-header__logout" onClick={handleLogout}>خروج</button>
          </span>
        ) : (
          <NavLink to="/login" className="site-header__login-btn">دخول</NavLink>
        )}
      </nav>
    </header>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <SiteHeader />
        <Routes>
          <Route path="/" element={<NewsHome />} />
          <Route path="/news/:id" element={<NewsDetail />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/dashboard" element={
            <ProtectedRoute><DashboardNews /></ProtectedRoute>
          } />
          <Route path="/users" element={
            <ProtectedRoute adminOnly><DashboardUsers /></ProtectedRoute>
          } />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
