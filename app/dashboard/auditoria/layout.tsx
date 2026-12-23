import { requirePermiso } from "@/shared/security/require-permiso"

/** Guard del módulo Auditoría: solo quien puede leer auditoría (ADMIN por matriz). */
export default async function AuditoriaLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requirePermiso("auditoria.read")
  return <>{children}</>
}
