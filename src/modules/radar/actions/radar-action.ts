/**
 * Radar Actions
 * Server Actions para generar y consultar el radar de equipamientos.
 *
 * Guards:
 *  - Lectura (obtener): solo sesión.
 *  - Escritura (generar/eliminar): permiso `avaluos.update` + PROPIEDAD
 *    (creador del avalúo o autoridad 'avaluos.approve'=ADMIN) + el avalúo no
 *    puede estar APROBADO (el PDF aprobado debe corresponder a la BD).
 */

"use server"

import { auth } from '@/shared/auth/nextauth'
import { tienePermisoEfectivo, type UsuarioSesion } from '@/shared/security/permisos-efectivos'
import { limitarPorClave } from '@/shared/security/rate-limiter'
import { auditService, AuditAction } from '@/shared/security/audit-service'
import { radarService } from '../services/radar-service'
import { prisma } from '@/shared/database/prisma'
import {
  generarRadarValidator,
  eliminarEquipamientoValidator,
} from '../validators/radar-validator'
import { mensajeError } from '@/shared/utils/errores'

/** CREADOR del avalúo o AUTORIDAD ('avaluos.approve' = ADMIN) — regla de propiedad de avalúos */
async function puedeModificarRadar(
  user: UsuarioSesion | null | undefined,
  avaluoId: string,
  userId: string | undefined,
): Promise<boolean> {
  const avaluo = await prisma.avaluo.findUnique({
    where: { id: avaluoId },
    select: { createdBy: true },
  }).catch(() => null)
  if (avaluo?.createdBy && userId && avaluo.createdBy === userId) return true
  // Antes caía a 'avaluos.update' (todos los roles): cualquiera modificaba
  // el radar de avalúos ajenos. La autoridad del módulo es 'avaluos.approve'.
  return tienePermisoEfectivo(user, 'avaluos.approve')
}

/** Genera el radar de equipamientos para un avalúo (consulta OSM Overpass) */
export async function generarRadarAction(avaluoId: string, radio: number = 500) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }
    if (!tienePermisoEfectivo(session.user, 'avaluos.update')) {
      return { success: false as const, error: 'No autorizado para modificar el radar' }
    }

    // Throttle: cada generación consulta Overpass (hasta 6 requests internos);
    // sin límite, el abuso puede provocar el baneo de la IP del servidor
    const lim = limitarPorClave(`overpass-gen:${session.user.id}`, 5, 60_000)
    if (!lim.permitido) {
      return {
        success: false as const,
        error: `Demasiadas generaciones de radar. Esperá ${lim.reintentoEnSeg}s y volvé a intentar.`,
      }
    }

    const parsed = generarRadarValidator.safeParse({ avaluoId, radio })
    if (!parsed.success) {
      return { success: false as const, error: parsed.error.issues[0].message }
    }

    if (!(await puedeModificarRadar(session.user, parsed.data.avaluoId, session.user.id))) {
      return { success: false as const, error: 'No autorizado para modificar el radar de este avalúo' }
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
    if (!tienePermisoEfectivo(session.user, 'avaluos.update')) {
      return { success: false as const, error: 'No autorizado para modificar el radar' }
    }

    const parsed = eliminarEquipamientoValidator.safeParse({ equipamientoId })
    if (!parsed.success) {
      return { success: false as const, error: parsed.error.issues[0].message }
    }

    // Ownership: el equipamiento pertenece a un avalúo; dueño o permiso efectivo
    const eq = await prisma.equipamiento.findUnique({
      where: { id: parsed.data.equipamientoId },
      select: { entorno: { select: { avaluoId: true } } },
    }).catch(() => null)
    if (!eq) return { success: false as const, error: 'Equipamiento no encontrado' }
    if (!(await puedeModificarRadar(session.user, eq.entorno.avaluoId, session.user.id))) {
      return { success: false as const, error: 'No autorizado para modificar el radar de este avalúo' }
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

/**
 * Busca equipamientos en vivo (Overpass) alrededor de un punto del mapa
 * interactivo. Lectura pura: NO guarda nada en la BD. Solo sesión requerida
 * (el radar del mapa interactivo está disponible para cualquier usuario).
 */
export async function buscarEquipamientosZonaAction(
  lat: number,
  lng: number,
  radioMetros: number,
): Promise<{
  success: boolean
  data?: Awaited<ReturnType<typeof radarService.buscarZona>>
  error?: string
}> {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    // Validar primero: una petición inválida NO debe consumir cuota de Overpass
    const parsed = generarRadarValidator.shape.radio.safeParse(radioMetros)
    if (!parsed.success) {
      return { success: false as const, error: parsed.error.issues[0].message }
    }

    // Throttle por usuario: cada consulta golpea Overpass (servicio público de
    // terceros). Sin límite, un script puede provocar que baneen la IP del
    // servidor y el radar deje de funcionar para TODOS.
    const lim = limitarPorClave(`overpass:${session.user.id}`, 10, 60_000)
    if (!lim.permitido) {
      return {
        success: false as const,
        error: `Demasiadas consultas al mapa. Esperá ${lim.reintentoEnSeg}s y volvé a intentar.`,
      }
    }

    const equipamientos = await radarService.buscarZona(lat, lng, parsed.data)
    return { success: true as const, data: equipamientos }
  } catch (error) {
    console.error('Error buscando equipamientos de zona:', error)
    return { success: false as const, error: mensajeError(error, 'No se pudieron consultar los equipamientos') }
  }
}
