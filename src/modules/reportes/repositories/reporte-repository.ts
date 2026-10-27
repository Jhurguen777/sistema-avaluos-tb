/**
 * Reporte Repository
 * Agregaciones SQL y listado de avalúos para el panel de reportes.
 * Las métricas se calculan en la BD (exactas, sin límite de filas).
 */

import { prisma } from '@/shared/database/prisma'
import { toNum } from '@/shared/database/decimal'
import type { Prisma } from '@prisma/client'
import type { ReportesResumen } from '../types/reporte.types'

const ESTADOS = ['BORRADOR', 'EN_REVISION', 'APROBADO', 'RECHAZADO'] as const

export const reporteRepository = {
  /**
   * Resumen agregado: totales por estado, suma de valores de aprobados y
   * promedios generales (Prisma ignora los null en _avg, como el cálculo
   * client-side anterior que filtraba valores no nulos).
   */
  async obtenerResumen(): Promise<ReportesResumen> {
    const [porEstadoRows, sumaAprobados, promedios] = await Promise.all([
      prisma.avaluo.groupBy({
        by: ['estado'],
        _count: { _all: true },
      }),
      prisma.resultadoAvaluo.aggregate({
        // SUM en SQL ignora los NULL: solo suman los aprobados con valor calculado
        where: { avaluo: { estado: 'APROBADO' } },
        _sum: { valorComercial: true },
      }),
      prisma.resultadoAvaluo.aggregate({
        _avg: {
          valorTerreno: true,
          valorConstruccion: true,
          valorComercial: true,
        },
      }),
    ])

    const porEstado = Object.fromEntries(
      ESTADOS.map((estado) => [
        estado,
        porEstadoRows.find((r) => r.estado === estado)?._count._all ?? 0,
      ]),
    ) as ReportesResumen['porEstado']

    return {
      total: porEstadoRows.reduce((sum, r) => sum + r._count._all, 0),
      porEstado,
      valorTotalAprobados: toNum(sumaAprobados._sum?.valorComercial) ?? 0,
      promedios: {
        terreno: Math.round(toNum(promedios._avg.valorTerreno) ?? 0),
        construccion: Math.round(toNum(promedios._avg.valorConstruccion) ?? 0),
        total: Math.round(toNum(promedios._avg.valorComercial) ?? 0),
      },
    }
  },

  /** Listado paginado de avalúos con sus valores (para tabla y CSV) */
  async listarDetalle(params: { skip: number; take: number }) {
    const where: Prisma.AvaluoWhereInput = {}
    const [avaluos, total] = await Promise.all([
      prisma.avaluo.findMany({
        where,
        skip: params.skip,
        take: params.take,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          codigo: true,
          tipo: true,
          estado: true,
          fechaElaboracion: true,
          createdAt: true,
          product: { select: { nombre: true, codigoInmueble: true } },
          resultados: { select: { valorTerreno: true, valorConstruccion: true, valorComercial: true } },
        },
      }),
      prisma.avaluo.count({ where }),
    ])

    return {
      reportes: avaluos.map((a) => ({
        id: a.id,
        codigo: a.codigo,
        tipo: a.tipo,
        estado: a.estado,
        fechaElaboracion: (a.fechaElaboracion ?? a.createdAt).toISOString(),
        propiedadNombre: a.product?.nombre || a.product?.codigoInmueble || '',
        valorTerreno: toNum(a.resultados?.valorTerreno) ?? undefined,
        valorConstruccion: toNum(a.resultados?.valorConstruccion) ?? undefined,
        valorTotal: toNum(a.resultados?.valorComercial) ?? undefined,
      })),
      total,
    }
  },
}
