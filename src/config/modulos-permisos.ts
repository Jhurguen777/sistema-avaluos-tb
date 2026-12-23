/**
 * Configuración de Módulos y Permisos Granulares por Usuario
 * Define los módulos del sistema, acciones CRUD disponibles y defaults por rol.
 *
 * FUENTE ÚNICA: los defaults por rol NO están escritos a mano — se DERIVAN de
 * la matriz RBAC (roles.ts). Editar la matriz actualiza también los toggles
 * del panel de usuarios; ya no hay dos listas que mantener sincronizadas.
 */

import { ROLES_CONFIG } from "./roles"

/** Acciones CRUD estándar */
export type AccionCRUD = "read" | "create" | "edit" | "delete"

/** Estructura de permisos para un módulo */
export interface PermisosModulo {
  read: boolean
  create: boolean
  edit: boolean
  delete: boolean
}

/** Mapa completo de permisos: moduleKey → PermisosModulo */
export type PermisosUsuario = Record<string, PermisosModulo>

/** Definición de un módulo del sistema */
export interface ModuloPermisos {
  key: string
  label: string
  /** Icono de lucide-react (referencia como string para evitar dependencia) */
  icon: string
  /** Qué acciones aplican a este módulo (false = no aplica, se deshabilita) */
  acciones: PermisosModulo
}

/** Lista de módulos del sistema con sus acciones aplicables */
export const MODULOS_PERMISOS: ModuloPermisos[] = [
  {
    key: "avaluos",
    label: "Avalúos",
    icon: "FileText",
    acciones: { read: true, create: true, edit: true, delete: true },
  },
  {
    key: "inmuebles",
    label: "Inmuebles",
    icon: "Building2",
    acciones: { read: true, create: true, edit: true, delete: true },
  },
  {
    key: "usuarios",
    label: "Usuarios",
    icon: "Users",
    acciones: { read: true, create: true, edit: true, delete: true },
  },
  {
    key: "documentos",
    label: "Documentos",
    icon: "FolderOpen",
    acciones: { read: true, create: true, edit: true, delete: true },
  },
  {
    key: "reportes",
    label: "Reportes",
    icon: "BarChart3",
    // 'create' NO se ofrece: ninguna action usa 'reportes.create' (la
    // generación de reportes es 'reportes.generate', exclusiva de la matriz).
    acciones: { read: true, create: false, edit: false, delete: false },
  },
  {
    key: "configuracion",
    label: "Configuración",
    icon: "Settings",
    // 'edit' NO se ofrece: la escritura de valores/parámetros exige
    // 'configuracion.manage' (matriz, ADMIN) y no se delega por toggle.
    acciones: { read: true, create: false, edit: false, delete: false },
  },
  {
    key: "auditoria",
    label: "Auditoría",
    icon: "History",
    acciones: { read: true, create: false, edit: false, delete: false },
  },
]

/** Etiquetas legibles para cada acción CRUD */
export const ACCIONES_LABELS: { key: AccionCRUD; label: string; icon: string }[] = [
  { key: "read", label: "Ver", icon: "Eye" },
  { key: "create", label: "Crear", icon: "Plus" },
  { key: "edit", label: "Editar", icon: "Pencil" },
  { key: "delete", label: "Eliminar", icon: "Trash2" },
]

/**
 * Permisos CRUD por defecto de un rol, DERIVADOS de la matriz RBAC.
 * Mapeo: 'X.read'→read, 'X.create'→create, 'X.update'→edit, 'X.delete'→delete.
 */
function permisosDesdeMatriz(role: string): PermisosUsuario {
  const result: PermisosUsuario = {}
  for (const mod of MODULOS_PERMISOS) {
    result[mod.key] = {
      read: ROLES_CONFIG.tienePermiso(role, `${mod.key}.read`),
      create: ROLES_CONFIG.tienePermiso(role, `${mod.key}.create`),
      edit: ROLES_CONFIG.tienePermiso(role, `${mod.key}.update`),
      delete: ROLES_CONFIG.tienePermiso(role, `${mod.key}.delete`),
    }
  }
  return result
}

/**
 * Permisos por defecto según el rol del usuario (derivados de la matriz RBAC).
 * Se asignan automáticamente al crear un usuario nuevo.
 * El ADMIN puede luego personalizarlos individualmente.
 */
export const PERMISOS_DEFAULT: Record<string, PermisosUsuario> = Object.fromEntries(
  Object.keys(ROLES_CONFIG.roles).map((role) => [role, permisosDesdeMatriz(role)]),
)

/**
 * Obtiene los permisos efectivos de un usuario.
 * Si tiene permisos individuales en DB, los usa (deciden en exclusiva por
 * módulo presente) — PERO los módulos AUSENTES del mapa guardado (p.ej.
 * guardado antes de que existieran documentos/auditoría) se completan con los
 * defaults del rol. Sin backfill, al re-guardar desde el panel se persistían
 * en false y revocaban en silencio lo que la matriz concede.
 * Si no hay permisos en DB, usa los defaults del rol.
 */
export function getPermisosEfectivos(
  permisosDB: PermisosUsuario | null | undefined,
  role: string,
): PermisosUsuario {
  const defaults = PERMISOS_DEFAULT[role] ?? PERMISOS_DEFAULT.VALUADOR
  if (permisosDB && Object.keys(permisosDB).length > 0) {
    return { ...defaults, ...permisosDB }
  }
  return defaults
}

/**
 * Verifica si un usuario tiene un permiso específico.
 */
export function tienePermisoGranular(
  permisos: PermisosUsuario | null | undefined,
  role: string,
  modulo: string,
  accion: AccionCRUD,
): boolean {
  const efectivos = getPermisosEfectivos(permisos, role)
  return efectivos[modulo]?.[accion] ?? false
}

/**
 * Genera una estructura de permisos vacía (todos false).
 */
export function permisosVacios(): PermisosUsuario {
  const result: PermisosUsuario = {}
  for (const mod of MODULOS_PERMISOS) {
    result[mod.key] = { read: false, create: false, edit: false, delete: false }
  }
  return result
}
