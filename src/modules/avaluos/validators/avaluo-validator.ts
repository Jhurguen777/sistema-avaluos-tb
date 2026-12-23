/**
 * Avalúo Validators
 * Schemas Zod para creación completa y listado de avalúos
 */

import { z } from 'zod'
import { HOMOLOGACION_CONFIG } from '@/config/homologacion'

const CATEGORIAS_INMUEBLE = [
  'CASA', 'DEPARTAMENTO', 'PENTHOUSE', 'TERRENO', 'LOCAL_COMERCIAL',
  'OFICINA', 'QUINTA', 'OTROS',
] as const

const OPERACIONES = ['VENTA', 'ALQUILER', 'ANTICRETICO'] as const

const CATEGORIAS_CONSTR = ['LUJO', 'PRIMERA', 'ESTANDAR', 'ECONOMICA'] as const
const ESTADOS_CONSERV = ['EXCELENTE', 'BUENO', 'REGULAR', 'MALO', 'DEMOLICION'] as const
const TIPOS_VIA = ['AVENIDA', 'CALLE', 'PASAJE', 'CARRETERA', 'CAMINO', 'SIN_VIA'] as const
const TIPOS_AVALUO = ['COMERCIAL', 'ALQUILER', 'VENTA_RAPIDA', 'CAPITAL_COMERCIAL'] as const
const METODOS_CALCULO = ['SIMPLE', 'HOMOLOGEO', 'MANUAL'] as const

/** Año de construcción razonable: 1800..(año actual + 1) */
const ANO_MIN = 1800
const ANO_MAX = new Date().getFullYear() + 1

/**
 * Regla de negocio: un avalúo de VENTA exige comparables de mercado (entre
 * MIN y MAX). ALQUILER/ANTICRÉTICO quedan exentos. Si la zona no tiene
 * comparables, se permite la excepción MANUAL con justificación escrita.
 * Exportadas: el wizard del cliente usa las mismas constantes (paridad UI/servidor).
 */
export const MIN_COMPARABLES_VENTA = 1
export const MAX_COMPARABLES_VENTA = 4
/** Longitud mínima del texto que justifica la ausencia de comparables */
export const JUSTIFICACION_MIN_LEN = 10

/** Número positivo (requerido) */
const numReq = z.union([z.number(), z.string()]).transform((v) => {
  const n = typeof v === 'number' ? v : parseFloat(v)
  if (Number.isNaN(n)) throw new Error('Número inválido')
  return n
}).refine((n) => n > 0, 'El valor debe ser mayor a 0')

/** Año de construcción (requerido, rango sensato) */
const anoReq = numReq.refine(
  (n) => Number.isInteger(n) && n >= ANO_MIN && n <= ANO_MAX,
  `El año de construcción debe ser un entero entre ${ANO_MIN} y ${ANO_MAX}`,
)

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

