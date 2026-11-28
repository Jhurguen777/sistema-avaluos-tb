/**
 * Pruebas unitarias del validador del módulo Scraper
 * (src/modules/scraper/validators/scraper-validator.ts)
 *
 * Regla: solo se aceptan URLs de los dominios whitelisted
 * (c21.com.bo, remax.bo, alfa.bo — hostname exacto o subdominio).
 * ALFA se integró después de C21/REMAX: sin "alfa.bo" en la whitelist
 * el scraper de ALFA se rechaza con "Las URLs deben ser de c21.com.bo
 * o remax.bo" sin llegar a ejecutarse.
 */
import { describe, expect, it } from "vitest"
import { iniciarScrapingSchema } from "@/modules/scraper/validators/scraper-validator"

const item = (url: string) => ({ items: [{ etiqueta: "prueba", url }] })

describe("iniciarScrapingSchema — whitelist de dominios", () => {
  it("acepta URLs de alfa.bo (bug original: faltaba en la whitelist)", () => {
    const r = iniciarScrapingSchema.safeParse(
      item("https://alfa.bo/propiedades?tipo_operacion_id=1&tipo_inmueble_id=2&page=1"),
    )
    expect(r.success).toBe(true)
  })

  it("acepta URLs de c21.com.bo y remax.bo (fuentes originales)", () => {
    expect(
      iniciarScrapingSchema.safeParse(item("https://c21.com.bo/v/resultados/tipo_casa")).success,
    ).toBe(true)
    expect(
      iniciarScrapingSchema.safeParse(
        item("https://remax.bo/search/casa/santa-cruz?order=1%2C3&page=1"),
      ).success,
    ).toBe(true)
  })

  it("acepta subdominios de los dominios permitidos", () => {
    expect(iniciarScrapingSchema.safeParse(item("https://www.alfa.bo/propiedades")).success).toBe(
      true,
    )
  })

  it("rechaza dominios ajenos a la whitelist", () => {
    const r = iniciarScrapingSchema.safeParse(item("https://inmuebles.ml/venta"))
    expect(r.success).toBe(false)
    if (!r.success) {
      expect(r.error.issues[0]?.message).toContain("c21.com.bo")
    }
  })

  it("rechaza URLs con el dominio incrustado solo en el query string", () => {
    // El hostname es ajeno aunque el texto contenga "alfa.bo"
    expect(
      iniciarScrapingSchema.safeParse(item("https://sitio-falso.com/?ref=alfa.bo")).success,
    ).toBe(false)
  })

  it("rechaza URLs mal formadas", () => {
    expect(iniciarScrapingSchema.safeParse(item("no-es-una-url")).success).toBe(false)
  })
})
