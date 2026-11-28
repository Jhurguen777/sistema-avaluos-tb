/**
 * Comparable Service
 * CRUD de comparables de mercado (venta/alquiler) + búsqueda de comparables cercanos.
 *
 * Reglas de negocio:
 *  - Un avalúo APROBADO es inmutable (el PDF aprobado debe corresponder a la BD).
 *  - Toda mutación recalcula el terreno (dual) + resultado del avalúo dentro de
 *    la misma transacción, delegando en `recalcularAvaluo` del módulo avaluos.
 *  - Un comparable puede migrar de tabla cuando cambia su tipo (VENTA ↔ ALQUILER).
 */

import { prisma } from '@/shared/database/prisma'
import type { ProductCategoryEnum, OperationType, Prisma } from '@prisma/client'
import { haversineDistance } from '@/shared/database/postgis'
import { loadConfigAvaluo } from '@/shared/config/config-loader'
import { recalcularAvaluo } from '@/modules/avaluos/services/avaluo-service'
import { comparableRepository, mapComparableData } from '../repositories/comparable-repository'
import type { ComparableCercanoDTO, ComparableInput, TipoComparable } from '../types/comparable.types'

export const comparableService = {
  /** Agregar un comparable de mercado y recalcular el avalúo */
  async agregar(avaluoId: string, input: ComparableInput) {
    const config = await loadConfigAvaluo()
    return comparableRepository.transaction(async (tx) => {
      // Un avalúo aprobado es inmutable (el PDF aprobado debe corresponder a la BD)
      const avaluo = await comparableRepository.getEstadoAvaluo(tx, avaluoId)
      if (!avaluo) throw new Error('Avalúo no encontrado')
      if (avaluo.estado === 'APROBADO') {
        throw new Error('No se puede modificar un avalúo aprobado')
      }

      // ¿Había comparables ANTES de esta mutación? El MANUAL por falta de
      // comparables es fallback del servidor, no elección del valuador
      const previosVenta = await tx.comparableVenta.count({ where: { avaluoId } })
      const previosAlquiler = await tx.comparableAlquiler.count({ where: { avaluoId } })
      const huboComparablesPrevios = previosVenta + previosAlquiler > 0

      await comparableRepository.crear(
        tx,
        input.tipo === 'ALQUILER' ? 'ALQUILER' : 'VENTA',
        mapComparableData(input, avaluoId),
      )
      // Conserva el método SOLO si era MANUAL con comparables previos (elección
      // del valuador). Al añadir el primero, el terreno se recalcula y auto-
      // promueve SIMPLE/HOMOLOGEO según los factores
      const previo = await tx.resultadoAvaluo.findUnique({
        where: { avaluoId },
        select: { metodoCalculoTerreno: true },
      })
      const override =
        previo?.metodoCalculoTerreno === 'MANUAL' && huboComparablesPrevios
          ? 'MANUAL'
          : undefined
      await recalcularAvaluo(tx, avaluoId, config, undefined, override)
    })
  },

  /** Actualizar un comparable existente y recalcular el avalúo */
  async actualizar(avaluoId: string, comparableId: string, input: ComparableInput) {
    const config = await loadConfigAvaluo()
    return comparableRepository.transaction(async (tx) => {
      const data = mapComparableData(input)

      // Verificar en qué tabla existe actualmente el comparable,
      // EXIGIENDO que pertenezca a este avalúo (evita IDOR cross-avalúo)
      const { enVenta, enAlquiler } = await comparableRepository.localizar(tx, comparableId, avaluoId)

      const tipoActual: TipoComparable | null = enVenta ? 'VENTA' : enAlquiler ? 'ALQUILER' : null
      if (!tipoActual) throw new Error('Comparable no encontrado en este avalúo')

      // Un avalúo aprobado es inmutable
      const avaluo = await comparableRepository.getEstadoAvaluo(tx, avaluoId)
      if (avaluo?.estado === 'APROBADO') {
        throw new Error('No se puede modificar un avalúo aprobado')
      }

      const huboComparablesPrevios =
        (await tx.comparableVenta.count({ where: { avaluoId } })) +
          (await tx.comparableAlquiler.count({ where: { avaluoId } })) >
        0

      // Si el tipo cambia, borrar de la tabla vieja y crear en la nueva
      if (input.tipo !== tipoActual) {
        await comparableRepository.eliminar(tx, tipoActual, comparableId)
        await comparableRepository.crear(tx, input.tipo === 'ALQUILER' ? 'ALQUILER' : 'VENTA', {
          ...data,
          avaluoId,
        })
      } else {
        // Mismo tipo: actualizar in-place
        await comparableRepository.actualizar(tx, input.tipo === 'ALQUILER' ? 'ALQUILER' : 'VENTA', comparableId, data)
      }

      // Conserva el método SOLO si era MANUAL con comparables previos (misma
      // regla que avaluo-service.actualizar)
      const previo = await tx.resultadoAvaluo.findUnique({
        where: { avaluoId },
        select: { metodoCalculoTerreno: true },
      })
      const override =
        previo?.metodoCalculoTerreno === 'MANUAL' && huboComparablesPrevios
          ? 'MANUAL'
          : undefined
      await recalcularAvaluo(tx, avaluoId, config, undefined, override)
    })
  },

  /** Eliminar un comparable y recalcular el avalúo */
  async eliminar(avaluoId: string, comparableId: string, tipo: TipoComparable) {
    const config = await loadConfigAvaluo()
    return comparableRepository.transaction(async (tx) => {
      // Un avalúo aprobado es inmutable
      const avaluo = await comparableRepository.getEstadoAvaluo(tx, avaluoId)
      if (!avaluo) throw new Error('Avalúo no encontrado')
      if (avaluo.estado === 'APROBADO') {
        throw new Error('No se puede modificar un avalúo aprobado')
      }

      // Verificar pertenencia del comparable a ESTE avalúo antes de borrar
      const existe = await comparableRepository.existe(tx, comparableId, avaluoId, tipo)
      if (!existe) throw new Error('Comparable no encontrado en este avalúo')

      const huboComparablesPrevios =
        (await tx.comparableVenta.count({ where: { avaluoId } })) +
          (await tx.comparableAlquiler.count({ where: { avaluoId } })) >
        0

      await comparableRepository.eliminar(tx, tipo, comparableId)
      // Conserva el método SOLO si era MANUAL con comparables previos (quitar
      // uno no borra la elección del valuador)
      const previo = await tx.resultadoAvaluo.findUnique({
        where: { avaluoId },
        select: { metodoCalculoTerreno: true },
      })
      const override =
        previo?.metodoCalculoTerreno === 'MANUAL' && huboComparablesPrevios
          ? 'MANUAL'
          : undefined
      await recalcularAvaluo(tx, avaluoId, config, undefined, override)
    })
  },

  /**
   * Buscar comparables cercanos: consulta la tabla `products` (poblada por el
   * scraper externo) y devuelve los inmuebles dentro del radio, ordenados por
   * distancia. Filtra por Haversine en memoria (para datasets grandes se puede
   * migrar a consulta PostGIS).
   *
   * `categoria` y `operacion` permiten comparar solo inmuebles del mismo tipo
   * y operación que el sujeto (paso 8 del wizard): una casa en venta no se
   * compara con terrenos ni alquileres.
   */
  async buscarCercanos(
    lat: number,
    lng: number,
    radioMetros: number,
    filtros?: { categoria?: ProductCategoryEnum | null; operacion?: OperationType | null },
  ): Promise<ComparableCercanoDTO[]> {
    // Pre-filtro SQL por bounding-box alrededor del punto: evita cargar toda la
    // tabla `products` en memoria (la fila a fila por Haversine solo se hace
    // sobre el subconjunto dentro del rectángulo que contiene al radio).
    // 1 grado de latitud ≈ 111.32 km
    const margenLat = radioMetros / 111_320 + 0.001
    const cosLat = Math.max(Math.abs(Math.cos((lat * Math.PI) / 180)), 0.01)
    const margenLng = radioMetros / (111_320 * cosLat) + 0.001

    const where: Prisma.ProductWhereInput = {
      lat: { not: null, gte: lat - margenLat, lte: lat + margenLat },
      lng: { not: null, gte: lng - margenLng, lte: lng + margenLng },
      precioUsd: { not: null },
    }
    if (filtros?.categoria) where.category = { name: filtros.categoria }
    if (filtros?.operacion) where.operacion = filtros.operacion

    const candidatos = await prisma.product.findMany({
      where,
      // Sin orderBy el recorte take:5000 era ARBITRARIO (podía descartar
      // comparables cercanos en zonas densas). Con createdAt desc, si algún
      // día se recorta, quedan los anuncios MÁS RECIENTES (precios más
      // relevantes para el valor de mercado) y el corte es determinista.
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        codigoInmueble: true,
        nombre: true,
        direccion: true,
        precioUsd: true,
        superficieUtil: true,
        superficieConstruida: true,
        lat: true,
        lng: true,
        operacion: true,
        category: { select: { name: true } },
      },
      take: 5000,
    })

    return candidatos
      .map((p) => {
        const distancia = haversineDistance(lat, lng, p.lat as number, p.lng as number)
        const superficie = (p.superficieUtil ?? p.superficieConstruida) ?? 0
        const precio = Number(p.precioUsd ?? 0)
        const precioM2 = superficie > 0 ? precio / superficie : null
        return {
          id: p.id,
          codigoInmueble: p.codigoInmueble,
          nombre: p.nombre,
          direccion: p.direccion,
          precioUsd: precio,
          superficieUtil: p.superficieUtil,
          superficieConstruida: p.superficieConstruida,
          lat: p.lat as number,
          lng: p.lng as number,
          distanciaMetros: Math.round(distancia),
          precioM2,
          categoria: p.category?.name ?? null,
          operacion: p.operacion,
        }
      })
      // Solo comparables con precio/m² calculable y positivo: un comparable sin
      // superficie (precioM2 null) o con precio 0 contamina el promedio que
      // determina el valor unitario del terreno
      .filter((r) => r.precioM2 != null && r.precioM2 > 0 && r.distanciaMetros <= radioMetros)
      .sort((a, b) => a.distanciaMetros - b.distanciaMetros)
  },
}
