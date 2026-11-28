/**
 * List Users Action
 * Server Action para listar usuarios
 */

"use server"

import { auth } from "@/shared/auth/nextauth"
import { tienePermisoEfectivo } from "@/shared/security/permisos-efectivos"
import { userService } from "../services/user-service"
import { listUsersValidator } from "../validators/user-validator"
import type { ListUsersInput } from "../validators/user-validator"
import { mensajeError } from '@/shared/utils/errores'

export async function listUsersAction(filters?: ListUsersInput) {
  try {
    // 1. Verificar sesión y permisos
    const session = await auth()
    if (!session?.user) {
      return { success: false, error: "No autenticado" }
    }

    if (!tienePermisoEfectivo(session.user, "usuarios.read")) {
      return { success: false, error: "No autorizado. Solo administradores pueden ver usuarios" }
    }

    // 2. Validar filtros
    const validated = listUsersValidator.safeParse(filters || {})
    if (!validated.success) {
      return { success: false, error: validated.error.issues[0].message }
    }

    // 3. Listar usuarios
    const result = await userService.list(validated.data)

    return { success: true, data: result }
  } catch (error) {
    console.error("Error listing users:", error)
    return { success: false, error: mensajeError(error, "Error al listar usuarios") }
  }
}
