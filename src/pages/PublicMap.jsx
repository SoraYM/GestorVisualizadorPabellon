import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { RefreshCw, Search } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { obtenerEstadoEfectivo, obtenerPuestoActivoEnMesa } from '../lib/horarios'
import MesaSheet from '../components/MesaSheet'

export default function PublicMap() {
  const location = useLocation()
  const [mesas, setMesas] = useState([])
  const [puestos, setPuestos] = useState([])
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('Todos')
  const [mesaSeleccionadaId, setMesaSeleccionadaId] = useState(
    () => location.state?.mesaId ?? null
  )
  const [cargando, setCargando] = useState(true)
  const [realtimeEstado, setRealtimeEstado] = useState('conectando')
  const [actualizando, setActualizando] = useState(false)
  const [ahora, setAhora] = useState(() => new Date())

  const [errorMsg, setErrorMsg] = useState('')

  const cargarDatos = useCallback(async () => {
    const [resMesas, resPuestos] = await Promise.all([
      supabase
        .from('mesas')
        .select('*')
        .eq('activa', true)
        .order('fila')
        .order('columna'),
      supabase.from('puestos').select('*, horario:horarios(*), articulos(*)').order('id'),
    ])

    if (resMesas.error || resPuestos.error) {
      setErrorMsg(resMesas.error?.message || resPuestos.error?.message || 'Error al cargar datos')
    } else {
      setErrorMsg('')
      setMesas(resMesas.data || [])
      setPuestos(resPuestos.data || [])
    }
    setCargando(false)
  }, [])

  const refrescarManual = async () => {
    if (actualizando) return
    setActualizando(true)
    await cargarDatos()
    setActualizando(false)
  }

  useEffect(() => {
    let active = true
    const cargar = () => {
      if (active) cargarDatos()
    }

    Promise.resolve().then(cargar)

    const channelName = `cambios-publicos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const channel = supabase
      .channel(channelName)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'puestos' }, cargar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'articulos' }, cargar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'mesas' }, cargar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'horarios' }, cargar)
      .subscribe((status, err) => {
        if (!active) return
        if (status === 'SUBSCRIBED') {
          setRealtimeEstado('en_vivo')
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          if (err) console.warn('Realtime:', status, err)
          setRealtimeEstado('offline')
        }
      })

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setAhora(new Date())
        cargar()
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', cargar)

    return () => {
      active = false
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', cargar)
      supabase.removeChannel(channel)
    }
  }, [cargarDatos])

  useEffect(() => {
    const id = setInterval(() => {
      setAhora(new Date())
    }, 30000)

    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (realtimeEstado === 'en_vivo') return undefined

    const id = setInterval(() => {
      if (document.visibilityState === 'visible') {
        cargarDatos()
      }
    }, 8000)

    return () => clearInterval(id)
  }, [realtimeEstado, cargarDatos])

  const mesaSeleccionada = useMemo(
    () => mesas.find((m) => m.id === mesaSeleccionadaId) || null,
    [mesas, mesaSeleccionadaId]
  )
  const categorias = useMemo(() => {
    const unicas = new Set(puestos.map((p) => p.categoria).filter(Boolean))
    return ['Todos', 'Abiertos', ...unicas]
  }, [puestos])

  // Agrupar puestos por mesa_id
  const puestosPorMesa = useMemo(() => {
    const mapa = {}
    for (const p of puestos) {
      if (!mapa[p.mesa_id]) mapa[p.mesa_id] = []
      mapa[p.mesa_id].push(p)
    }
    return mapa
  }, [puestos])

  // Agrupar mesas por fila (A, B, C...) para el mapa tipo cine
  const filas = useMemo(() => {
    const grupos = {}
    for (const m of mesas) {
      const f = m.fila || 'A'
      if (!grupos[f]) grupos[f] = []
      grupos[f].push(m)
    }
    return Object.entries(grupos).sort(([a], [b]) => a.localeCompare(b))
  }, [mesas])

  const coincideFiltro = (listaPuestos) => {
    const q = busqueda.trim().toLowerCase()
    const hayTexto = q.length > 0

    if (!hayTexto && filtro === 'Todos') return true
    if (!listaPuestos.length) return false

    return listaPuestos.some((p) => {
      const pasaChip =
        filtro === 'Todos' ||
        (filtro === 'Abiertos' && obtenerEstadoEfectivo(p, ahora) === 'abierto') ||
        p.categoria === filtro

      const pasaTexto =
        !hayTexto ||
        p.nombre.toLowerCase().includes(q) ||
        (p.articulos || []).some(
          (a) => a.estado !== 'oculto' && a.nombre.toLowerCase().includes(q)
        )

      return pasaChip && pasaTexto
    })
  }

  const estiloMesa = (listaPuestos, activaEnFiltro) => {
    if (!activaEnFiltro) {
      return 'bg-slate-100 border-slate-200 text-slate-300 opacity-40'
    }
    if (!listaPuestos.length) {
      return 'bg-white border-dashed border-slate-300 text-slate-400'
    }
    const puestoActivo = obtenerPuestoActivoEnMesa(listaPuestos, ahora)
    if (!puestoActivo) {
      return 'bg-slate-100 border-slate-300 text-slate-600'
    }
    const estado = obtenerEstadoEfectivo(puestoActivo, ahora)
    if (estado === 'abierto') {
      return 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-sm'
    }
    if (estado === 'pausado') {
      return 'bg-amber-50 border-amber-400 text-amber-900'
    }
    return 'bg-slate-100 border-slate-300 text-slate-600'
  }

  return (
    <div className="min-h-screen pb-24 max-w-md mx-auto bg-slate-50">
      {/* Cabecera fija */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 pt-4 pb-3 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">Pabellón CU</h1>
            <p className="text-xs text-slate-500">Toca una mesa para ver su puesto y catálogo</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                realtimeEstado === 'en_vivo'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : realtimeEstado === 'conectando'
                    ? 'bg-slate-100 text-slate-600 border border-slate-200'
                    : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  realtimeEstado === 'en_vivo'
                    ? 'bg-emerald-500'
                    : realtimeEstado === 'conectando'
                      ? 'bg-slate-400 animate-pulse'
                      : 'bg-amber-500'
                }`}
              />
              {realtimeEstado === 'en_vivo'
                ? 'En vivo'
                : realtimeEstado === 'conectando'
                  ? 'Sincronizando'
                  : 'Auto-actualización'}
            </span>
            <button
              type="button"
              onClick={refrescarManual}
              disabled={actualizando}
              aria-label="Actualizar mapa"
              className="p-1.5 rounded-full bg-slate-100 text-slate-600 hover:text-slate-900 active:scale-95 disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${actualizando ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Buscador */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar puesto o producto (ej. chilaquiles)..."
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
          />
        </div>

        {/* Chips de filtro */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {categorias.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setFiltro(cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                filtro === cat
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </header>

      {/* Leyenda */}
      <div className="flex items-center justify-center gap-4 px-4 py-3 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Abierto
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400" /> Pausado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> Cerrado
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full border border-dashed border-slate-400" /> Libre
        </span>
      </div>

      {/* Mapa tipo cine */}
      <main className="px-4 space-y-4">
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
            Error de conexión: {errorMsg}
          </div>
        )}
        {cargando ? (
          <p className="text-center text-sm text-slate-500 py-10">Cargando mapa...</p>
        ) : filas.length === 0 ? (
          <p className="text-center text-sm text-slate-500 py-10">
            No hay mesas activas registradas.
          </p>
        ) : (
          filas.map(([nombreFila, mesasFila]) => (
            <div key={nombreFila} className="bg-white rounded-2xl p-3 border border-slate-200">
              <div className="flex items-center gap-3 overflow-x-auto">
                <span className="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {nombreFila}
                </span>
                <div className="flex gap-2.5">
                  {mesasFila.map((mesa) => {
                    const lista = puestosPorMesa[mesa.id] || []
                    const activa = coincideFiltro(lista)
                    const principal = obtenerPuestoActivoEnMesa(lista, ahora) || lista[0]

                    return (
                      <button
                        key={mesa.id}
                        type="button"
                        onClick={() => setMesaSeleccionadaId(mesa.id)}
                        className={`min-w-[74px] h-16 px-2 rounded-2xl border-2 flex flex-col items-center justify-center active:scale-95 transition ${estiloMesa(
                          lista,
                          activa
                        )}`}
                      >
                        <span className="text-sm font-extrabold leading-tight">
                          {mesa.fila}{mesa.columna}
                        </span>
                        <span className="text-[10px] font-medium truncate max-w-[66px]">
                          {principal ? principal.nombre : 'Libre'}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          ))
        )}
      </main>

      <MesaSheet
        key={mesaSeleccionada?.id ?? 'none'}
        mesa={mesaSeleccionada}
        puestos={mesaSeleccionada ? puestosPorMesa[mesaSeleccionada.id] || [] : []}
        ahora={ahora}
        onClose={() => setMesaSeleccionadaId(null)}
      />
    </div>
  )
}