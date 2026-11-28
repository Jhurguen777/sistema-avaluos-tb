/**
 * Deactivate User Action
 * Server Action para desactivar usuarios
 */

"use server"

import { auth } from "@/shared/auth/nextauth"
import { tienePermisoEfectivo } from "@/shared/security/permisos-efectivos"
import { userService } from "../services/user-service"
import { auditService } from "@/shared/security/audit-service"
import { mensajeError } from '@/shared/utils/errores'

export async function deactivateUserAction(id: string) {
  try {
    // 1. Verificar sesión y permisos
    const session = await auth()
    if (!session?.user) {
      return { success: false, error: "No autenticado" }
    }

    if (!tienePermisoEfectivo(session.user, "usuarios.update")) {
      return { success: false, error: "No autorizado. Solo administradores pueden desactivar usuarios" }
    }

    // 2. Desactivar usuario
    const user = await userService.deactivate(id, session.user.id)

    // 3. Registrar en audit log
    await auditService.logUserDeactivated(
      session.user.id,
      user.id,
      {
        email: user.email,
        name: user.name,
      }
    )

    return { success: true, data: user }
  } catch (error) {
    console.error("Error deactivating user:", error)
    return { success: false, error: mensajeError(error, "Error al desactivar usuario") }
  }
}
