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

export function fueActualizadoEnTurnoActual(puesto, ahora = new Date()) {
  if (!puesto || !estaEnHorario(puesto.horario, ahora)) return false

  // Retrocompatible si la columna aún no existe en Supabase
  if (puesto.estado_actualizado_en === undefined) return true
  if (!puesto.estado_actualizado_en) return false

  const actualizado = new Date(puesto.estado_actualizado_en)
  if (Number.isNaN(actualizado.getTime())) return false

  const inicioMin = horaAMinutos(puesto.horario?.hora_inicio)
  if (inicioMin === null) return false

  const inicioTurnoHoy = new Date(
    ahora.getFullYear(),
    ahora.getMonth(),
    ahora.getDate(),
    Math.floor(inicioMin / 60),
    inicioMin % 60,
    0,
    0
  )

  const margenMs = 2 * 60 * 1000
  return (
    actualizado.getTime() >= inicioTurnoHoy.getTime() - margenMs &&
    actualizado.getTime() <= ahora.getTime() + margenMs
  )
}

export function obtenerEstadoEfectivo(puesto, ahora = new Date()) {
  if (
    !puesto ||
    puesto.estado === 'cerrado' ||
    !estaEnHorario(puesto.horario, ahora) ||
    !fueActualizadoEnTurnoActual(puesto, ahora)
  ) {
    return 'cerrado'
  }
  return puesto.estado
}

export function obtenerMotivoEstado(puesto, ahora = new Date()) {
  if (!puesto) return ''
  if (!estaEnHorario(puesto.horario, ahora)) {
    return 'Fuera de horario de atención'
  }
  if (obtenerEstadoEfectivo(puesto, ahora) !== 'cerrado') {
    return ''
  }
  if (
    puesto.estado_actualizado_en !== undefined &&
    !fueActualizadoEnTurnoActual(puesto, ahora)
  ) {
    return 'En horario · El propietario aún no ha abierto hoy'
  }
  return 'Cerrado por el propietario en este turno'
}

export function obtenerPuestoActivoEnMesa(listaPuestos, ahora = new Date()) {
  if (!Array.isArray(listaPuestos) || listaPuestos.length === 0) return null
  return listaPuestos.find((p) => estaEnHorario(p.horario, ahora)) || null
}

export function esSiguienteTurnoHoy(horario, ahora = new Date()) {
  if (!horario || !Array.isArray(horario.dias)) return false

  const diaISO = ahora.getDay() === 0 ? 7 : ahora.getDay()
  if (!horario.dias.map(Number).includes(diaISO)) return false

  const inicio = horaAMinutos(horario.hora_inicio)
  const fin = horaAMinutos(horario.hora_fin)
  if (inicio === null || fin === null || fin <= inicio) return false

  const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes()
  return minutosAhora < inicio
}

export function obtenerProximaApertura(horario, ahora = new Date()) {
  if (!horario || !Array.isArray(horario.dias) || horario.dias.length === 0) {
    return null
  }

  const diasSet = new Set(horario.dias.map(Number))
  const inicio = horaAMinutos(horario.hora_inicio)
  if (inicio === null) return null

  const horaTexto = horario.hora_inicio?.slice(0, 5) || '--:--'
  const diaISO = ahora.getDay() === 0 ? 7 : ahora.getDay()
  const minutosAhora = ahora.getHours() * 60 + ahora.getMinutes()

  for (let offset = 0; offset <= 7; offset += 1) {
    const diaCandidato = ((diaISO - 1 + offset) % 7) + 1
    if (!diasSet.has(diaCandidato)) continue

    if (offset === 0) {
      if (minutosAhora < inicio) {
        return `Hoy · ${horaTexto}`
      }
      continue
    }

    if (offset === 1) {
      return `Mañana · ${horaTexto}`
    }

    return `${DIAS_CORTO[diaCandidato]} · ${horaTexto}`
  }

  return null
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