/** Número no negativo (>= 0) opcional */
const numOptNonNeg = z
  .union([z.number(), z.string()])
  .nullish()
  .transform((v) => {
    if (v === undefined || v === null || v === '') return null
    const n = typeof v === 'number' ? v : parseFloat(v)
    return Number.isNaN(n) ? null : Math.max(0, n)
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

const txtOpt = z
  .string()
  .max(500, 'Máximo 500 caracteres')
  .nullish()
  .transform((v) => (v && v.trim() !== '' ? v.trim() : null))
  .nullish()

/**
 * Factor de homologación de un COMPARABLE: se acota (clamp) al rango
 * [min,max] definido por factor en la configuración (fuente: homologacion.ts).
 */
const factorComparable = (clave: keyof typeof HOMOLOGACION_CONFIG.factores) => {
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

/**
 * Factor de homologación del SUJETO: multiplica el valor del terreno, por lo
 * que se RECHAZA (no se acota) si está fuera del rango definido por factor.
 * Con `defaultAUno`, los campos omitidos quedan en 1.0 (neutral).
 */
const factorSujeto = (
  clave: keyof typeof HOMOLOGACION_CONFIG.factores,
  defaultAUno: boolean,
) => {
  const { min, max } = HOMOLOGACION_CONFIG.factores[clave]
  return z
    .union([z.number(), z.string()])
    .nullish()
    .transform((v) => {
      if (v === undefined || v === null || v === '') return null
      const n = typeof v === 'number' ? v : parseFloat(v)
      return Number.isNaN(n) ? null : n
    })
    .refine(
      (n) => n === null || (n >= min && n <= max),
      `El factor debe estar entre ${min} y ${max}`,
    )
    .transform((n) => (n === null ? (defaultAUno ? 1.0 : undefined) : n))
}

const factoresSujetoSchema = (defaultAUno: boolean) =>
  z.object({
    factorUbicacion: factorSujeto('UBICACION', defaultAUno),
    factorVia: factorSujeto('VIA', defaultAUno),
    factorFrente: factorSujeto('FRENTE', defaultAUno),
    factorEsquina: factorSujeto('ESQUINA', defaultAUno),
    factorMorfologico: factorSujeto('MORFOLOGICO', defaultAUno),
    factorServicios: factorSujeto('SERVICIOS', defaultAUno),
  })

export const crearAvaluoValidator = z
  .object({
    // Paso 1 - Categoría
    categoria: z.enum(CATEGORIAS_INMUEBLE),

    // Paso 2 - Operación + tipo
    operacion: z.enum(OPERACIONES),
    tipo: z.enum(TIPOS_AVALUO).optional().default('COMERCIAL'),

    // Paso 3 - Ubicación
    direccion: txtOpt,
    zona: txtOpt,
    lat: latOpt,
    lng: lngOpt,

    // Paso 4 - Terreno
    terreno: z.object({
      superficieM2: numReq,
      superficieUtil: numOpt,
      superficieConstruida: numOpt,
      valorUnitario: numReq,
      frente: numOpt,
      fondo: numOpt,
      formaLote: txtOpt,
      esEsquina: z.boolean().optional().default(false),
      tipoVia: z.enum(TIPOS_VIA).optional().default('CALLE'),
      morfologia: txtOpt,
    }),

    // Paso 5 - Amenities + servicios (informativo, opcional)
    amenities: z
      .object({
        habitaciones: numOptNonNeg,
        banos: numOptNonNeg,
        cocheras: numOptNonNeg,
        ambientes: numOptNonNeg,
      })
      .optional(),

    servicios: z
      .object({
        luz: z.boolean().optional().default(false),
        agua: z.boolean().optional().default(false),
        alcantarillado: z.boolean().optional().default(false),
        gas: z.boolean().optional().default(false),
        otros: txtOpt,
      })
      .optional(),

    // Paso 7 - Construcciones (ahora OPCIONAL: permite avalúos de terreno puro)
    construcciones: z
      .array(
        z.object({
          categoria: z.enum(CATEGORIAS_CONSTR),
          estado: z.enum(ESTADOS_CONSERV),
          anoConstruccion: anoReq,
          superficieM2: numReq,
          valorUnitarioOverride: numOpt,
          tipo: z.string().optional().default('Principal'),
          descripcion: txtOpt,
        }),
      )
      .optional()

      .default([]),

    // Paso 8 - Factores del sujeto (rango por factor; default 1.0 si se omiten)
    factores: factoresSujetoSchema(true).optional(),

    // Paso 9 - Comparables
    comparables: z
      .array(
        z.object({
          direccion: z.string().min(1, 'La dirección del comparable es obligatoria'),
          precioOferta: numReq,
          precioM2: numReq,
          superficie: numReq,
          anoConstruccion: numOpt,
          tipo: z.enum(['VENTA', 'ALQUILER']).optional().default('VENTA'),
          lat: latOpt,
          lng: lngOpt,
          distancia: numOpt,
          factorUbicacion: factorComparable('UBICACION'),
          factorVia: factorComparable('VIA'),
          factorFrente: factorComparable('FRENTE'),
          factorEsquina: factorComparable('ESQUINA'),
          factorMorfologico: factorComparable('MORFOLOGICO'),
          factorServicios: factorComparable('SERVICIOS'),
        }),
      )
      .optional(),

    metodoCalculoTerreno: z.enum(METODOS_CALCULO).optional().default('SIMPLE'),

    /**
     * Justificación escrita de la ausencia de comparables (solo VENTA con 0
     * comparables). El servicio la anexa a las observaciones del avalúo y
     * queda registrada en el PDF.
     */
    justificacionSinComparables: txtOpt,

    // Datos generales
    solicitante: txtOpt,
    propietario: txtOpt,
    observaciones: txtOpt,
  })
  .superRefine((val, ctx) => {
    // Exigencia de comparables para VENTA (ALQUILER/ANTICRÉTICO exentos).
    // Reglas: 0 comparables → exige justificación; 1..MAX → OK; >MAX → rechazo.
    // Solo cuentan los comparables de tipo VENTA (los de ALQUILER no valoran terreno).
    if (val.operacion !== 'VENTA') return

    const compsVenta = (val.comparables ?? []).filter((c) => c.tipo !== 'ALQUILER')
    const justificacion = (val.justificacionSinComparables ?? '').trim()
    const hayJustificacion = justificacion.length >= JUSTIFICACION_MIN_LEN

    if (compsVenta.length === 0) {
      if (!hayJustificacion) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['comparables'],
          message: `Un avalúo de VENTA requiere entre ${MIN_COMPARABLES_VENTA} y ${MAX_COMPARABLES_VENTA} comparables de mercado. Si la zona no tiene, enviá la justificación de su ausencia`,
        })
      }
      return
    }

    if (compsVenta.length > MAX_COMPARABLES_VENTA) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['comparables'],
        message: `Máximo ${MAX_COMPARABLES_VENTA} comparables por avalúo (recibidos: ${compsVenta.length})`,
      })
    }
  })

