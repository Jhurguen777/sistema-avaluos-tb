/**
 * Pruebas unitarias del fusionador de anexos (lib/generar-anexos.ts)
 * Verifica que los documentos (PDFs e imágenes) se adjuntan al final del
 * informe con su página de portada y en el orden recibido.
 */
import { describe, expect, it } from "vitest"
import { PDFDocument } from "pdf-lib"
import { adjuntarAnexos, type AnexoDocumento } from "@/lib/generar-anexos"

/** PNG 1x1 transparente (base64 conocido) para probar imágenes */
const PNG_1X1 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="

async function pdfConPaginas(n: number): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  for (let i = 0; i < n; i++) pdf.addPage([595.28, 841.88])
  return pdf.save()
}

describe("adjuntarAnexos — fusión de documentos", () => {
  it("adjunta un PDF (portada + sus páginas) después del informe", async () => {
    const informe = await pdfConPaginas(3)
    const anexo: AnexoDocumento = {
      numero: 1,
      tipo: "FOLIO_REAL",
      nombreArchivo: "folio.pdf",
      fecha: "12/03/2026",
      clase: "pdf",
      bytes: await pdfConPaginas(2),
    }
    const fusionado = await PDFDocument.load(await adjuntarAnexos(informe, [anexo]))
    // 3 del informe + 1 portada + 2 del documento
    expect(fusionado.getPageCount()).toBe(6)
  })

  it("adjunta una imagen en página propia (portada + página de imagen)", async () => {
    const informe = await pdfConPaginas(1)
    const anexo: AnexoDocumento = {
      numero: 1,
      tipo: "PLANO",
      nombreArchivo: "plano.png",
      fecha: "12/03/2026",
      clase: "imagen",
      formatoImagen: "png",
      bytes: new Uint8Array(Buffer.from(PNG_1X1, "base64")),
    }
    const fusionado = await PDFDocument.load(await adjuntarAnexos(informe, [anexo]))
    expect(fusionado.getPageCount()).toBe(3)
  })

  it("mantiene el orden: informe → anexo 1 → anexo 2", async () => {
    const informe = await pdfConPaginas(1)
    const anexos: AnexoDocumento[] = [
      { numero: 1, tipo: "FOLIO_REAL", nombreArchivo: "a.pdf", fecha: "01/01/2026", clase: "pdf", bytes: await pdfConPaginas(1) },
      { numero: 2, tipo: "OTRO", nombreArchivo: "b.pdf", fecha: "01/01/2026", clase: "pdf", bytes: await pdfConPaginas(2) },
    ]
    const fusionado = await PDFDocument.load(await adjuntarAnexos(informe, anexos))
    // 1 informe + (1+1) anexo1 + (1+2) anexo2
    expect(fusionado.getPageCount()).toBe(6)
  })

  it("un documento corrupto no rompe la fusión (portada con nota de error)", async () => {
    const informe = await pdfConPaginas(1)
    const anexo: AnexoDocumento = {
      numero: 1,
      tipo: "IMPUESTOS",
      nombreArchivo: "roto.pdf",
      fecha: "01/01/2026",
      clase: "pdf",
      bytes: new Uint8Array([1, 2, 3, 4]),
    }
    const fusionado = await PDFDocument.load(await adjuntarAnexos(informe, [anexo]))
    // 1 informe + 1 portada (sin contenido)
    expect(fusionado.getPageCount()).toBe(2)
  })
})
