import { useMemo, useState } from 'react'
import { Clock, MapPin, Pencil, Plus, Store, Trash2, User, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { formatearHorario } from '../../lib/horarios'
import { formatearErrorSupabase } from '../../lib/supabaseErrors'

const CATEGORIAS_SUGERIDAS = ['Comida', 'Bebidas', 'Postres', 'Snacks', 'Accesorios']

const BADGE_ESTADO = {
  abierto: 'bg-emerald-100 text-emerald-800',
  pausado: 'bg-amber-100 text-amber-800',
  cerrado: 'bg-slate-200 text-slate-700',
}

export default function PuestosTab({
  puestos,
  mesas,
  horarios,
  perfiles,
  categorias = [],
  onRecargar,
  onFeedback,
}) {
  const [ocupadoId, setOcupadoId] = useState(null)
  const [confirmarEliminarId, setConfirmarEliminarId] = useState(null)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [editando, setEditando] = useState(null)
  const [nombre, setNombre] = useState('')
  const [categoria, setCategoria] = useState('')
  const [mesaId, setMesaId] = useState('')
  const [horarioId, setHorarioId] = useState('')
  const [propietarioId, setPropietarioId] = useState('')
  const [estado, setEstado] = useState('cerrado')
  const [descripcion, setDescripcion] = useState('')
  const [imagenUrl, setImagenUrl] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [modalError, setModalError] = useState('')

  const perfilesPorId = useMemo(() => {
    const mapa = {}
    for (const p of perfiles) {
      mapa[p.id] = p
    }
    return mapa
  }, [perfiles])

  const propietarioConPuesto = useMemo(() => {
    const mapa = {}
    for (const p of puestos) {
      if (p.propietario_id) {
        mapa[p.propietario_id] = p
      }
    }
    return mapa
  }, [puestos])

  const propietariosOpciones = useMemo(() => {
    const lista = perfiles.filter((p) => p.rol === 'propietario')
    if (
      editando?.propietario_id &&
      !lista.some((p) => p.id === editando.propietario_id) &&
      perfilesPorId[editando.propietario_id]
    ) {
      return [perfilesPorId[editando.propietario_id], ...lista]
    }
    return lista
  }, [perfiles, editando, perfilesPorId])

  const categoriasActivas = useMemo(
    () => categorias.filter((c) => c.activa).map((c) => c.nombre),
    [categorias]
  )

  const opcionesCategoria = useMemo(() => {
    const base = categoriasActivas.length > 0 ? categoriasActivas : CATEGORIAS_SUGERIDAS
    const actual = categoria.trim()
    if (actual && !base.includes(actual)) {
      return [actual, ...base]
    }
    return base
  }, [categoriasActivas, categoria])

  const abrirModalNuevo = () => {
    const primeraMesaActiva = mesas.find((m) => m.activa) || mesas[0]
    const primerHorario = horarios[0]
    const primerPropietarioLibre =
      propietariosOpciones.find((pr) => !propietarioConPuesto[pr.id]) ||
      propietariosOpciones[0]

    setEditando(null)
    setNombre('')
    setCategoria(categoriasActivas[0] || 'Comida')
    setMesaId(primeraMesaActiva ? String(primeraMesaActiva.id) : '')
    setHorarioId(primerHorario ? String(primerHorario.id) : '')
    setPropietarioId(primerPropietarioLibre ? primerPropietarioLibre.id : '')
    setEstado('cerrado')
    setDescripcion('')
    setImagenUrl('')
    setModalError('')
    setModalAbierto(true)
  }

  const abrirModalEditar = (puesto) => {
    setEditando(puesto)
    setNombre(puesto.nombre || '')
    setCategoria(puesto.categoria || '')
    setMesaId(puesto.mesa_id != null ? String(puesto.mesa_id) : '')
    setHorarioId(puesto.horario_id != null ? String(puesto.horario_id) : '')
    setPropietarioId(puesto.propietario_id || '')
    setEstado(puesto.estado || 'cerrado')
    setDescripcion(puesto.descripcion || '')
    setImagenUrl(puesto.imagen_url || '')
    setModalError('')
    setModalAbierto(true)
  }

  const cerrarModal = () => {
    if (guardando) return
    setModalAbierto(false)
    setEditando(null)
    setModalError('')
  }

  const guardarPuesto = async (e) => {
    e.preventDefault()
    if (guardando) return

    const nombreLimpio = nombre.trim()
    const categoriaLimpia = categoria.trim()
    if (!nombreLimpio || !categoriaLimpia) {
      setModalError('El nombre y la categoría del puesto son obligatorios.')
      return
    }
    if (!mesaId || !horarioId || !propietarioId) {
      setModalError('Debes seleccionar mesa, horario y propietario.')
      return
    }

    setModalError('')
    setGuardando(true)

    const mesaSeleccionada = mesas.find((m) => String(m.id) === String(mesaId))
    const horarioSeleccionado = horarios.find((h) => String(h.id) === String(horarioId))

    const payload = {
      nombre: nombreLimpio,
      categoria: categoriaLimpia,
      mesa_id: mesaSeleccionada ? mesaSeleccionada.id : mesaId,
      horario_id: horarioSeleccionado ? horarioSeleccionado.id : horarioId,
      propietario_id: propietarioId,
      estado,
      descripcion: descripcion.trim() || null,
      imagen_url: imagenUrl.trim() || null,
    }

    const res = editando
      ? await supabase
          .from('puestos')
          .update(payload)
          .eq('id', editando.id)
          .select()
          .single()
      : await supabase.from('puestos').insert(payload).select().single()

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
        ? `Puesto "${res.data.nombre}" actualizado.`
        : `Puesto "${res.data.nombre}" asignado.`,
    })
  }

  const eliminarPuesto = async (puesto) => {
    if (ocupadoId) return
    onFeedback(null)
    setOcupadoId(puesto.id)

    const { data, error } = await supabase
      .from('puestos')
      .delete()
      .eq('id', puesto.id)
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
        texto: 'No se eliminó el puesto (0 filas afectadas; revisa los permisos RLS).',
      })
      return
    }

    await onRecargar()
    onFeedback({ tipo: 'ok', texto: `Puesto "${puesto.nombre}" eliminado.` })
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-900">
          Puestos ({puestos.length})
        </h2>
        <button
          type="button"
          onClick={abrirModalNuevo}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold active:scale-95 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Asignar puesto</span>
        </button>
      </div>

      {puestos.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-6 text-center space-y-1">
          <Store className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            No hay puestos asignados
          </p>
          <p className="text-xs text-slate-500">
            Toca “Asignar puesto” para vincular un propietario a una mesa y horario.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {puestos.map((p) => {
            const ocupado = ocupadoId === p.id
            const confirmando = confirmarEliminarId === p.id
            const prop = perfilesPorId[p.propietario_id]

            return (
              <div
                key={p.id}
                className="bg-white rounded-3xl border border-slate-200 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-slate-900 truncate">
                      {p.nombre}
                    </p>
                    <p className="text-xs text-slate-500">{p.categoria}</p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize shrink-0 ${
                      BADGE_ESTADO[p.estado] || BADGE_ESTADO.cerrado
                    }`}
                  >
                    {p.estado}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="font-medium text-slate-800">
                      {p.mesa
                        ? `Sitio ${p.mesa.fila}${p.mesa.columna} · Mesa ${p.mesa.posicion}`
                        : 'Mesa no encontrada'}
                    </span>
                    {p.mesa && !p.mesa.activa && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                        Mesa inactiva
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>
                      {p.horario
                        ? `${p.horario.descripcion} · ${formatearHorario(p.horario)}`
                        : 'Sin horario'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="truncate">
                      {prop
                        ? `${prop.nombre || 'Propietario'} (${prop.correo}${
                            prop.matricula ? ` · ${prop.matricula}` : ''
                          })`
                        : p.propietario_id}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => abrirModalEditar(p)}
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
                        onClick={() => eliminarPuesto(p)}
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
                      aria-label={`Eliminar puesto ${p.nombre}`}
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
                {editando ? 'Editar puesto' : 'Asignar puesto'}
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
              onSubmit={guardarPuesto}
              className="overflow-y-auto px-5 py-4 space-y-3.5"
            >
              <div className="space-y-1">
                <label
                  htmlFor="admin-puesto-nombre"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Nombre del puesto
                </label>
                <input
                  id="admin-puesto-nombre"
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Chilaquiles El Inge"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-puesto-categoria"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Categoría
                </label>
                {categoriasActivas.length > 0 ? (
                  <select
                    id="admin-puesto-categoria"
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
                      id="admin-puesto-categoria"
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
                  htmlFor="admin-puesto-mesa"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Mesa
                </label>
                <select
                  id="admin-puesto-mesa"
                  required
                  value={mesaId}
                  onChange={(e) => setMesaId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Selecciona una mesa...</option>
                  {mesas.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      {m.fila}
                      {m.columna} · Mesa {m.posicion} ({m.zona})
                      {!m.activa ? ' [INACTIVA]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="admin-puesto-horario"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Horario
                </label>
                <select
                  id="admin-puesto-horario"
                  required
                  value={horarioId}
                  onChange={(e) => setHorarioId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Selecciona un horario...</option>
                  {horarios.map((h) => (
                    <option key={h.id} value={String(h.id)}>
                      {h.descripcion} ({formatearHorario(h)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="admin-puesto-propietario"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Propietario
                </label>
                <select
                  id="admin-puesto-propietario"
                  required
                  value={propietarioId}
                  onChange={(e) => setPropietarioId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                >
                  <option value="">Selecciona un propietario...</option>
                  {propietariosOpciones.map((prop) => {
                    const puestoPrevio = propietarioConPuesto[prop.id]
                    const ocupadoPorOtro =
                      puestoPrevio && puestoPrevio.id !== editando?.id
                    return (
                      <option key={prop.id} value={prop.id}>
                        {prop.nombre || prop.correo} · {prop.correo}
                        {ocupadoPorOtro
                          ? ` (Ya tiene puesto: ${puestoPrevio.nombre})`
                          : ''}
                      </option>
                    )
                  })}
                </select>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700">
                  Estado inicial
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {['cerrado', 'pausado', 'abierto'].map((est) => (
                    <button
                      key={est}
                      type="button"
                      onClick={() => setEstado(est)}
                      className={`py-2 rounded-xl text-xs font-bold capitalize border ${
                        estado === est
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {est}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="admin-puesto-desc"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Descripción (opcional)
                </label>
                <textarea
                  id="admin-puesto-desc"
                  rows={2}
                  value={descripcion}
                  onChange={(e) => setDescripcion(e.target.value)}
                  placeholder="Descripción breve del puesto..."
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="admin-puesto-img"
                  className="block text-xs font-semibold text-slate-700"
                >
                  URL de imagen (opcional)
                </label>
                <input
                  id="admin-puesto-img"
                  type="url"
                  value={imagenUrl}
                  onChange={(e) => setImagenUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                />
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
                      : 'Asignar puesto'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
