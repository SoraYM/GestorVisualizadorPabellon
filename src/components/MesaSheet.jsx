import { useState } from 'react'
import { X, Clock, Tag } from 'lucide-react'
import {
  DIAS_CORTO,
  estaEnHorario,
  obtenerEstadoEfectivo,
  obtenerPuestoActivoEnMesa,
} from '../lib/horarios'

const BADGE_ESTADO = {
  abierto: 'bg-emerald-100 text-emerald-800',
  pausado: 'bg-amber-100 text-amber-800',
  cerrado: 'bg-slate-200 text-slate-700',
}

export default function MesaSheet({ mesa, puestos, ahora = new Date(), onClose }) {
  const [turnoId, setTurnoId] = useState(() => {
    if (!puestos?.length) return null
    const enTurno = obtenerPuestoActivoEnMesa(puestos, ahora)
    return (enTurno || puestos[0]).id
  })

  if (!mesa) return null

  const puestoActual = puestos.find((p) => p.id === turnoId) || puestos[0]
  const estadoEfectivo = obtenerEstadoEfectivo(puestoActual, ahora)
  const enHorarioActual = estaEnHorario(puestoActual?.horario, ahora)
  const articulosVisibles = (puestoActual?.articulos || [])
    .filter((a) => a.estado !== 'oculto')
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/50 flex items-end justify-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-t-3xl max-h-[85vh] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Agarradera superior */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1.5 rounded-full bg-slate-300" />
        </div>

        {/* Cabecera */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-100">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">
              {mesa.zona}
            </p>
            <h2 className="text-lg font-bold text-slate-900">
              Sitio {mesa.fila}{mesa.columna} · Mesa {mesa.posicion}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-slate-100 text-slate-600 active:scale-95"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Contenido */}
        <div className="overflow-y-auto px-5 py-4 space-y-4">
          {puestos.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Esta mesa aún no tiene puestos asignados.
            </p>
          ) : (
            <>
              {puestos.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {puestos.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setTurnoId(p.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border ${
                        p.id === puestoActual?.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {p.horario?.descripcion || `Turno ${idx + 1}`}
                    </button>
                  ))}
                </div>
              )}

              {puestoActual && (
                <>
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xl font-bold text-slate-900">
                        {puestoActual.nombre}
                      </h3>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold capitalize shrink-0 ${
                          BADGE_ESTADO[estadoEfectivo] || BADGE_ESTADO.cerrado
                        }`}
                      >
                        {estadoEfectivo}
                      </span>
                    </div>

                    {puestoActual.descripcion && (
                      <p className="text-sm text-slate-600">{puestoActual.descripcion}</p>
                    )}

                    <div className="flex flex-wrap gap-3 text-xs text-slate-500 pt-1">
                      <span className="inline-flex items-center gap-1">
                        <Tag className="w-3.5 h-3.5" />
                        {puestoActual.categoria}
                      </span>
                      {puestoActual.horario && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {puestoActual.horario.dias?.map((d) => DIAS_CORTO[d]).join(', ')} ·{' '}
                          {puestoActual.horario.hora_inicio?.slice(0, 5)}–
                          {puestoActual.horario.hora_fin?.slice(0, 5)}
                        </span>
                      )}
                    </div>

                    {!enHorarioActual && (
                      <p className="text-xs font-medium text-slate-500">
                        Fuera de horario de atención
                      </p>
                    )}
                  </div>

                  {/* Catálogo */}
                  <div className="pt-2">
                    <h4 className="text-sm font-bold text-slate-800 mb-2">
                      Catálogo ({articulosVisibles.length})
                    </h4>
                    {articulosVisibles.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        Este puesto aún no tiene artículos registrados.
                      </p>
                    ) : (
                      <div className="space-y-2 pb-4">
                        {articulosVisibles.map((art) => (
                          <div
                            key={art.id}
                            className={`flex items-center justify-between gap-3 p-3 rounded-2xl border ${
                              art.estado === 'agotado'
                                ? 'bg-slate-50 border-slate-200 opacity-65'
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
                                {art.estado === 'agotado' ? 'Agotado' : 'Disponible'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}