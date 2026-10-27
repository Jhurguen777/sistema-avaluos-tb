/**
 * Comparable Repository
 * Acceso a datos para comparables de mercado (tablas comparables_venta y comparables_alquiler)
 */

import { prisma } from '@/shared/database/prisma'
import type { Prisma } from '@prisma/client'
import type { ComparableInput, TipoComparable } from '../types/comparable.types'

/**
 * Mapea el input validado a los campos comunes de ambas tablas de comparables.
 * Si se pasa avaluoId, lo incluye (creación); si no, solo campos editables.
 */
export function mapComparableData(input: ComparableInput, avaluoId?: string) {
  const data = {
    direccion: input.direccion,
    precioOferta: input.precioOferta,
    precioM2: input.precioM2,
    superficie: input.superficie,
    anoConstruccion: input.anoConstruccion ?? null,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    distancia: input.distancia ?? null,
    factorUbicacion: input.factorUbicacion ?? null,
    factorVia: input.factorVia ?? null,
    factorFrente: input.factorFrente ?? null,
    factorEsquina: input.factorEsquina ?? null,
    factorMorfologico: input.factorMorfologico ?? null,
    factorServicios: input.factorServicios ?? null,
  }
  return avaluoId !== undefined ? { ...data, avaluoId } : data
}

export const comparableRepository = {
  /** Ejecuta una función dentro de una transacción Prisma */
  async transaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    return prisma.$transaction(fn)
  },

  /** Estado del avalúo (para la regla de inmutabilidad de avalúos APROBADOS) */
  async getEstadoAvaluo(tx: Prisma.TransactionClient, avaluoId: string) {
    return tx.avaluo.findUnique({
      where: { id: avaluoId },
      select: { estado: true },
    })
  },

  /**
   * Localiza un comparable en ambas tablas, EXIGIENDO que pertenezca a este
   * avalúo (evita IDOR cross-avalúo).
   */
  async localizar(
    tx: Prisma.TransactionClient,
    comparableId: string,
    avaluoId: string,
  ): Promise<{ enVenta: any | null; enAlquiler: any | null }> {
    const enVenta = await tx.comparableVenta
      .findFirst({ where: { id: comparableId, avaluoId } })
      .catch(() => null)
    const enAlquiler = await tx.comparableAlquiler
      .findFirst({ where: { id: comparableId, avaluoId } })
      .catch(() => null)
    return { enVenta, enAlquiler }
  },

  /** ¿Existe el comparable en la tabla del tipo indicado, perteneciendo a este avalúo? */
  async existe(
    tx: Prisma.TransactionClient,
    comparableId: string,
    avaluoId: string,
    tipo: TipoComparable,
  ) {
    return tipo === 'ALQUILER'
      ? tx.comparableAlquiler.findFirst({
          where: { id: comparableId, avaluoId },
          select: { id: true },
        })
      : tx.comparableVenta.findFirst({
          where: { id: comparableId, avaluoId },
          select: { id: true },
        })
  },

  /** Crear comparable en la tabla según su tipo */
  async crear(tx: Prisma.TransactionClient, tipo: TipoComparable, data: any) {
    if (tipo === 'ALQUILER') {
      return tx.comparableAlquiler.create({ data })
    }
    return tx.comparableVenta.create({ data })
  },

  /** Actualizar comparable in-place en la tabla según su tipo */
  async actualizar(tx: Prisma.TransactionClient, tipo: TipoComparable, comparableId: string, data: any) {
    if (tipo === 'ALQUILER') {
      return tx.comparableAlquiler.update({ where: { id: comparableId }, data })
    }
    return tx.comparableVenta.update({ where: { id: comparableId }, data })
  },

  /** Eliminar comparable de la tabla según su tipo */
  async eliminar(tx: Prisma.TransactionClient, tipo: TipoComparable, comparableId: string) {
    if (tipo === 'ALQUILER') {
      return tx.comparableAlquiler.delete({ where: { id: comparableId } })
    }
    return tx.comparableVenta.delete({ where: { id: comparableId } })
  },
}