export const listAvaluosValidator = z.object({
  page: z.number().int().positive().optional().default(1),
  limit: z.number().int().positive().max(100).optional().default(20),
  estado: z.enum(['BORRADOR', 'EN_REVISION', 'APROBADO', 'RECHAZADO']).optional(),
  tipo: z.enum(TIPOS_AVALUO).optional(),
  search: z.string().optional(),
  createdBy: z.string().optional(),
})

export const cambiarEstadoValidator = z.object({
  estado: z.enum(['BORRADOR', 'EN_REVISION', 'APROBADO', 'RECHAZADO']),
  observaciones: z.string().optional(),
})

/** Validator para actualizar un avalúo existente (todos los campos editables opcionales) */
export const actualizarAvaluoValidator = z.object({
  tipo: z.enum(TIPOS_AVALUO).optional(),
  solicitante: txtOpt,
  propietario: txtOpt,
  observaciones: txtOpt,

  /** Permite fijar/cambiar el método del terreno; si se omite se conserva el actual */
  metodoCalculoTerreno: z.enum(METODOS_CALCULO).optional(),

  terreno: z
    .object({
      superficieM2: numReq,
      superficieUtil: numOpt,
      superficieConstruida: numOpt,
      valorUnitario: numReq,
      frente: numOpt,
      fondo: numOpt,
      formaLote: txtOpt,
      esEsquina: z.boolean().optional(),
      tipoVia: z.enum(TIPOS_VIA).optional(),
      morfologia: txtOpt,
    })
    .optional(),

  construcciones: z
    .array(
      z.object({
        categoria: z.enum(CATEGORIAS_CONSTR),
        estado: z.enum(ESTADOS_CONSERV),
        anoConstruccion: anoReq,
        superficieM2: numReq,
        valorUnitarioOverride: numOpt,
        tipo: z.string().optional().default('Principal'),
        descripcion: txtOpt,
      }),
    )
    .optional(),

  factores: factoresSujetoSchema(false).optional(),
})

export type CrearAvaluoInput = z.infer<typeof crearAvaluoValidator>
export type ListAvaluosInput = z.infer<typeof listAvaluosValidator>
export type CambiarEstadoInput = z.infer<typeof cambiarEstadoValidator>
export type ActualizarAvaluoInput = z.infer<typeof actualizarAvaluoValidator>

/**
 * Los validators de comparables (`comparableValidator`, `buscarComparablesValidator`)
 * y sus tipos viven ahora en `@/modules/comparables/validators/comparable-validator`,
 * módulo dueño de la lógica de comparables de mercado.
 */
