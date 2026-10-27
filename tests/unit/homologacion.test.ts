/**
 * Pruebas unitarias de homologación de comparables
 * (src/config/homologacion.ts)
 */
import { describe, expect, it } from "vitest"
import { HOMOLOGACION_CONFIG } from "@/config/homologacion"

const { calcularFactorTotal, valorHomologadoComparable, valorUnitarioSujeto, validarFactorMaximo } =
  HOMOLOGACION_CONFIG.formula

describe("calcularFactorTotal (producto de los 6 factores)", () => {
  it("factores en 1.0 dan factor total 1.0 (neutro)", () => {
    const factores = { fub: 1, fvia: 1, fff: 1, fi: 1, fm: 1, fs: 1 }
    expect(calcularFactorTotal(factores)).toBe(1)
  })

  it("multiplica correctamente los 6 factores", () => {
    const factores = { fub: 1.2, fvia: 1.1, fff: 1.0, fi: 1.0, fm: 1.05, fs: 1.0 }
    expect(calcularFactorTotal(factores)).toBeCloseTo(1.386, 3)
  })
})

describe("valorHomologadoComparable: Vh = PU ÷ Π(factores)", () => {
  it("divide el precio unitario entre el producto de factores", () => {
    // 1000 ÷ (1.25 × 1.0 × 1.0 × 1.0 × 1.0 × 1.0) = 800
    expect(valorHomologadoComparable(1000, { fub: 1.25 })).toBe(800)
  })

  it("un factor mayor reduce el valor homologado del comparable", () => {
    const bajo = valorHomologadoComparable(1000, { fub: 1.0 })
    const alto = valorHomologadoComparable(1000, { fub: 1.5 })
    expect(alto).toBeLessThan(bajo)
  })

  it("factor total 0 devuelve 0 (evita división por cero)", () => {
    expect(valorHomologadoComparable(1000, { fub: 0 })).toBe(0)
  })
})

describe("valorUnitarioSujeto: PU promedio × Π(factores del sujeto)", () => {
  it("multiplica el promedio por los factores del sujeto", () => {
    expect(valorUnitarioSujeto(800, { fub: 1.25 })).toBe(1000)
  })
})

describe("límites de factores", () => {
  it("ningún factor individual puede superar 1.50", () => {
    expect(validarFactorMaximo(1.5)).toBe(true)
    expect(validarFactorMaximo(1.51)).toBe(false)
  })

  it("los 6 factores definen min, max y default", () => {
    const factores = HOMOLOGACION_CONFIG.factores
    expect(Object.keys(factores)).toHaveLength(6)
    for (const clave of Object.keys(factores) as Array<keyof typeof factores>) {
      const f = factores[clave]
      expect(f.min).toBeLessThan(f.max)
      expect(f.default).toBe(1.0)
    }
  })

  it("el máximo configurado de cada factor respeta el tope global de 1.50", () => {
    for (const clave of Object.keys(HOMOLOGACION_CONFIG.factores) as Array<
      keyof typeof HOMOLOGACION_CONFIG.factores
    >) {
      expect(HOMOLOGACION_CONFIG.factores[clave].max).toBeLessThanOrEqual(HOMOLOGACION_CONFIG.FACTOR_MAXIMO)
    }
  })
})
