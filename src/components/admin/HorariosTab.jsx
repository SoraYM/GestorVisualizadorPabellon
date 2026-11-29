import { useMemo, useState } from 'react'
import { Clock, Pencil, Plus, Trash2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { horaAMinutos } from '../../lib/horarios'
import { formatearErrorSupabase } from '../../lib/supabaseErrors'

const DIAS_SEMANA = [
  { num: 1, label: 'L' },
  { num: 2, label: 'M' },
  { num: 3, label: 'Mi' },
  { num: 4, label: 'J' },
  { num: 5, label: 'V' },
  { num: 6, label: 'S' },
  { num: 7, label: 'D' },
]

const PRESETS_DIAS = [
  { label: 'L-Mi-V', dias: [1, 3, 5] },
  { label: 'Ma-Ju', dias: [2, 4] },
  { label: 'L–V', dias: [1, 2, 3, 4, 5] },
  { label: 'Todos', dias: [1, 2, 3, 4, 5, 6, 7] },
]

export default function HorariosTab({ horarios, puestos, onRecargar, onFeedback }) {
  const [ocupadoId, setOcupadoId] = useState(null)
  const [confirmarEliminarId, setConfirmarEliminarId] = useState(null)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [editando, setEditando] = useState(null)
  const [descripcion, setDescripcion] = useState('')
  const [dias, setDias] = useState([1, 3, 5])
  const [horaInicio, setHoraInicio] = useState('08:00')
  const [horaFin, setHoraFin] = useState('13:00')
  const [guardando, setGuardando] = useState(false)
  const [modalError, setModalError] = useState('')

  const conteoPuestosPorHorario = useMemo(() => {
    const mapa = {}
    for (const p of puestos) {
      mapa[p.horario_id] = (mapa[p.horario_id] || 0) + 1
    }
    return mapa
  }, [puestos])

  const abrirModalNuevo = () => {
    setEditando(null)
    setDescripcion('')
    setDias([1, 3, 5])
    setHoraInicio('08:00')
    setHoraFin('13:00')
    setModalError('')
    setModalAbierto(true)
  }

  const abrirModalEditar = (horario) => {
    setEditando(horario)
    setDescripcion(horario.descripcion || '')
    setDias(Array.isArray(horario.dias) ? [...horario.dias].map(Number).sort((a, b) => a - b) : [])
    setHoraInicio(horario.hora_inicio?.slice(0, 5) || '08:00')
    setHoraFin(horario.hora_fin?.slice(0, 5) || '13:00')
    setModalError('')
    setModalAbierto(true)
  }

  const cerrarModal = () => {
    if (guardando) return
    setModalAbierto(false)
    setEditando(null)
    setModalError('')
  }

  const toggleDia = (num) => {
    setDias((prev) =>
      prev.includes(num)
        ? prev.filter((d) => d !== num)
        : [...prev, num].sort((a, b) => a - b)
    )
  }

  const guardarHorario = async (e) => {
    e.preventDefault()
    if (guardando) return

    const descLimpia = descripcion.trim()
    const diasOrdenados = [...dias].map(Number).sort((a, b) => a - b)
    const iniMin = horaAMinutos(horaInicio)
    const finMin = horaAMinutos(horaFin)

    if (!descLimpia) {
      setModalError('La descripción del horario es obligatoria.')
      return
    }
    if (diasOrdenados.length === 0) {
      setModalError('Selecciona al menos un día de la semana (L–D).')
      return
    }
    if (iniMin === null || finMin === null || finMin <= iniMin) {
      setModalError('La hora de fin debe ser posterior a la hora de inicio.')
      return
    }

    setModalError('')
    setGuardando(true)

    const payload = {
      descripcion: descLimpia,
      dias: diasOrdenados,
      hora_inicio: horaInicio,
      hora_fin: horaFin,
    }

    const res = editando
      ? await supabase
          .from('horarios')
          .update(payload)
          .eq('id', editando.id)
          .select()
          .single()
      : await supabase.from('horarios').insert(payload).select().single()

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
        ? `Horario "${res.data.descripcion}" actualizado.`
        : `Horario "${res.data.descripcion}" creado.`,
    })
  }

  const eliminarHorario = async (horario) => {
    if (ocupadoId) return
    onFeedback(null)
    setOcupadoId(horario.id)

    const { data, error } = await supabase
      .from('horarios')
      .delete()
      .eq('id', horario.id)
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
        texto: 'No se eliminó el horario (0 filas afectadas; revisa los permisos RLS).',
      })
      return
    }

    await onRecargar()
    onFeedback({ tipo: 'ok', texto: `Horario "${horario.descripcion}" eliminado.` })
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-900">
          Horarios ({horarios.length})
        </h2>
        <button
          type="button"
          onClick={abrirModalNuevo}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold active:scale-95 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo horario</span>
        </button>
      </div>

      {horarios.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-6 text-center space-y-1">
          <Clock className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            No hay horarios registrados
          </p>
          <p className="text-xs text-slate-500">
            Toca “Nuevo horario” para definir un turno.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {horarios.map((h) => {
            const ocupado = ocupadoId === h.id
            const confirmando = confirmarEliminarId === h.id
            const numPuestos = conteoPuestosPorHorario[h.id] || 0
            const diasSet = new Set((h.dias || []).map(Number))

            return (
              <div
                key={h.id}
                className="bg-white rounded-3xl border border-slate-200 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-900 truncate">
                      {h.descripcion}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {h.hora_inicio?.slice(0, 5)}–{h.hora_fin?.slice(0, 5)} ·{' '}
                      {numPuestos === 1
                        ? '1 puesto asignado'
                        : `${numPuestos} puestos asignados`}
                    </p>
                  </div>
                </div>

                {/* Días L-D */}
                <div className="grid grid-cols-7 gap-1.5">
                  {DIAS_SEMANA.map(({ num, label }) => {
                    const activo = diasSet.has(num)
                    return (
                      <span
                        key={num}
                        className={`py-1.5 rounded-xl text-center text-[11px] font-bold border ${
                          activo
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-400 border-slate-200'
                        }`}
                      >
                        {label}
                      </span>
                    )
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => abrirModalEditar(h)}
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
                        onClick={() => eliminarHorario(h)}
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
                      onClick={() => setConfirmarEliminarId(h.id)}
                      aria-label={`Eliminar horario ${h.descripcion}`}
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
                {editando ? 'Editar horario' : 'Nuevo horario'}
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
              onSubmit={guardarHorario}
              className="overflow-y-auto px-5 py-4 space-y-4"
            >
              <div className="space-y-1">
                <label
                  htmlFor="horario-desc"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Descripción del turno
                </label>
                <input
                  id="horario-desc"
                  type="text"
                  required
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  placeholder="Ej. Matutino L-Mi-V"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-700">
                  Días de atención (L–D)
                </span>
                <div className="grid grid-cols-7 gap-1.5">
                  {DIAS_SEMANA.map(({ num, label }) => {
                    const activo = dias.includes(num)
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => toggleDia(num)}
                        className={`py-2.5 rounded-xl text-xs font-bold border active:scale-95 transition ${
                          activo
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    )
                  })}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {PRESETS_DIAS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setDias([...preset.dias])}
                      className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="horario-inicio"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Hora de inicio
                  </label>
                  <input
                    id="horario-inicio"
                    type="time"
                    required
                    value={horaInicio}
                    onChange={(e) => setHoraInicio(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="horario-fin"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Hora de fin
                  </label>
                  <input
                    id="horario-fin"
                    type="time"
                    required
                    value={horaFin}
                    onChange={(e) => setHoraFin(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                  />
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
                      : 'Crear horario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
