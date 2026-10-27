/**
 * Server Action: Permisos de Usuario
 * Lectura: cualquier ADMIN autenticado.
 * Escritura: solo ADMIN.
 */

"use server"

import { auth } from "@/shared/auth/nextauth"
import { ROLES_CONFIG } from "@/config/roles"
import { prisma } from "@/shared/database/prisma"
import { auditService, AuditAction } from "@/shared/security/audit-service"
import { z } from "zod"
import type { Prisma } from "@prisma/client"
import {
  type PermisosUsuario,
  getPermisosEfectivos,
  MODULOS_PERMISOS,
} from "@/config/modulos-permisos"

/**
 * Obtiene los permisos efectivos de un usuario.
 * Devuelve los individualizados si existen, sino los defaults del rol.
 */
export async function getPermisosUsuarioAction(userId: string) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: "No autenticado" }
    }
    if (!ROLES_CONFIG.tienePermiso(session.user.role ?? "", "usuarios.read")) {
      return { success: false as const, error: "No autorizado" }
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { permisos: true, role: true },
    })

    if (!user) {
      return { success: false as const, error: "Usuario no encontrado" }
    }

    const efectivos = getPermisosEfectivos(
      user.permisos as PermisosUsuario | null,
      user.role,
    )

    return { success: true as const, data: efectivos }
  } catch (error) {
    console.error("Error obteniendo permisos:", error)
    return { success: false as const, error: "Error al obtener los permisos" }
  }
}

/** Esquema Zod: cada módulo con sus 4 CRUD booleanos (rechaza JSON arbitrario) */
const permisosModuloSchema = z.object({
  read: z.boolean(),
  create: z.boolean(),
  edit: z.boolean(),
  delete: z.boolean(),
})

const permisosSchema = z.record(z.string(), permisosModuloSchema)

/**
 * Actualiza los permisos individuales de un usuario.
 * Solo ADMIN. Valida con Zod que cada módulo tenga sus 4 booleanos, descarta
 * claves desconocidas y registra la auditoría del cambio.
 */
export async function updatePermisosUsuarioAction(
  userId: string,
  permisos: PermisosUsuario,
) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: "No autenticado" }
    }
    if (!ROLES_CONFIG.tienePermiso(session.user.role ?? "", "usuarios.update")) {
      return { success: false as const, error: "No autorizado. Solo administradores." }
    }

    // Validar que no se modifiquen sus propios permisos (para evitar auto-bloqueo)
    if (userId === session.user.id) {
      return { success: false as const, error: "No puedes modificar tus propios permisos" }
    }

    // Validación runtime (los tipos se borran en las server actions)
    const parsed = permisosSchema.safeParse(permisos)
    if (!parsed.success) {
      return { success: false as const, error: "Estructura de permisos inválida" }
    }

    // Construir el objeto limpio: solo los módulos del sistema, completos
    const permisosLimpios: PermisosUsuario = {} as PermisosUsuario
    for (const mod of MODULOS_PERMISOS) {
      const p = parsed.data[mod.key]
      if (!p) {
        return { success: false as const, error: `Falta el módulo: ${mod.label}` }
      }
      permisosLimpios[mod.key] = p
    }

    // Auditoría: conservar el estado anterior
    const usuario = await prisma.user.findUnique({
      where: { id: userId },
      select: { permisos: true },
    })
    if (!usuario) {
      return { success: false as const, error: "Usuario no encontrado" }
    }

    await prisma.user.update({
      where: { id: userId },
      data: { permisos: permisosLimpios as unknown as Prisma.InputJsonValue },
    })

    await auditService.log({
      userId: session.user.id,
      action: AuditAction.USER_PERMISSIONS_UPDATED,
      tableName: "User",
      recordId: userId,
      oldValue: { permisos: usuario.permisos },
      newValue: { permisos: permisosLimpios },
    })

    return { success: true as const }
  } catch (error) {
    console.error("Error actualizando permisos:", error)
    return { success: false as const, error: "Error al guardar los permisos" }
  }
}
