import { requirePermiso } from "@/shared/security/require-permiso"

/** Guard del módulo Reportes: exige lectura de reportes (toggleable por usuario). */
export default async function ReportesLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requirePermiso("reportes.read")
  return <>{children}</>
}
