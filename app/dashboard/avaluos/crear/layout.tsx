import { requirePermiso } from "@/shared/security/require-permiso"

/**
 * Guard extra del wizard de creación: además del avaluos.read heredado del
 * layout padre, crear un avalúo exige el permiso de creación (toggleable).
 */
export default async function CrearAvaluoLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requirePermiso("avaluos.create")
  return <>{children}</>
}
