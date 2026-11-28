/**
 * Radar Validators
 * Schemas Zod para las acciones del radar de equipamientos.
 */

import { z } from 'zod'

/** Radio de búsqueda de equipamientos en metros (protege a Overpass de abusos) */
export const RADIO_MIN = 100
export const RADIO_MAX = 5000

export const generarRadarValidator = z.object({
  avaluoId: z.string().min(1, 'Falta el identificador del avalúo'),
  radio: z
    .number()
    .int('El radio debe ser un entero')
    .min(RADIO_MIN, `El radio mínimo es ${RADIO_MIN} metros`)
    .max(RADIO_MAX, `El radio máximo es ${RADIO_MAX} metros`)
    .optional()
    .default(500),
})

export const eliminarEquipamientoValidator = z.object({
  equipamientoId: z.string().min(1, 'Falta el identificador del equipamiento'),
})

export type GenerarRadarInput = z.infer<typeof generarRadarValidator>
export type EliminarEquipamientoInput = z.infer<typeof eliminarEquipamientoValidator>
