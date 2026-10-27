/**
 * Reporte Service
 * Orquesta las consultas agregadas del panel de reportes
 */

import { reporteRepository } from '../repositories/reporte-repository'
import type { ListarReporteInput } from '../validators/reporte-validator'
import type { ReportesResumen, ReporteAvaluoRow } from '../types/reporte.types'

export const reporteService = {
  /** Resumen agregado (totales por estado, valor de aprobados, promedios) */
  async obtenerResumen(): Promise<ReportesResumen> {
    return reporteRepository.obtenerResumen()
  },

  /** Listado paginado de avalúos con valores (para tabla y export CSV) */
  async listarDetalle(params: ListarReporteInput): Promise<{
    reportes: ReporteAvaluoRow[]
    pagination: { page: number; limit: number; total: number; totalPages: number }
  }> {
    const { page = 1, limit = 500 } = params
    const { reportes, total } = await reporteRepository.listarDetalle({
      skip: (page - 1) * limit,
      take: limit,
    })
    return {
      reportes,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    }
  },
}
