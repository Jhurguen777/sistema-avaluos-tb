/**
 * Pruebas unitarias del helper de permisos efectivos
 * (src/shared/security/permisos-efectivos.ts)
 *
 * Regla: permiso concedido si la matriz del rol lo tiene O el permiso
 * granular del usuario está activo. Los permisos no-CRUD no reciben
 * granular (solo rol).
 */
import { describe, expect, it } from "vitest"
import { tienePermisoEfectivo, type UsuarioSesion } from "@/shared/security/permisos-efectivos"

const valuadorSinGranular: UsuarioSesion = { role: "VALUADOR", permisos: null }

const valuadorConCrearInmuebles: UsuarioSesion = {
  role: "VALUADOR",
  permisos: {
    inmuebles: { read: true, create: true, edit: false, delete: false },
  },
}

describe("tienePermisoEfectivo — matriz RBAC del rol", () => {
  it("concede por rol sin permisos granulares (avaluos.create de VALUADOR)", () => {
    expect(tienePermisoEfectivo(valuadorSinGranular, "avaluos.create")).toBe(true)
  })

  it("rechaza cuando el rol no lo tiene y no hay granular (inmuebles.create de VALUADOR)", () => {
    expect(tienePermisoEfectivo(valuadorSinGranular, "inmuebles.create")).toBe(false)
  })

  it("ADMIN pasa cualquier permiso por rol", () => {
    expect(tienePermisoEfectivo({ role: "ADMIN" }, "configuracion.manage")).toBe(true)
  })
})

describe("tienePermisoEfectivo — permiso granular del usuario", () => {
  it("concede crear inmuebles a un VALUADOR con granular create activo", () => {
    expect(tienePermisoEfectivo(valuadorConCrearInmuebles, "inmuebles.create")).toBe(true)
  })

  it("sigue rechazando acciones granulares desactivadas (inmuebles.delete)", () => {
    expect(tienePermisoEfectivo(valuadorConCrearInmuebles, "inmuebles.delete")).toBe(false)
  })

  it("el granular edit cubre el permiso punteado update", () => {
    const user: UsuarioSesion = {
      role: "VALUADOR",
      permisos: { inmuebles: { read: true, create: false, edit: true, delete: false } },
    }
    expect(tienePermisoEfectivo(user, "inmuebles.update")).toBe(true)
  })

  it("un módulo sin entrada granular no concede nada", () => {
    expect(tienePermisoEfectivo(valuadorConCrearInmuebles, "usuarios.delete")).toBe(false)
  })
})

describe("tienePermisoEfectivo — permisos no-CRUD quedan solo por rol", () => {
  it("avaluos.approve no se concede por granular aunque exista 'avaluos.create'", () => {
    expect(tienePermisoEfectivo(valuadorConCrearInmuebles, "avaluos.approve")).toBe(false)
  })

  it("usuarios.reset_password es exclusivo de la matriz por rol", () => {
    expect(tienePermisoEfectivo({ role: "ADMIN" }, "usuarios.reset_password")).toBe(true)
    expect(tienePermisoEfectivo(valuadorConCrearInmuebles, "usuarios.reset_password")).toBe(false)
  })
})

describe("tienePermisoEfectivo — casos borde", () => {
  it("usuario nulo o indefinido no tiene permisos", () => {
    expect(tienePermisoEfectivo(null, "inmuebles.read")).toBe(false)
    expect(tienePermisoEfectivo(undefined, "inmuebles.read")).toBe(false)
  })

  it("permiso con formato inválido no otorga acceso", () => {
    expect(tienePermisoEfectivo({ role: "ADMIN" }, "")).toBe(false)
    expect(tienePermisoEfectivo(valuadorConCrearInmuebles, "inmuebles")).toBe(false)
  })
})
