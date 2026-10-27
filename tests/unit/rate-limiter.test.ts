/**
 * Pruebas unitarias del limitador de intentos de login
 * (src/shared/security/rate-limiter.ts)
 *
 * Regla: 5 intentos fallidos en 15 min → bloqueo de 30 min.
 */
import { afterEach, describe, expect, it } from "vitest"
import {
  clearAllAttempts,
  getRateLimitInfo,
  hasExceededLimit,
  isBlocked,
  recordAttempt,
  recordEmailAttempt,
} from "@/shared/security/rate-limiter"

const EMAIL = "valuador@test.bo"

afterEach(() => {
  clearAllAttempts()
})

describe("recordAttempt — acumulación de intentos fallidos", () => {
  it("los primeros 4 intentos fallidos están permitidos e informan los restantes", () => {
    const mapa = new Map()
    expect(recordAttempt(EMAIL, mapa, false)).toMatchObject({ allowed: true, remainingAttempts: 4 })
    expect(recordAttempt(EMAIL, mapa, false)).toMatchObject({ allowed: true, remainingAttempts: 3 })
    expect(recordAttempt(EMAIL, mapa, false)).toMatchObject({ allowed: true, remainingAttempts: 2 })
    expect(recordAttempt(EMAIL, mapa, false)).toMatchObject({ allowed: true, remainingAttempts: 1 })
  })

  it("el 5.º intento fallido bloquea la clave por 30 minutos", () => {
    const mapa = new Map()
    for (let i = 0; i < 4; i++) recordAttempt(EMAIL, mapa, false)
    const quinto = recordAttempt(EMAIL, mapa, false)
    expect(quinto.allowed).toBe(false)
    expect(quinto.blockedUntil).toBeDefined()
    expect(quinto.blockedUntil! - Date.now()).toBeGreaterThan(29 * 60 * 1000)
  })

  it("mientras está bloqueado, rechaza nuevos intentos", () => {
    const mapa = new Map()
    for (let i = 0; i < 5; i++) recordAttempt(EMAIL, mapa, false)
    expect(recordAttempt(EMAIL, mapa, false).allowed).toBe(false)
  })

  it("un intento exitoso limpia el contador de la clave", () => {
    const mapa = new Map()
    recordAttempt(EMAIL, mapa, false)
    recordAttempt(EMAIL, mapa, false)
    expect(recordAttempt(EMAIL, mapa, true)).toMatchObject({ allowed: true })
    expect(hasExceededLimit(EMAIL, mapa)).toBe(false)
    expect(getRateLimitInfo(EMAIL, mapa)).toBeNull()
  })
})

describe("isBlocked / hasExceededLimit", () => {
  it("una clave sin intentos no está bloqueada", () => {
    const mapa = new Map()
    expect(isBlocked(EMAIL, mapa)).toBe(false)
    expect(hasExceededLimit(EMAIL, mapa)).toBe(false)
  })

  it("tras el bloqueo, isBlocked devuelve true", () => {
    const mapa = new Map()
    for (let i = 0; i < 5; i++) recordAttempt(EMAIL, mapa, false)
    expect(isBlocked(EMAIL, mapa)).toBe(true)
  })
})

describe("normalización del correo", () => {
  it("el bloqueo por email es insensible a mayúsculas", () => {
    for (let i = 0; i < 5; i++) recordEmailAttempt("VALUADOR@Test.bo", false)
    expect(recordEmailAttempt("valuador@test.bo", false).allowed).toBe(false)
  })
})

describe("getRateLimitInfo", () => {
  it("informa contador y intentos restantes", () => {
    const mapa = new Map()
    recordAttempt(EMAIL, mapa, false)
    recordAttempt(EMAIL, mapa, false)
    expect(getRateLimitInfo(EMAIL, mapa)).toMatchObject({ count: 2, remainingAttempts: 3, blocked: false })
  })
})
