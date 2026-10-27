/**
 * Pruebas unitarias del cálculo de construcción
 * (src/config/depreciacion.ts — método tabla de reposición)
 */
import { describe, expect, it } from "vitest"
import { calcularConstruccion } from "@/config/depreciacion"

describe("calcularConstruccion — estado habitable", () => {
  it("valor sugerido = promedio del rango y valorNeto = reposición (sin doble depreciación)", () => {
    // LUJO/EXCELENTE: sugerido (500+550)/2 = 525 USD/m²
    const r = calcularConstruccion("LUJO", "EXCELENTE", 100, null)
    expect(r.valorUnitario).toBe(525)
    expect(r.valorReposicion).toBe(52500)
    expect(r.valorNeto).toBe(52500)
    expect(r.esDemolicion).toBe(false)
    expect(r.costoDemolicion).toBe(0)
  })

  it("la depreciación de reporte es la diferencia contra el valor como nuevo", () => {
    // LUJO/BUENO: 475 vs nuevo 525 → (525−475)×100 m² = 5 000
    const r = calcularConstruccion("LUJO", "BUENO", 100, null)
    expect(r.valorUnitario).toBe(475)
    expect(r.valorUnitarioNuevo).toBe(525)
    expect(r.depreciacionTotal).toBeCloseTo(5000, 2)
    expect(r.valorNeto).toBe(47500)
  })

  it("un estado igual a EXCELENTE no genera depreciación", () => {
    const r = calcularConstruccion("ESTANDAR", "EXCELENTE", 200, null)
    expect(r.depreciacionTotal).toBe(0)
  })
})

describe("calcularConstruccion — override del valuador", () => {
  it("usa el override cuando se proporciona (dentro del rango)", () => {
    const r = calcularConstruccion("LUJO", "EXCELENTE", 100, null, 550)
    expect(r.valorUnitario).toBe(550)
    expect(r.valorReposicion).toBe(55000)
  })
})

describe("calcularConstruccion — estado DEMOLICIÓN", () => {
  it("valúa en 0 y calcula el costo de demolición × superficie", () => {
    // ESTANDAR/DEMOLICIÓN: costo 80 USD/m² × 100 m² = 8 000
    const r = calcularConstruccion("ESTANDAR", "DEMOLICION", 100, null)
    expect(r.valorUnitario).toBe(0)
    expect(r.valorReposicion).toBe(0)
    expect(r.valorNeto).toBe(0)
    expect(r.esDemolicion).toBe(true)
    expect(r.costoDemolicion).toBe(8000)
  })

  it("en DEMOLICIÓN la depreciación de reporte es toda la reposición nueva", () => {
    // ESTANDAR nuevo = (400+450)/2 = 425 → 425 × 100 = 42 500
    const r = calcularConstruccion("ESTANDAR", "DEMOLICION", 100, null)
    expect(r.depreciacionTotal).toBe(42500)
  })

  it("ECONOMICA/DEMOLICIÓN tiene costo 0 (no penaliza el avalúo)", () => {
    const r = calcularConstruccion("ECONOMICA", "DEMOLICION", 100, null)
    expect(r.costoDemolicion).toBe(0)
  })
})

describe("calcularConstruccion — antigüedad", () => {
  it("calcula los años transcurridos y la depreciación anual", () => {
    const anio = new Date().getFullYear() - 10
    const r = calcularConstruccion("LUJO", "BUENO", 100, anio)
    expect(r.anosTranscurridos).toBe(10)
    expect(r.depreciacionAnual).toBeCloseTo(500, 2) // 5000 / 10
  })

  it("antigüedad 0 no divide por cero", () => {
    const r = calcularConstruccion("LUJO", "BUENO", 100, null)
    expect(r.anosTranscurridos).toBe(0)
    expect(r.depreciacionAnual).toBe(0)
  })
})
