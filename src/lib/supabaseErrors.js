export function formatearErrorSupabase(error) {
  if (!error) return 'Ocurrió un error inesperado.'

  if (error.code === 'PGRST116') {
    return 'No se guardó el cambio (0 filas afectadas; revisa los permisos RLS en Supabase).'
  }

  if (error.code === '23505') {
    const texto = `${error.message || ''} ${error.details || ''}`.toLowerCase()
    if (texto.includes('propietario')) {
      return `Propietario duplicado: este propietario ya tiene un puesto asignado. (${error.message})`
    }
    if (texto.includes('categoria')) {
      return `Categoría duplicada: ya existe una categoría con ese nombre. (${error.message})`
    }
    if (
      texto.includes('zona') ||
      texto.includes('fila') ||
      texto.includes('columna') ||
      texto.includes('sitio')
    ) {
      return `Sitio duplicado: ya existe una mesa con esa zona, fila y columna. (${error.message})`
    }
    return `Registro duplicado: ya existe un elemento con esos datos. (${error.message})`
  }

  if (error.code === '23503') {
    return `No se puede eliminar o modificar porque tiene registros relacionados (puestos/artículos). (${error.message})`
  }

  if (error.code === '23514') {
    return `Valor fuera de las reglas permitidas por la base de datos. (${error.message})`
  }

  if (error.code === '42501') {
    return `Permiso denegado por seguridad (RLS). (${error.message})`
  }

  return error.message || 'Ocurrió un error inesperado.'
}
