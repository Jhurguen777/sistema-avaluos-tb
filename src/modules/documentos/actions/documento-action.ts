/**
 * Documento Actions
 * Server Actions para subir (individual o por tandas), listar y eliminar
 * documentos y fotos de un avalúo.
 *
 * Toda mutación verifica: sesión + permiso (propietario del avalúo o
 * 'avaluos.update') + avalúo no aprobado.
 */

"use server"

import { auth } from '@/shared/auth/nextauth'
import { tienePermisoEfectivo, type UsuarioSesion } from '@/shared/security/permisos-efectivos'
import { auditService, AuditAction } from '@/shared/security/audit-service'
import { documentoService } from '../services/documento-service'
import { prisma } from '@/shared/database/prisma'
import type { TipoDocumento } from '@prisma/client'
import { mensajeError } from '@/shared/utils/errores'

/** Tipos válidos del enum TipoDocumento (validación server-side del FormData) */
const TIPOS_VALIDOS: TipoDocumento[] = [
  'FOLIO_REAL',
  'CATASTRO',
  'IMPUESTOS',
  'PLANO',
  'FOTOGRAFIA',
  'OTRO',
]

/**
 * Permite modificar archivos de un avalúo: dueño del avalúo, el toggle
 * granular de documentos correspondiente ('documentos.create' para subir /
 * 'documentos.delete' para eliminar), o una AUTORIDAD del módulo
 * ('avaluos.approve' = ADMIN en la matriz). Antes el último fallback era
 * 'avaluos.update' (todos los roles): cualquiera subía/eliminaba archivos de
 * avalúos ajenos.
 */
function puedeModificarArchivos(
  user: UsuarioSesion | null | undefined,
  createdBy: string | null | undefined,
  userId: string | undefined,
  accion: 'create' | 'delete',
): boolean {
  if (createdBy && userId && createdBy === userId) return true
  if (tienePermisoEfectivo(user, `documentos.${accion}`)) return true
  return tienePermisoEfectivo(user, 'avaluos.approve')
}

/**
 * Subir documentos/fotos a un avalúo (FormData).
 * Campos: avaluoId + por cada archivo: file, tipo y descripcion (índices alineados
 * via getAll, permite subir un lote completo con tipos distintos en una llamada).
 */
export async function subirDocumentoAction(formData: FormData) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    const avaluoId = String(formData.get('avaluoId') || '')
    const archivosRaw = formData.getAll('file')
    const tipos = formData.getAll('tipo').map((t) => String(t))
    const descripciones = formData.getAll('descripcion').map((d) => String(d || ''))

    if (!avaluoId) return { success: false as const, error: 'Falta el ID del avalúo' }

    // Alineación por ÍNDICE: cada archivo conserva el tipo/descripción de su
    // misma posición. Un archivo vacío/corrupto se SALTA sin desalinear a los
    // siguientes (antes el filtro desplazaba los tipos y un PDF podía quedar
    // guardado como FOTOGRAFÍA).
    const pares: { file: File; tipo: TipoDocumento; descripcion?: string }[] = []
    archivosRaw.forEach((f, i) => {
      if (!(f instanceof File) || f.size === 0) return
      pares.push({
        file: f,
        tipo: (tipos[i] || 'OTRO') as TipoDocumento,
        descripcion: descripciones[i] || undefined,
      })
    })

    if (pares.length === 0) {
      return { success: false as const, error: 'Debe seleccionar al menos un archivo' }
    }

    // Guard: el avalúo existe, el usuario puede modificarlo y no está aprobado
    const avaluo = await prisma.avaluo.findUnique({
      where: { id: avaluoId },
      select: { estado: true, createdBy: true },
    })
    if (!avaluo) return { success: false as const, error: 'Avalúo no encontrado' }
    if (!puedeModificarArchivos(session.user, avaluo.createdBy, session.user.id, 'create')) {
      return {
        success: false as const,
        error: 'No autorizado para modificar los archivos de este avalúo',
      }
    }
    if (avaluo.estado === 'APROBADO') {
      return {
        success: false as const,
        error: 'No se puede modificar un avalúo aprobado',
      }
    }

    // Subida por tandas: cada archivo con su tipo; un fallo no aborta los demás
    const subidos: unknown[] = []
    const fallidos: { nombre: string; error: string }[] = []

    for (const { file, tipo, descripcion } of pares) {
      try {
        if (!TIPOS_VALIDOS.includes(tipo)) {
          throw new Error('Tipo de documento inválido')
        }
        const doc = await documentoService.subirArchivo(
          avaluoId,
          tipo,
          file,
          descripcion,
        )
        subidos.push(doc)
        await auditService.log({
          userId: session.user.id!,
          action: AuditAction.DOCUMENTO_UPLOADED,
          tableName: doc.esFoto ? 'ProductImage' : 'Documento',
          recordId: doc.id,
          newValue: { avaluoId, tipo, nombre: file.name, size: file.size },
        })
      } catch (err) {
        const mensaje = (err as Error)?.message || 'Error al subir el archivo'
        console.error(`Error subiendo archivo "${file.name}":`, err)
        fallidos.push({ nombre: file.name, error: mensaje })
      }
    }

    return { success: true as const, data: { subidos, fallidos } }
  } catch (error) {
    console.error('Error subiendo documento:', error)
    return { success: false as const, error: mensajeError(error, 'Error al subir el documento') }
  }
}

