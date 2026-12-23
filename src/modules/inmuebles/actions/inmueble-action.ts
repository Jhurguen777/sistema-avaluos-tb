/**
 * Inmueble Actions
 * Server Actions para CRUD de inmuebles (entry points desde la UI)
 */

"use server"

import { auth } from '@/shared/auth/nextauth'
import { tienePermisoEfectivo } from '@/shared/security/permisos-efectivos'
import { auditService, AuditAction } from '@/shared/security/audit-service'
import { inmuebleService } from '../services/inmueble-service'
import {
  createInmuebleValidator,
  updateInmuebleValidator,
  listInmueblesValidator,
} from '../validators/inmueble-validator'
import type { ListInmueblesInput, CreateInmuebleInput, UpdateInmuebleInput } from '../validators/inmueble-validator'
import type { InmueblePublicoDTO } from '../types/inmueble.types'
import { mensajeError } from '@/shared/utils/errores'

/** Listar inmuebles (requiere permiso de lectura del módulo) */
export async function listInmueblesAction(filters?: ListInmueblesInput) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    // Toggle 'inmuebles.read' (o matriz del rol): sin este guard, un usuario
    // con el módulo revocado seguía listando el catálogo completo por API.
    if (!tienePermisoEfectivo(session.user, 'inmuebles.read')) {
      return { success: false as const, error: 'No autorizado para ver inmuebles' }
    }

    const validated = listInmueblesValidator.safeParse(filters || {})
    if (!validated.success) {
      return { success: false as const, error: validated.error.issues[0].message }
    }

    const result = await inmuebleService.list(validated.data)
    return { success: true as const, data: result }
  } catch (error) {
    console.error('Error listando inmuebles:', error)
    return { success: false as const, error: mensajeError(error, 'Error al listar inmuebles') }
  }
}

/**
 * Listar inmuebles para el mapa público (sin autenticación).
 * Devuelve solo inmuebles geolocalizados con una PROYECCIÓN pública acotada
 * (sin descripcion ni metadatos internos) y paginación acotada, para que el
 * endpoint no sea scrapeable en bloque con datos completos.
 */
export async function listInmueblesPublicAction(page = 1, limit = 200) {
  try {
    // Saneamiento de parámetros (endpoint sin sesión): page entero >= 1,
    // limit acotado para evitar DoS o errores de Prisma con skip inválido
    const pagina = Math.max(1, Math.floor(Number(page) || 1))
    const limite = Math.min(250, Math.max(1, Math.floor(Number(limit) || 200)))
    const result = await inmuebleService.list({ page: pagina, limit: limite, geolocalizado: true })
    // Proyección pública segura: lo que el mapa necesita, nada más
    const data: InmueblePublicoDTO[] = result.inmuebles.map((i) => ({
      id: i.id,
      codigoInmueble: i.codigoInmueble,
      nombre: i.nombre,
      categoria: i.categoria,
      operacion: i.operacion,
      precioUsd: i.precioUsd,
      precioBob: i.precioBob,
      superficieUtil: i.superficieUtil,
      superficieConstruida: i.superficieConstruida,
      habitaciones: i.habitaciones,
      banos: i.banos,
      cocheras: i.cocheras,
      anoConstruccion: i.anoConstruccion,
      descripcion: i.descripcion,
      direccion: i.direccion,
      lat: i.lat,
      lng: i.lng,
    }))
    return {
      success: true as const,
      data,
      total: result.pagination.total,
    }
  } catch (error) {
    console.error('Error listando inmuebles públicos:', error)
    return { success: false as const, error: mensajeError(error, 'Error al listar inmuebles públicos') }
  }
}

/** Obtener inmueble por ID (requiere permiso de lectura del módulo) */
export async function getInmuebleAction(id: string) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    if (!tienePermisoEfectivo(session.user, 'inmuebles.read')) {
      return { success: false as const, error: 'No autorizado para ver este inmueble' }
    }

    const inmueble = await inmuebleService.getById(id)
    return { success: true as const, data: inmueble }
  } catch (error) {
    console.error('Error obteniendo inmueble:', error)
    return { success: false as const, error: mensajeError(error, 'Error al obtener el inmueble') }
  }
}

/** Crear inmueble */
export async function createInmuebleAction(input: CreateInmuebleInput) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    if (!tienePermisoEfectivo(session.user, 'inmuebles.create')) {
      return { success: false as const, error: 'No autorizado para crear inmuebles' }
    }

    const validated = createInmuebleValidator.safeParse(input)
    if (!validated.success) {
      return { success: false as const, error: validated.error.issues[0].message }
    }

    const inmueble = await inmuebleService.create(validated.data, session.user.id!)
    await auditService.log({
      userId: session.user.id!,
      action: AuditAction.INMUEBLE_CREATED,
      tableName: 'Product',
      recordId: (inmueble as { id?: string }).id ?? undefined,
      newValue: inmueble as unknown as Record<string, unknown>,
    })
    return { success: true as const, data: inmueble }
  } catch (error) {
    console.error('Error creando inmueble:', error)
    return { success: false as const, error: mensajeError(error, 'Error al crear el inmueble') }
  }
}

/** Actualizar inmueble */
export async function updateInmuebleAction(id: string, input: UpdateInmuebleInput) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    if (!tienePermisoEfectivo(session.user, 'inmuebles.update')) {
      return { success: false as const, error: 'No autorizado para actualizar inmuebles' }
    }

    const validated = updateInmuebleValidator.safeParse(input)
    if (!validated.success) {
      return { success: false as const, error: validated.error.issues[0].message }
    }

    const inmueble = await inmuebleService.update(id, validated.data, session.user.id!)
    await auditService.log({
      userId: session.user.id!,
      action: AuditAction.INMUEBLE_UPDATED,
      tableName: 'Product',
      recordId: id,
      newValue: inmueble as unknown as Record<string, unknown>,
    })
    return { success: true as const, data: inmueble }
  } catch (error) {
    console.error('Error actualizando inmueble:', error)
    return { success: false as const, error: mensajeError(error, 'Error al actualizar el inmueble') }
  }
}

/** Eliminar inmueble */
export async function deleteInmuebleAction(id: string) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    // Matriz RBAC: inmuebles.delete es exclusivo de ADMIN
    if (!tienePermisoEfectivo(session.user, 'inmuebles.delete')) {
      return { success: false as const, error: 'No autorizado. Solo administradores pueden eliminar inmuebles' }
    }

    await inmuebleService.delete(id)
    await auditService.log({
      userId: session.user.id!,
      action: AuditAction.INMUEBLE_DELETED,
      tableName: 'Product',
      recordId: id,
    })
    return { success: true as const, data: { id } }
  } catch (error) {
    console.error('Error eliminando inmueble:', error)
    return { success: false as const, error: mensajeError(error, 'Error al eliminar el inmueble') }
  }
}
