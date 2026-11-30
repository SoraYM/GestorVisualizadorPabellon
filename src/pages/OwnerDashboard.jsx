import { useEffect, useMemo, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Lock,
  MapPin,
  PauseCircle,
  Pencil,
  Plus,
  Store,
  Trash2,
  X,
  XCircle,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  DIAS_CORTO,
  estaEnHorario,
  formatearHorario,
  fueActualizadoEnTurnoActual,
  obtenerEstadoEfectivo,
} from '../lib/horarios'

const CATEGORIAS_SUGERIDAS = ['Comida', 'Bebidas', 'Postres', 'Snacks', 'Accesorios']

const ESTADOS_PUESTO = [
  {
    id: 'abierto',
    label: 'Abierto',
    Icon: CheckCircle2,
    activoClass: 'bg-emerald-600 border-emerald-600 text-white shadow-sm',
    inactivoClass: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  },
  {
    id: 'pausado',
    label: 'Pausado',
    Icon: PauseCircle,
    activoClass: 'bg-amber-500 border-amber-500 text-white shadow-sm',
    inactivoClass: 'bg-amber-50 border-amber-200 text-amber-800',
  },
  {
    id: 'cerrado',
    label: 'Cerrado',
    Icon: XCircle,
    activoClass: 'bg-slate-800 border-slate-800 text-white shadow-sm',
    inactivoClass: 'bg-slate-100 border-slate-200 text-slate-700',
  },
]

const BADGE_PUESTO = {
  abierto: 'bg-emerald-100 text-emerald-800',
  pausado: 'bg-amber-100 text-amber-800',
  cerrado: 'bg-slate-200 text-slate-700',
}

const BADGE_ARTICULO = {
  disponible: 'bg-emerald-100 text-emerald-800',
  agotado: 'bg-rose-100 text-rose-700',
  oculto: 'bg-slate-200 text-slate-700',
}

const LABEL_ARTICULO = {
  disponible: 'Disponible',
  agotado: 'Agotado',
  oculto: 'Oculto',
}

function formatearErrorSupabase(error) {
  if (!error) return 'Ocurrió un error inesperado.'
  if (error.code === 'PGRST116') {
    return 'No se guardó el cambio (0 filas afectadas; revisa los permisos RLS en Supabase).'
  }
  return error.message
}

