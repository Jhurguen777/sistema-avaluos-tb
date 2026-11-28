/**
 * Inmueble Service
 * Lógica de negocio para CRUD de inmuebles
 */

import { inmuebleRepository } from '../repositories/inmueble-repository'
import { prisma } from '@/shared/database/prisma'
import { unlink } from 'fs/promises'
import path from 'path'
import type { CreateInmuebleInput, UpdateInmuebleInput } from '../validators/inmueble-validator'
import type { ProductCategoryEnum } from '@prisma/client'

/** Traduce la colisión de unicidad (carrera check-then-create) a mensaje en español */
function esCodigoDuplicado(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'P2002'
  )
}

export const inmuebleService = {
  /** Crear inmueble */
  async create(data: CreateInmuebleInput, _createdBy: string) {
    // Verificar código único
    const existente = await inmuebleRepository.findByCodigo(data.codigoInmueble)
    if (existente) {
      throw new Error('Ya existe un inmueble con ese código')
    }

    // Resolver categoría a categoryId
    const categoryId = await inmuebleRepository.resolveCategoryId(
      data.categoria as ProductCategoryEnum,
    )

    const { categoria, ...resto } = data
    try {
      return await inmuebleRepository.create({ ...resto, categoryId })
    } catch (error) {
      if (esCodigoDuplicado(error)) {
        throw new Error('Ya existe un inmueble con ese código')
      }
      throw error
    }
  },

  /** Actualizar inmueble */
  async update(id: string, data: UpdateInmuebleInput, _updatedBy: string) {
    // Si cambia el código, verificar unicidad
    if (data.codigoInmueble) {
      const existente = await inmuebleRepository.findByCodigo(data.codigoInmueble)
      if (existente && existente.id !== id) {
        throw new Error('Ya existe un inmueble con ese código')
      }
    }

    // Resolver categoría si viene
    const { categoria, ...resto } = data
    const payload: any = { ...resto }
    if (categoria) {
      payload.categoryId = await inmuebleRepository.resolveCategoryId(
        categoria as ProductCategoryEnum,
      )
    }

    try {
      return await inmuebleRepository.update(id, payload)
    } catch (error) {
      if (esCodigoDuplicado(error)) {
        throw new Error('Ya existe un inmueble con ese código')
      }
      throw error
    }
  },

  /** Eliminar inmueble (no se permite si tiene avalúos asociados) */
  async delete(id: string) {
    const nAvaluos = await prisma.avaluo.count({ where: { productId: id } })
    if (nAvaluos > 0) {
      throw new Error(
        `No se puede eliminar el inmueble porque tiene ${nAvaluos} avalúo(s) asociado(s). Elimine o reasigne los avalúos primero.`,
      )
    }

    // Recopilar URLs de imágenes antes del borrado (cascade elimina los registros)
    const imagenes = await prisma.productImage.findMany({
      where: { productId: id },
      select: { url: true },
    })

    await inmuebleRepository.delete(id)

    // Borrar archivos físicos de public/uploads; se ignora el error si no existen.
    // Solo URLs internas de uploads Y sin path traversal (normalize + prefijo):
    // una URL '/uploads/../../.env' en BD NO debe resolver fuera de public/uploads
    const baseUploads = path.join(process.cwd(), 'public', 'uploads')
    for (const img of imagenes) {
      if (!img.url || !img.url.startsWith('/uploads/')) continue
      const ruta = path.normalize(path.join(process.cwd(), 'public', img.url))
      // Con separador final: sin él, un directorio hermano 'uploads-evil'
      // pasaría el check ('/uploads/../uploads-evil/x' normaliza dentro)
      if (!ruta.startsWith(baseUploads + path.sep)) {
        console.error('URL de imagen fuera de uploads, se omite el borrado:', img.url)
        continue
      }
      try {
        await unlink(ruta)
      } catch (e) {
        console.error('Archivo físico de imagen no encontrado al eliminar inmueble:', e)
      }
    }
  },

  /** Obtener por ID */
  async getById(id: string) {
    const inmueble = await inmuebleRepository.findById(id)
    if (!inmueble) {
      throw new Error('Inmueble no encontrado')
    }
    return inmueble
  },

  /** Listar inmuebles con filtros */
  async list(params: {
    page?: number
    limit?: number
    categoria?: string
    operacion?: string
    search?: string
    geolocalizado?: boolean
  }) {
    const { page = 1, limit = 20, categoria, operacion, search, geolocalizado } = params
    const skip = (page - 1) * limit

    const where: any = {}

    if (geolocalizado) {
      where.AND = [{ lat: { not: null } }, { lng: { not: null } }]
    }

    if (categoria) {
      where.category = { name: categoria }
    }
    if (operacion) {
      where.operacion = operacion
    }
    if (search) {
      where.OR = [
        { nombre: { contains: search, mode: 'insensitive' } },
        { codigoInmueble: { contains: search, mode: 'insensitive' } },
        { direccion: { contains: search, mode: 'insensitive' } },
      ]
    }

    const { inmuebles, total } = await inmuebleRepository.list({ skip, take: limit, where })

    return {
      inmuebles,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    }
  },
}
