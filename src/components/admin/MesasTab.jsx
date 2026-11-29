import { useMemo, useState } from 'react'
import { MapPin, Pencil, Plus, Power, Trash2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { formatearErrorSupabase } from '../../lib/supabaseErrors'

export default function MesasTab({ mesas, puestos, onRecargar, onFeedback }) {
  const [ocupadoId, setOcupadoId] = useState(null)
  const [confirmarEliminarId, setConfirmarEliminarId] = useState(null)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [editando, setEditando] = useState(null)
  const [zona, setZona] = useState('Pabellon CU')
  const [fila, setFila] = useState('A')
  const [columna, setColumna] = useState('1')
  const [posicion, setPosicion] = useState('1')
  const [activa, setActiva] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [modalError, setModalError] = useState('')

  const conteoPuestosPorMesa = useMemo(() => {
    const mapa = {}
    for (const p of puestos) {
      mapa[p.mesa_id] = (mapa[p.mesa_id] || 0) + 1
    }
    return mapa
  }, [puestos])

  const abrirModalNueva = () => {
    const maxPos = mesas.reduce((max, m) => Math.max(max, Number(m.posicion) || 0), 0)
    setEditando(null)
    setZona('Pabellon CU')
    setFila('A')
    setColumna('')
    setPosicion(String(maxPos + 1))
    setActiva(true)
    setModalError('')
    setModalAbierto(true)
  }

  const abrirModalEditar = (mesa) => {
    setEditando(mesa)
    setZona(mesa.zona || 'Pabellon CU')
    setFila(mesa.fila || 'A')
    setColumna(String(mesa.columna ?? ''))
    setPosicion(String(mesa.posicion ?? ''))
    setActiva(Boolean(mesa.activa))
    setModalError('')
    setModalAbierto(true)
  }

  const cerrarModal = () => {
    if (guardando) return
    setModalAbierto(false)
    setEditando(null)
    setModalError('')
  }

  const guardarMesa = async (e) => {
    e.preventDefault()
    if (guardando) return

    const zonaLimpia = zona.trim()
    const filaLimpia = fila.trim().toUpperCase()
    const colNum = Number.parseInt(columna, 10)
    const posNum = Number.parseInt(posicion, 10)

    if (!zonaLimpia || !filaLimpia) {
      setModalError('La zona y la fila son obligatorias.')
      return
    }
    if (!Number.isInteger(colNum) || colNum <= 0) {
      setModalError('La columna debe ser un número entero mayor a 0.')
      return
    }
    if (!Number.isInteger(posNum) || posNum <= 0) {
      setModalError('El número de mesa (posición) debe ser mayor a 0.')
      return
    }

    setModalError('')
    setGuardando(true)

    const payload = {
      zona: zonaLimpia,
      fila: filaLimpia,
      columna: colNum,
      posicion: posNum,
      activa,
    }

    const res = editando
      ? await supabase.from('mesas').update(payload).eq('id', editando.id).select().single()
      : await supabase.from('mesas').insert(payload).select().single()

    setGuardando(false)

    if (res.error) {
      setModalError(formatearErrorSupabase(res.error))
      return
    }

    setModalAbierto(false)
    setEditando(null)
    await onRecargar()
    onFeedback({
      tipo: 'ok',
      texto: editando
        ? `Mesa ${res.data.fila}${res.data.columna} actualizada.`
        : `Mesa ${res.data.fila}${res.data.columna} creada.`,
    })
  }

  const toggleActiva = async (mesa) => {
    if (ocupadoId) return
    onFeedback(null)
    setOcupadoId(mesa.id)

    const { data, error } = await supabase
      .from('mesas')
      .update({ activa: !mesa.activa })
      .eq('id', mesa.id)
      .select()
      .single()

    setOcupadoId(null)

    if (error) {
      onFeedback({ tipo: 'error', texto: formatearErrorSupabase(error) })
      return
    }

    await onRecargar()
    onFeedback({
      tipo: 'ok',
      texto: `Sitio ${data.fila}${data.columna} marcado como ${
        data.activa ? 'activo' : 'inactivo'
      }.`,
    })
  }

  const eliminarMesa = async (mesa) => {
    if (ocupadoId) return
    onFeedback(null)
    setOcupadoId(mesa.id)

    const { data, error } = await supabase
      .from('mesas')
      .delete()
      .eq('id', mesa.id)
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
        texto: 'No se eliminó la mesa (0 filas afectadas; revisa los permisos RLS).',
      })
      return
    }

    await onRecargar()
    onFeedback({ tipo: 'ok', texto: `Sitio ${mesa.fila}${mesa.columna} eliminado.` })
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-900">Mesas ({mesas.length})</h2>
        <button
          type="button"
          onClick={abrirModalNueva}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold active:scale-95 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Nueva mesa</span>
        </button>
      </div>

      {mesas.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-6 text-center space-y-1">
          <MapPin className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">No hay mesas registradas</p>
          <p className="text-xs text-slate-500">Toca “Nueva mesa” para crear la primera.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {mesas.map((mesa) => {
            const ocupado = ocupadoId === mesa.id
            const confirmando = confirmarEliminarId === mesa.id
            const numPuestos = conteoPuestosPorMesa[mesa.id] || 0

            return (
              <div
                key={mesa.id}
                className={`bg-white rounded-3xl border border-slate-200 p-4 space-y-3 ${
                  !mesa.activa ? 'opacity-75' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                      {mesa.fila}
                      {mesa.columna}
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 truncate">
                        Mesa {mesa.posicion} · {mesa.zona}
                      </p>
                      <p className="text-xs text-slate-500">
                        {numPuestos === 1
                          ? '1 puesto asignado'
                          : `${numPuestos} puestos asignados`}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                      mesa.activa
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {mesa.activa ? 'Activa' : 'Inactiva'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => toggleActiva(mesa)}
                    className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border active:scale-95 disabled:opacity-60 ${
                      mesa.activa
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{mesa.activa ? 'Desactivar' : 'Activar'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => abrirModalEditar(mesa)}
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
                        onClick={() => eliminarMesa(mesa)}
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
                      onClick={() => setConfirmarEliminarId(mesa.id)}
                      aria-label={`Eliminar mesa ${mesa.fila}${mesa.columna}`}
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
                {editando ? 'Editar mesa' : 'Nueva mesa'}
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
              onSubmit={guardarMesa}
              className="overflow-y-auto px-5 py-4 space-y-3.5"
            >
              <div className="space-y-1">
                <label
                  htmlFor="mesa-zona"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Zona
                </label>
                <input
                  id="mesa-zona"
                  type="text"
                  required
                  value={zona}
                  onChange={(e) => setZona(e.target.value)}
                  placeholder="Pabellon CU"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="mesa-fila"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Fila
                  </label>
                  <input
                    id="mesa-fila"
                    type="text"
                    required
                    maxLength={4}
                    value={fila}
                    onChange={(e) => setFila(e.target.value.toUpperCase())}
                    placeholder="A"
                    className="w-full px-3 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none uppercase"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="mesa-columna"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Columna
                  </label>
                  <input
                    id="mesa-columna"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    required
                    value={columna}
                    onChange={(e) => setColumna(e.target.value)}
                    placeholder="1"
                    className="w-full px-3 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="mesa-posicion"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    No. Mesa
                  </label>
                  <input
                    id="mesa-posicion"
                    type="number"
                    inputMode="numeric"
                    min="1"
                    required
                    value={posicion}
                    onChange={(e) => setPosicion(e.target.value)}
                    placeholder="1"
                    className="w-full px-3 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700">
                  Disponibilidad
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setActiva(true)}
                    className={`py-2.5 rounded-xl text-xs font-bold border ${
                      activa
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    Activa
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiva(false)}
                    className={`py-2.5 rounded-xl text-xs font-bold border ${
                      !activa
                        ? 'bg-slate-800 text-white border-slate-800'
                        : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    Inactiva
                  </button>
                </div>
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
                      : 'Crear mesa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
