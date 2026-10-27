/**
 * Radar Actions
 * Server Actions para generar y consultar el radar de equipamientos.
 *
 * Guards:
 *  - Lectura (obtener): solo sesión.
 *  - Escritura (generar/eliminar): permiso `avaluos.update` + el avalúo no
 *    puede estar APROBADO (el PDF aprobado debe corresponder a la BD).
 */

"use server"

import { auth } from '@/shared/auth/nextauth'
import { ROLES_CONFIG } from '@/config/roles'
import { auditService, AuditAction } from '@/shared/security/audit-service'
import { radarService } from '../services/radar-service'
import {
  generarRadarValidator,
  eliminarEquipamientoValidator,
} from '../validators/radar-validator'
import { mensajeError } from '@/shared/utils/errores'

/** Genera el radar de equipamientos para un avalúo (consulta OSM Overpass) */
export async function generarRadarAction(avaluoId: string, radio: number = 500) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }
    if (!ROLES_CONFIG.tienePermiso(session.user.role ?? '', 'avaluos.update')) {
      return { success: false as const, error: 'No autorizado para modificar el radar' }
    }

    const parsed = generarRadarValidator.safeParse({ avaluoId, radio })
    if (!parsed.success) {
      return { success: false as const, error: parsed.error.issues[0].message }
    }

    const entorno = await radarService.generar(parsed.data.avaluoId, parsed.data.radio)
    await auditService.log({
      userId: session.user.id!,
      action: AuditAction.RADAR_GENERATED,
      tableName: 'AvaluoEntorno',
      recordId: parsed.data.avaluoId,
      newValue: { radio: parsed.data.radio },
    })
    return { success: true as const, data: entorno }
  } catch (error: unknown) {
    console.error('Error generando radar:', error)
    return { success: false as const, error: mensajeError(error, 'Error al generar el radar') }
  }
}

/** Obtiene el radar almacenado de un avalúo */
export async function obtenerRadarAction(avaluoId: string) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }
    if (!avaluoId || typeof avaluoId !== 'string') {
      return { success: false as const, error: 'Identificador de avalúo inválido' }
    }

    const entorno = await radarService.obtener(avaluoId)
    return { success: true as const, data: entorno }
  } catch (error: unknown) {
    console.error('Error obteniendo radar:', error)
    return { success: false as const, error: mensajeError(error, 'Error al obtener el radar') }
  }
}

/**
 * Elimina un equipamiento concreto de la BD (borrado permanente).
 * Usado por el botón de eliminación en la lista del radar.
 */
export async function eliminarEquipamientoAction(equipamientoId: string) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }
    if (!ROLES_CONFIG.tienePermiso(session.user.role ?? '', 'avaluos.update')) {
      return { success: false as const, error: 'No autorizado para modificar el radar' }
    }

    const parsed = eliminarEquipamientoValidator.safeParse({ equipamientoId })
    if (!parsed.success) {
      return { success: false as const, error: parsed.error.issues[0].message }
    }

    await radarService.eliminarEquipamiento(parsed.data.equipamientoId)
    await auditService.log({
      userId: session.user.id!,
      action: AuditAction.EQUIPAMIENTO_DELETED,
      tableName: 'Equipamiento',
      recordId: parsed.data.equipamientoId,
      oldValue: { eliminado: true },
    })
    return { success: true as const, data: { id: parsed.data.equipamientoId } }
  } catch (error) {
    console.error('Error eliminando equipamiento:', error)
    return { success: false as const, error: mensajeError(error, 'Error al eliminar el equipamiento') }
  }
}
