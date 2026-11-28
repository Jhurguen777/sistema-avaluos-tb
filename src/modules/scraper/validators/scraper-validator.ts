/**
 * Validadores del módulo Scraper (Zod)
 */

import { z } from "zod"

/** Item de la petición de scraping (etiqueta + URL) */
const peticionItemSchema = z.object({
  etiqueta: z.string().trim().min(1).max(120),
  url: z.string().trim().url("La URL no es válida"),
})

/** Dominios permitidos (hostname exacto o subdominio) */
const DOMINIOS_PERMITIDOS = ["c21.com.bo", "remax.bo", "alfa.bo"]

function esHostPermitido(url: string): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase()
    return DOMINIOS_PERMITIDOS.some(
      (d) => hostname === d || hostname.endsWith(`.${d}`),
    )
  } catch {
    return false
  }
}

/** Esquema para iniciar un scraping (individual o lote) */
export const iniciarScrapingSchema = z
  .object({
    items: z.array(peticionItemSchema).min(1, "Selecciona al menos una URL").max(30, "Máximo 30 URLs por lote"),
  })
  .refine(
    (data) => data.items.every((item) => esHostPermitido(item.url)),
    {
      message: "Las URLs deben ser de c21.com.bo, remax.bo o alfa.bo",
      path: ["items"],
    },
  )

export type IniciarScrapingInput = z.infer<typeof iniciarScrapingSchema>
