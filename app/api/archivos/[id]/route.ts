/**
 * Ventanilla privada de descarga de archivos
 *
 * Sirve los bytes almacenados en la BD (documentos del expediente y fotos del
 * inmueble) con verificación de sesión Y autorización:
 *  - Documentos del expediente (Folio Real, Catastro, Impuestos): solo su
 *    creador (dueño del avalúo) o un rol/usuario con 'avaluos.update'
 *    efectivo — MISMA regla que listarDocumentosAction, para que revisores
 *    estándar puedan descargar lo que pueden listar. Antes 'avaluos.update'
 *    era vacuo (todos los roles lo tenían); con los permisos granulares
 *    nuevos, revocarlo al usuario SÍ cierra el acceso.
 *  - Fotos del inmueble: requieren permiso efectivo 'inmuebles.read'.
 * Los archivos legacy sin bytes en BD se sirven desde el disco AQUÍ (con
 * sesión), nunca redirigidos al directorio estático público /uploads.
 */

import { NextRequest, NextResponse } from 'next/server'
import { promises as fs } from 'fs'
import path from 'path'
import { auth } from '@/shared/auth/nextauth'
import { prisma } from '@/shared/database/prisma'
import { tienePermisoEfectivo } from '@/shared/security/permisos-efectivos'

interface RegistroArchivo {
  data: Uint8Array | null
  fileName: string
  mimeType: string
  url: string
}

/** Respuesta de descarga forzada (el navegador nunca interpreta el contenido) */
function responderArchivo(registro: RegistroArchivo, bytes: Uint8Array<ArrayBuffer>): NextResponse {
  const ext = registro.fileName.includes('.')
    ? registro.fileName.slice(registro.fileName.lastIndexOf('.'))
    : ''
  const nombreCodificado = encodeURIComponent(registro.fileName)
  return new NextResponse(bytes, {
    headers: {
      'Content-Type': registro.mimeType || 'application/octet-stream',
      'Content-Length': String(bytes.length),
      'Content-Disposition': `attachment; filename="archivo${ext}"; filename*=UTF-8''${nombreCodificado}`,
      'Cache-Control': 'private, no-store',
    },
  })
}

/** Sirve un archivo legacy desde public/uploads, sin permitir path traversal */
async function servirLegacy(registro: RegistroArchivo): Promise<NextResponse> {
  const base = path.join(process.cwd(), 'public', 'uploads')
  const ruta = path.normalize(path.join(base, registro.url.replace('/uploads/', '')))
  if (!ruta.startsWith(base + path.sep) && ruta !== base) {
    return NextResponse.json({ error: 'Archivo sin contenido' }, { status: 404 })
  }
  try {
    const bytes = await fs.readFile(ruta)
    return responderArchivo(registro, new Uint8Array(bytes))
  } catch {
    return NextResponse.json({ error: 'Archivo sin contenido' }, { status: 404 })
  }}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth()
  if (!session?.user) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 })
  }

  const { id } = await params

  // Buscar en documentos; si no está, en fotos del inmueble
  let registro: RegistroArchivo | null = null

  const doc = await prisma.documento.findUnique({ where: { id } }).catch(() => null)
  if (doc) {
    // Autorización ALINEADA con listarDocumentosAction (dueño o 'avaluos.update'
    // efectivo): con el sistema granular nuevo, revocar 'avaluos.update' a un
    // usuario SÍ le quita el acceso (antes ese check era vacuo para todos).
    // Si fuera más estricto (solo dueño/ADMIN), los revisores estándar verían
    // la lista de documentos pero su descarga daría 403 y el PDF perdería anexos.
    const avaluo = await prisma.avaluo.findUnique({
      where: { id: doc.avaluoId },
      select: { createdBy: true },
    }).catch(() => null)
    const esDueño = avaluo?.createdBy === session.user.id
    const puedeVer = esDueño || tienePermisoEfectivo(session.user, 'avaluos.update')
    if (!puedeVer) {
      return NextResponse.json({ error: 'No autorizado para descargar este documento' }, { status: 403 })
    }
    registro = {
      data: doc.data,
      fileName: doc.originalName,
      mimeType: doc.mimeType,
      url: doc.url,
    }
  } else {
    const img = await prisma.productImage.findUnique({ where: { id } }).catch(() => null)
    if (img) {
      // Fotos del inmueble: respetan la matriz de permisos (sin esto, cualquier
      // usuario autenticado enumerando IDs descargaba fotos de cualquier inmueble)
      if (!tienePermisoEfectivo(session.user, 'inmuebles.read')) {
        return NextResponse.json({ error: 'No autorizado para descargar esta imagen' }, { status: 403 })
      }
      registro = {
        data: img.data,
        fileName: img.originalName,
        mimeType: img.mimeType,
        url: img.url,
      }
    }
  }

  if (!registro) {
    return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 })
  }

  // Filas legacy sin bytes en BD: servir del disco con sesión (sin redirigir
  // a /uploads, que es un directorio estático público)
  if (!registro.data || registro.data.length === 0) {
    if (registro.url && registro.url.startsWith('/uploads/')) {
      return await servirLegacy(registro)
    }
    return NextResponse.json({ error: 'Archivo sin contenido' }, { status: 404 })
  }

  return responderArchivo(registro, new Uint8Array(registro.data))
}
