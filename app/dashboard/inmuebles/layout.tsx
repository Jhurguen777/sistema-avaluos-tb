import { requirePermiso } from "@/shared/security/require-permiso"

/** Guard del módulo Inmuebles (gestión + mapa): exige lectura de inmuebles. */
export default async function InmueblesLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requirePermiso("inmuebles.read")
  return <>{children}</>
}
