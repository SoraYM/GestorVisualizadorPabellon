import { useMemo, useState } from 'react'
import {
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Store,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react'
import { createEphemeralAuthClient, supabase } from '../../lib/supabase'
import { formatearErrorSupabase } from '../../lib/supabaseErrors'

const FILTROS_PROPIETARIO = [
  { id: 'todos', label: 'Todos' },
  { id: 'sin_puesto', label: 'Sin puesto' },
  { id: 'con_puesto', label: 'Con puesto' },
  { id: 'admins', label: 'Admins' },
]

function traducirErrorRegistro(error) {
  const msg = (error?.message || '').toLowerCase()
  if (msg.includes('user already registered') || msg.includes('already been registered')) {
    return 'Este correo ya está registrado.'
  }
  if (msg.includes('password should be at least')) {
    return 'La contraseña debe tener al menos 6 caracteres.'
  }
  return formatearErrorSupabase(error)
}

export default function PropietariosTab({
  session,
  perfiles,
  puestos,
  onRecargar,
  onFeedback,
}) {
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [ocupadoId, setOcupadoId] = useState(null)
  const [confirmarEliminarId, setConfirmarEliminarId] = useState(null)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [editando, setEditando] = useState(null)
  const [nombre, setNombre] = useState('')
  const [correo, setCorreo] = useState('')
  const [password, setPassword] = useState('')
  const [mostrarPassword, setMostrarPassword] = useState(false)
  const [matricula, setMatricula] = useState('')
  const [rol, setRol] = useState('propietario')
  const [guardando, setGuardando] = useState(false)
  const [modalError, setModalError] = useState('')

  const puestoPorPropietario = useMemo(() => {
    const mapa = {}
    for (const p of puestos) {
      if (p.propietario_id) {
        mapa[p.propietario_id] = p
      }
    }
    return mapa
  }, [puestos])

  const perfilesFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()

    return perfiles.filter((p) => {
      const tienePuesto = Boolean(puestoPorPropietario[p.id])

      if (filtro === 'sin_puesto' && (p.rol === 'admin' || tienePuesto)) return false
      if (filtro === 'con_puesto' && !tienePuesto) return false
      if (filtro === 'admins' && p.rol !== 'admin') return false

      if (!q) return true

      return (
        (p.nombre || '').toLowerCase().includes(q) ||
        (p.correo || '').toLowerCase().includes(q) ||
        (p.matricula || '').toLowerCase().includes(q)
      )
    })
  }, [perfiles, puestoPorPropietario, busqueda, filtro])

  const abrirModalNuevo = () => {
    setEditando(null)
    setNombre('')
    setCorreo('')
    setPassword('')
    setMostrarPassword(false)
    setMatricula('')
    setRol('propietario')
    setModalError('')
    setModalAbierto(true)
  }

  const abrirModalEditar = (perfil) => {
    setEditando(perfil)
    setNombre(perfil.nombre || '')
    setCorreo(perfil.correo || '')
    setPassword('')
    setMostrarPassword(false)
    setMatricula(perfil.matricula || '')
    setRol(perfil.rol || 'propietario')
    setModalError('')
    setModalAbierto(true)
  }

  const cerrarModal = () => {
    if (guardando) return
    setModalAbierto(false)
    setEditando(null)
    setModalError('')
  }

  const guardarPropietario = async (e) => {
    e.preventDefault()
    if (guardando) return

    const nombreLimpio = nombre.trim()
    const correoLimpio = correo.trim().toLowerCase()
    const matriculaLimpia = matricula.trim() || null

    if (!nombreLimpio || !correoLimpio) {
      setModalError('El nombre y el correo son obligatorios.')
      return
    }

    if (!editando && password.length < 6) {
      setModalError('La contraseña debe tener al menos 6 caracteres.')
      return
    }

    setModalError('')
    setGuardando(true)

    if (editando) {
      const esMismoAdmin = editando.id === session?.user?.id
      const rolFinal = esMismoAdmin ? editando.rol : rol

      const { data, error } = await supabase
        .from('perfiles')
        .update({
          nombre: nombreLimpio,
          correo: correoLimpio,
          matricula: matriculaLimpia,
          rol: rolFinal,
        })
        .eq('id', editando.id)
        .select()
        .single()

      setGuardando(false)

      if (error) {
        setModalError(formatearErrorSupabase(error))
        return
      }

      setModalAbierto(false)
      setEditando(null)
      await onRecargar()
      onFeedback({
        tipo: 'ok',
        texto: `Perfil de "${data.nombre || data.correo}" actualizado.`,
      })
      return
    }

    // Crear cuenta nueva sin cerrar la sesión del administrador
    const ephemeral = createEphemeralAuthClient()
    const { data: authData, error: authError } = await ephemeral.auth.signUp({
      email: correoLimpio,
      password,
      options: {
        data: {
          nombre: nombreLimpio,
          matricula: matriculaLimpia,
        },
      },
    })

    if (authError) {
      setGuardando(false)
      setModalError(traducirErrorRegistro(authError))
      return
    }

    if (
      !authData?.user ||
      (Array.isArray(authData.user.identities) && authData.user.identities.length === 0)
    ) {
      setGuardando(false)
      setModalError('Este correo ya está registrado en el sistema.')
      return
    }

    const { data: perfilData, error: perfilError } = await supabase
      .from('perfiles')
      .upsert(
        {
          id: authData.user.id,
          nombre: nombreLimpio,
          correo: correoLimpio,
          matricula: matriculaLimpia,
          rol,
        },
        { onConflict: 'id' }
      )
      .select()
      .single()

    setGuardando(false)

    if (perfilError) {
      setModalError(formatearErrorSupabase(perfilError))
      return
    }

    setModalAbierto(false)
    await onRecargar()
    onFeedback({
      tipo: 'ok',
      texto: authData.session
        ? `Cuenta "${perfilData.nombre || perfilData.correo}" creada.`
        : `Cuenta "${perfilData.nombre || perfilData.correo}" creada (requiere confirmar correo si la verificación está activa en Supabase).`,
    })
  }

  const eliminarPropietario = async (perfil) => {
    if (ocupadoId || perfil.id === session?.user?.id) return

    onFeedback(null)
    setOcupadoId(perfil.id)

    const { error: rpcError } = await supabase.rpc('admin_eliminar_usuario', {
      p_user_id: perfil.id,
    })

    if (!rpcError) {
      setOcupadoId(null)
      setConfirmarEliminarId(null)
      await onRecargar()
      onFeedback({
        tipo: 'ok',
        texto: `Usuario "${perfil.nombre || perfil.correo}" eliminado.`,
      })
      return
    }

    const faltaRpc =
      rpcError.code === 'PGRST202' ||
      rpcError.code === '42883' ||
      (rpcError.message || '').toLowerCase().includes('admin_eliminar_usuario')

    if (!faltaRpc) {
      setOcupadoId(null)
      setConfirmarEliminarId(null)
      onFeedback({ tipo: 'error', texto: formatearErrorSupabase(rpcError) })
      return
    }

    // Respaldo: elimina el perfil si el RPC aún no está instalado en Supabase
    const { data, error } = await supabase
      .from('perfiles')
      .delete()
      .eq('id', perfil.id)
      .select('id')

    setOcupadoId(null)
    setConfirmarEliminarId(null)

    if (error) {
      onFeedback({ tipo: 'error', texto: formatearErrorSupabase(error) })
      return
    }

    if (!data || data.length === 0) {
      onFeedback({
        tipo: 'error',
        texto: 'No se eliminó el perfil (0 filas afectadas; revisa los permisos RLS).',
      })
      return
    }

    await onRecargar()
    onFeedback({
      tipo: 'ok',
      texto: `Perfil "${perfil.nombre || perfil.correo}" eliminado. Instala la función SQL admin_eliminar_usuario para borrarlo también de Auth.`,
    })
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-900">
          Dueños y usuarios ({perfilesFiltrados.length})
        </h2>
        <button
          type="button"
          onClick={abrirModalNuevo}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold active:scale-95 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo dueño</span>
        </button>
      </div>

      {/* Buscador y filtros */}
      <div className="space-y-2">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, correo o matrícula..."
            className="w-full pl-10 pr-9 py-2.5 text-sm bg-white rounded-2xl border border-slate-200 focus:border-blue-500 focus:outline-none"
          />
          {busqueda && (
            <button
              type="button"
              onClick={() => setBusqueda('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {FILTROS_PROPIETARIO.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltro(f.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                filtro === f.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-600'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {perfilesFiltrados.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-6 text-center space-y-1">
          <Users className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            No hay usuarios que coincidan
          </p>
          <p className="text-xs text-slate-500">
            Cambia el filtro o toca “Nuevo dueño” para registrar uno.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {perfilesFiltrados.map((p) => {
            const esYo = p.id === session?.user?.id
            const puesto = puestoPorPropietario[p.id]
            const ocupado = ocupadoId === p.id
            const confirmando = confirmarEliminarId === p.id

            return (
              <div
                key={p.id}
                className="bg-white rounded-3xl border border-slate-200 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        p.rol === 'admin'
                          ? 'bg-indigo-100 text-indigo-700'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {p.rol === 'admin' ? (
                        <ShieldCheck className="w-5 h-5" />
                      ) : (
                        <User className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="font-bold text-sm text-slate-900 truncate">
                          {p.nombre || 'Sin nombre'}
                        </p>
                        {esYo && (
                          <span className="px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-bold shrink-0">
                            Tú
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 truncate">{p.correo}</p>
                      {p.matricula && (
                        <p className="text-[11px] text-slate-400">
                          Matrícula: {p.matricula}
                        </p>
                      )}
                    </div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize shrink-0 ${
                      p.rol === 'admin'
                        ? 'bg-indigo-100 text-indigo-800'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {p.rol}
                  </span>
                </div>

                {/* Estado de puesto asignado */}
                <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-2xl bg-slate-50 border border-slate-100">
                  <Store className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  {puesto ? (
                    <span className="text-slate-700 font-medium truncate">
                      Puesto: <strong className="text-slate-900">{puesto.nombre}</strong>
                      {puesto.mesa
                        ? ` · Sitio ${puesto.mesa.fila}${puesto.mesa.columna}`
                        : ''}
                    </span>
                  ) : (
                    <span className="text-slate-500">Sin puesto asignado</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => abrirModalEditar(p)}
                    className="flex-1 py-2 px-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-60"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>

                  {!esYo &&
                    (confirmando ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => eliminarPropietario(p)}
                          className="py-2 px-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold active:scale-95 disabled:opacity-60"
                        >
                          ¿Confirmar?
                        </button>
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() => setConfirmarEliminarId(null)}
                          className="py-2 px-2 rounded-xl bg-slate-100 text-slate-600 text-xs font-semibold"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={ocupado}
                        onClick={() => setConfirmarEliminarId(p.id)}
                        aria-label={`Eliminar a ${p.nombre || p.correo}`}
                        className="py-2 px-3 rounded-xl bg-rose-50 text-rose-600 text-xs font-semibold inline-flex items-center justify-center active:scale-95 disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Bottom-sheet modal Crear / Editar */}
      {modalAbierto && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 flex items-end justify-center"
          onClick={cerrarModal}
        >
          <div
            className="w-full max-w-md bg-white rounded-t-3xl max-h-[88vh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1.5 rounded-full bg-slate-300" />
            </div>

            <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900">
                {editando ? 'Editar usuario' : 'Nuevo propietario'}
              </h3>
              <button
                type="button"
                onClick={cerrarModal}
                className="p-2 rounded-full bg-slate-100 text-slate-600 active:scale-95"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={guardarPropietario}
              className="overflow-y-auto px-5 py-4 space-y-3.5"
            >
              <div className="space-y-1">
                <label
                  htmlFor="prop-nombre"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Nombre completo
                </label>
                <input
                  id="prop-nombre"
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. María López"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="prop-correo"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Correo electrónico
                </label>
                <input
                  id="prop-correo"
                  type="email"
                  inputMode="email"
                  required
                  value={correo}
                  onChange={(e) => setCorreo(e.target.value)}
                  placeholder="vendedor3@demo.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                />
                {editando && (
                  <p className="text-[11px] text-slate-400">
                    Actualiza el correo mostrado en el perfil (el acceso Auth conserva el
                    correo original de registro).
                  </p>
                )}
              </div>

              {!editando && (
                <div className="space-y-1">
                  <label
                    htmlFor="prop-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Contraseña inicial (mín. 6 caracteres)
                  </label>
                  <div className="relative">
                    <input
                      id="prop-password"
                      type={mostrarPassword ? 'text' : 'password'}
                      minLength={6}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-3.5 pr-11 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setMostrarPassword((v) => !v)}
                      aria-label={mostrarPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500"
                    >
                      {mostrarPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="prop-matricula"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Matrícula / ID (opcional)
                </label>
                <input
                  id="prop-matricula"
                  type="text"
                  value={matricula}
                  onChange={(e) => setMatricula(e.target.value)}
                  placeholder="Ej. A01234567"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700">Rol</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['propietario', 'admin']).map((r) => {
                    const deshabilitado =
                      Boolean(editando && editando.id === session?.user?.id)
                    return (
                      <button
                        key={r}
                        type="button"
                        disabled={deshabilitado}
                        onClick={() => setRol(r)}
                        className={`py-2.5 rounded-xl text-xs font-bold capitalize border disabled:opacity-60 ${
                          rol === r
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        {r}
                      </button>
                    )
                  })}
                </div>
                {editando && editando.id === session?.user?.id && (
                  <p className="text-[11px] text-slate-400">
                    No puedes cambiar tu propio rol de administrador.
                  </p>
                )}
              </div>

              {modalError && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {modalError}
                </div>
              )}

              <div className="pt-1 pb-2">
                <button
                  type="submit"
                  disabled={guardando}
                  className="w-full py-3.5 rounded-2xl bg-blue-600 text-white text-sm font-bold active:scale-95 transition disabled:opacity-60"
                >
                  {guardando
                    ? 'Guardando...'
                    : editando
                      ? 'Guardar cambios'
                      : 'Crear propietario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
