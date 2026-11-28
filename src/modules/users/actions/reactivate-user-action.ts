/**
 * Reactivate User Action
 * Server Action para reactivar usuarios
 */

"use server"

import { auth } from "@/shared/auth/nextauth"
import { tienePermisoEfectivo } from "@/shared/security/permisos-efectivos"
import { userService } from "../services/user-service"
import { auditService } from "@/shared/security/audit-service"
import { mensajeError } from '@/shared/utils/errores'

export async function reactivateUserAction(id: string) {
  try {
    // 1. Verificar sesión y permisos
    const session = await auth()
    if (!session?.user) {
      return { success: false, error: "No autenticado" }
    }

    if (!tienePermisoEfectivo(session.user, "usuarios.update")) {
      return { success: false, error: "No autorizado. Solo administradores pueden reactivar usuarios" }
    }

    // 2. Reactivar usuario
    const user = await userService.reactivate(id)

    // 3. Registrar en audit log
    await auditService.logUserReactivated(
      session.user.id,
      user.id,
      {
        email: user.email,
        name: user.name,
      }
    )

    return { success: true, data: user }
  } catch (error) {
    console.error("Error reactivating user:", error)
    return { success: false, error: mensajeError(error, "Error al reactivar usuario") }
  }
}
