/**
 * Comparable Actions
 * Server Actions para CRUD de comparables de mercado y búsqueda de cercanos.
 * Guards: sesión + `avaluos.update` + PROPIEDAD (solo el creador del avalúo
 * o una autoridad 'avaluos.approve'=ADMIN mutan sus comparables).
 */

"use server"

import { auth } from '@/shared/auth/nextauth'
import { tienePermisoEfectivo } from '@/shared/security/permisos-efectivos'
import { auditService, AuditAction } from '@/shared/security/audit-service'
import { comparableService } from '../services/comparable-service'
import { avaluoService } from '@/modules/avaluos/services/avaluo-service'
import { asegurarAutorOAutoridad } from '@/modules/avaluos/services/avaluo-permisos'
import { comparableValidator, buscarComparablesValidator } from '../validators/comparable-validator'
import type { TipoComparable } from '../types/comparable.types'
import { mensajeError } from '@/shared/utils/errores'

/** Agregar comparable de mercado a un avalúo existente */
export async function agregarComparableAction(avaluoId: string, input: unknown) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    if (!tienePermisoEfectivo(session.user, 'avaluos.update')) {
      return { success: false as const, error: 'No autorizado para modificar este avalúo' }
    }

    await asegurarAutorOAutoridad(session.user, avaluoId)

    const validated = comparableValidator.safeParse(input)
    if (!validated.success) {
      return { success: false as const, error: validated.error.issues[0].message }
    }

    await comparableService.agregar(avaluoId, validated.data)
    const detalle = await avaluoService.getById(avaluoId)
    await auditService.log({
      userId: session.user.id!,
      action: AuditAction.COMPARABLE_CREATED,
      tableName: 'comparables',
      recordId: avaluoId,
      newValue: { tipo: validated.data.tipo },
    })
    return { success: true as const, data: detalle }
  } catch (error) {
    console.error('Error agregando comparable:', error)
    return { success: false as const, error: mensajeError(error, 'Error al agregar el comparable') }
  }
}

/** Actualizar un comparable existente */
export async function actualizarComparableAction(
  avaluoId: string,
  comparableId: string,
  input: unknown,
) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    if (!tienePermisoEfectivo(session.user, 'avaluos.update')) {
      return { success: false as const, error: 'No autorizado para modificar este avalúo' }
    }

    await asegurarAutorOAutoridad(session.user, avaluoId)

    const validated = comparableValidator.safeParse(input)
    if (!validated.success) {
      return { success: false as const, error: validated.error.issues[0].message }
    }

    await comparableService.actualizar(avaluoId, comparableId, validated.data)
    const detalle = await avaluoService.getById(avaluoId)
    await auditService.log({
      userId: session.user.id!,
      action: AuditAction.COMPARABLE_UPDATED,
      tableName: 'comparables',
      recordId: comparableId,
    })
    return { success: true as const, data: detalle }
  } catch (error) {
    console.error('Error actualizando comparable:', error)
    return { success: false as const, error: mensajeError(error, 'Error al actualizar el comparable') }
  }
}

/** Eliminar un comparable existente */
export async function eliminarComparableAction(
  avaluoId: string,
  comparableId: string,
  tipo: TipoComparable,
) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    if (!tienePermisoEfectivo(session.user, 'avaluos.update')) {
      return { success: false as const, error: 'No autorizado para modificar este avalúo' }
    }

    await asegurarAutorOAutoridad(session.user, avaluoId)

    await comparableService.eliminar(avaluoId, comparableId, tipo ?? 'VENTA')
    const detalle = await avaluoService.getById(avaluoId)
    await auditService.log({
      userId: session.user.id!,
      action: AuditAction.COMPARABLE_DELETED,
      tableName: 'comparables',
      recordId: comparableId,
      oldValue: { tipo: tipo ?? 'VENTA' },
    })
    return { success: true as const, data: detalle }
  } catch (error) {
    console.error('Error eliminando comparable:', error)
    return { success: false as const, error: mensajeError(error, 'Error al eliminar el comparable') }
  }
}

/**
 * Buscar comparables cercanos (paso 9 del wizard).
 *
 * Consulta la tabla `products` (que el scraper externo puebla) y devuelve los
 * inmuebles dentro del radio especificado, ordenados por distancia.
 *
 * Cada inmueble se transforma a ComparableCercanoDTO con su precio/m² y distancia.
 */
export async function buscarComparablesCercanosAction(input: unknown) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    const validated = buscarComparablesValidator.safeParse(input)
    if (!validated.success) {
      return { success: false as const, error: validated.error.issues[0].message }
    }

    const { lat, lng, radioMetros, categoria, operacion } = validated.data
    const resultados = await comparableService.buscarCercanos(lat, lng, radioMetros, { categoria, operacion })
    return { success: true as const, data: resultados }
  } catch (error) {
    console.error('Error buscando comparables cercanos:', error)
    return { success: false as const, error: mensajeError(error, 'Error al buscar comparables') }
  }
}
