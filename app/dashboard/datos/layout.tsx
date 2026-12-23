import { requirePermiso } from "@/shared/security/require-permiso"
import { DatosTabs } from "./datos-tabs"

/**
 * Layout server del módulo "Extracción / Inserción de Datos": exige
 * 'configuracion.manage' (ADMIN en la matriz — coincide con el filtro
 * roles:[ADMIN] del sidebar; scraper/importación no se delegan por toggle).
 * La UI (tabs) quedó en el componente cliente DatosTabs.
 */
export default async function DatosLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await requirePermiso("configuracion.manage")
  return <DatosTabs>{children}</DatosTabs>
}
