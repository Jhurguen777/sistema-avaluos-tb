import { requirePermiso } from "@/shared/security/require-permiso"

/**
 * Guard del módulo Parámetros de Avalúo: exige 'configuracion.manage'
 * (ADMIN en la matriz; coincide con el filtro roles:[ADMIN] del sidebar —
 * los parámetros son sensibles y no se delegan por toggle).
 */
export default async function ParametrosLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requirePermiso("configuracion.manage")
  return <>{children}</>
}
