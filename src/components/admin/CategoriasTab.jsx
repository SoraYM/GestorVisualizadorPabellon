import { useMemo, useState } from 'react'
import { AlertCircle, Pencil, Plus, Power, Tag, Trash2, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { formatearErrorSupabase } from '../../lib/supabaseErrors'

export default function CategoriasTab({
  categorias,
  tablaFaltante,
  puestos,
  onRecargar,
  onFeedback,
}) {
  const [ocupadoId, setOcupadoId] = useState(null)
  const [confirmarEliminarId, setConfirmarEliminarId] = useState(null)

  const [modalAbierto, setModalAbierto] = useState(false)
  const [editando, setEditando] = useState(null)
  const [nombre, setNombre] = useState('')
  const [activa, setActiva] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [modalError, setModalError] = useState('')

  const conteoPorCategoria = useMemo(() => {
    const mapa = {}
    for (const p of puestos) {
      const key = (p.categoria || '').trim().toLowerCase()
      if (key) {
        mapa[key] = (mapa[key] || 0) + 1
      }
    }
    return mapa
  }, [puestos])

  const abrirModalNueva = () => {
    setEditando(null)
    setNombre('')
    setActiva(true)
    setModalError('')
    setModalAbierto(true)
  }

  const abrirModalEditar = (cat) => {
    setEditando(cat)
    setNombre(cat.nombre || '')
    setActiva(Boolean(cat.activa))
    setModalError('')
    setModalAbierto(true)
  }

  const cerrarModal = () => {
    if (guardando) return
    setModalAbierto(false)
    setEditando(null)
    setModalError('')
  }

  const guardarCategoria = async (e) => {
    e.preventDefault()
    if (guardando) return

    const nombreLimpio = nombre.trim()
    if (!nombreLimpio) {
      setModalError('El nombre de la categoría es obligatorio.')
      return
    }

    setModalError('')
    setGuardando(true)

    const payload = {
      nombre: nombreLimpio,
      activa,
    }

    const res = editando
      ? await supabase
          .from('categorias')
          .update(payload)
          .eq('id', editando.id)
          .select()
          .single()
      : await supabase.from('categorias').insert(payload).select().single()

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
        ? `Categoría "${res.data.nombre}" actualizada.`
        : `Categoría "${res.data.nombre}" creada.`,
    })
  }

  const toggleActiva = async (cat) => {
    if (ocupadoId) return
    onFeedback(null)
    setOcupadoId(cat.id)

    const { data, error } = await supabase
      .from('categorias')
      .update({ activa: !cat.activa })
      .eq('id', cat.id)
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
      texto: `Categoría "${data.nombre}" marcada como ${
        data.activa ? 'activa' : 'inactiva'
      }.`,
    })
  }

  const eliminarCategoria = async (cat) => {
    if (ocupadoId) return
    onFeedback(null)
    setOcupadoId(cat.id)

    const { data, error } = await supabase
      .from('categorias')
      .delete()
      .eq('id', cat.id)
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
        texto: 'No se eliminó la categoría (0 filas afectadas; revisa los permisos RLS).',
      })
      return
    }

    await onRecargar()
    onFeedback({ tipo: 'ok', texto: `Categoría "${cat.nombre}" eliminada.` })
  }

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-slate-900">
          Categorías ({categorias.length})
        </h2>
        <button
          type="button"
          disabled={tablaFaltante}
          onClick={abrirModalNueva}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold active:scale-95 transition disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          <span>Nueva categoría</span>
        </button>
      </div>

      {tablaFaltante ? (
        <div className="bg-amber-50 rounded-3xl border border-amber-200 p-5 space-y-2 text-xs text-amber-900">
          <div className="flex items-center gap-2 font-bold text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Falta crear la tabla en Supabase</span>
          </div>
          <p>
            Aún no existe <code className="font-mono font-semibold">public.categorias</code>{' '}
            en tu base de datos. Ejecuta el script SQL para habilitar el catálogo
            administrable de categorías.
          </p>
        </div>
      ) : categorias.length === 0 ? (
        <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-6 text-center space-y-1">
          <Tag className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            No hay categorías registradas
          </p>
          <p className="text-xs text-slate-500">
            Toca “Nueva categoría” para agregar la primera.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {categorias.map((cat) => {
            const ocupado = ocupadoId === cat.id
            const confirmando = confirmarEliminarId === cat.id
            const numPuestos =
              conteoPorCategoria[(cat.nombre || '').trim().toLowerCase()] || 0

            return (
              <div
                key={cat.id}
                className={`bg-white rounded-3xl border border-slate-200 p-4 space-y-3 ${
                  !cat.activa ? 'opacity-75' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <Tag className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-sm text-slate-900 truncate">
                        {cat.nombre}
                      </p>
                      <p className="text-xs text-slate-500">
                        {numPuestos === 0
                          ? 'Sin puestos'
                          : numPuestos === 1
                            ? '1 puesto'
                            : `${numPuestos} puestos`}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0 ${
                      cat.activa
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {cat.activa ? 'Activa' : 'Inactiva'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => toggleActiva(cat)}
                    className={`flex-1 py-2 px-2.5 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border active:scale-95 disabled:opacity-60 ${
                      cat.activa
                        ? 'bg-amber-50 border-amber-200 text-amber-800'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{cat.activa ? 'Desactivar' : 'Activar'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => abrirModalEditar(cat)}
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
                        onClick={() => eliminarCategoria(cat)}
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
                      onClick={() => setConfirmarEliminarId(cat.id)}
                      aria-label={`Eliminar categoría ${cat.nombre}`}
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
                {editando ? 'Editar categoría' : 'Nueva categoría'}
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
              onSubmit={guardarCategoria}
              className="overflow-y-auto px-5 py-4 space-y-4"
            >
              <div className="space-y-1">
                <label
                  htmlFor="cat-nombre"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Nombre de la categoría
                </label>
                <input
                  id="cat-nombre"
                  type="text"
                  required
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Ej. Comida"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-100 rounded-xl border border-transparent focus:bg-white focus:border-blue-500 focus:outline-none"
                />
                {editando && (
                  <p className="text-[11px] text-slate-400">
                    Si cambias el nombre, el trigger en Supabase actualizará automáticamente
                    los puestos asignados.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-slate-700">Estado</span>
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
                      : 'Crear categoría'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
