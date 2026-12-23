/**
 * Guard de página para Server Components.
 *
 * El proxy.ts solo AUTENTICA; la autorización fina vive aquí. Toda página de
 * módulo bajo /dashboard la invoca al inicio con su permiso punteado:
 *   - Sin sesión → redirect a /login
 *   - Con sesión pero sin el permiso (toggle granular o matriz RBAC) → /home
 *
 * Así ninguna página queda como "cáscara rota" accesible por URL directa.
 * Devuelve la sesión para que la página la reutilice.
 */

import { auth } from "@/shared/auth/nextauth"
import { redirect } from "next/navigation"
import { tienePermisoEfectivo } from "./permisos-efectivos"

export async function requirePermiso(permiso: string) {
  const session = await auth()
  if (!session?.user) {
    redirect("/login")
  }
  if (!tienePermisoEfectivo(session.user, permiso)) {
    redirect("/home")
  }
  return session
}
