/**
 * Pruebas unitarias del análisis geoespacial (radar de equipamiento)
 * (src/shared/database/postgis.ts y src/constants/tipos-equipamiento.ts)
 */
import { describe, expect, it } from "vitest"
import { haversineDistance, isWithinRadius, toPoint } from "@/shared/database/postgis"
import { TIPOS_EQUIPAMIENTO, TIPO_EQUIPAMIENTO_LABELS } from "@/constants/tipos-equipamiento"

const R = 6371e3 // radio terrestre en metros usado por la implementación

describe("toPoint (formato PostGIS)", () => {
  it("genera POINT(lng lat) — longitud primero, orden WKT de PostGIS", () => {
    expect(toPoint(-16.5, -68.15)).toBe("POINT(-68.15 -16.5)")
  })
})

describe("haversineDistance (distancia Haversine en metros)", () => {
  it("dos puntos idénticos distan 0", () => {
    expect(haversineDistance(-16.5, -68.15, -16.5, -68.15)).toBe(0)
  })

  it("un grado de latitud mide ≈ 111,195 m", () => {
    expect(haversineDistance(0, 0, 1, 0)).toBeCloseTo((Math.PI / 180) * R, 1)
  })

  it("un cuarto de circunferencia ecuatorial (90°) mide ≈ π·R/2", () => {
    expect(haversineDistance(0, 0, 0, 90)).toBeCloseTo((Math.PI / 2) * R, 0)
  })

  it("puntos antipodales (180°) distan ≈ π·R (media circunferencia)", () => {
    expect(haversineDistance(0, 0, 0, 180)).toBeCloseTo(Math.PI * R, -3)
  })

  it("la distancia es simétrica: d(a,b) = d(b,a)", () => {
    const laPaz = { lat: -16.4955, lng: -68.1336 }
    const santaCruz = { lat: -17.7833, lng: -63.1821 }
    const ab = haversineDistance(laPaz.lat, laPaz.lng, santaCruz.lat, santaCruz.lng)
    const ba = haversineDistance(santaCruz.lat, santaCruz.lng, laPaz.lat, laPaz.lng)
    expect(ab).toBeCloseTo(ba, 6)
  })

  it("La Paz → Santa Cruz de la Sierra dista ≈ 540–555 km (sanidad geográfica)", () => {
    const d = haversineDistance(-16.4955, -68.1336, -17.7833, -63.1821)
    expect(d).toBeGreaterThan(540_000)
    expect(d).toBeLessThan(555_000)
  })

  it("distancias locales del radar: 300 m se resuelven con precisión de metros", () => {
    // 0.0027° de latitud ≈ 300 m
    const d = haversineDistance(-16.5, -68.15, -16.5027, -68.15)
    expect(d).toBeGreaterThan(299)
    expect(d).toBeLessThan(301)
  })
})

describe("isWithinRadius (filtro del radio del radar)", () => {
  const centro = { lat: -16.5, lng: -68.15 }

  it("acepta un equipamiento dentro del radio de 500 m", () => {
    expect(isWithinRadius(centro.lat, centro.lng, -16.504, centro.lng, 500)).toBe(true)
  })

  it("rechaza un equipamiento más allá del radio", () => {
    expect(isWithinRadius(centro.lat, centro.lng, -16.52, centro.lng, 500)).toBe(false)
  })

  it("el límite exacto del radio es inclusivo", () => {
    const d = haversineDistance(centro.lat, centro.lng, -16.5045, centro.lng)
    expect(isWithinRadius(centro.lat, centro.lng, -16.5045, centro.lng, d)).toBe(true)
  })
})

describe("tipos de equipamiento del radar", () => {
  it("el radar clasifica en exactamente 11 tipos", () => {
    expect(Object.keys(TIPOS_EQUIPAMIENTO)).toHaveLength(11)
  })

  it("todos los tipos tienen etiqueta legible en español", () => {
    for (const clave of Object.keys(TIPOS_EQUIPAMIENTO) as Array<keyof typeof TIPOS_EQUIPAMIENTO>) {
      expect(TIPO_EQUIPAMIENTO_LABELS[clave].trim().length).toBeGreaterThan(0)
    }
  })

  it("incluye los tipos clave del entorno urbano", () => {
    for (const tipo of ["HOSPITAL", "UNIVERSIDAD", "MERCADO", "PARQUE", "BANCO", "TRANSPORTE"]) {
      expect(TIPOS_EQUIPAMIENTO).toHaveProperty(tipo)
    }
  })
})
