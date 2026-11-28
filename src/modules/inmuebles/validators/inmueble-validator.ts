/**
 * Inmueble Validators
 * Schemas de validación Zod para CRUD de inmuebles
 */

import { z } from 'zod'

/** Valores de enum permitidos (alineados con Prisma) */
const CATEGORIAS = [
  'CASA', 'DEPARTAMENTO', 'PENTHOUSE', 'TERRENO', 'LOCAL_COMERCIAL',
  'OFICINA', 'QUINTA', 'OTROS',
] as const

const OPERACIONES = ['VENTA', 'ALQUILER', 'ANTICRETICO'] as const

/** Número opcional: acepta string vacío/nulo/undefined → null; si no, número */
const numOpt = z
  .union([z.number(), z.string()])
  .nullish()
  .transform((v) => {
    if (v === undefined || v === null || v === '') return null
    const n = typeof v === 'number' ? v : parseFloat(v)
    return Number.isNaN(n) ? null : n
  })
  .nullish()

/** Texto opcional (acepta vacío → null); clave opcional */
const txtOpt = z
  .string()
  .nullish()
  .transform((v) => (v && v.trim() !== '' ? v.trim() : null))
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

/** Numérico opcional que además RECHAZA negativos (precios/superficies de un inmueble creado a mano con precio negativo contaminaban promedios de reportes) */
const numOptNoNeg = numOpt.refine(
  (n) => n == null || n >= 0,
  'El valor no puede ser negativo',
)
  .nullish()

/** Año de construcción con rango razonable */
const anoOpt = numOpt.refine(
  (n) => n == null || (n >= 1850 && n <= new Date().getFullYear() + 2),
  'Año de construcción fuera de rango',
)
  .nullish()

/** Schema para crear inmueble */
export const createInmuebleValidator = z.object({
  codigoInmueble: z.string().min(1, 'El código del inmueble es obligatorio').max(50),
  nombre: z.string().min(2, 'El nombre debe tener al menos 2 caracteres').max(200),
  categoria: z.enum(CATEGORIAS, { message: 'Categoría inválida' }),
  operacion: z.enum(OPERACIONES, { message: 'Tipo de operación inválido' }),
  precioUsd: numOptNoNeg,
  precioBob: numOptNoNeg,
  superficieUtil: numOptNoNeg,
  superficieConstruida: numOptNoNeg,
  ambientes: numOptNoNeg,
  habitaciones: numOptNoNeg,
  banos: numOptNoNeg,
  cocheras: numOptNoNeg,
  anoConstruccion: anoOpt,
  descripcion: txtOpt,
  direccion: txtOpt,
  lat: latOpt,
  lng: lngOpt,
})

/** Schema para actualizar inmueble */
export const updateInmuebleValidator = createInmuebleValidator.partial()

/** Schema para listar inmuebles */
export const listInmueblesValidator = z.object({
  page: z.number().int().positive().optional().default(1),
  limit: z.number().int().positive().max(5000).optional().default(20),
  categoria: z.enum(CATEGORIAS).optional(),
  operacion: z.enum(OPERACIONES).optional(),
  search: z.string().optional(),
})

export type CreateInmuebleInput = z.infer<typeof createInmuebleValidator>
export type UpdateInmuebleInput = z.infer<typeof updateInmuebleValidator>
export type ListInmueblesInput = z.infer<typeof listInmueblesValidator>
