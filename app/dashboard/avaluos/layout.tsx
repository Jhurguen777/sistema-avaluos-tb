import { requirePermiso } from "@/shared/security/require-permiso"

/**
 * Guard del módulo Avalúos (listado total, mis avalúos, detalle y crear):
 * exige lectura de avalúos. El wizard de creación añade además su propio
 * guard más estricto (avaluos.create) en app/dashboard/avaluos/crear/layout.tsx.
 */
export default async function AvaluosLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requirePermiso("avaluos.read")
  return <>{children}</>
}
