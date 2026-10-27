/**
 * Reporte Validators
 * Schema Zod para el listado paginado de detalle de reportes
 */

import { z } from 'zod'

export const listarReporteValidator = z.object({
  page: z.number().int().positive().optional().default(1),
  limit: z.number().int().positive().max(1000).optional().default(500),
})

export type ListarReporteInput = z.infer<typeof listarReporteValidator>
