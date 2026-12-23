/**
 * Avalúo Actions
 * Server Actions para crear, listar, ver y cambiar estado de avalúos
 */

"use server"

import { auth } from '@/shared/auth/nextauth'
import { tienePermisoEfectivo } from '@/shared/security/permisos-efectivos'
import { auditService, AuditAction } from '@/shared/security/audit-service'
import { avaluoService } from '../services/avaluo-service'
import { asegurarAutorOAutoridad } from '../services/avaluo-permisos'
import {
  crearAvaluoValidator,
  listAvaluosValidator,
  cambiarEstadoValidator,
  actualizarAvaluoValidator,
} from '../validators/avaluo-validator'
import type { ListAvaluosInput, CambiarEstadoInput } from '../validators/avaluo-validator'
import { mensajeError } from '@/shared/utils/errores'

/** Crear avalúo completo (desde el wizard) */
export async function crearAvaluoAction(input: unknown) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    if (!tienePermisoEfectivo(session.user, 'avaluos.create')) {
      return { success: false as const, error: 'No autorizado para crear avalúos' }
    }

    const validated = crearAvaluoValidator.safeParse(input)
    if (!validated.success) {
      return { success: false as const, error: validated.error.issues[0].message }
    }

    const id = await avaluoService.createCompleto(validated.data, session.user.id!)
    const detalle = await avaluoService.getById(id)
    await auditService.logAvaluoCreated(session.user.id!, id, {
      codigo: detalle.codigo,
      tipo: detalle.tipo,
    })
    return { success: true as const, data: detalle }
  } catch (error) {
    console.error('Error creando avalúo:', error)
    return { success: false as const, error: mensajeError(error, 'Error al crear el avalúo') }
  }
}

/** Listar avalúos */
export async function listAvaluosAction(filters?: ListAvaluosInput) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    // El toggle 'avaluos.read' (o la matriz del rol) decide en exclusiva:
    // sin este guard, un usuario con el módulo revocado seguía listando
    // TODOS los avalúos del sistema por API aunque el menú se ocultara.
    if (!tienePermisoEfectivo(session.user, 'avaluos.read')) {
      return { success: false as const, error: 'No autorizado para ver avalúos' }
    }

    const validated = listAvaluosValidator.safeParse(filters || {})
    if (!validated.success) {
      return { success: false as const, error: validated.error.issues[0].message }
    }

    const result = await avaluoService.list(validated.data)
    return { success: true as const, data: result }
  } catch (error) {
    console.error('Error listando avalúos:', error)
    return { success: false as const, error: mensajeError(error, 'Error al listar avalúos') }
  }
}

/** Mis avalúos (filtrado por createdBy) */
export async function misAvaluosAction(filters?: Omit<ListAvaluosInput, 'createdBy'>) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    if (!tienePermisoEfectivo(session.user, 'avaluos.read')) {
      return { success: false as const, error: 'No autorizado para ver avalúos' }
    }

    const validated = listAvaluosValidator.safeParse({ ...(filters || {}), createdBy: session.user.id })
    if (!validated.success) {
      return { success: false as const, error: validated.error.issues[0].message }
    }

    const result = await avaluoService.list(validated.data)
    return { success: true as const, data: result }
  } catch (error) {
    console.error('Error listando mis avalúos:', error)
    return { success: false as const, error: mensajeError(error, 'Error al listar mis avalúos') }
  }
}

/** Obtener avalúo por ID (detalle completo) */
export async function getAvaluoAction(id: string) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    // El autor siempre puede ver su propio avalúo; para los ajenos se exige
    // el permiso de lectura del módulo (toggle granular o matriz RBAC).
    const detalle = await avaluoService.getById(id)
    const esAutor = detalle?.createdBy === session.user.id
    if (!esAutor && !tienePermisoEfectivo(session.user, 'avaluos.read')) {
      return { success: false as const, error: 'No autorizado para ver este avalúo' }
    }
    return { success: true as const, data: detalle }
  } catch (error) {
    console.error('Error obteniendo avalúo:', error)
    return { success: false as const, error: mensajeError(error, 'Error al obtener el avalúo') }
  }
}

