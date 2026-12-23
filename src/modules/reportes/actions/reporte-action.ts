/**
 * Reporte Actions
 * Server Actions del panel de reportes.
 * Guards: sesión + `reportes.read` (toggleable en el panel de usuarios;
 * antes se exigía 'reportes.generate', no toggleable, y el toggle "Ver"
 * del módulo solo escondía el enlace sin cortar los datos).
 */

"use server"

import { auth } from '@/shared/auth/nextauth'
import { tienePermisoEfectivo } from '@/shared/security/permisos-efectivos'
import { reporteService } from '../services/reporte-service'
import { listarReporteValidator, type ListarReporteInput } from '../validators/reporte-validator'
import { mensajeError } from '@/shared/utils/errores'

/** Resumen agregado de reportes (exacto, calculado en la BD) */
export async function obtenerResumenReportesAction() {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    if (!tienePermisoEfectivo(session.user, 'reportes.read')) {
      return { success: false as const, error: 'No autorizado para ver reportes' }
    }

    const resumen = await reporteService.obtenerResumen()
    return { success: true as const, data: resumen }
  } catch (error) {
    console.error('Error obteniendo resumen de reportes:', error)
    return { success: false as const, error: mensajeError(error, 'Error al obtener el resumen de reportes') }
  }
}

/** Listado paginado de avalúos con valores (tabla y export CSV) */
export async function listarReporteDetalleAction(filters?: ListarReporteInput) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    if (!tienePermisoEfectivo(session.user, 'reportes.read')) {
      return { success: false as const, error: 'No autorizado para ver reportes' }
    }

    const validated = listarReporteValidator.safeParse(filters || {})
    if (!validated.success) {
      return { success: false as const, error: validated.error.issues[0].message }
    }

    const result = await reporteService.listarDetalle(validated.data)
    return { success: true as const, data: result }
  } catch (error) {
    console.error('Error listando detalle de reportes:', error)
    return { success: false as const, error: mensajeError(error, 'Error al listar los reportes') }
  }
}
