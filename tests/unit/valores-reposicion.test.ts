/**
 * Pruebas unitarias de la tabla de valores de reposición
 * (src/config/valores-reposicion.ts)
 */
import { describe, expect, it } from "vitest"
import {
  VALORES_REPOSICION,
  costoDemolicion,
  esDemolicion,
  rangoValor,
  validarRango,
  valorSugerido,
} from "@/config/valores-reposicion"

describe("valorSugerido (promedio del rango)", () => {
  it("LUJO/EXCELENTE sugiere el promedio entre 500 y 550 (525)", () => {
    expect(valorSugerido("LUJO", "EXCELENTE")).toBe(525)
  })

  it("PRIMERA/BUENO sugiere el promedio entre 400 y 450 (425)", () => {
    expect(valorSugerido("PRIMERA", "BUENO")).toBe(425)
  })

  it("ESTANDAR/REGULAR sugiere el promedio entre 250 y 300 (275)", () => {
    expect(valorSugerido("ESTANDAR", "REGULAR")).toBe(275)
  })

  it("ECONOMICA/MALO sugiere el promedio entre 150 y 200 (175)", () => {
    expect(valorSugerido("ECONOMICA", "MALO")).toBe(175)
  })

  it("DEMOLICIÓN siempre sugiere 0 (sin valor de reposición)", () => {
    for (const categoria of ["LUJO", "PRIMERA", "ESTANDAR", "ECONOMICA"] as const) {
      expect(valorSugerido(categoria, "DEMOLICION")).toBe(0)
    }
  })
})

describe("validarRango (límites del rango editable)", () => {
  it("acepta el mínimo, el máximo y un valor intermedio del rango", () => {
    expect(validarRango("LUJO", "EXCELENTE", 500)).toBe(true)
    expect(validarRango("LUJO", "EXCELENTE", 525)).toBe(true)
    expect(validarRango("LUJO", "EXCELENTE", 550)).toBe(true)
  })

  it("rechaza valores por debajo del mínimo", () => {
    expect(validarRango("LUJO", "EXCELENTE", 499.99)).toBe(false)
  })

  it("rechaza valores por encima del máximo", () => {
    expect(validarRango("LUJO", "EXCELENTE", 550.01)).toBe(false)
  })

  it("en DEMOLICIÓN solo acepta el valor 0", () => {
    expect(validarRango("ESTANDAR", "DEMOLICION", 0)).toBe(true)
    expect(validarRango("ESTANDAR", "DEMOLICION", 100)).toBe(false)
  })
})

describe("rangoValor y costoDemolicion", () => {
  it("devuelve null para DEMOLICIÓN (no hay rango, solo costo)", () => {
    expect(rangoValor("LUJO", "DEMOLICION")).toBeNull()
  })

  it("costos de demolición: LUJO y PRIMERA 100, ESTANDAR 80, ECONOMICA 0", () => {
    expect(costoDemolicion("LUJO", "DEMOLICION")).toBe(100)
    expect(costoDemolicion("PRIMERA", "DEMOLICION")).toBe(100)
    expect(costoDemolicion("ESTANDAR", "DEMOLICION")).toBe(80)
    expect(costoDemolicion("ECONOMICA", "DEMOLICION")).toBe(0)
  })

  it("el costo de demolición es 0 cuando el estado no es DEMOLICIÓN", () => {
    expect(costoDemolicion("LUJO", "EXCELENTE")).toBe(0)
  })
})

describe("esDemolicion", () => {
  it("solo DEMOLICIÓN es demolición", () => {
    expect(esDemolicion("DEMOLICION")).toBe(true)
    expect(esDemolicion("MALO")).toBe(false)
    expect(esDemolicion("EXCELENTE")).toBe(false)
  })
})

describe("integridad de la tabla VALORES_REPOSICION", () => {
  it("las 4 categorías × 5 estados están completas (20 celdas)", () => {
    const categorias = Object.keys(VALORES_REPOSICION)
    expect(categorias).toHaveLength(4)
    for (const categoria of categorias) {
      expect(Object.keys(VALORES_REPOSICION[categoria as keyof typeof VALORES_REPOSICION])).toHaveLength(5)
    }
  })
})