/** Cambiar estado del avalúo (workflow) */
export async function cambiarEstadoAvaluoAction(id: string, input: CambiarEstadoInput) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    const validated = cambiarEstadoValidator.safeParse(input)
    if (!validated.success) {
      return { success: false as const, error: validated.error.issues[0].message }
    }

    // APROBADO/RECHAZADO requieren permiso de aprobación (matriz RBAC: solo ADMIN)
    const destino = validated.data.estado
    if (
      (destino === 'APROBADO' || destino === 'RECHAZADO') &&
      !tienePermisoEfectivo(session.user, 'avaluos.approve')
    ) {
      return {
        success: false as const,
        error: 'No autorizado. Solo administradores pueden aprobar o rechazar avalúos',
      }
    }

    // Transiciones intermedias (EN_REVISION, BORRADOR): solo el CREADOR del
    // avalúo o una AUTORIDAD ('avaluos.approve' = ADMIN). Antes bastaba el
    // permiso avaluos.update: cualquier rol enviaba a revisión avalúos ajenos.
    if (destino === 'EN_REVISION' || destino === 'BORRADOR') {
      await asegurarAutorOAutoridad(session.user, id)
    }

    const actualizado = await avaluoService.cambiarEstado(id, validated.data, session.user.id!)

    if (validated.data.estado === 'APROBADO') {
      await auditService.logAvaluoApproved(session.user.id!, id, actualizado.codigo)
    } else if (validated.data.estado === 'RECHAZADO') {
      await auditService.logAvaluoRejected(session.user.id!, id, actualizado.codigo)
    }

    return { success: true as const, data: actualizado }
  } catch (error) {
    console.error('Error cambiando estado del avalúo:', error)
    return { success: false as const, error: mensajeError(error, 'Error al cambiar el estado') }
  }
}

/** Actualizar avalúo (editar terreno, construcciones, factores, datos generales + recalcular) */
export async function actualizarAvaluoAction(id: string, input: unknown) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    if (!tienePermisoEfectivo(session.user, 'avaluos.update')) {
      return { success: false as const, error: 'No autorizado para actualizar avalúos' }
    }

    // Regla de propiedad: solo el CREADOR (o una autoridad ADMIN) edita el
    // avalúo. Sin este guard, cualquier rol con avaluos.update editaba
    // avalúos ajenos. El error incluye el nombre del creador.
    await asegurarAutorOAutoridad(session.user, id)

    const validated = actualizarAvaluoValidator.safeParse(input)
    if (!validated.success) {
      return { success: false as const, error: validated.error.issues[0].message }
    }

    await avaluoService.actualizar(id, validated.data)
    const detalle = await avaluoService.getById(id)
    await auditService.log({
      userId: session.user.id!,
      action: AuditAction.AVALUO_UPDATED,
      tableName: 'avaluos',
      recordId: id,
      newValue: { codigo: detalle.codigo, estado: detalle.estado },
    })
    return { success: true as const, data: detalle }
  } catch (error) {
    console.error('Error actualizando avalúo:', error)
    return { success: false as const, error: mensajeError(error, 'Error al actualizar el avalúo') }
  }
}

/** Eliminar un avalúo (no se permiten eliminar avalúos aprobados) */
export async function eliminarAvaluoAction(id: string) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    // Matriz RBAC: avaluos.delete es exclusivo de ADMIN
    if (!tienePermisoEfectivo(session.user, 'avaluos.delete')) {
      return { success: false as const, error: 'No autorizado. Solo administradores pueden eliminar avalúos' }
    }

    await avaluoService.eliminar(id)
    await auditService.log({
      userId: session.user.id!,
      action: AuditAction.AVALUO_DELETED,
      tableName: 'avaluos',
      recordId: id,
    })
    return { success: true as const, data: { id } }
  } catch (error) {
    console.error('Error eliminando avalúo:', error)
    return { success: false as const, error: mensajeError(error, 'Error al eliminar el avalúo') }
  }
}
