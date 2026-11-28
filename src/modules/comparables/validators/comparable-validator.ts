/**
 * Comparable Validators
 * Schemas Zod para crear/actualizar comparables y buscar comparables cercanos.
 *
 * Nota: los helpers numéricos (numReq/numOpt/factorOpt) se duplican a propósito
 * desde avaluo-validator para mantener los módulos autocontenidos y evitar
 * dependencias cruzadas por schemas de validación.
 */

import { z } from 'zod'
import { ProductCategoryEnum, OperationType } from '@prisma/client'
import { HOMOLOGACION_CONFIG } from '@/config/homologacion'

/** Número positivo (requerido) */
const numReq = z.union([z.number(), z.string()]).transform((v) => {
  const n = typeof v === 'number' ? v : parseFloat(v)
  if (Number.isNaN(n)) throw new Error('Número inválido')
  return n
}).refine((n) => n > 0, 'El valor debe ser mayor a 0')

/** Número opcional → null si vacío */
const numOpt = z
  .union([z.number(), z.string()])
  .nullish()
  .transform((v) => {
    if (v === undefined || v === null || v === '') return null
    const n = typeof v === 'number' ? v : parseFloat(v)
    return Number.isNaN(n) ? null : n
  })
  .nullish()

/** Coordenada geográfica opcional con rango válido (rechaza valores absurdos) */
const coordOpt = (min: number, max: number, etiqueta: string) =>
  z
    .union([z.number(), z.string()])
    .nullish()
    .transform((v) => {
      if (v === undefined || v === null || v === '') return null
      const n = typeof v === 'number' ? v : parseFloat(v)
      return Number.isNaN(n) ? null : n
    })
    .refine(
      (n) => n === null || (n >= min && n <= max),
      `${etiqueta} fuera de rango (permitido: ${min} a ${max})`,
    )
    .nullish()

const latOpt = coordOpt(-90, 90, 'La latitud')
const lngOpt = coordOpt(-180, 180, 'La longitud')

/**
 * Factor de homologación: se acota (clamp) al rango [min,max] definido por
 * factor en la configuración (fuente: homologacion.ts). Los factores del
 * comparable son datos de referencia, así que se corrigen en lugar de rechazar.
 */
const factorOpt = (clave: keyof typeof HOMOLOGACION_CONFIG.factores) => {
  const { min, max } = HOMOLOGACION_CONFIG.factores[clave]
  return z
    .union([z.number(), z.string()])
    .nullish()
    .transform((v) => {
      if (v === undefined || v === null || v === '') return null
      const n = typeof v === 'number' ? v : parseFloat(v)
      if (Number.isNaN(n)) return null
      return Math.min(max, Math.max(min, n))
    })
    .nullish()
}

/** Validator para crear/actualizar un comparable de mercado */
export const comparableValidator = z.object({
  direccion: z
    .string()
    .min(1, 'La dirección del comparable es obligatoria')
    .max(300, 'Máximo 300 caracteres'),
  precioOferta: numReq,
  precioM2: numReq,
  superficie: numReq,
  anoConstruccion: numOpt,
  tipo: z.enum(['VENTA', 'ALQUILER']).optional().default('VENTA'),
  lat: latOpt,
  lng: lngOpt,
  distancia: numOpt,
  factorUbicacion: factorOpt('UBICACION'),
  factorVia: factorOpt('VIA'),
  factorFrente: factorOpt('FRENTE'),
  factorEsquina: factorOpt('ESQUINA'),
  factorMorfologico: factorOpt('MORFOLOGICO'),
  factorServicios: factorOpt('SERVICIOS'),
})

/** Validator para la búsqueda de comparables cercanos */
export const buscarComparablesValidator = z.object({
  lat: z.number().min(-90, 'Latitud inválida').max(90, 'Latitud inválida'),
  lng: z.number().min(-180, 'Longitud inválida').max(180, 'Longitud inválida'),
  radioMetros: z.number().int().positive().max(10000).default(1000),
  /** Filtra por la categoría del inmueble a avaluar (ej. CASA): evita mezclar tipos no comparables */
  categoria: z.nativeEnum(ProductCategoryEnum).nullish(),
  /** Filtra por la operación elegida en el paso 2 (ej. VENTA) */
  operacion: z.nativeEnum(OperationType).nullish(),
})

export type ComparableInput = z.infer<typeof comparableValidator>
export type BuscarComparablesInput = z.infer<typeof buscarComparablesValidator>