/** Listar documentos + fotos de un avalúo (lista combinada) */
export async function listarDocumentosAction(avaluoId: string) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }
    // Guard de propiedad: sin esto, cualquier usuario autenticado podía listar
    // los metadatos (tipo, nombre original, tamaño) de avalúos ajenos
    const avaluo = await prisma.avaluo.findUnique({
      where: { id: avaluoId },
      select: { createdBy: true },
    })
    if (!avaluo) return { success: false as const, error: 'Avalúo no encontrado' }
    // Listar usa el permiso de lectura (documentos o avalúos) o ser el dueño
    const puedeVer =
      tienePermisoEfectivo(session.user, 'documentos.read') ||
      tienePermisoEfectivo(session.user, 'avaluos.read') ||
      (avaluo.createdBy != null && avaluo.createdBy === session.user.id)
    if (!puedeVer) {
      return { success: false as const, error: 'No autorizado para ver los archivos de este avalúo' }
    }
    const docs = await documentoService.listarPorAvaluo(avaluoId)
    return { success: true as const, data: docs }
  } catch (error) {
    console.error('Error listando documentos:', error)
    return { success: false as const, error: mensajeError(error, 'Error al listar los documentos') }
  }
}

/**
 * Eliminar un documento o foto (registro + bytes en BD, sin archivos físicos).
 * Verifica permiso sobre el avalúo dueño y que no esté aprobado.
 */
export async function eliminarDocumentoAction(id: string) {
  try {
    const session = await auth()
    if (!session?.user) {
      return { success: false as const, error: 'No autenticado' }
    }

    // Localizar el archivo y su avalúo dueño (documento directo; foto vía producto)
    let estado: string | null = null
    let esPropietario = false
    let tablaOrigen: 'Documento' | 'ProductImage' | null = null

    const doc = await prisma.documento.findUnique({
      where: { id },
      select: { avaluo: { select: { estado: true, createdBy: true } } },
    })
    if (doc) {
      estado = doc.avaluo.estado
      esPropietario = puedeModificarArchivos(session.user, doc.avaluo.createdBy, session.user.id, 'delete')
      tablaOrigen = 'Documento'
    } else {
      const img = await prisma.productImage.findUnique({
        where: { id },
        select: {
          product: {
            select: { avaluos: { select: { estado: true, createdBy: true } } },
          },
        },
      })
      if (img) {
        // Foto: propietario si posee algún avalúo del inmueble; bloqueada si
        // algún avalúo del inmueble está aprobado (protege PDFs ya emitidos)
        esPropietario = img.product.avaluos.some((a) =>
          puedeModificarArchivos(session.user, a.createdBy, session.user.id, 'delete'),
        )
        estado = img.product.avaluos.some((a) => a.estado === 'APROBADO')
          ? 'APROBADO'
          : img.product.avaluos[0]?.estado ?? null
        tablaOrigen = 'ProductImage'
      }
    }

    if (estado === null) {
      return { success: false as const, error: 'Archivo no encontrado' }
    }
    if (!esPropietario) {
      return {
        success: false as const,
        error: 'No autorizado para eliminar archivos de este avalúo',
      }
    }
    if (estado === 'APROBADO') {
      return { success: false as const, error: 'No se puede modificar un avalúo aprobado' }
    }

    await documentoService.eliminar(id)
    await auditService.log({
      userId: session.user.id!,
      action: AuditAction.DOCUMENTO_DELETED,
      tableName: tablaOrigen ?? 'Documento',
      recordId: id,
    })
    return { success: true as const, data: { id } }
  } catch (error) {
    console.error('Error eliminando documento:', error)
    return { success: false as const, error: mensajeError(error, 'Error al eliminar el documento') }
  }
}
