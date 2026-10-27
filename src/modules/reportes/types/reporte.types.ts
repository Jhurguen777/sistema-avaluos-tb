/**
 * Reporte Types
 * Tipos del módulo reportes: filas de detalle y resumen agregado
 */

type AvaluoEstado = 'BORRADOR' | 'EN_REVISION' | 'APROBADO' | 'RECHAZADO'
type AvaluoTipo = 'COMERCIAL' | 'ALQUILER' | 'VENTA_RAPIDA' | 'CAPITAL_COMERCIAL'

/** Fila de detalle para la tabla y el export CSV */
export interface ReporteAvaluoRow {
  id: string
  codigo: string
  tipo: AvaluoTipo
  estado: AvaluoEstado
  /** Fecha de elaboración (ISO string) */
  fechaElaboracion: string
  propiedadNombre: string
  valorTerreno?: number
  valorConstruccion?: number
  valorTotal?: number
}

/** Resumen agregado en servidor (exacto, sin límite de filas) */
export interface ReportesResumen {
  /** Total de avalúos (todos los estados) */
  total: number
  /** Cantidad de avalúos por estado */
  porEstado: Record<AvaluoEstado, number>
  /** Suma del valor comercial de los avalúos APROBADOS con valor calculado */
  valorTotalAprobados: number
  /** Promedios redondeados (0 si no hay datos) */
  promedios: {
    terreno: number
    construccion: number
    total: number
  }
}
