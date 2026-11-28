/**
 * Scraper Actions
 * Server Actions para iniciar, consultar y cancelar jobs de scraping
 * (individuales o por lote secuencial desde el catálogo de URLs).
 *
 * Lock global en BD (tabla scraper_lock): impide scraping simultáneo incluso
 * con varias instancias del servidor desplegadas. El lock se libera cuando el
 * runner finaliza el lote (callback) o automáticamente al vencer (proceso
 * muerto a mitad = lock huérfano).
 */

"use server"

import { auth } from "@/shared/auth/nextauth"
import { tienePermisoEfectivo } from "@/shared/security/permisos-efectivos"
import { scraperRunner, limitesMinPorItem } from "../services/scraper-runner"
import { prisma } from "@/shared/database/prisma"
import { iniciarScrapingSchema } from "../validators/scraper-validator"
import { urlCatalogoPorId } from "../config/urls-catalogo"
import type { ScraperJobInfo, ScraperPeticionItem } from "../types/scraper.types"
import { mensajeError } from '@/shared/utils/errores'

/** Id fijo de la única fila de lock */
const LOCK_ID = "global"

/**
 * Reserva el lock global del scraper en BD (transaccional).
 * Un lock huérfano (proceso muerto a mitad) se libera solo al vencer su TTL:
 * expiraEn = ahora + (límite por item × items) + 20 min de margen.
 * Devuelve el email del admin que lo tiene si está ocupado, o null si se
 * reservó con éxito.
 */
async function reservarLock(
  adminId: string,
  adminEmail: string,
  cantidadItems: number,
): Promise<string | null> {
  const ttlMin = limitesMinPorItem() * cantidadItems + 20
  const expiraEn = new Date(Date.now() + ttlMin * 60 * 1000)
  const ahora = new Date()

  // Intento de reserva atómica: fila libre O lock huérfano vencido
  const resultado = await prisma.scraperLock.updateMany({
    where: {
      id: LOCK_ID,
      OR: [
        { estado: { not: "EJECUTANDO" } },
        { estado: "EJECUTANDO", expiraEn: { lt: ahora } },
      ],
    },
    data: {
      estado: "EJECUTANDO",
      adminId,
      adminEmail,
      iniciadoEn: ahora,
      expiraEn,
    },
  })

  if (resultado.count > 0) return null

  // Ocupado: leer quién lo tiene (si la fila aún no existe, crearla libre)
  const lock = await prisma.scraperLock.findUnique({ where: { id: LOCK_ID } })
  if (!lock) {
    try {
      await prisma.scraperLock.create({ data: { id: LOCK_ID, estado: "LIBRE" } })
    } catch (e) {
      // Dos admins crearon la fila a la vez (P2002): se lee quién la tiene abajo
      if ((e as { code?: string })?.code !== "P2002") throw e
    }
    return await reservarLock(adminId, adminEmail, cantidadItems)
  }
  return lock.adminEmail ?? "otro administrador"
}

/** Libera el lock global (solo si lo tiene el admin indicado). */
async function liberarLock(adminId: string): Promise<void> {
  try {
    await prisma.scraperLock.updateMany({
      where: { id: LOCK_ID, estado: "EJECUTANDO", adminId },
      data: { estado: "LIBRE", adminId: null, adminEmail: null, iniciadoEn: null, expiraEn: null },
    })
  } catch (e) {
    console.error("Error liberando el lock del scraper:", e)
  }
}

/**
 * Inicia un job de scraping. Acepta dos formatos de entrada:
 * - { items: [{ etiqueta, url }, ...] }  → URLs explícitas (custom)
 * - { catalogo: ["C21-CASA-venta", ...] } → ids del catálogo predefinido
 * Solo ADMIN (configuracion.manage).
 */
export async function iniciarScrapingAction(input: unknown): Promise<{
  success: boolean
  data?: ScraperJobInfo
  error?: string
}> {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false, error: "No autenticado" }
    }
    if (!tienePermisoEfectivo(session.user, "configuracion.manage")) {
      return { success: false, error: "No autorizado. Solo administradores pueden ejecutar el scraper." }
    }

    // Convertir ids de catálogo a items con etiqueta y URL
    let items: ScraperPeticionItem[] | null = null
    if (
      input &&
      typeof input === "object" &&
      "catalogo" in input &&
      Array.isArray((input as { catalogo: unknown }).catalogo)
    ) {
      const ids = (input as { catalogo: unknown[] }).catalogo.filter((i): i is string => typeof i === "string")
      items = ids
        .map((id) => urlCatalogoPorId(id))
        .filter((u): u is NonNullable<typeof u> => Boolean(u))
        .map((u) => ({ etiqueta: u.etiqueta, url: u.url }))
      if (items.length === 0) {
        return { success: false, error: "Los ids del catálogo no son válidos" }
      }
    }

    const parsed = iniciarScrapingSchema.safeParse(items ? { items } : input)
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]?.message || "Datos inválidos" }
    }

    // Lock en BD: bloquea scraping simultáneo incluso entre instancias.
    // El in-memory jobActivo() del runner es el primer nivel; este es el segundo.
    const ocupadoPor = await reservarLock(session.user.id!, session.user.email ?? "", parsed.data.items.length)
    if (ocupadoPor) {
      return {
        success: false,
        error: `Ya hay un scraping en ejecución (iniciado por ${ocupadoPor}). Espera a que termine o cancélalo.`,
      }
    }

    try {
      const job = scraperRunner.iniciar(parsed.data.items, () => liberarLock(session.user.id!))
      return { success: true, data: job }
    } catch (error) {
      // El runner también rechaza (doble chequeo): liberar el lock recién tomado
      await liberarLock(session.user.id!)
      throw error
    }
  } catch (error) {
    console.error("Error iniciando scraping:", error)
    return { success: false, error: mensajeError(error, "No se pudo iniciar el scraping") }
  }
}

/**
 * Consulta el estado de un job. Sin jobId devuelve el último job creado
 * (permite restaurar la vista si el usuario navegó fuera de la página).
 */
export async function obtenerEstadoScrapingAction(jobId?: string): Promise<{
  success: boolean
  data?: ScraperJobInfo | null
  error?: string
}> {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false, error: "No autenticado" }
    }
    if (!tienePermisoEfectivo(session.user, "configuracion.manage")) {
      return { success: false, error: "No autorizado" }
    }
    return { success: true, data: scraperRunner.obtener(jobId) }
  } catch (error) {
    console.error("Error consultando estado del scraping:", error)
    return { success: false, error: "No se pudo consultar el estado" }
  }
}

/** Cancela un job en ejecución (mata el script actual y cancela los pendientes). */
export async function detenerScrapingAction(jobId: string): Promise<{
  success: boolean
  error?: string
}> {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false, error: "No autenticado" }
    }
    if (!tienePermisoEfectivo(session.user, "configuracion.manage")) {
      return { success: false, error: "No autorizado" }
    }
    const ok = scraperRunner.detener(jobId)
    return ok
      ? { success: true }
      : { success: false, error: "El job no está en ejecución" }
  } catch (error) {
    console.error("Error deteniendo scraping:", error)
    return { success: false, error: "No se pudo detener el scraping" }
  }
}
