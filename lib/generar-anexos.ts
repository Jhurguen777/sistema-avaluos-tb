/**
 * Anexos del informe de avalúo
 *
 * Fusiona al final del PDF generado con jsPDF una portada + el contenido
 * real de cada documento del expediente: los PDFs se copian página por
 * página y las imágenes se dibujan a página completa. jsPDF no puede
 * importar PDFs externos, por eso la fusión se hace con pdf-lib.
 */

import { PDFDocument, StandardFonts, rgb } from "pdf-lib"
import { labelTipoDocumento } from "@/lib/generar-pdf"

/** Un documento listo para anexar (bytes ya descargados y clasificados) */
export interface AnexoDocumento {
  numero: number
  tipo: string
  nombreArchivo: string
  fecha: string
  clase: "pdf" | "imagen"
  formatoImagen?: "png" | "jpg"
  bytes: Uint8Array | ArrayBuffer
}

// Paleta institucional (misma que lib/generar-pdf.ts, en formato pdf-lib)
const COLOR_PRIMARY = rgb(15 / 255, 30 / 255, 71 / 255)
const COLOR_GOLD = rgb(250 / 255, 185 / 255, 14 / 255)
const COLOR_TEXT = rgb(30 / 255, 41 / 255, 59 / 255)
const COLOR_MUTED = rgb(107 / 255, 114 / 255, 128 / 255)
const COLOR_RED = rgb(220 / 255, 38 / 255, 38 / 255)

/** A4 horizontal en puntos */
const PAGE_W = 841.89
const PAGE_H = 595.28

/** pdf-lib (WinAnsi) no soporta caracteres fuera de Latin-1: se sanean */
function sanitize(texto: string): string {
  return texto.replace(/[^\u0020-\u00ff]/g, "?")
}

/** Dibuja la página portada de un anexo (estilo institucional del informe) */
function dibujarPortadaAnexo(
  page: import("pdf-lib").PDFPage,
  fontBold: import("pdf-lib").PDFFont,
  fontNormal: import("pdf-lib").PDFFont,
  anexo: AnexoDocumento,
  contenidoOk: boolean,
): void {
  const margin = 40

  // Bandas superior (dorado fino + azul principal)
  page.drawRectangle({ x: 0, y: PAGE_H - 5, width: PAGE_W, height: 5, color: COLOR_GOLD })
  page.drawRectangle({ x: 0, y: PAGE_H - 70, width: PAGE_W, height: 65, color: COLOR_PRIMARY })

  // Título
  page.drawText(sanitize(`ANEXO ${anexo.numero}`), {
    x: margin,
    y: PAGE_H - 40,
    size: 26,
    font: fontBold,
    color: COLOR_GOLD,
  })
  page.drawText(sanitize(labelTipoDocumento(anexo.tipo).toUpperCase()), {
    x: margin,
    y: PAGE_H - 58,
    size: 13,
    font: fontBold,
    color: rgb(1, 1, 1),
  })

  // Datos del documento
  page.drawText(sanitize(`Documento: ${anexo.nombreArchivo}`), {
    x: margin,
    y: PAGE_H - 110,
    size: 12,
    font: fontBold,
    color: COLOR_TEXT,
  })
  page.drawText(sanitize(`Fecha de registro: ${anexo.fecha}`), {
    x: margin,
    y: PAGE_H - 128,
    size: 10,
    font: fontNormal,
    color: COLOR_MUTED,
  })

  // Estado del contenido
  if (contenidoOk) {
    page.drawText("El contenido del documento se incluye en las páginas siguientes.", {
      x: margin,
      y: PAGE_H - 155,
      size: 10,
      font: fontNormal,
      color: COLOR_MUTED,
    })
  } else {
    page.drawText("El contenido de este documento no pudo incluirse en el informe.", {
      x: margin,
      y: PAGE_H - 155,
      size: 10,
      font: fontBold,
      color: COLOR_RED,
    })
  }

  // Pie
  page.drawLine({
    start: { x: margin, y: 40 },
    end: { x: PAGE_W - margin, y: 40 },
    thickness: 0.5,
    color: COLOR_MUTED,
  })
  page.drawText(sanitize(`Anexo ${anexo.numero} · ${anexo.nombreArchivo}`), {
    x: margin,
    y: 28,
    size: 8,
    font: fontNormal,
    color: COLOR_MUTED,
  })
}

/** Adjunta los documentos al final del informe y devuelve el PDF fusionado */
export async function adjuntarAnexos(
  informeBytes: ArrayBuffer | Uint8Array,
  anexos: AnexoDocumento[],
): Promise<Uint8Array> {
  const merged = await PDFDocument.load(informeBytes, { ignoreEncryption: true })
  const fontBold = await merged.embedFont(StandardFonts.HelveticaBold)
  const fontNormal = await merged.embedFont(StandardFonts.Helvetica)

  for (const anexo of anexos) {
    // Portada (se agrega primero siempre; el estado se conoce tras cargar)
    const cover = merged.addPage([PAGE_W, PAGE_H])
    let contenidoOk = false

    try {
      if (anexo.clase === "pdf") {
        const src = await PDFDocument.load(anexo.bytes, { ignoreEncryption: true })
        const paginas = await merged.copyPages(src, src.getPageIndices())
        paginas.forEach((p) => merged.addPage(p))
        contenidoOk = true
      } else {
        const imagen =
          anexo.formatoImagen === "png"
            ? await merged.embedPng(anexo.bytes)
            : await merged.embedJpg(anexo.bytes)

        // Página de contenido: imagen centrada, escala manteniendo aspecto
        const page = merged.addPage([PAGE_W, PAGE_H])
        const margin = 40
        const maxW = PAGE_W - margin * 2
        const maxH = PAGE_H - margin * 2 - 15
        const escala = Math.min(maxW / imagen.width, maxH / imagen.height, 1)
        const w = imagen.width * escala
        const h = imagen.height * escala
        page.drawImage(imagen, {
          x: (PAGE_W - w) / 2,
          y: margin + (maxH - h) / 2,
          width: w,
          height: h,
        })
        page.drawText(sanitize(`ANEXO ${anexo.numero} · ${anexo.nombreArchivo}`), {
          x: margin,
          y: PAGE_H - 22,
          size: 8,
          font: fontNormal,
          color: COLOR_MUTED,
        })
        contenidoOk = true
      }
    } catch (error) {
      console.error("No se pudo anexar el documento:", anexo.nombreArchivo, error)
    }

    dibujarPortadaAnexo(cover, fontBold, fontNormal, anexo, contenidoOk)
  }

  return merged.save()
}
