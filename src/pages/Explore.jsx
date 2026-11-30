import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Calendar,
  ChevronRight,
  Clock,
  MapPin,
  Search,
  Store,
  Tag,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  esSiguienteTurnoHoy,
  estaEnHorario,
  formatearHorario,
  obtenerEstadoEfectivo,
  obtenerMotivoEstado,
  obtenerProximaApertura,
} from '../lib/horarios'

const DIAS_FILTRO = [
  { id: 'todos', label: 'Todos' },
  { id: 'hoy', label: 'Hoy' },
  { id: '1', label: 'Lun' },
  { id: '2', label: 'Mar' },
  { id: '3', label: 'Mié' },
  { id: '4', label: 'Jue' },
  { id: '5', label: 'Vie' },
  { id: '6', label: 'Sáb' },
  { id: '7', label: 'Dom' },
]

const BADGE_ESTADO = {
  abierto: 'bg-emerald-100 text-emerald-800',
  pausado: 'bg-amber-100 text-amber-800',
  cerrado: 'bg-slate-200 text-slate-700',
}

export default function Explore() {
  const navigate = useNavigate()
  const [puestos, setPuestos] = useState([])
  const [cargando, setCargando] = useState(true)
  const [errorMsg, setErrorMsg] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [diaFiltro, setDiaFiltro] = useState('todos')
  const [categoriaFiltro, setCategoriaFiltro] = useState('Todas')
  const [puestoSeleccionadoId, setPuestoSeleccionadoId] = useState(null)
  const [imagenesFallidas, setImagenesFallidas] = useState({})
  const [ahora, setAhora] = useState(() => new Date())

  const cargarDatos = useCallback(async () => {
    const { data, error } = await supabase
      .from('puestos')
      .select('*, mesa:mesas(*), horario:horarios(*), articulos(*)')
      .order('id')

    if (error) {
      setErrorMsg(error.message)
    } else {
      setErrorMsg('')
      setPuestos(data || [])
    }
    setCargando(false)
  }, [])

  useEffect(() => {
    let active = true
    const cargar = () => {
      if (active) cargarDatos()
    }

    Promise.resolve().then(cargar)

    const channelName = `explorar-puestos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const channel = supabase
      .channel(channelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'puestos' }, cargar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'articulos' }, cargar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'horarios' }, cargar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mesas' }, cargar)
      .subscribe()

    const actualizarReloj = () => setAhora(new Date())
    const relojId = setInterval(actualizarReloj, 30000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        actualizarReloj()
        cargar()
      }
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      active = false
      clearInterval(relojId)
      document.removeEventListener('visibilitychange', onVisible)
      supabase.removeChannel(channel)
    }
  }, [cargarDatos])

  const categorias = useMemo(() => {
    const unicas = Array.from(
      new Set(puestos.map((p) => p.categoria).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'es'))
    return ['Todas', 'Abiertos ahora', 'Siguiente hoy', ...unicas]
  }, [puestos])

  const puestosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    const diaHoyISO = ahora.getDay() === 0 ? 7 : ahora.getDay()

    const prioridadEstado = (p) => {
      const est = obtenerEstadoEfectivo(p, ahora)
      if (est === 'abierto') return 0
      if (est === 'pausado') return 1
      if (esSiguienteTurnoHoy(p.horario, ahora)) return 2
      return 3
    }

    return puestos
      .filter((p) => {
        if (diaFiltro !== 'todos') {
          const diaObjetivo = diaFiltro === 'hoy' ? diaHoyISO : Number(diaFiltro)
          const diasHorario = (p.horario?.dias || []).map(Number)
          if (!diasHorario.includes(diaObjetivo)) return false
        }

        const estadoEfectivo = obtenerEstadoEfectivo(p, ahora)
        if (categoriaFiltro === 'Abiertos ahora') {
          if (estadoEfectivo !== 'abierto') return false
        } else if (categoriaFiltro === 'Siguiente hoy') {
          if (!esSiguienteTurnoHoy(p.horario, ahora)) return false
        } else if (categoriaFiltro !== 'Todas') {
          if (p.categoria !== categoriaFiltro) return false
        }

        if (!q) return true

        const codigoMesa = p.mesa ? `${p.mesa.fila}${p.mesa.columna}`.toLowerCase() : ''
        const coincidePuesto =
          p.nombre.toLowerCase().includes(q) ||
          (p.descripcion || '').toLowerCase().includes(q) ||
          (p.categoria || '').toLowerCase().includes(q) ||
          codigoMesa.includes(q)

        if (coincidePuesto) return true

        return (p.articulos || []).some(
          (a) =>
            a.estado !== 'oculto' &&
            (a.nombre.toLowerCase().includes(q) ||
              (a.descripcion || '').toLowerCase().includes(q))
        )
      })
      .sort((a, b) => {
        const diff = prioridadEstado(a) - prioridadEstado(b)
        if (diff !== 0) return diff
        return a.nombre.localeCompare(b.nombre, 'es')
      })
  }, [puestos, busqueda, diaFiltro, categoriaFiltro, ahora])

  const puestoSeleccionado = useMemo(
    () => puestos.find((p) => p.id === puestoSeleccionadoId) || null,
    [puestos, puestoSeleccionadoId]
  )

  const marcarImagenFallida = (puestoId) => {
    setImagenesFallidas((prev) => (prev[puestoId] ? prev : { ...prev, [puestoId]: true }))
  }

  const obtenerArticulosVisibles = (puesto, q) => {
    const visibles = (puesto?.articulos || [])
      .filter((a) => a.estado !== 'oculto')
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))

    if (!q) return visibles

    const coincide = (art) =>
      art.nombre.toLowerCase().includes(q) ||
      (art.descripcion || '').toLowerCase().includes(q)

    return [
      ...visibles.filter(coincide),
      ...visibles.filter((art) => !coincide(art)),
    ]
  }

  const qLimpia = busqueda.trim().toLowerCase()

  return (
    <div className="min-h-screen pb-24 max-w-md mx-auto bg-slate-50">
      {/* Cabecera fija */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 pt-4 pb-3 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Explorar</h1>
            <p className="text-xs text-slate-500">
              Todos los puestos y menús por día y horario
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold shrink-0">
            {puestosFiltrados.length}{' '}
            {puestosFiltrados.length === 1 ? 'puesto' : 'puestos'}
          </span>
        </div>

        {/* Buscador */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar antojo, puesto, categoría o mesa (A1)..."
            className="w-full pl-10 pr-9 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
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

        {/* Filtro por día */}
        <div className="flex gap-1.5 overflow-x-auto pb-0.5">
          {DIAS_FILTRO.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDiaFiltro(d.id)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                diaFiltro === d.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>

        {/* Filtro por disponibilidad y categoría */}
        <div className="flex gap-2 overflow-x-auto pb-0.5">
          {categorias.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoriaFiltro(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                categoriaFiltro === cat
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </header>

      {/* Listado estilo catálogo */}
      <main className="px-4 py-4 space-y-3.5">
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
            Error de conexión: {errorMsg}
          </div>
        )}

        {cargando ? (
          <p className="text-center text-sm text-slate-500 py-12">
            Cargando catálogo de puestos...
          </p>
        ) : puestosFiltrados.length === 0 ? (
          <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-6 text-center space-y-2">
            <Store className="w-6 h-6 text-slate-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              No encontramos puestos con ese filtro
            </p>
            <p className="text-xs text-slate-500">
              Prueba cambiando el día de la semana o limpiando tu búsqueda.
            </p>
            {(busqueda || diaFiltro !== 'todos' || categoriaFiltro !== 'Todas') && (
              <button
                type="button"
                onClick={() => {
                  setBusqueda('')
                  setDiaFiltro('todos')
                  setCategoriaFiltro('Todas')
                }}
                className="mt-1 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                Ver todos los puestos
              </button>
            )}
          </div>
        ) : (
          puestosFiltrados.map((p) => {
            const estadoEfectivo = obtenerEstadoEfectivo(p, ahora)
            const enHorario = estaEnHorario(p.horario, ahora)
            const proximaApertura = obtenerProximaApertura(p.horario, ahora)
            const articulos = obtenerArticulosVisibles(p, qLimpia)
            const previewArticulos = articulos.slice(0, 3)
            const mostrarBanner = Boolean(p.imagen_url && !imagenesFallidas[p.id])

            return (
              <article
                key={p.id}
                onClick={() => setPuestoSeleccionadoId(p.id)}
                className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm active:scale-[0.99] transition cursor-pointer"
              >
                {mostrarBanner && (
                  <div className="relative h-32 w-full bg-slate-100">
                    <img
                      src={p.imagen_url}
                      alt={p.nombre}
                      onError={() => marcarImagenFallida(p.id)}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
                      {p.mesa && (
                        <span className="px-2.5 py-1 rounded-full bg-slate-900/85 text-white text-[11px] font-bold">
                          Sitio {p.mesa.fila}
                          {p.mesa.columna}
                        </span>
                      )}
                    </div>
                    <span
                      className={`absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full text-[11px] font-bold capitalize shadow-sm ${
                        BADGE_ESTADO[estadoEfectivo] || BADGE_ESTADO.cerrado
                      }`}
                    >
                      {estadoEfectivo}
                    </span>
                  </div>
                )}

                <div className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="text-base font-extrabold text-slate-900 truncate">
                        {p.nombre}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {p.categoria}
                        {p.mesa
                          ? ` · Sitio ${p.mesa.fila}${p.mesa.columna}`
                          : ''}
                      </p>
                    </div>
                    {!mostrarBanner && (
                      <span
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold capitalize shrink-0 ${
                          BADGE_ESTADO[estadoEfectivo] || BADGE_ESTADO.cerrado
                        }`}
                      >
                        {estadoEfectivo}
                      </span>
                    )}
                  </div>

                  {p.descripcion && (
                    <p className="text-xs text-slate-600 line-clamp-2">
                      {p.descripcion}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      {formatearHorario(p.horario)}
                    </span>
                    {enHorario ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        En turno ahora
                      </span>
                    ) : (
                      proximaApertura && (
                        <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                          <Calendar className="w-3.5 h-3.5" />
                          Abre: {proximaApertura}
                        </span>
                      )
                    )}
                  </div>

                  {/* Vista previa del menú */}
                  {previewArticulos.length > 0 && (
                    <div className="pt-2 border-t border-slate-100 space-y-1.5">
                      {previewArticulos.map((art) => (
                        <div
                          key={art.id}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span
                            className={`truncate ${
                              art.estado === 'agotado'
                                ? 'text-slate-400 line-through'
                                : 'text-slate-700 font-medium'
                            }`}
                          >
                            {art.nombre}
                          </span>
                          <span className="shrink-0 font-bold text-slate-900">
                            ${Number(art.precio).toFixed(2)}
                            {art.estado === 'agotado' && (
                              <span className="ml-1.5 text-[10px] font-semibold text-rose-600">
                                Agotado
                              </span>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-1 flex items-center justify-between text-xs font-bold text-blue-600">
                    <span>
                      Ver menú completo ({articulos.length}{' '}
                      {articulos.length === 1 ? 'artículo' : 'artículos'})
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </div>
                </div>
              </article>
            )
          })
        )}
      </main>

      {/* Bottom-sheet de menú completo */}
      {puestoSeleccionado && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 flex items-end justify-center"
          onClick={() => setPuestoSeleccionadoId(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-t-3xl max-h-[88vh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1.5 rounded-full bg-slate-300" />
            </div>

            <div className="flex items-start justify-between gap-3 px-5 py-3 border-b border-slate-100">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-extrabold text-slate-900 truncate">
                    {puestoSeleccionado.nombre}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize shrink-0 ${
                      BADGE_ESTADO[obtenerEstadoEfectivo(puestoSeleccionado, ahora)] ||
                      BADGE_ESTADO.cerrado
                    }`}
                  >
                    {obtenerEstadoEfectivo(puestoSeleccionado, ahora)}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 inline-flex items-center gap-1">
                  <Tag className="w-3 h-3" />
                  {puestoSeleccionado.categoria}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPuestoSeleccionadoId(null)}
                className="p-2 rounded-full bg-slate-100 text-slate-600 active:scale-95 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-4 space-y-4">
              {puestoSeleccionado.imagen_url &&
                !imagenesFallidas[puestoSeleccionado.id] && (
                  <img
                    src={puestoSeleccionado.imagen_url}
                    alt={puestoSeleccionado.nombre}
                    onError={() => marcarImagenFallida(puestoSeleccionado.id)}
                    className="w-full h-40 object-cover rounded-2xl border border-slate-100"
                  />
                )}

              {puestoSeleccionado.descripcion && (
                <p className="text-sm text-slate-600">
                  {puestoSeleccionado.descripcion}
                </p>
              )}

              <div className="bg-slate-50 rounded-2xl border border-slate-200 p-3.5 space-y-2 text-xs text-slate-700">
                {puestoSeleccionado.mesa && (
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-blue-600 shrink-0" />
                    <span className="font-semibold text-slate-900">
                      Sitio {puestoSeleccionado.mesa.fila}
                      {puestoSeleccionado.mesa.columna} · Mesa{' '}
                      {puestoSeleccionado.mesa.posicion} ·{' '}
                      {puestoSeleccionado.mesa.zona}
                    </span>
                  </div>
                )}

                {puestoSeleccionado.horario && (
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>
                      {puestoSeleccionado.horario.descripcion} ·{' '}
                      {formatearHorario(puestoSeleccionado.horario)}
                    </span>
                  </div>
                )}

                {obtenerMotivoEstado(puestoSeleccionado, ahora) && (
                  <p className="text-xs font-medium text-slate-500 pt-0.5">
                    {obtenerMotivoEstado(puestoSeleccionado, ahora)}
                  </p>
                )}

                {!estaEnHorario(puestoSeleccionado.horario, ahora) &&
                  obtenerProximaApertura(puestoSeleccionado.horario, ahora) && (
                    <p className="text-xs font-semibold text-blue-700">
                      Próxima apertura:{' '}
                      {obtenerProximaApertura(puestoSeleccionado.horario, ahora)}
                    </p>
                  )}
              </div>

              {puestoSeleccionado.mesa_id && (
                <button
                  type="button"
                  onClick={() =>
                    navigate('/', {
                      state: { mesaId: puestoSeleccionado.mesa_id },
                    })
                  }
                  className="w-full py-3 rounded-2xl bg-slate-900 text-white text-xs font-bold inline-flex items-center justify-center gap-2 active:scale-95 transition"
                >
                  <MapPin className="w-4 h-4" />
                  <span>Ver en el mapa</span>
                </button>
              )}

              <div>
                {(() => {
                  const articulosModal = obtenerArticulosVisibles(
                    puestoSeleccionado,
                    qLimpia
                  )
                  return (
                    <>
                      <h3 className="text-sm font-bold text-slate-800 mb-2">
                        Menú completo ({articulosModal.length})
                      </h3>
                      {articulosModal.length === 0 ? (
                        <p className="text-sm text-slate-500 pb-4">
                          Este puesto aún no tiene artículos registrados.
                        </p>
                      ) : (
                        <div className="space-y-2 pb-4">
                          {articulosModal.map((art) => {
                            const coincide =
                              qLimpia &&
                              (art.nombre.toLowerCase().includes(qLimpia) ||
                                (art.descripcion || '').toLowerCase().includes(qLimpia))
                            return (
                              <div
                                key={art.id}
                                className={`flex items-center justify-between gap-3 p-3 rounded-2xl border ${
                                  art.estado === 'agotado'
                                    ? 'bg-slate-50 border-slate-200 opacity-65'
                                    : coincide
                                      ? 'bg-blue-50/70 border-blue-200'
                                      : 'bg-white border-slate-200'
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-sm text-slate-900 truncate">
                                    {art.nombre}
                                  </p>
                                  {art.descripcion && (
                                    <p className="text-xs text-slate-500 line-clamp-2">
                                      {art.descripcion}
                                    </p>
                                  )}
                                </div>
                                <div className="text-right shrink-0">
                                  <p className="font-bold text-sm text-slate-900">
                                    ${Number(art.precio).toFixed(2)}
                                  </p>
                                  <span
                                    className={`text-[11px] font-semibold ${
                                      art.estado === 'agotado'
                                        ? 'text-rose-600'
                                        : 'text-emerald-600'
                                    }`}
                                  >
                                    {art.estado === 'agotado'
                                      ? 'Agotado'
                                      : 'Disponible'}
                                  </span>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </>
                  )
                })()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
