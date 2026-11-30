import { useCallback, useEffect, useState } from 'react'
import { Clock, MapPin, RefreshCw, Store, Tag, Users, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { formatearErrorSupabase } from '../lib/supabaseErrors'
import MesasTab from '../components/admin/MesasTab'
import HorariosTab from '../components/admin/HorariosTab'
import PuestosTab from '../components/admin/PuestosTab'
import PropietariosTab from '../components/admin/PropietariosTab'
import CategoriasTab from '../components/admin/CategoriasTab'

export default function AdminDashboard({ session, perfil }) {
  const [tab, setTab] = useState('puestos')
  const [mesas, setMesas] = useState([])
  const [horarios, setHorarios] = useState([])
  const [puestos, setPuestos] = useState([])
  const [perfiles, setPerfiles] = useState([])
  const [categorias, setCategorias] = useState([])
  const [tablaCategoriasFaltante, setTablaCategoriasFaltante] = useState(false)
  const [cargando, setCargando] = useState(true)
  const [refrescando, setRefrescando] = useState(false)
  const [feedback, setFeedback] = useState(null)

  const cargarTodo = useCallback(async () => {
    const [resMesas, resHorarios, resPuestos, resPerfiles, resCategorias] =
      await Promise.all([
        supabase.from('mesas').select('*').order('zona').order('fila').order('columna'),
        supabase.from('horarios').select('*').order('hora_inicio').order('id'),
        supabase
          .from('puestos')
          .select('*, mesa:mesas(*), horario:horarios(*)')
          .order('id'),
        supabase.from('perfiles').select('*').order('nombre'),
        supabase.from('categorias').select('*').order('nombre'),
      ])

    const errCat = resCategorias.error
    const esTablaFaltante = Boolean(
      errCat &&
        (errCat.code === '42P01' ||
          errCat.code === 'PGRST205' ||
          (errCat.message || '').includes('Could not find the table'))
    )

    const primerError =
      resMesas.error ||
      resHorarios.error ||
      resPuestos.error ||
      resPerfiles.error ||
      (errCat && !esTablaFaltante ? errCat : null)

    if (primerError) {
      setFeedback({ tipo: 'error', texto: formatearErrorSupabase(primerError) })
    } else {
      setMesas(resMesas.data || [])
      setHorarios(resHorarios.data || [])
      setPuestos(resPuestos.data || [])
      setPerfiles(resPerfiles.data || [])
      if (esTablaFaltante) {
        setTablaCategoriasFaltante(true)
        setCategorias([])
      } else {
        setTablaCategoriasFaltante(false)
        setCategorias(resCategorias.data || [])
      }
    }

    setCargando(false)
  }, [])

  useEffect(() => {
    let active = true
    Promise.resolve().then(() => {
      if (active) cargarTodo()
    })

    return () => {
      active = false
    }
  }, [cargarTodo])

  const handleRefrescar = async () => {
    if (refrescando) return
    setRefrescando(true)
    await cargarTodo()
    setRefrescando(false)
  }

  const tabs = [
    { id: 'puestos', label: 'Puestos', count: puestos.length, Icon: Store },
    { id: 'mesas', label: 'Mesas', count: mesas.length, Icon: MapPin },
    { id: 'horarios', label: 'Horarios', count: horarios.length, Icon: Clock },
    { id: 'propietarios', label: 'Dueños', count: perfiles.length, Icon: Users },
    { id: 'categorias', label: 'Categorías', count: categorias.length, Icon: Tag },
  ]

  return (
    <div className="min-h-screen pb-24 max-w-md mx-auto bg-slate-50">
      {/* Cabecera fija */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 pt-3.5 pb-3 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold text-slate-900">Panel Admin</h1>
            <p className="text-xs text-slate-500 truncate">
              {perfil?.nombre || session?.user?.email || 'Administrador'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleRefrescar}
            disabled={refrescando}
            aria-label="Actualizar datos"
            className="p-2 rounded-full bg-slate-100 text-slate-600 hover:text-slate-900 active:scale-95 disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${refrescando ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Pestañas */}
        <div className="flex gap-1 overflow-x-auto bg-slate-100 p-1 rounded-2xl">
          {tabs.map(({ id, label, count, Icon }) => {
            const activa = tab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex-1 min-w-[72px] shrink-0 py-2 px-1.5 rounded-xl text-[11px] font-bold flex flex-col items-center justify-center gap-0.5 transition ${
                  activa
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <div className="flex items-center gap-1">
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] leading-none ${
                      activa
                        ? 'bg-blue-50 text-blue-700'
                        : 'bg-slate-200/80 text-slate-600'
                    }`}
                  >
                    {count}
                  </span>
                </div>
                <span className="whitespace-nowrap">{label}</span>
              </button>
            )
          })}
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
            Cargando panel administrativo...
          </p>
        ) : tab === 'mesas' ? (
          <MesasTab
            mesas={mesas}
            puestos={puestos}
            onRecargar={cargarTodo}
            onFeedback={setFeedback}
          />
        ) : tab === 'horarios' ? (
          <HorariosTab
            horarios={horarios}
            puestos={puestos}
            onRecargar={cargarTodo}
            onFeedback={setFeedback}
          />
        ) : tab === 'propietarios' ? (
          <PropietariosTab
            session={session}
            perfiles={perfiles}
            puestos={puestos}
            onRecargar={cargarTodo}
            onFeedback={setFeedback}
          />
        ) : tab === 'categorias' ? (
          <CategoriasTab
            categorias={categorias}
            tablaFaltante={tablaCategoriasFaltante}
            puestos={puestos}
            onRecargar={cargarTodo}
            onFeedback={setFeedback}
          />
        ) : (
          <PuestosTab
            puestos={puestos}
            mesas={mesas}
            horarios={horarios}
            perfiles={perfiles}
            categorias={categorias}
            onRecargar={cargarTodo}
            onFeedback={setFeedback}
          />
        )}
      </main>
    </div>
  )
}
