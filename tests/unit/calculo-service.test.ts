/**
 * Pruebas unitarias del servicio de cálculo de avalúos
 * (src/modules/avaluos/services/calculo-service.ts)
 */
import { describe, expect, it } from "vitest"
import {
  aplicarFactorSujeto,
  calcularPromedioHomogeneo,
  calcularPromedioSimple,
  calcularResultadoAvaluo,
  calcularTerrenoDual,
  tieneFactoresCompletos,
  type EntradaComparable,
} from "@/modules/avaluos/services/calculo-service"
import { getDefaultConfig } from "@/shared/config/config-loader"

const FACTORES_COMPLETOS = {
  factorUbicacion: 1.0,
  factorVia: 1.0,
  factorFrente: 1.0,
  factorEsquina: 1.0,
  factorMorfologico: 1.0,
  factorServicios: 1.0,
}

describe("calcularPromedioSimple", () => {
  it("promedia los precios unitarios de todos los comparables", () => {
    const comparables: EntradaComparable[] = [
      { precioUnitario: 100 },
      { precioUnitario: 200 },
      { precioUnitario: 300 },
    ]
    expect(calcularPromedioSimple(comparables)).toBe(200)
  })

  it("sin comparables devuelve 0", () => {
    expect(calcularPromedioSimple([])).toBe(0)
  })
})

describe("tieneFactoresCompletos", () => {
  it("exige los 6 factores completos", () => {
    expect(tieneFactoresCompletos(FACTORES_COMPLETOS)).toBe(true)
    expect(tieneFactoresCompletos(null)).toBe(false)
    expect(tieneFactoresCompletos({ ...FACTORES_COMPLETOS, factorServicios: null })).toBe(false)
    expect(tieneFactoresCompletos({ factorUbicacion: 1.1 } as EntradaComparable["factores"])).toBe(false)
  })
})

describe("calcularPromedioHomogeneo", () => {
  it("solo considera comparables con los 6 factores: Vh = PU ÷ Π(factores)", () => {
    const comparables: EntradaComparable[] = [
      { precioUnitario: 1000, factores: { ...FACTORES_COMPLETOS, factorUbicacion: 1.25 } }, // Vh = 800
      { precioUnitario: 300, factores: null }, // sin factores → excluido del homogéneo
    ]
    expect(calcularPromedioHomogeneo(comparables)).toBe(800)
  })

  it("devuelve null si ningún comparable tiene factores completos (scraping)", () => {
    const comparables: EntradaComparable[] = [
      { precioUnitario: 100 },
      { precioUnitario: 300, factores: { factorUbicacion: 1.1 } },
    ]
    expect(calcularPromedioHomogeneo(comparables)).toBeNull()
  })
})

describe("calcularTerrenoDual (método dual del terreno)", () => {
  it("calcula simple y homogéneo a la vez y aplica el factor del sujeto", () => {
    const comparables: EntradaComparable[] = [
      { precioUnitario: 1000, factores: { ...FACTORES_COMPLETOS, factorUbicacion: 1.25 } },
      { precioUnitario: 500 },
    ]
    const sujeto = { fub: 1.2 }
    const dual = calcularTerrenoDual(comparables, sujeto)
    // Simple: (1000+500)/2 = 750 → × 1.2 = 900
    expect(dual.promedioSimple).toBe(750)
    expect(dual.valorUnitarioSimple).toBeCloseTo(900, 5)
    // Homogéneo: solo el comparable con factores → 800 → × 1.2 = 960
    expect(dual.promedioHomogeneo).toBe(800)
    expect(dual.valorUnitarioHomogeneo).toBeCloseTo(960, 5)
  })
})

describe("calcularResultadoAvaluo (consolidación del avalúo)", () => {
  const construcciones = [
    { categoria: "LUJO" as const, estado: "EXCELENTE" as const, superficieM2: 100 },
    { categoria: "ESTANDAR" as const, estado: "REGULAR" as const, superficieM2: 200 },
  ]

  it("valorComercial = terreno + Σ(valores netos) − costos de demolición", () => {
    // LUJO/EXC: 525×100 = 52 500 | ESTANDAR/REG: 275×200 = 55 000 → construcción 107 500
    const r = calcularResultadoAvaluo(50000, construcciones, "COMERCIAL")
    expect(r.valorTerreno).toBe(50000)
    expect(r.valorConstruccion).toBe(107500)
    expect(r.valorComercial).toBe(157500)
    expect(r.costoDemolicionTotal).toBe(0)
  })

  it("invariante: reposición = Σ(valorNuevo × superficie) y valor neto sin doble depreciación", () => {
    const r = calcularResultadoAvaluo(50000, construcciones, "COMERCIAL")
    // LUJO nuevo 525×100 = 52 500 | ESTANDAR nuevo 425×200 = 85 000 → 137 500
    expect(r.valorReposicion).toBe(137500)
    // Depreciación de reporte: (525−525)×100 + (425−275)×200 = 30 000
    expect(r.depreciacion).toBe(30000)
    expect(r.valorReposicion - r.depreciacion).toBe(r.valorConstruccion)
  })

  it("la demolición resta su costo del valor total de la construcción", () => {
    // ESTANDAR/DEMOLICIÓN: neto 0, costo 80×100 = 8 000
    const r = calcularResultadoAvaluo(50000, [
      { categoria: "LUJO", estado: "EXCELENTE", superficieM2: 100 },
      { categoria: "ESTANDAR", estado: "DEMOLICION", superficieM2: 100 },
    ], "COMERCIAL")
    expect(r.valorConstruccion).toBe(52500 - 8000)
    expect(r.valorComercial).toBe(50000 + 52500 - 8000)
    expect(r.costoDemolicionTotal).toBe(8000)
  })

  it("descuentos por tipo con la configuración por defecto", () => {
    const config = getDefaultConfig()
    const r = calcularResultadoAvaluo(50000, construcciones, "VENTA_RAPIDA", config)
    expect(r.valorVentaRapida).not.toBeNull()
    expect(r.valorVentaRapida!).toBeCloseTo(r.valorComercial * (1 - config.descuentoVentaRapida), 2)
    // Los valores de otros tipos no aplican
    expect(r.valorAlquiler).toBeNull()
    expect(r.valorCapitalComercial).toBeNull()
  })

  it("avalúo de ALQUILER aplica la tasa mensual configurada", () => {
    const config = getDefaultConfig()
    const r = calcularResultadoAvaluo(50000, construcciones, "ALQUILER", config)
    expect(r.valorAlquiler!).toBeCloseTo(r.valorComercial * config.alquilerMensual, 2)
    expect(r.valorVentaRapida).toBeNull()
  })

  it("avalúo COMERCIAL no calcula valores derivados", () => {
    const r = calcularResultadoAvaluo(50000, construcciones, "COMERCIAL")
    expect(r.valorVentaRapida).toBeNull()
    expect(r.valorAlquiler).toBeNull()
    expect(r.valorCapitalComercial).toBeNull()
  })

  it("los descuentos nunca generan valores negativos", () => {
    const r = calcularResultadoAvaluo(0, [], "VENTA_RAPIDA")
    expect(r.valorVentaRapida).toBe(0)
  })
})

describe("aplicarFactorSujeto", () => {
  it("multiplica el P.U. base por el producto de factores del sujeto", () => {
    expect(aplicarFactorSujeto(500, { fub: 1.1, fvia: 1.1 })).toBeCloseTo(605, 5)
  })
})