export default function OwnerDashboard({ session, perfil }) {
  const [puesto, setPuesto] = useState(null)
  const [categoriasBd, setCategoriasBd] = useState([])
  const [cargando, setCargando] = useState(true)
  const [feedback, setFeedback] = useState(null)
  const [ahora, setAhora] = useState(() => new Date())

  const [guardandoEstado, setGuardandoEstado] = useState(false)
  const [editorPuestoAbierto, setEditorPuestoAbierto] = useState(false)
  const [guardandoPuesto, setGuardandoPuesto] = useState(false)

  const [nombre, setNombre] = useState('')
  const [categoria, setCategoria] = useState('')
  const [descripcion, setDescripcion] = useState('')
  const [imagenUrl, setImagenUrl] = useState('')

  const [togglingArtId, setTogglingArtId] = useState(null)
  const [confirmarEliminarId, setConfirmarEliminarId] = useState(null)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [articuloEditando, setArticuloEditando] = useState(null)
  const [artNombre, setArtNombre] = useState('')
  const [artPrecio, setArtPrecio] = useState('')
  const [artDescripcion, setArtDescripcion] = useState('')
  const [artEstado, setArtEstado] = useState('disponible')
  const [artImagenUrl, setArtImagenUrl] = useState('')
  const [artError, setArtError] = useState('')
  const [guardandoArticulo, setGuardandoArticulo] = useState(false)

  useEffect(() => {
    let active = true
    const userId = session?.user?.id
    if (!userId) return

    Promise.all([
      supabase
        .from('puestos')
        .select('*, mesa:mesas(*), horario:horarios(*), articulos(*)')
        .eq('propietario_id', userId)
        .maybeSingle(),
      supabase
        .from('categorias')
        .select('id, nombre, activa')
        .eq('activa', true)
        .order('nombre'),
    ]).then(([resPuesto, resCat]) => {
      if (!active) return
      if (resPuesto.error) {
        setFeedback({ tipo: 'error', texto: resPuesto.error.message })
      } else {
        const data = resPuesto.data || null
        setPuesto(data)
        if (data) {
          setNombre(data.nombre || '')
          setCategoria(data.categoria || '')
          setDescripcion(data.descripcion || '')
          setImagenUrl(data.imagen_url || '')
        }
      }

      if (!resCat.error && resCat.data) {
        setCategoriasBd(resCat.data)
      }

      setCargando(false)
    })

    return () => {
      active = false
    }
  }, [session?.user?.id])

  useEffect(() => {
    const actualizar = () => setAhora(new Date())
    const id = setInterval(actualizar, 30000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        actualizar()
      }
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  useEffect(() => {
    if (!puesto || puesto.estado === 'cerrado' || estaEnHorario(puesto.horario, ahora)) {
      return undefined
    }

    let active = true
    supabase
      .from('puestos')
      .update({ estado: 'cerrado' })
      .eq('id', puesto.id)
      .select()
      .single()
      .then(({ data, error }) => {
        if (!active || error || !data) return
        setPuesto((prev) => (prev ? { ...prev, ...data } : prev))
      })

    return () => {
      active = false
    }
  }, [puesto, ahora])

  const opcionesCategoria = useMemo(() => {
    const nombres = categoriasBd.map((c) => c.nombre)
    if (nombres.length === 0) return []
    const actual = categoria.trim()
    if (actual && !nombres.includes(actual)) {
      return [actual, ...nombres]
    }
    return nombres
  }, [categoriasBd, categoria])

  const enHorario = estaEnHorario(puesto?.horario, ahora)
  const estadoEfectivo = obtenerEstadoEfectivo(puesto, ahora)

  const articulosOrdenados = useMemo(() => {
    return [...(puesto?.articulos || [])].sort((a, b) =>
      a.nombre.localeCompare(b.nombre, 'es')
    )
  }, [puesto?.articulos])

  const cambiarEstadoPuesto = async (nuevoEstado) => {
    if (!puesto || guardandoEstado || estadoEfectivo === nuevoEstado) return

    if (
      (nuevoEstado === 'abierto' || nuevoEstado === 'pausado') &&
      !estaEnHorario(puesto.horario, new Date())
    ) {
      setFeedback({
        tipo: 'error',
        texto: 'No puedes abrir ni pausar tu puesto fuera de tu horario de atención.',
      })
      return
    }

    setFeedback(null)
    setGuardandoEstado(true)

    const { data, error } = await supabase
      .from('puestos')
      .update({ estado: nuevoEstado })
      .eq('id', puesto.id)
      .select()
      .single()

    setGuardandoEstado(false)

    if (error) {
      setFeedback({ tipo: 'error', texto: formatearErrorSupabase(error) })
      return
    }

    setPuesto((prev) => (prev ? { ...prev, ...data } : prev))
    setFeedback({ tipo: 'ok', texto: `Puesto marcado como ${data.estado}.` })
  }

  const guardarDatosPuesto = async (e) => {
    e.preventDefault()
    if (!puesto || guardandoPuesto) return

    const nombreLimpio = nombre.trim()
    const categoriaLimpia = categoria.trim()
    if (!nombreLimpio || !categoriaLimpia) {
      setFeedback({
        tipo: 'error',
        texto: 'El nombre y la categoría del puesto son obligatorios.',
      })
      return
    }

    setFeedback(null)
    setGuardandoPuesto(true)

    const payload = {
      nombre: nombreLimpio,
      categoria: categoriaLimpia,
      descripcion: descripcion.trim() || null,
      imagen_url: imagenUrl.trim() || null,
    }

    const { data, error } = await supabase
      .from('puestos')
      .update(payload)
      .eq('id', puesto.id)
      .select()
      .single()

    setGuardandoPuesto(false)

    if (error) {
      setFeedback({ tipo: 'error', texto: formatearErrorSupabase(error) })
      return
    }

    setPuesto((prev) => (prev ? { ...prev, ...data } : prev))
    setEditorPuestoAbierto(false)
    setFeedback({ tipo: 'ok', texto: 'Datos del puesto actualizados.' })
  }

  const abrirModalNuevo = () => {
    setArticuloEditando(null)
    setArtNombre('')
    setArtPrecio('')
    setArtDescripcion('')
    setArtEstado('disponible')
    setArtImagenUrl('')
    setArtError('')
    setModalAbierto(true)
  }

  const abrirModalEditar = (art) => {
    setArticuloEditando(art)
    setArtNombre(art.nombre || '')
    setArtPrecio(art.precio != null ? String(art.precio) : '')
    setArtDescripcion(art.descripcion || '')
    setArtEstado(art.estado || 'disponible')
    setArtImagenUrl(art.imagen_url || '')
    setArtError('')
    setModalAbierto(true)
  }

  const cerrarModal = () => {
    if (guardandoArticulo) return
    setModalAbierto(false)
    setArticuloEditando(null)
    setArtError('')
  }

  const guardarArticulo = async (e) => {
    e.preventDefault()
    if (!puesto || guardandoArticulo) return

    const nombreLimpio = artNombre.trim()
    const precioNum = Number(artPrecio)

    if (!nombreLimpio) {
      setArtError('El nombre del artículo es obligatorio.')
      return
    }
    if (!Number.isFinite(precioNum) || precioNum < 0) {
      setArtError('Ingresa un precio válido mayor o igual a 0.')
      return
    }

    setArtError('')
    setGuardandoArticulo(true)

    const payload = {
      nombre: nombreLimpio,
      precio: precioNum,
      descripcion: artDescripcion.trim() || null,
      estado: artEstado,
      imagen_url: artImagenUrl.trim() || null,
    }

    if (articuloEditando) {
      const { data, error } = await supabase
        .from('articulos')
        .update(payload)
        .eq('id', articuloEditando.id)
        .select()
        .single()

      setGuardandoArticulo(false)

      if (error) {
        setArtError(formatearErrorSupabase(error))
        return
      }

      setPuesto((prev) =>
        prev
          ? {
              ...prev,
              articulos: (prev.articulos || []).map((a) =>
                a.id === data.id ? data : a
              ),
            }
          : prev
      )
      setFeedback({ tipo: 'ok', texto: `"${data.nombre}" actualizado.` })
    } else {
      const { data, error } = await supabase
        .from('articulos')
        .insert({ puesto_id: puesto.id, ...payload })
        .select()
        .single()

      setGuardandoArticulo(false)

      if (error) {
        setArtError(formatearErrorSupabase(error))
        return
      }

      setPuesto((prev) =>
        prev
          ? { ...prev, articulos: [...(prev.articulos || []), data] }
          : prev
      )
      setFeedback({ tipo: 'ok', texto: `"${data.nombre}" agregado al catálogo.` })
    }

    setModalAbierto(false)
    setArticuloEditando(null)
  }

  const cambiarEstadoArticulo = async (art, nuevoEstado) => {
    if (togglingArtId) return

    setFeedback(null)
    setTogglingArtId(art.id)

    const { data, error } = await supabase
      .from('articulos')
      .update({ estado: nuevoEstado })
      .eq('id', art.id)
      .select()
      .single()

    setTogglingArtId(null)

    if (error) {
      setFeedback({ tipo: 'error', texto: formatearErrorSupabase(error) })
      return
    }

    setPuesto((prev) =>
      prev
        ? {
            ...prev,
            articulos: (prev.articulos || []).map((a) =>
              a.id === data.id ? data : a
            ),
          }
        : prev
    )
  }

  const eliminarArticulo = async (art) => {
    if (togglingArtId) return

    setFeedback(null)
    setTogglingArtId(art.id)

    const { data, error } = await supabase
      .from('articulos')
      .delete()
      .eq('id', art.id)
      .select('id')

    setTogglingArtId(null)
    setConfirmarEliminarId(null)

    if (error) {
      setFeedback({ tipo: 'error', texto: formatearErrorSupabase(error) })
      return
    }

    if (!data || data.length === 0) {
      setFeedback({
        tipo: 'error',
        texto:
          'No se eliminó el artículo (0 filas afectadas; revisa los permisos RLS en Supabase).',
      })
      return
    }

    setPuesto((prev) =>
      prev
        ? {
            ...prev,
            articulos: (prev.articulos || []).filter((a) => a.id !== art.id),
          }
        : prev
    )
    setFeedback({ tipo: 'ok', texto: `"${art.nombre}" eliminado.` })
  }

  return (
    <div className="min-h-screen pb-24 max-w-md mx-auto bg-slate-50">
      {/* Cabecera fija */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold text-slate-900 truncate">
              {puesto?.nombre || 'Mi puesto'}
            </h1>
            <p className="text-xs text-slate-500 truncate">
              Hola, {perfil?.nombre || session?.user?.email || 'Propietario'}
            </p>
          </div>
          {puesto && (
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize shrink-0 ${
                BADGE_PUESTO[estadoEfectivo] || BADGE_PUESTO.cerrado
              }`}
            >
              {estadoEfectivo}
            </span>
          )}
        </div>
      </header>

      <main className="px-4 py-4 space-y-4">
        {feedback && (
          <div
            className={`flex items-start justify-between gap-2 p-3 rounded-2xl border text-xs font-medium ${
              feedback.tipo === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-700'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <span>{feedback.texto}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Cerrar aviso"
              className="p-0.5 shrink-0 opacity-75 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {cargando ? (
          <p className="text-center text-sm text-slate-500 py-12">
            Cargando tu puesto...
          </p>
        ) : !puesto ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-6 text-center space-y-2">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
              <Store className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900">
              Aún no tienes un puesto asignado
            </h2>
            <p className="text-xs text-slate-500">
              Pide al administrador de Pabellón CU que asigne una mesa y horario a tu
              cuenta.
            </p>
          </div>
        ) : (
          <>
            {/* Tarjeta 1: Control rápido de estado */}
            <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Estado del puesto
              </p>
              <div className="grid grid-cols-3 gap-2">
                {ESTADOS_PUESTO.map(({ id, label, Icon, activoClass, inactivoClass }) => {
                  const activo = estadoEfectivo === id
                  const bloqueadoPorHorario = !enHorario && id !== 'cerrado'
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={guardandoEstado || bloqueadoPorHorario}
                      onClick={() => cambiarEstadoPuesto(id)}
                      className={`py-3 px-2 rounded-2xl border flex flex-col items-center justify-center gap-1 text-xs font-bold active:scale-95 transition disabled:opacity-50 ${
                        activo ? activoClass : inactivoClass
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                      <span>{label}</span>
                    </button>
                  )
                })}
              </div>
              {!enHorario && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                  Fuera de horario de atención ({formatearHorario(puesto.horario)}). El puesto
                  permanece cerrado automáticamente.
                </p>
              )}
              {enHorario &&
                estadoEfectivo === 'cerrado' &&
                puesto.estado_actualizado_en !== undefined &&
                !fueActualizadoEnTurnoActual(puesto, ahora) && (
                  <p className="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-xl px-3 py-2">
                    Tu horario ya inició, pero los visitantes ven tu puesto cerrado hasta que toques
                    «Abierto».
                  </p>
                )}
            </section>

            {/* Tarjeta 2: Ubicación y horario (solo lectura) */}
            <section className="bg-white rounded-3xl border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Ubicación y horario
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 font-medium">
                  <Lock className="w-3 h-3" />
                  Solo lectura
                </span>
              </div>

              <div className="space-y-2 text-sm text-slate-700">
                {puesto.mesa && (
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold text-slate-900">
                        Sitio {puesto.mesa.fila}
                        {puesto.mesa.columna} · Mesa {puesto.mesa.posicion}
                      </p>
                      <p className="text-xs text-slate-500">{puesto.mesa.zona}</p>
                    </div>
                  </div>
                )}

                {puesto.horario && (
                  <div className="flex items-start gap-2.5">
                    <Clock className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-semibold text-slate-900">
                        {puesto.horario.descripcion}
                      </p>
                      <p className="text-xs text-slate-500">
                        {puesto.horario.dias?.map((d) => DIAS_CORTO[d]).join(', ')} ·{' '}
                        {puesto.horario.hora_inicio?.slice(0, 5)}–
                        {puesto.horario.hora_fin?.slice(0, 5)}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <p className="text-[11px] text-slate-400 pt-1">
                Mesa y horario asignados por administración.
              </p>
            </section>

            {/* Tarjeta 3: Datos del puesto (desplegable) */}
            <section className="bg-white rounded-3xl border border-slate-200 overflow-hidden">
              <button
                type="button"
                onClick={() => setEditorPuestoAbierto((v) => !v)}
                className="w-full px-4 py-3.5 flex items-center justify-between text-left"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">Datos de mi puesto</p>
                  <p className="text-xs text-slate-500">
                    {puesto.categoria || 'Sin categoría'} · Editar nombre y descripción
                  </p>
                </div>
                {editorPuestoAbierto ? (
                  <ChevronUp className="w-5 h-5 text-slate-400" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-slate-400" />
                )}
              </button>

              {editorPuestoAbierto && (
                <form
                  onSubmit={guardarDatosPuesto}
                  className="px-4 pb-4 pt-1 space-y-3 border-t border-slate-100"
                >
                  <div className="space-y-1">
                    <label
                      htmlFor="puesto-nombre"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Nombre del puesto
                    </label>
                    <input
                      id="puesto-nombre"
                      type="text"
                      required
                      value={nombre}
                      onChange={(e) => setNombre(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="puesto-categoria"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Categoría
                    </label>
                    {opcionesCategoria.length > 0 ? (
                      <select
                        id="puesto-categoria"
                        required
                        value={categoria}
                        onChange={(e) => setCategoria(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                      >
                        <option value="">Selecciona una categoría...</option>
                        {opcionesCategoria.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <>
                        <input
                          id="puesto-categoria"
                          type="text"
                          required
                          value={categoria}
                          onChange={(e) => setCategoria(e.target.value)}
                          placeholder="Ej. Comida"
                          className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {CATEGORIAS_SUGERIDAS.map((cat) => (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => setCategoria(cat)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                                categoria === cat
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'bg-slate-50 text-slate-600 border-slate-200'
                              }`}
                            >
                              {cat}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="puesto-descripcion"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Descripción
                    </label>
                    <textarea
                      id="puesto-descripcion"
                      rows={2}
                      value={descripcion}
                      onChange={(e) => setDescripcion(e.target.value)}
                      placeholder="Ej. Chilaquiles rojos y verdes recién hechos..."
                      className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="puesto-imagen"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      URL de imagen (opcional)
                    </label>
                    <input
                      id="puesto-imagen"
                      type="url"
                      value={imagenUrl}
                      onChange={(e) => setImagenUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={guardandoPuesto}
                    className="w-full py-3 rounded-2xl bg-blue-600 text-white text-sm font-bold active:scale-95 transition disabled:opacity-60"
                  >
                    {guardandoPuesto ? 'Guardando...' : 'Guardar datos del puesto'}
                  </button>
                </form>
              )}
            </section>

            {/* Sección 4: Catálogo de artículos */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900">
                  Mis artículos ({articulosOrdenados.length})
                </h2>
                <button
                  type="button"
                  onClick={abrirModalNuevo}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold active:scale-95 transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Agregar</span>
                </button>
              </div>

              {articulosOrdenados.length === 0 ? (
                <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-6 text-center space-y-2">
                  <AlertCircle className="w-6 h-6 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-700">
                    Tu catálogo está vacío
                  </p>
                  <p className="text-xs text-slate-500">
                    Toca “Agregar” para publicar tu primer producto.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {articulosOrdenados.map((art) => {
                    const ocupado = togglingArtId === art.id
                    const estaDisponible = art.estado === 'disponible'
                    const estaOculto = art.estado === 'oculto'
                    const confirmando = confirmarEliminarId === art.id

                    return (
                      <div
                        key={art.id}
                        className={`bg-white rounded-3xl border border-slate-200 p-4 space-y-3 ${
                          estaOculto ? 'opacity-75' : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-slate-900">
                              {art.nombre}
                            </p>
                            {art.descripcion && (
                              <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">
                                {art.descripcion}
                              </p>
                            )}
                          </div>
                          <div className="text-right shrink-0 space-y-1">
                            <p className="font-extrabold text-sm text-slate-900">
                              ${Number(art.precio).toFixed(2)}
                            </p>
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                BADGE_ARTICULO[art.estado] || BADGE_ARTICULO.disponible
                              }`}
                            >
                              {LABEL_ARTICULO[art.estado] || art.estado}
                            </span>
                          </div>
                        </div>

                        {/* Botón rápido 1 toque Disponible / Agotado */}
                        <button
                          type="button"
                          disabled={ocupado}
                          onClick={() =>
                            cambiarEstadoArticulo(
                              art,
                              estaDisponible ? 'agotado' : 'disponible'
                            )
                          }
                          className={`w-full py-2.5 rounded-2xl text-xs font-bold border active:scale-95 transition disabled:opacity-60 ${
                            estaDisponible
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-rose-50 border-rose-200 text-rose-700'
                          }`}
                        >
                          {estaDisponible
                            ? 'Disponible · Tocar para marcar agotado'
                            : 'Agotado / Oculto · Tocar para activar'}
                        </button>

                        {/* Acciones secundarias */}
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() =>
                              cambiarEstadoArticulo(
                                art,
                                estaOculto ? 'disponible' : 'oculto'
                              )
                            }
                            className="flex-1 py-2 px-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-60"
                          >
                            {estaOculto ? (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                <span>Mostrar</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>Ocultar</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() => abrirModalEditar(art)}
                            className="flex-1 py-2 px-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-60"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Editar</span>
                          </button>

                          {confirmando ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={ocupado}
                                onClick={() => eliminarArticulo(art)}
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
                              onClick={() => setConfirmarEliminarId(art.id)}
                              aria-label={`Eliminar ${art.nombre}`}
                              className="py-2 px-3 rounded-xl bg-rose-50 text-rose-600 text-xs font-semibold inline-flex items-center justify-center active:scale-95 disabled:opacity-60"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Bottom-sheet modal Agregar / Editar artículo */}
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
              <h2 className="text-lg font-bold text-slate-900">
                {articuloEditando ? 'Editar artículo' : 'Nuevo artículo'}
              </h2>
              <button
                type="button"
                onClick={cerrarModal}
                className="p-2 rounded-full bg-slate-100 text-slate-600 active:scale-95"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={guardarArticulo}
              className="overflow-y-auto px-5 py-4 space-y-3.5"
            >
              <div className="space-y-1">
                <label
                  htmlFor="art-nombre"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Nombre
                </label>
                <input
                  id="art-nombre"
                  type="text"
                  required
                  value={artNombre}
                  onChange={(e) => setArtNombre(e.target.value)}
                  placeholder="Ej. Chilaquiles con pollo"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="art-precio"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Precio (MXN)
                </label>
                <input
                  id="art-precio"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.50"
                  required
                  value={artPrecio}
                  onChange={(e) => setArtPrecio(e.target.value)}
                  placeholder="45.00"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="art-descripcion"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Descripción (opcional)
                </label>
                <textarea
                  id="art-descripcion"
                  rows={2}
                  value={artDescripcion}
                  onChange={(e) => setArtDescripcion(e.target.value)}
                  placeholder="Ingredientes, tamaño o notas..."
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700">
                  Estado inicial
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {(['disponible', 'agotado', 'oculto']).map((est) => (
                    <button
                      key={est}
                      type="button"
                      onClick={() => setArtEstado(est)}
                      className={`py-2 rounded-xl text-xs font-bold border ${
                        artEstado === est
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {LABEL_ARTICULO[est]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="art-imagen"
                  className="block text-xs font-semibold text-slate-700"
                >
                  URL de imagen (opcional)
                </label>
                <input
                  id="art-imagen"
                  type="url"
                  value={artImagenUrl}
                  onChange={(e) => setArtImagenUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              {artError && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {artError}
                </div>
              )}

              <div className="pt-1 pb-2">
                <button
                  type="submit"
                  disabled={guardandoArticulo}
                  className="w-full py-3.5 rounded-2xl bg-blue-600 text-white text-sm font-bold active:scale-95 transition disabled:opacity-60"
                >
                  {guardandoArticulo
                    ? 'Guardando...'
                    : articuloEditando
                      ? 'Guardar cambios'
                      : 'Agregar artículo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
