/**
 * Audit Action
 * Server Action para consultar el registro de auditoría (solo ADMIN)
 */

"use server"

import { auth } from "@/shared/auth/nextauth"
import { tienePermisoEfectivo } from "@/shared/security/permisos-efectivos"
import { auditService } from "./audit-service"

/**
 * Lista los logs de auditoría con filtros opcionales.
 * Requiere rol ADMIN.
 */
export async function listAuditLogsAction(params: {
  skip?: number
  take?: number
  action?: string
  tableName?: string
  since?: Date
  until?: Date
  search?: string
} = {}) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: "No autenticado" }
    }

    // Permiso específico del módulo de auditoría (ADMIN en la matriz RBAC);
    // antes se guardaba con 'usuarios.read', lo que exponía el log completo
    // a cualquier usuario con ese toggle granular
    if (!tienePermisoEfectivo(session.user, "auditoria.read")) {
      return { success: false as const, error: "No autorizado. Solo administradores pueden ver la auditoría" }
    }

    // Acotar paginación: evitar consultas masivas desde el cliente
    const paramsAcotados = {
      ...params,
      take: Math.min(Math.max(params.take ?? 50, 1), 200),
      skip: Math.max(params.skip ?? 0, 0),
    }

    const result = await auditService.getLogs(paramsAcotados)
    return { success: true as const, data: result }
  } catch (error) {
    console.error("Error listando logs de auditoría:", error)
    return { success: false as const, error: "Error al obtener los logs" }
  }
}
