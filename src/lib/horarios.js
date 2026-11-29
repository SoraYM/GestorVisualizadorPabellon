export const DIAS_CORTO = ['', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']

export function horaAMinutos(horaStr) {
  if (!horaStr || typeof horaStr !== 'string') return null
  const match = horaStr.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  if (!match) return null

  const horas = Number(match[1])
  const minutos = Number(match[2])
  const valido =
    (horas === 24 && minutos === 0) ||
    (horas >= 0 && horas <= 23 && minutos >= 0 && minutos <= 59)

  return valido ? horas * 60 + minutos : null
}

export function estaEnHorario(horario, ahora = new Date()) {
  if (!horario || !Array.isArray(horario.dias)) return false

  const diaISO = ahora.getDay() === 0 ? 7 : ahora.getDay()
  if (!horario.dias.map(Number).includes(diaISO)) return false

  const inicio = horaAMinutos(horario.hora_inicio)
  const fin = horaAMinutos(horario.hora_fin)
  if (inicio === null || fin === null || fin <= inicio) return false

  const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes()
  return minutosAhora >= inicio && minutosAhora < fin
}

export function obtenerEstadoEfectivo(puesto, ahora = new Date()) {
  if (!puesto || puesto.estado === 'cerrado' || !estaEnHorario(puesto.horario, ahora)) {
    return 'cerrado'
  }
  return puesto.estado
}

export function obtenerPuestoActivoEnMesa(listaPuestos, ahora = new Date()) {
  if (!Array.isArray(listaPuestos) || listaPuestos.length === 0) return null
  return listaPuestos.find((p) => estaEnHorario(p.horario, ahora)) || null
}

export function formatearHorario(horario) {
  if (!horario) return 'Sin horario asignado'
  const dias = Array.isArray(horario.dias)
    ? horario.dias
        .map((d) => DIAS_CORTO[Number(d)])
        .filter(Boolean)
        .join(', ')
    : ''
  const inicio = horario.hora_inicio?.slice(0, 5) || '--:--'
  const fin = horario.hora_fin?.slice(0, 5) || '--:--'
  return dias ? `${dias} · ${inicio}–${fin}` : `${inicio}–${fin}`
}
