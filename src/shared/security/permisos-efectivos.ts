/**
 * Permisos Efectivos (rol + granular)
 *
 * Fuente única de verdad para los guards de las Server Actions.
 * Resolución de un permiso punteado (ej: 'inmuebles.create'):
 *  1. Si el usuario tiene permisos INDIVIDUALIZADOS (User.permisos en la JWT)
 *     que incluyan el módulo del permiso → resuelven EN EXCLUSIVA por ellos.
 *     Así un toggle apagado por el admin REVISA lo que el rol concede
 *     (antes se ignoraba por un OR con la matriz: el admin creía restringir
 *     y no restringía).
 *  2. Si no hay permisos individuales para ese módulo → matriz RBAC del rol
 *     (src/config/roles.ts).
 *
 * Los permisos granulares solo cubren acciones CRUD (read/create/update/delete),
 * por lo que permisos sensibles no-CRUD (avaluos.approve, avaluos.reject,
 * configuracion.manage, reportes.export, usuarios.reset_password) siguen
 * siendo exclusivos de la matriz por rol y NO pueden otorgarse por toggle.
 */

import { ROLES_CONFIG } from "@/config/roles"
import type { PermisosModulo, PermisosUsuario } from "@/config/modulos-permisos"

/** Mapeo del verbo del permiso punteado → acción CRUD granular */
const ACCION_CRUD: Record<string, keyof PermisosModulo> = {
  read: "read",
  create: "create",
  update: "edit",
  delete: "delete",
}

/** Forma mínima de session.user que necesita el helper */
export interface UsuarioSesion {
  role?: string | null
  permisos?: PermisosUsuario | null
}

/**
 * Verifica un permiso punteado (ej: 'inmuebles.create'): los permisos
 * individualizados del módulo tienen prioridad y pueden REVOCAR la matriz;
 * sin ellos, decide la matriz RBAC del rol.
 */
export function tienePermisoEfectivo(
  user: UsuarioSesion | null | undefined,
  permiso: string,
): boolean {
  if (!user) return false

  const [modulo, accion] = permiso.split(".")
  const accionCrud = ACCION_CRUD[accion]

  // 1) Permisos individualizados del módulo: resuelven en exclusiva (override,
  //    pueden revocar al rol). Módulos ausentes del mapa → caen a la matriz.
  if (modulo && accionCrud && user.permisos?.[modulo]) {
    return user.permisos[modulo][accionCrud] === true
  }

  // 2) Matriz RBAC del rol (permisos no-CRUD y usuarios sin personalización)
  return ROLES_CONFIG.tienePermiso(user.role ?? "", permiso)
}
