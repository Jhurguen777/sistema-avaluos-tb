/**
 * Comparable Types
 * Tipos del módulo comparables: input validado, tipo de comparable y DTO de búsqueda
 */

/** Tipo de comparable de mercado */
export type TipoComparable = 'VENTA' | 'ALQUILER'

/**
 * Input de comparable de mercado con factores opcionales.
 * Espeja el schema `comparableValidator` del módulo comparables.
 */
export interface ComparableInput {
  direccion: string
  precioOferta: number
  precioM2: number
  superficie: number
  anoConstruccion?: number | null
  tipo?: TipoComparable
  lat?: number | null
  lng?: number | null
  distancia?: number | null
  /** Factores opcionales (default 1.0 cuando el comparable viene de web scraping) */
  factorUbicacion?: number | null
  factorVia?: number | null
  factorFrente?: number | null
  factorEsquina?: number | null
  factorMorfologico?: number | null
  factorServicios?: number | null
}

/** Comparable cercano resultado de búsqueda por radio */
export interface ComparableCercanoDTO {
  id: string
  codigoInmueble: string
  nombre: string
  direccion: string | null
  precioUsd: number | null
  superficieUtil: number | null
  superficieConstruida: number | null
  lat: number
  lng: number
  distanciaMetros: number
  precioM2: number | null
  /** Categoría del producto (CASA, DEPARTAMENTO, TERRENO, …) — null si el registro no la tiene */
  categoria: string | null
  /** Operación del comparable (VENTA, ALQUILER, ANTICRETICO) */
  operacion: string | null
}
