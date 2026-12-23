/**
 * Permisos de propiedad sobre avalúos (regla de negocio)
 *
 * REGLA: un avalúo solo lo MODIFICA su CREADOR, o una AUTORIDAD del módulo
 * (permiso 'avaluos.approve': exclusivo de la matriz RBAC = ADMIN hoy, no
 * otorgable por toggle granular). Los demás roles pueden VER cualquier
 * avalúo (con avaluos.read) pero no editarlo ni mover su estado.
 *
 * Lo usan: actualizarAvaluoAction, cambiarEstadoAvaluoAction, las mutaciones
 * de comparables y las de radar (todas son modificaciones del avalúo).
 */

import { prisma } from '@/shared/database/prisma'
import { tienePermisoEfectivo, type UsuarioSesion } from '@/shared/security/permisos-efectivos'

/** Usuario de sesión con id (forma mínima que necesita el guard) */
type UsuarioConId = UsuarioSesion & { id?: string | null }

/**
 * Verifica que el usuario sea el CREADOR del avalúo o una AUTORIDAD
 * ('avaluos.approve'). Lanza error con el nombre del creador entre
 * paréntesis si no lo es (el toast de la UI muestra ese mensaje).
 */
export async function asegurarAutorOAutoridad(
  user: UsuarioConId | null | undefined,
  avaluoId: string,
): Promise<void> {
  if (!user?.id) throw new Error('No autenticado')

  const avaluo = await prisma.avaluo.findUnique({
    where: { id: avaluoId },
    select: { codigo: true, createdBy: true, creator: { select: { name: true } } },
  })
  if (!avaluo) throw new Error('Avalúo no encontrado')

  if (avaluo.createdBy === user.id) return
  if (tienePermisoEfectivo(user, 'avaluos.approve')) return

  throw new Error(
    `No autorizado: el avalúo ${avaluo.codigo} fue creado por ${avaluo.creator?.name ?? 'otro usuario'} ` +
      '(solo su creador o un administrador pueden modificarlo)',
  )
}
