import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, EyeOff, LogIn, Store } from 'lucide-react'
import { supabase } from '../lib/supabase'

function traducirErrorAuth(message) {
  if (!message) return 'No se pudo iniciar sesión. Intenta de nuevo.'
  if (message.includes('Invalid login credentials')) {
    return 'Correo o contraseña incorrectos.'
  }
  if (message.includes('Email not confirmed')) {
    return 'Tu correo aún no ha sido confirmado.'
  }
  return message
}

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mostrarPassword, setMostrarPassword] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (enviando) return

    setErrorMsg('')
    setEnviando(true)

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (error) {
        setErrorMsg(traducirErrorAuth(error.message))
      }
    } catch {
      setErrorMsg('Error de red al intentar iniciar sesión.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="min-h-screen pb-24 max-w-md mx-auto bg-slate-50 px-4 flex flex-col justify-center">
      <div className="mb-6 text-center space-y-2">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-sm">
          <Store className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-extrabold text-slate-900">Pabellón CU</h1>
        <p className="text-sm text-slate-500">
          Acceso para propietarios y administradores
        </p>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="login-email"
              className="block text-xs font-semibold text-slate-700"
            >
              Correo electrónico
            </label>
            <input
              id="login-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vendedor@demo.com"
              className="w-full px-3.5 py-3 text-sm bg-slate-100 rounded-2xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-slate-700"
            >
              Contraseña
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={mostrarPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-3.5 pr-11 py-3 text-sm bg-slate-100 rounded-2xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setMostrarPassword((v) => !v)}
                aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800"
              >
                {mostrarPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={enviando}
            className="w-full py-3.5 rounded-2xl bg-blue-600 text-white text-sm font-bold flex items-center justify-center gap-2 active:scale-95 transition disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" />
            <span>{enviando ? 'Entrando...' : 'Iniciar sesión'}</span>
          </button>
        </form>
      </div>

      <div className="mt-5 text-center">
        <Link
          to="/"
          className="text-xs font-semibold text-slate-500 hover:text-blue-600"
        >
          Volver al mapa público
        </Link>
      </div>
    </div>
  )
}
