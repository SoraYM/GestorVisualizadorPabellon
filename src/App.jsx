import { useEffect, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { supabase } from './lib/supabase'
import BottomNav from './components/BottomNav'
import PublicMap from './pages/PublicMap'
import Explore from './pages/Explore'
import Login from './pages/Login'
import OwnerDashboard from './pages/OwnerDashboard'
import AdminDashboard from './pages/AdminDashboard'

function ProtectedRoute({ loading, session, perfil, allowedRoles, children }) {
  if (loading) {
    return (
      <div className="min-h-screen pb-24 max-w-md mx-auto flex items-center justify-center p-6 text-sm text-slate-500">
        Verificando sesión...
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/login" replace />
  }

  if (!perfil) {
    return (
      <div className="min-h-screen pb-24 max-w-md mx-auto flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-3 w-full">
          <p className="text-sm font-bold text-slate-900">
            No se encontró tu perfil de usuario
          </p>
          <p className="text-xs text-slate-500">
            Cierra sesión e intenta entrar de nuevo, o contacta al administrador.
          </p>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => supabase.auth.signOut()}
              className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
            >
              Cerrar sesión
            </button>
            <Link
              to="/"
              className="flex-1 py-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
            >
              Ir al mapa
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (!allowedRoles.includes(perfil.rol)) {
    const destino =
      perfil.rol === 'admin'
        ? '/admin'
        : perfil.rol === 'propietario'
          ? '/mi-puesto'
          : '/'
    return <Navigate to={destino} replace />
  }

  return children
}

export default function App() {
  const [authState, setAuthState] = useState({
    loading: true,
    session: null,
    perfil: null,
  })

  useEffect(() => {
    let active = true

    const syncSession = async (nextSession) => {
      if (!active) return

      if (!nextSession?.user?.id) {
        setAuthState({ loading: false, session: null, perfil: null })
        return
      }

      const { data } = await supabase
        .from('perfiles')
        .select('*')
        .eq('id', nextSession.user.id)
        .maybeSingle()

      if (!active) return

      setAuthState({
        loading: false,
        session: nextSession,
        perfil: data || null,
      })
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      syncSession(session)
    })

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        setTimeout(() => {
          syncSession(nextSession)
        }, 0)
      }
    )

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  const { loading, session, perfil } = authState

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<PublicMap />} />
        <Route path="/explorar" element={<Explore />} />
        <Route
          path="/login"
          element={
            !loading && session && perfil ? (
              <Navigate
                to={perfil.rol === 'admin' ? '/admin' : '/mi-puesto'}
                replace
              />
            ) : (
              <Login />
            )
          }
        />
        <Route
          path="/mi-puesto"
          element={
            <ProtectedRoute
              loading={loading}
              session={session}
              perfil={perfil}
              allowedRoles={['propietario']}
            >
              <OwnerDashboard session={session} perfil={perfil} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute
              loading={loading}
              session={session}
              perfil={perfil}
              allowedRoles={['admin']}
            >
              <AdminDashboard session={session} perfil={perfil} />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <BottomNav session={session} perfil={perfil} />
    </BrowserRouter>
  )
}
