/**
 * Pruebas unitarias de la exigencia de comparables para avalúos de VENTA
 * (superRefine en src/modules/avaluos/validators/avaluo-validator.ts)
 *
 * Regla de negocio: VENTA exige entre MIN y MAX comparables de mercado, o la
 * excepción justificada (0 comparables + texto ≥ JUSTIFICACION_MIN_LEN).
 * ALQUILER y ANTICRÉTICO quedan exentos.
 */
import { describe, expect, it } from "vitest"
import {
  crearAvaluoValidator,
  MIN_COMPARABLES_VENTA,
  MAX_COMPARABLES_VENTA,
  JUSTIFICACION_MIN_LEN,
} from "@/modules/avaluos/validators/avaluo-validator"

/** Input mínimo válido (los campos exigidos por el schema base) */
const baseInput = () => ({
  categoria: "CASA" as const,
  operacion: "VENTA" as const,
  terreno: { superficieM2: 300, valorUnitario: 100 },
})

const comparable = (i: number) => ({
  direccion: `Calle comparable ${i}`,
  precioOferta: 90000,
  precioM2: 300,
  superficie: 300,
})

const justificacionValida = () =>
  "Zona rural sin propiedades similares registradas en un radio de 5 km"

describe("crearAvaluoValidator: exigencia de comparables para VENTA", () => {
  it("VENTA con comparables dentro del rango (mínimo) pasa", () => {
    const res = crearAvaluoValidator.safeParse({
      ...baseInput(),
      comparables: Array.from({ length: MIN_COMPARABLES_VENTA }, (_, i) => comparable(i)),
    })
    expect(res.success).toBe(true)
  })

  it(`VENTA con ${MAX_COMPARABLES_VENTA} comparables (límite superior) pasa`, () => {
    const res = crearAvaluoValidator.safeParse({
      ...baseInput(),
      comparables: Array.from({ length: MAX_COMPARABLES_VENTA }, (_, i) => comparable(i)),
    })
    expect(res.success).toBe(true)
  })

  it("VENTA con más comparables que el máximo es rechazado", () => {
    const res = crearAvaluoValidator.safeParse({
      ...baseInput(),
      comparables: Array.from({ length: MAX_COMPARABLES_VENTA + 1 }, (_, i) => comparable(i)),
    })
    expect(res.success).toBe(false)
    if (!res.success) {
      const mensajes = res.error.issues.map((i) => i.message).join(" | ")
      expect(mensajes).toContain("Máximo")
    }
  })

  it("VENTA sin comparables ni justificación es rechazado", () => {
    const res = crearAvaluoValidator.safeParse(baseInput())
    expect(res.success).toBe(false)
    if (!res.success) {
      const mensajes = res.error.issues.map((i) => i.message).join(" | ")
      expect(mensajes).toContain("comparables")
    }
  })

  it("VENTA sin comparables pero con justificación válida pasa (excepción MANUAL)", () => {
    const res = crearAvaluoValidator.safeParse({
      ...baseInput(),
      justificacionSinComparables: justificacionValida(),
    })
    expect(res.success).toBe(true)
    if (res.success) {
      expect(res.data.justificacionSinComparables).toBe(justificacionValida())
    }
  })

  it(`VENTA con justificación más corta que ${JUSTIFICACION_MIN_LEN} caracteres es rechazado`, () => {
    const res = crearAvaluoValidator.safeParse({
      ...baseInput(),
      justificacionSinComparables: "no hay",
    })
    expect(res.success).toBe(false)
  })

  it("VENTA con 1 comparable de ALQUILER no cuenta como comparable de venta", () => {
    // Un solo comparable tipo ALQUILER en un avalúo de VENTA no satisface la
    // exigencia (solo los de tipo VENTA valoran el terreno) → rechazado sin justificación
    const res = crearAvaluoValidator.safeParse({
      ...baseInput(),
      comparables: [{ ...comparable(0), tipo: "ALQUILER" as const }],
    })
    expect(res.success).toBe(false)
  })

  it("ALQUILER está exento: sin comparables ni justificación pasa", () => {
    const res = crearAvaluoValidator.safeParse({
      ...baseInput(),
      operacion: "ALQUILER" as const,
    })
    expect(res.success).toBe(true)
  })

  it("ANTICRÉTICO está exento: sin comparables ni justificación pasa", () => {
    const res = crearAvaluoValidator.safeParse({
      ...baseInput(),
      operacion: "ANTICRETICO" as const,
    })
    expect(res.success).toBe(true)
  })
})
