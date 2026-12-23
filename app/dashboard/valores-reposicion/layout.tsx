import { requirePermiso } from "@/shared/security/require-permiso"

/**
 * Guard del módulo Valores de Reposición: lectura de configuración
 * (todos los roles la tienen por matriz; el toggle granular puede revocarla).
 */
export default async function ValoresReposicionLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requirePermiso("configuracion.read")
  return <>{children}</>
}
