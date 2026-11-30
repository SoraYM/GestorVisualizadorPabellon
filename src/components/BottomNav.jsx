import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Compass, Map, Store, ShieldCheck, LogIn, LogOut } from 'lucide-react'
import { supabase } from '../lib/supabase'

export default function BottomNav({ session, perfil }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()

  const itemClass = (active) =>
    `flex flex-col items-center justify-center gap-0.5 flex-1 py-2 text-xs font-medium transition-colors ${
      active ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
    }`

  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200">
      <div className="max-w-md mx-auto flex items-center h-16 px-2">
        <Link to="/" className={itemClass(pathname === '/')}>
          <Map className="w-5 h-5" />
          <span>Mapa</span>
        </Link>

        <Link to="/explorar" className={itemClass(pathname === '/explorar')}>
          <Compass className="w-5 h-5" />
          <span>Explorar</span>
        </Link>

        {perfil?.rol === 'propietario' && (
          <Link to="/mi-puesto" className={itemClass(pathname === '/mi-puesto')}>
            <Store className="w-5 h-5" />
            <span>Mi puesto</span>
          </Link>
        )}

        {perfil?.rol === 'admin' && (
          <Link to="/admin" className={itemClass(pathname === '/admin')}>
            <ShieldCheck className="w-5 h-5" />
            <span>Admin</span>
          </Link>
        )}

        {!session ? (
          <Link to="/login" className={itemClass(pathname === '/login')}>
            <LogIn className="w-5 h-5" />
            <span>Entrar</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={async () => {
              await supabase.auth.signOut()
              navigate('/', { replace: true })
            }}
            className="flex flex-col items-center justify-center gap-0.5 flex-1 py-2 text-xs font-medium text-rose-600"
          >
            <LogOut className="w-5 h-5" />
            <span>Salir</span>
          </button>
        )}
      </div>
    </nav>
  )
}