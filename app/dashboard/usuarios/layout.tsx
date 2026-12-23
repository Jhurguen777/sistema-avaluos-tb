import { requirePermiso } from "@/shared/security/require-permiso"

/** Guard del módulo Usuarios: solo quien puede leer usuarios (ADMIN por matriz). */
export default async function UsuariosLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requirePermiso("usuarios.read")
  return <>{children}</>
}
