/**
 * Utilidades de manejo de errores para Server Actions.
 *
 * Los mensajes de error internos (Prisma, conexión, etc.) no deben filtrarse
 * al cliente: solo los errores de negocio (Error con mensaje en español,
 * lanzados por los services) llegan tal cual; el resto se reemplaza por un
 * mensaje genérico. El detalle completo se loguea en el servidor.
 */

/** Códigos Prisma conocidos traducidos a mensajes útiles en español */
const MENSAJES_PRISMA: Record<string, string> = {
  P2002: 'Ya existe un registro con esos datos (código o identificador duplicado).',
  P2003: 'La operación viola una restricción de integridad (registro relacionado).',
  P2025: 'El registro no existe o fue eliminado.',
}

/**
 * Devuelve el mensaje seguro para mostrar al cliente:
 *  - Errores de negocio (`Error` común lanzado por services) → su mensaje.
 *  - Errores Prisma (propiedad `code` con prefijo "P" o nombre PrismaClient*)
 *    → mensaje traducido o genérico.
 *  - Cualquier otra cosa → el fallback indicado.
 */
export function mensajeError(error: unknown, fallback = 'Ocurrió un error inesperado. Intente nuevamente.'): string {
  if (error instanceof Error) {
    const codigo = (error as { code?: unknown }).code
    if (typeof codigo === 'string' && codigo.startsWith('P')) {
      return MENSAJES_PRISMA[codigo] ?? fallback
    }
    if (error.name?.startsWith('PrismaClient') || error.name === 'PrismaClientInitializationError') {
      return fallback
    }
    return error.message || fallback
  }
  if (typeof error === 'string' && error.length > 0) {
    return error
  }
  return fallback
}
