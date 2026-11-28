/**
 * Generador del PDF de Informe de Avalúo Inmobiliario — Diseño 2026.
 *
 * Formato A4 horizontal de 8 páginas con portada editorial:
 *   1. Portada (identidad + valor comercial destacado + estado)
 *   2. Ficha técnica del inmueble
 *   3. Valoración (resumen de valores + depreciación)
 *   4. Evidencia fotográfica + listado de equipamientos
 *   5. Mapa de ubicación a página completa
 *   6. Radar de equipamientos a página completa + leyenda
 *   7. Mapa de equipamientos a página completa + análisis de entorno
 *   8. Documentación del expediente + nota y firma
 *
 * Pensado para ser consumido por `app/dashboard/avaluos/[id]/page.tsx` con
 * datos ya materializados (fotos dataURL, mapas dataURL). No consulta la BD.
 */

import jsPDF from "jspdf"
import { EQUIPAMIENTO_LABELS } from "@/config/avaluo"
import { COLOR_TIPO_EQUIPAMIENTO } from "@/components/avaluos/mapas-pdf-config"

/** Alias tipado como Record<string,string> para indexar por tipo arbitrario */
const EQUIP_LABEL: Record<string, string> = EQUIPAMIENTO_LABELS as Record<string, string>

// ============================================================
// TIPOS DE ENTRADA
// ============================================================

export interface ConstruccionPDF {
  tipo: string
  categoria: string
  estado: string
  anioConstruccion: number
  vidaUtil: number
  superficieM2: number
  valorUnitario: number
  valorReposicion: number
  depreciacionTotal: number
  valorNeto: number
}

export interface EquipamientoPDF {
  tipo: string
  nombre: string
  direccion: string | null
  distancia: number
  /** Coordenadas reales para dibujar el punto sobre el mapa del PDF */
  lat: number
  lng: number
}

export interface FotoPDF {
  dataUrl: string
  descripcion?: string | null
}

export interface DocumentoExpedientePDF {
  tipo: string
  nombreArchivo: string
  descripcion: string | null
  fecha: string
  /** Número de anexo físico al final del informe (si su contenido se adjunta) */
  anexo?: number
}

export interface DatosAvaluo {
  // Cabecera / admin
  codigo: string
  empresa: string
  subtitulo: string
  logoIzquierdo?: string // dataURL
  logoDerecho?: string // dataURL
  fechaElaboracion: string
  solicitante: string | null
  valuadorNombre: string | null
  valuadorRegistro: string | null
  estado: string

  // Inmueble
  codigoInmueble: string
  nombreInmueble: string
  tipoInmueble: string
  operacion: string
  direccion: string | null
  zona: string | null
  municipio: string | null
  provincia: string | null
  departamento: string | null
  callePrincipal: string | null
  numero: string | null
  entreCalles: string | null
  codigoCatastral: string | null
  folioReal: string | null
  manzano: string | null
  superficieTerreno: number | null
  superficieConstruida: number | null
  anoConstruccion: number | null
  servicios: string[]
  habitaciones: number | null
  banos: number | null
  cocheras: number | null

  // Coordenadas
  latitud: number | null
  longitud: number | null

  // Imágenes (dataURLs ya procesados)
  mapaUbicacion?: string
  mapaRadar?: string
  mapaEquipamientos?: string
  fotos: FotoPDF[]

  // Terreno
  terrenoFrente: number | null
  terrenoFondo: number | null
  terrenoForma: string | null
  terrenoTipoVia: string | null
  terrenoEsEsquina: boolean
  terrenoValorUnitario: number
  terrenoValorTotal: number

  // Construcciones
  construcciones: ConstruccionPDF[]

  // Factores
  factores:
    | {
        factorUbicacion: number
        factorVia: number
        factorFrente: number
        factorEsquina: number
        factorMorfologico: number
        factorServicios: number
      }
    | null

  // Valores
  valorTerreno: number
  valorReposicionTotal: number
  depreciacionTotal: number
  valorNetoConstruccion: number
  valorComercial: number
  valorVentaRapida: number | null
  valorAlquiler: number | null
  valorCapitalComercial: number | null

  // Depreciación
  vidaUtilTotal: number
  anosTranscurridos: number
  vidaUtilRestante: number
  porcentajeDepreciacion: number

  // Radar / entorno
  radioAnalisis: number
  equipamientos: EquipamientoPDF[]
  analisisEntorno: string

  // Documentación del expediente (checklist)
  documentos: DocumentoExpedientePDF[]
}

// ============================================================
// CONSTANTES DE LAYOUT
// ============================================================

const COLOR = {
  primary: [15, 30, 71] as [number, number, number], // azul institucional
  primaryLight: [37, 99, 235] as [number, number, number],
  gold: [250, 185, 14] as [number, number, number],
  bg: [243, 244, 246] as [number, number, number],
  bgAlt: [229, 231, 235] as [number, number, number],
  border: [209, 213, 219] as [number, number, number],
  text: [30, 41, 59] as [number, number, number],
  textMuted: [107, 114, 128] as [number, number, number],
  green: [22, 163, 74] as [number, number, number],
  red: [220, 38, 38] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
}

const PAGE_W = 297
const PAGE_H = 210
const MARGIN = 10
const COL_GAP = 6
const COL_W = (PAGE_W - MARGIN * 2 - COL_GAP) / 2 // ≈ 135.5
const COL_L_X = MARGIN
const COL_R_X = MARGIN + COL_W + COL_GAP
const HEADER_BOTTOM = 30
const FULL_W = PAGE_W - MARGIN * 2 // 277
/** Mapa a página completa: 132 mm de alto, ancho proporcional (aspecto 2:1) */
const MAPA_FULL_H = 132
const MAPA_FULL_W = MAPA_FULL_H * 2 // 264, centrado

/** Tipos de documento del expediente que muestra el checklist del PDF
 *  (AVALUO_PDF se excluye: es el propio informe, autorreferencial) */
const TIPOS_DOCUMENTO_EXPEDIENTE: Array<{ tipo: string; label: string }> = [
  { tipo: "FOLIO_REAL", label: "Folio Real" },
  { tipo: "CATASTRO", label: "Catastro" },
  { tipo: "IMPUESTOS", label: "Impuestos" },
  { tipo: "PLANO", label: "Plano" },
  { tipo: "FOTOGRAFIA", label: "Fotografía" },
  { tipo: "OTRO", label: "Otros" },
]

/** Etiqueta legible de un tipo de documento (para anexos) */
export function labelTipoDocumento(tipo: string): string {
  return TIPOS_DOCUMENTO_EXPEDIENTE.find((t) => t.tipo === tipo)?.label ?? tipo
}

// ============================================================
// HELPERS DE TEXTO Y DIBUJO
// ============================================================

function money(n: number | null | undefined): string {
  if (n == null) return "—"
  return `$${n.toLocaleString("es-BO", { maximumFractionDigits: 0 })}`
}

function textOrDefault(v: string | null | undefined): string {
  if (v == null || v === "") return "—"
  return v
}

/** Recorta un texto a una línea del ancho dado, con elipsis final */
function recortar(doc: jsPDF, texto: string, ancho: number): string {
  const lineas = doc.splitTextToSize(texto, ancho)
  if (lineas.length <= 1) return lineas[0] ?? ""
  return lineas[0].replace(/\s+\S*$/, "") + "…"
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "")
  return [
    parseInt(h.substring(0, 2), 16),
    parseInt(h.substring(2, 4), 16),
    parseInt(h.substring(4, 6), 16),
  ]
}

/**
 * Encabezado de sección: número en círculo dorado + título navy + línea fina.
 * Devuelve la Y donde continúa el contenido.
 */
function seccion(doc: jsPDF, num: string, titulo: string, x: number, y: number, w: number): number {
  const r = 6.4
  doc.setFillColor(...COLOR.gold)
  doc.circle(x + r, y - r + 1, r, "F")
  doc.setFillColor(...COLOR.primary)
  doc.circle(x + r, y - r + 1, r - 1.1, "F")
  doc.setTextColor(...COLOR.gold)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(10)
  doc.text(num, x + r, y - r + 3.7, { align: "center" })

  doc.setTextColor(...COLOR.primary)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(12.5)
  doc.text(titulo.toUpperCase(), x + r * 2 + 3, y - 2.4)

  doc.setDrawColor(...COLOR.gold)
  doc.setLineWidth(0.7)
  doc.line(x + r * 2 + 3, y + 1.2, x + w, y + 1.2)
  return y + 6
}

/**
 * Ficha minimalista: etiqueta gris a la izquierda, valor en negrita a la
 * derecha, separadores finos (sin cebra ni caja cerrada).
 */
function ficha(doc: jsPDF, x: number, y: number, w: number, rows: Array<[string, string | null]>): number {
  const lh = 5.6
  const labelW = w * 0.42
  rows.forEach(([label, value], i) => {
    const ry = y + i * lh
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8)
    doc.setTextColor(...COLOR.textMuted)
    doc.text(label, x, ry)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(8.8)
    doc.setTextColor(...COLOR.text)
    doc.text(
      recortar(doc, textOrDefault(value), w - labelW - 2),
      x + labelW,
      ry,
    )
    if (i < rows.length - 1) {
      doc.setDrawColor(...COLOR.border)
      doc.setLineWidth(0.15)
      doc.line(x, ry + lh - 3.2, x + w, ry + lh - 3.2)
    }
  })
  return y + rows.length * lh
}

/** Chip redondeado con texto (para servicios / operación / estado) */
function chip(doc: jsPDF, x: number, y: number, texto: string, fill: [number, number, number], textoBlanco = false): number {
  doc.setFont("helvetica", "bold")
  doc.setFontSize(7)
  const w = doc.getTextWidth(texto) + 6
  const h = 5.4
  doc.setFillColor(...fill)
  doc.roundedRect(x, y, w, h, 1.4, 1.4, "F")
  doc.setTextColor(...(textoBlanco ? COLOR.white : COLOR.primary))
  doc.text(texto, x + 3, y + 3.7)
  return w + 2
}

// ============================================================
// GENERADOR PRINCIPAL
// ============================================================

export function generarPDFAvaluo(datos: DatosAvaluo): jsPDF {
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
    compress: true,
  })

  // =========================================================
  // PÁGINA 1 — PORTADA
  // =========================================================
  dibujarPortada(doc, datos)
  dibujarPie(doc, datos)

  // =========================================================
  // PÁGINA 2 — FICHA TÉCNICA
  // =========================================================
  doc.addPage()
  dibujarCabeceraContinua(doc, datos, "Ficha Técnica del Inmueble")

  const y = seccion(doc, "01", "Datos Generales", COL_L_X, HEADER_BOTTOM, COL_W)
  ficha(doc, COL_L_X, y + 2, COL_W, [
    ["Código Interno", datos.codigoInmueble],
    ["Tipo de Inmueble", datos.tipoInmueble],
    ["Operación", datos.operacion],
    ["Dirección", datos.direccion ?? null],
    ["Zona / Barrio", datos.zona],
    ["Municipio", datos.municipio],
    ["Provincia", datos.provincia],
    ["Departamento", datos.departamento],
    ["Código Catastral", datos.codigoCatastral],
    ["N° de Folio Real", datos.folioReal],
    ["Manzano", datos.manzano],
    ["Calle Principal", datos.callePrincipal],
    ["Número", datos.numero],
    ["Entre Calles", datos.entreCalles],
  ])

  let yR = seccion(doc, "02", "Características y Coordenadas", COL_R_X, HEADER_BOTTOM, COL_W)

  // Tarjeta de superficies (3 columnas)
  doc.setFillColor(...COLOR.bg)
  doc.roundedRect(COL_R_X, yR, COL_W, 18, 2, 2, "F")
  const supCols: Array<[string, string]> = [
    ["TERRENO", datos.superficieTerreno != null ? `${datos.superficieTerreno} m²` : "—"],
    ["CONSTRUIDA", datos.superficieConstruida != null ? `${datos.superficieConstruida} m²` : "—"],
    ["AÑO", datos.anoConstruccion != null ? String(datos.anoConstruccion) : "—"],
  ]
  supCols.forEach(([lab, val], i) => {
    const cx = COL_R_X + (i * COL_W) / 3
    doc.setFont("helvetica", "normal")
    doc.setFontSize(6.5)
    doc.setTextColor(...COLOR.textMuted)
    doc.text(lab, cx + COL_W / 6, yR + 6, { align: "center" })
    doc.setFont("helvetica", "bold")
    doc.setFontSize(11)
    doc.setTextColor(...COLOR.primary)
    doc.text(val, cx + COL_W / 6, yR + 13, { align: "center" })
  })
  yR += 23

  yR = ficha(doc, COL_R_X, yR, COL_W, [
    ["Habitaciones", datos.habitaciones != null ? String(datos.habitaciones) : null],
    ["Baños", datos.banos != null ? String(datos.banos) : null],
    ["Cocheras", datos.cocheras != null ? String(datos.cocheras) : null],
    ["Frente del Lote", datos.terrenoFrente != null ? `${datos.terrenoFrente} m` : null],
    ["Fondo del Lote", datos.terrenoFondo != null ? `${datos.terrenoFondo} m` : null],
    ["Forma del Lote", datos.terrenoForma],
    ["Tipo de Vía", datos.terrenoTipoVia],
    ["Esquina", datos.terrenoEsEsquina ? "Sí" : "No"],
    ["Latitud", datos.latitud != null ? datos.latitud.toFixed(6) : null],
    ["Longitud", datos.longitud != null ? datos.longitud.toFixed(6) : null],
  ])

  // Servicios como chips (medidos con la fuente del chip: sin desbordes)
  if (datos.servicios.length > 0) {
    let cx = COL_R_X
    let cy = yR + 6
    doc.setFont("helvetica", "bold")
    doc.setFontSize(8)
    doc.setTextColor(...COLOR.primary)
    doc.text("SERVICIOS", COL_R_X, yR + 2)
    datos.servicios.slice(0, 8).forEach((s) => {
      doc.setFont("helvetica", "bold")
      doc.setFontSize(7)
      const wChip = doc.getTextWidth(s) + 8
      if (cx + wChip > COL_R_X + COL_W) {
        cx = COL_R_X
        cy += 7.4
      }
      cx += chip(doc, cx, cy, s, COLOR.bgAlt) + 1
    })
  }

  dibujarPie(doc, datos)

  // =========================================================
  // PÁGINA 3 — VALORACIÓN
  // =========================================================
  doc.addPage()
  dibujarCabeceraContinua(doc, datos, "Valoración")

  const yV = seccion(doc, "03", "Resumen de Valores", COL_L_X, HEADER_BOTTOM, COL_W)
  const yV2 = dibujarResumenValores(doc, COL_L_X, yV + 2, COL_W, datos)

  const yVd = seccion(doc, "04", "Valores Derivados por Tipo", COL_L_X, yV2 + 6, COL_W)
  dibujarValoresDerivados(doc, COL_L_X, yVd + 2, COL_W, datos)

  const yD2 = seccion(doc, "05", "Vida Útil y Depreciación", COL_R_X, HEADER_BOTTOM, COL_W)
  dibujarVidaUtil(doc, COL_R_X, yD2 + 2, COL_W, datos)

  dibujarPie(doc, datos)

  // =========================================================
  // PÁGINA 4 — EVIDENCIA FOTOGRÁFICA + LISTADO
  // =========================================================
  doc.addPage()
  dibujarCabeceraContinua(doc, datos, "Evidencia y Entorno")

  const yF = seccion(doc, "06", "Fotografías del Inmueble", COL_L_X, HEADER_BOTTOM, COL_W)
  dibujarFotos(doc, datos.fotos, COL_L_X, yF + 2, COL_W)

  const yL2 = seccion(doc, "07", "Equipamientos Cercanos", COL_R_X, HEADER_BOTTOM, COL_W)
  dibujarListadoEquipamientos(doc, COL_R_X, yL2 + 2, COL_W, datos)

  dibujarPie(doc, datos)

  // =========================================================
  // PÁGINA 5 — MAPA DE UBICACIÓN (página completa)
  // =========================================================
  doc.addPage()
  dibujarCabeceraContinua(doc, datos, "Ubicación del Inmueble")

  const yU = seccion(doc, "08", "Mapa de Ubicación", MARGIN, HEADER_BOTTOM, FULL_W)
  const rectU = dibujarMapaFull(doc, datos.mapaUbicacion, yU + 2)
  if (datos.latitud != null && datos.longitud != null) {
    const posU = calcularPosicionesMapa(rectU, datos.latitud, datos.longitud, ZOOM_UBICACION, datos)
    dibujarMarcadoresMapa(doc, posU, rectU)
  }
  dibujarBarraCoordenadas(doc, yU + MAPA_FULL_H + 5, datos)

  dibujarPie(doc, datos)

  // =========================================================
  // PÁGINA 6 — RADAR (página completa) + LEYENDA
  // =========================================================
  doc.addPage()
  dibujarCabeceraContinua(doc, datos, "Radar de Equipamientos")

  const yRa = seccion(doc, "09", `Radar de Equipamientos — Radio ${datos.radioAnalisis} m`, MARGIN, HEADER_BOTTOM, FULL_W)
  const rectRa = dibujarMapaFull(doc, datos.mapaRadar, yRa + 2)
  if (datos.latitud != null && datos.longitud != null) {
    const posRa = calcularPosicionesMapa(rectRa, datos.latitud, datos.longitud, ZOOM_ENTORNO, datos)
    dibujarAnillosRadar(doc, rectRa, posRa.centro, datos.latitud, datos.radioAnalisis)
    dibujarLineasGuia(doc, posRa.centro, posRa)
    dibujarMarcadoresMapa(doc, posRa, rectRa)
  }
  dibujarLeyendaEquipamientos(doc, yRa + MAPA_FULL_H + 5, datos)

  dibujarPie(doc, datos)

  // =========================================================
  // PÁGINA 7 — MAPA DE EQUIPAMIENTOS + ANÁLISIS
  // =========================================================
  doc.addPage()
  dibujarCabeceraContinua(doc, datos, "Mapa de Equipamientos y Entorno")

  const yE = seccion(doc, "10", "Mapa de Equipamientos y Análisis de Entorno", MARGIN, HEADER_BOTTOM, FULL_W)
  const rectE = dibujarMapaFull(doc, datos.mapaEquipamientos, yE + 2)
  if (datos.latitud != null && datos.longitud != null) {
    const posE = calcularPosicionesMapa(rectE, datos.latitud, datos.longitud, ZOOM_ENTORNO, datos)
    // Círculo del radio de análisis (dorado punteado, recortado al mapa)
    doc.saveGraphicsState()
    doc.rect(rectE.x - 0.3, rectE.y - 0.3, rectE.w + 0.6, rectE.h + 0.6)
    doc.clip()
    doc.setDrawColor(...COLOR.gold)
    doc.setLineWidth(0.55)
    doc.setLineDashPattern([2, 1.4], 0)
    doc.circle(posE.centro.x, posE.centro.y, (datos.radioAnalisis / metrosPorPixel(datos.latitud, ZOOM_ENTORNO)) * (rectE.w / CANVAS_W), "S")
    doc.setLineDashPattern([], 0)
    doc.restoreGraphicsState()
    dibujarMarcadoresMapa(doc, posE, rectE)
  }
  dibujarBandaAnalisis(doc, yE + MAPA_FULL_H + 5, datos)

  dibujarPie(doc, datos)

  // =========================================================
  // PÁGINA 8 — DOCUMENTACIÓN + NOTA Y FIRMA
  // =========================================================
  doc.addPage()
  dibujarCabeceraContinua(doc, datos, "Documentación y Cierre")

  const yDoc = seccion(doc, "11", "Documentación del Expediente", MARGIN, HEADER_BOTTOM, FULL_W)
  dibujarDocumentacionExpediente(doc, MARGIN, yDoc + 2, FULL_W, datos.documentos)

  dibujarNotaYFirma(doc, datos)
  dibujarPie(doc, datos)

  return doc
}

// ============================================================
// PORTADA
// ============================================================

function dibujarPortada(doc: jsPDF, d: DatosAvaluo): void {
  // Fondo navy completo
  doc.setFillColor(...COLOR.primary)
  doc.rect(0, 0, PAGE_W, PAGE_H, "F")

  // Bandas doradas
  doc.setFillColor(...COLOR.gold)
  doc.rect(0, 0, PAGE_W, 2.4, "F")
  doc.rect(0, PAGE_H - 14, PAGE_W, 2.4, "F")

  // Logos
  let cursorX = MARGIN + 4
  if (d.logoIzquierdo) {
    try {
      doc.addImage(d.logoIzquierdo, "PNG", cursorX, 10, 30, 22, undefined, "FAST")
      cursorX += 34
    } catch {
      /* noop */
    }
  }
  doc.setTextColor(...COLOR.white)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(17)
  doc.text(d.empresa, cursorX, 19)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8.5)
  doc.setTextColor(...COLOR.gold)
  doc.text(d.subtitulo.toUpperCase(), cursorX, 25)
  if (d.logoDerecho) {
    try {
      doc.addImage(d.logoDerecho, "PNG", PAGE_W - MARGIN - 30, 10, 30, 22, undefined, "FAST")
    } catch {
      /* noop */
    }
  }

  // Título central
  doc.setTextColor(...COLOR.white)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(34)
  doc.text("INFORME DE AVALÚO", PAGE_W / 2, 72, { align: "center" })
  doc.setFont("helvetica", "normal")
  doc.setFontSize(13)
  doc.setTextColor(...COLOR.gold)
  doc.text("INMOBILIARIO TÉCNICO", PAGE_W / 2, 81, { align: "center" })

  // Línea divisoria dorada
  doc.setDrawColor(...COLOR.gold)
  doc.setLineWidth(0.8)
  doc.line(PAGE_W / 2 - 55, 87, PAGE_W / 2 + 55, 87)

  // Código del expediente
  doc.setTextColor(...COLOR.white)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(10)
  doc.text("EXPEDIENTE N°", PAGE_W / 2, 96, { align: "center" })
  doc.setFont("helvetica", "bold")
  doc.setFontSize(19)
  doc.setTextColor(...COLOR.gold)
  doc.text(d.codigo, PAGE_W / 2, 104.5, { align: "center" })

  // Tarjeta hero: valor comercial + inmueble
  const cardW = 200
  const cardH = 44
  const cardX = (PAGE_W - cardW) / 2
  const cardY = 114
  doc.setFillColor(...COLOR.white)
  doc.roundedRect(cardX, cardY, cardW, cardH, 3, 3, "F")
  doc.setDrawColor(...COLOR.gold)
  doc.setLineWidth(1)
  doc.roundedRect(cardX, cardY, cardW, cardH, 3, 3, "S")

  doc.setFont("helvetica", "normal")
  doc.setFontSize(8.5)
  doc.setTextColor(...COLOR.textMuted)
  doc.text("VALOR COMERCIAL ESTIMADO", cardX + 12, cardY + 10)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(23)
  doc.setTextColor(...COLOR.primary)
  doc.text(money(d.valorComercial), cardX + 12, cardY + 22)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8.5)
  doc.setTextColor(...COLOR.textMuted)
  doc.text(
    recortar(doc, `${d.nombreInmueble} · ${d.tipoInmueble} · ${d.operacion}`, cardW - 78),
    cardX + 12,
    cardY + 34,
  )

  // Estado (sello limpio a la derecha de la tarjeta)
  const estadoCfg: Record<string, { c: [number, number, number]; t: string }> = {
    APROBADO: { c: COLOR.green, t: "APROBADO" },
    BORRADOR: { c: COLOR.red, t: "BORRADOR" },
    EN_REVISION: { c: COLOR.gold, t: "EN REVISIÓN" },
    RECHAZADO: { c: COLOR.red, t: "RECHAZADO" },
  }
  const est = estadoCfg[d.estado]
  if (est) {
    const ex = cardX + cardW - 62
    const ey = cardY + 14
    doc.setFillColor(...est.c)
    doc.roundedRect(ex, ey, 52, 12, 2, 2, "F")
    doc.setTextColor(...COLOR.white)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(9)
    doc.text(est.t, ex + 26, ey + 8, { align: "center" })
  }

  // Metadatos en fila (4 columnas)
  const metaY = 172
  const metas: Array<[string, string]> = [
    ["FECHA DEL AVALÚO", d.fechaElaboracion],
    ["SOLICITANTE", textOrDefault(d.solicitante)],
    ["VALUADOR", textOrDefault(d.valuadorNombre)],
    ["REGISTRO N°", textOrDefault(d.valuadorRegistro ?? d.codigo)],
  ]
  const mw = FULL_W / 4
  metas.forEach(([lab, val], i) => {
    const mx = MARGIN + i * mw
    doc.setDrawColor(...COLOR.gold)
    doc.setLineWidth(0.5)
    doc.line(mx, metaY, mx + mw - 10, metaY)
    doc.setTextColor(...COLOR.gold)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(7)
    doc.text(lab, mx, metaY + 5)
    doc.setTextColor(...COLOR.white)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(9.5)
    doc.text(recortar(doc, val, mw - 12), mx, metaY + 11)
  })

  // Foto principal del inmueble (si existe) como banda inferior
  const foto = d.fotos[0]?.dataUrl
  if (foto) {
    try {
      doc.addImage(foto, "JPEG", MARGIN, 188, FULL_W, 16, undefined, "FAST")
      doc.setDrawColor(...COLOR.gold)
      doc.setLineWidth(0.6)
      doc.rect(MARGIN, 188, FULL_W, 16, "S")
    } catch {
      /* noop */
    }
  }
}

// ============================================================
// CABECERAS Y PIE
// ============================================================

/** Cabecera de páginas de continuación: banda navy + sección a la derecha */
function dibujarCabeceraContinua(doc: jsPDF, d: DatosAvaluo, seccionTxt: string): void {
  doc.setFillColor(...COLOR.primary)
  doc.rect(0, 0, PAGE_W, 16, "F")
  doc.setFillColor(...COLOR.gold)
  doc.rect(0, 16, PAGE_W, 0.9, "F")

  let cursorX = MARGIN
  if (d.logoIzquierdo) {
    try {
      doc.addImage(d.logoIzquierdo, "PNG", cursorX, 1.6, 13.5, 12.8, undefined, "FAST")
      cursorX += 16
    } catch {
      /* noop */
    }
  }
  doc.setTextColor(...COLOR.white)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(10)
  doc.text(d.empresa, cursorX, 7)
  doc.setTextColor(...COLOR.gold)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(7.5)
  doc.text(`Informe ${d.codigo}`, cursorX, 12.5)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(8.5)
  doc.setTextColor(...COLOR.gold)
  doc.text(seccionTxt.toUpperCase(), PAGE_W - MARGIN, 10.5, { align: "right" })
}

/** Pie de página: línea fina + empresa + paginación "0X / 08" */
function dibujarPie(doc: jsPDF, d: DatosAvaluo): void {
  const total = doc.getNumberOfPages()
  const actual = doc.getCurrentPageInfo().pageNumber
  doc.setDrawColor(...COLOR.border)
  doc.setLineWidth(0.25)
  doc.line(MARGIN, PAGE_H - 6, PAGE_W - MARGIN, PAGE_H - 6)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(6.5)
  doc.setTextColor(...COLOR.textMuted)
  doc.text(`${d.empresa} · ${d.subtitulo}`, MARGIN, PAGE_H - 2.6)
  doc.setFont("helvetica", "bold")
  doc.setTextColor(...COLOR.primary)
  doc.text(
    `${String(actual).padStart(2, "0")} / ${String(total).padStart(2, "0")}`,
    PAGE_W - MARGIN,
    PAGE_H - 2.6,
    { align: "right" },
  )
}

// ============================================================
// SECCIONES DE CONTENIDO
// ============================================================

/** Resumen de valores: filas limpias + total destacado en tarjeta navy */
function dibujarResumenValores(doc: jsPDF, x: number, y: number, w: number, d: DatosAvaluo): number {
  const rows: Array<[string, string, "pos" | "neg" | "neutro"]> = [
    ["Valor del Terreno", money(d.valorTerreno), "pos"],
    ["Construcción (Reposición)", money(d.valorReposicionTotal), "neutro"],
    ["Depreciación Acumulada", `- ${money(d.depreciacionTotal)}`, "neg"],
    ["Valor Neto de Construcción", money(d.valorNetoConstruccion), "neutro"],
  ]
  const lh = 7.2
  rows.forEach(([lab, val, tipo], i) => {
    const ry = y + i * lh
    doc.setFont("helvetica", "normal")
    doc.setFontSize(9)
    doc.setTextColor(...COLOR.textMuted)
    doc.text(lab, x, ry)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(10)
    doc.setTextColor(...(tipo === "pos" ? COLOR.green : tipo === "neg" ? COLOR.red : COLOR.text))
    doc.text(val, x + w, ry, { align: "right" })
    doc.setDrawColor(...COLOR.border)
    doc.setLineWidth(0.15)
    doc.line(x, ry + 2.6, x + w, ry + 2.6)
  })

  // Total: tarjeta navy con número dorado
  const ty = y + rows.length * lh + 3
  doc.setFillColor(...COLOR.primary)
  doc.roundedRect(x, ty, w, 15.5, 2, 2, "F")
  doc.setTextColor(...COLOR.white)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  doc.text("VALOR COMERCIAL TOTAL", x + 4, ty + 6)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(15)
  doc.setTextColor(...COLOR.gold)
  doc.text(money(d.valorComercial), x + w - 4, ty + 11, { align: "right" })
  return ty + 15.5
}

/** Valores derivados según el tipo de avalúo (venta rápida / alquiler / capital) */
function dibujarValoresDerivados(doc: jsPDF, x: number, y: number, w: number, d: DatosAvaluo): number {
  const derivados: Array<[string, string, string]> = []
  if (d.valorVentaRapida != null) derivados.push(["Venta Rápida", money(d.valorVentaRapida), "USD"])
  if (d.valorAlquiler != null) derivados.push(["Alquiler Mensual", money(d.valorAlquiler), "USD/mes"])
  if (d.valorCapitalComercial != null) derivados.push(["Capital Comercial", money(d.valorCapitalComercial), "USD"])

  if (derivados.length === 0) {
    doc.setFont("helvetica", "italic")
    doc.setFontSize(8.5)
    doc.setTextColor(...COLOR.textMuted)
    doc.text("Avalúo de tipo comercial: no aplican valores derivados.", x, y + 4)
    return y + 10
  }

  const lh = 7
  derivados.forEach(([lab, val, uni], i) => {
    const ry = y + i * lh
    doc.setFont("helvetica", "normal")
    doc.setFontSize(9)
    doc.setTextColor(...COLOR.textMuted)
    doc.text(`${lab} (${uni})`, x, ry)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(10)
    doc.setTextColor(...COLOR.primaryLight)
    doc.text(val, x + w, ry, { align: "right" })
    doc.setDrawColor(...COLOR.border)
    doc.setLineWidth(0.15)
    doc.line(x, ry + 2.6, x + w, ry + 2.6)
  })
  return y + derivados.length * lh
}

/** Vida útil + donut de depreciación */
function dibujarVidaUtil(doc: jsPDF, x: number, y: number, w: number, d: DatosAvaluo): void {
  const dataW = w * 0.58
  ficha(doc, x, y, dataW, [
    ["Vida Útil Total", `${d.vidaUtilTotal} años`],
    ["Año de Construcción", d.anoConstruccion != null ? String(d.anoConstruccion) : "—"],
    ["Años Transcurridos", `${d.anosTranscurridos} años`],
    ["Vida Útil Restante", `${d.vidaUtilRestante} años`],
  ])

  // Donut
  const cx = x + dataW + (w - dataW) / 2
  const cy = y + 17
  donutDepreciacion(doc, cx, cy, 15, 8.2, d.porcentajeDepreciacion)
}

/** Donut de depreciación usando pie slices */
function donutDepreciacion(
  doc: jsPDF,
  cx: number,
  cy: number,
  rOuter: number,
  rInner: number,
  pct: number,
): void {
  pieSlice(doc, cx, cy, rOuter, 0, Math.PI * 2, COLOR.primaryLight)
  const startA = -Math.PI / 2
  const endA = startA + (pct / 100) * Math.PI * 2
  pieSlice(doc, cx, cy, rOuter, startA, endA, COLOR.red)
  doc.setFillColor(...COLOR.white)
  doc.circle(cx, cy, rInner, "F")
  doc.setDrawColor(...COLOR.border)
  doc.setLineWidth(0.3)
  doc.circle(cx, cy, rOuter, "S")
  doc.setTextColor(...COLOR.primary)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(13)
  doc.text(`${pct.toFixed(2)}%`, cx, cy - 0.5, { align: "center" })
  doc.setFont("helvetica", "normal")
  doc.setFontSize(5.5)
  doc.setTextColor(...COLOR.textMuted)
  doc.text("DEPRECIACIÓN", cx, cy + 3.8, { align: "center" })
  doc.text("ACUMULADA", cx, cy + 7, { align: "center" })
}

/** Dibuja una porción de tarta (pie slice) aproximando con segmentos rectos */
function pieSlice(
  doc: jsPDF,
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
  fill: [number, number, number],
): void {
  const total = endAngle - startAngle
  if (total <= 0) return
  const steps = Math.max(8, Math.ceil((total / (Math.PI * 2)) * 64))
  const linesArr: number[][] = []
  const x0 = r * Math.cos(startAngle)
  const y0 = r * Math.sin(startAngle)
  linesArr.push([x0, y0])
  let prevX = x0
  let prevY = y0
  for (let i = 1; i <= steps; i++) {
    const a = startAngle + total * (i / steps)
    const px = r * Math.cos(a)
    const py = r * Math.sin(a)
    linesArr.push([px - prevX, py - prevY])
    prevX = px
    prevY = py
  }
  doc.setFillColor(...fill)
  doc.lines(linesArr, cx, cy, [1, 1], "f", true)
}

/** Grilla de fotografías (hasta 8, 4 por fila) */
function dibujarFotos(doc: jsPDF, fotos: FotoPDF[], x: number, y: number, w: number): number {
  if (fotos.length === 0) {
    const ph = 30
    doc.setFillColor(...COLOR.bgAlt)
    doc.roundedRect(x, y, w, ph, 2, 2, "F")
    doc.setTextColor(...COLOR.textMuted)
    doc.setFontSize(9)
    doc.setFont("helvetica", "italic")
    doc.text("Sin fotografías registradas", x + w / 2, y + ph / 2, { align: "center" })
    return y + ph
  }

  const maxPorFila = 4
  const maxFilas = 2
  const maxFotos = maxPorFila * maxFilas
  const aMostrar = Math.min(fotos.length, maxFotos)
  const nFilas = Math.ceil(aMostrar / maxPorFila)
  const porFila = nFilas === 1 ? aMostrar : maxPorFila

  const gap = 2
  const fw = (w - gap * (porFila - 1)) / porFila
  const fh = 30

  fotos.slice(0, aMostrar).forEach((f, i) => {
    const fila = Math.floor(i / porFila)
    const col = i % porFila
    const fx = x + col * (fw + gap)
    const fy = y + fila * (fh + gap)
    try {
      doc.addImage(f.dataUrl, "JPEG", fx, fy, fw, fh, undefined, "FAST")
    } catch {
      doc.setFillColor(...COLOR.bgAlt)
      doc.rect(fx, fy, fw, fh, "F")
    }
    doc.setDrawColor(...COLOR.border)
    doc.setLineWidth(0.3)
    doc.rect(fx, fy, fw, fh, "S")
    if (i === 0 && aMostrar > 1) {
      doc.setFillColor(...COLOR.gold)
      doc.roundedRect(fx, fy + 0.6, 9, 4, 1, 1, "F")
      doc.setTextColor(...COLOR.primary)
      doc.setFont("helvetica", "bold")
      doc.setFontSize(5.5)
      doc.text("PRAL.", fx + 4.5, fy + 3.7, { align: "center" })
    }
  })

  const totalH = nFilas * fh + (nFilas - 1) * gap
  if (fotos.length > maxFotos) {
    doc.setTextColor(...COLOR.textMuted)
    doc.setFont("helvetica", "italic")
    doc.setFontSize(7.5)
    doc.text(`+ ${fotos.length - maxFotos} fotografía(s) adicional(es)`, x, y + totalH + 3.5)
    return y + totalH + 4
  }
  return y + totalH
}

/** Listado de equipamientos con badges numerados (mismo estilo que el mapa) */
function dibujarListadoEquipamientos(doc: jsPDF, x: number, y: number, w: number, d: DatosAvaluo): number {
  const items = d.equipamientos.slice(0, 14)
  if (items.length === 0) {
    doc.setFillColor(...COLOR.bgAlt)
    doc.roundedRect(x, y - 2, w, 10, 2, 2, "F")
    doc.setTextColor(...COLOR.textMuted)
    doc.setFontSize(8)
    doc.setFont("helvetica", "italic")
    doc.text("No se registran equipamientos cercanos", x + w / 2, y + 3.5, { align: "center" })
    return y + 10
  }

  // Columnas calculadas (evita solapes): badge | tipo | nombre | dirección | dist
  const colNum = 9
  const colTipo = w * 0.18
  const colNomX = x + colNum + colTipo
  const colNom = w * 0.34
  const colDirX = colNomX + colNom + 2
  const colDir = w - colNum - colTipo - colNom - 13
  const lh = 6.4

  items.forEach((e, i) => {
    const ry = y + i * lh
    if (i % 2 === 0) {
      doc.setFillColor(...COLOR.bg)
      doc.rect(x, ry - 3.4, w, lh, "F")
    }
    // Badge cuadrado redondeado con el número (réplica del pin del mapa)
    const colorHex = COLOR_TIPO_EQUIPAMIENTO[e.tipo] ?? "#475569"
    const rgb = hexToRgb(colorHex)
    doc.setFillColor(rgb[0], rgb[1], rgb[2])
    doc.roundedRect(x, ry - 3, 6.4, 6.4, 1.4, 1.4, "F")
    doc.setTextColor(...COLOR.white)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(7)
    doc.text(String(i + 1), x + 3.2, ry + 1.2, { align: "center" })

    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.6)
    doc.setTextColor(...COLOR.textMuted)
    doc.text(recortar(doc, EQUIP_LABEL[e.tipo] ?? e.tipo, colTipo - 2), x + colNum, ry)
    doc.setTextColor(...COLOR.text)
    doc.setFont("helvetica", "bold")
    doc.text(recortar(doc, e.nombre, colNom - 2), colNomX, ry)
    doc.setFont("helvetica", "normal")
    doc.setTextColor(...COLOR.textMuted)
    doc.text(recortar(doc, textOrDefault(e.direccion), colDir), colDirX, ry)
    doc.setFont("helvetica", "bold")
    doc.setTextColor(...COLOR.primaryLight)
    doc.text(`${e.distancia} m`, x + w, ry, { align: "right" })
  })

  doc.setDrawColor(...COLOR.border)
  doc.setLineWidth(0.25)
  doc.rect(x, y - 4, w, items.length * lh + 1, "S")
  if (d.equipamientos.length > items.length) {
    doc.setTextColor(...COLOR.textMuted)
    doc.setFont("helvetica", "italic")
    doc.setFontSize(7)
    doc.text(
      `+ ${d.equipamientos.length - items.length} equipamiento(s) adicionales en el mapa y el radar`,
      x,
      y + items.length * lh + 2,
    )
  }
  return y + items.length * lh
}

/** Dibuja un mapa satelital a página completa, centrado y enmarcado.
 *  Devuelve el rectángulo dibujado para poder superponer marcadores. */
function dibujarMapaFull(doc: jsPDF, imagen: string | undefined, y: number): { x: number; y: number; w: number; h: number } {
  const x = (PAGE_W - MAPA_FULL_W) / 2
  if (imagen) {
    try {
      doc.addImage(imagen, "PNG", x, y, MAPA_FULL_W, MAPA_FULL_H, undefined, "FAST")
    } catch {
      mapaPlaceholder(doc, x, y, "Mapa no disponible")
    }
  } else {
    mapaPlaceholder(doc, x, y, "Captura no disponible (coordenadas o datos faltantes)")
  }
  doc.setDrawColor(...COLOR.primary)
  doc.setLineWidth(0.5)
  doc.rect(x, y, MAPA_FULL_W, MAPA_FULL_H, "S")
  return { x, y, w: MAPA_FULL_W, h: MAPA_FULL_H }
}

// ---- Proyección y marcadores vectoriales sobre los mapas ----

/** Zoom de captura de cada mapa (debe coincidir con los componentes de captura) */
const ZOOM_UBICACION = 17
const ZOOM_ENTORNO = 15
/** Dimensiones del lienzo de captura de los mapas (px) */
const CANVAS_W = 1100

/** Proyección Web Mercator (idéntica a la de Leaflet): lat/lng → px globales */
function proyectarMercator(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const escala = 256 * Math.pow(2, zoom)
  const x = ((lng + 180) / 360) * escala
  const sinLat = Math.sin((lat * Math.PI) / 180)
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * escala
  return { x, y }
}

/** Metros reales que representa cada píxel del lienzo a un zoom y latitud */
function metrosPorPixel(lat: number, zoom: number): number {
  return (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (Math.pow(2, zoom) * 256)
}

interface PosicionMapa {
  centro: { x: number; y: number }
  puntos: Array<{ x: number; y: number; rgb: [number, number, number] }>
}

/** Calcula posiciones en mm dentro del mapa: centro + puntos de equipamientos */
function calcularPosicionesMapa(
  rect: { x: number; y: number; w: number; h: number },
  centroLat: number,
  centroLng: number,
  zoom: number,
  d: DatosAvaluo,
): PosicionMapa {
  const mmPerPx = rect.w / CANVAS_W
  const c = proyectarMercator(centroLat, centroLng, zoom)
  const aMm = (lat: number, lng: number): { x: number; y: number } | null => {
    const p = proyectarMercator(lat, lng, zoom)
    const mx = rect.x + rect.w / 2 + (p.x - c.x) * mmPerPx
    // Eje Y de Mercator y del PDF crecen hacia abajo: suma directa
    const my = rect.y + rect.h / 2 + (p.y - c.y) * mmPerPx
    // Fuera del mapa (con margen) → no dibujar
    if (mx < rect.x + 3 || mx > rect.x + rect.w - 3) return null
    if (my < rect.y + 3 || my > rect.y + rect.h - 3) return null
    return { x: mx, y: my }
  }
  const puntos: Array<{ x: number; y: number; rgb: [number, number, number] }> = []
  d.equipamientos.slice(0, 30).forEach((e) => {
    const pos = aMm(e.lat, e.lng)
    if (!pos) return
    puntos.push({ ...pos, rgb: hexToRgb(COLOR_TIPO_EQUIPAMIENTO[e.tipo] ?? "#475569") })
  })
  const centroMm = aMm(centroLat, centroLng)
  return { centro: centroMm ?? { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 }, puntos }
}

/** Dibuja los puntos de equipamientos + inmueble (vectores del PDF) */
function dibujarMarcadoresMapa(doc: jsPDF, pos: PosicionMapa, rect: { x: number; w: number }): void {
  pos.puntos.forEach((p) => {
    doc.setFillColor(p.rgb[0], p.rgb[1], p.rgb[2])
    doc.circle(p.x, p.y, 0.95, "F")
    doc.setDrawColor(0, 0, 0)
    doc.setLineWidth(0.3)
    doc.circle(p.x, p.y, 0.95, "S")
  })

  // Punto dorado del inmueble (borde negro fino) + etiqueta discreta
  const c = pos.centro
  doc.setFillColor(...COLOR.gold)
  doc.circle(c.x, c.y, 1.5, "F")
  doc.setDrawColor(0, 0, 0)
  doc.setLineWidth(0.3)
  doc.circle(c.x, c.y, 1.5, "S")

  const etiquetaDerecha = c.x + 4 + 14 <= rect.x + rect.w - 2
  const ex = etiquetaDerecha ? c.x + 4 : c.x - 18
  doc.setFillColor(...COLOR.white)
  doc.setDrawColor(...COLOR.primary)
  doc.setLineWidth(0.3)
  doc.roundedRect(ex, c.y - 2, 14, 4, 0.8, 0.8, "FD")
  doc.setTextColor(...COLOR.primary)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(4.5)
  doc.text("INMUEBLE", ex + 7, c.y + 0.4, { align: "center" })
}

/** Anillos concéntricos del radar (vectores del PDF, recortados al mapa) */
function dibujarAnillosRadar(
  doc: jsPDF,
  rect: { x: number; y: number; w: number; h: number },
  centro: { x: number; y: number },
  centroLat: number,
  radioAnalisis: number,
): void {
  const escala = radioAnalisis >= 1000 ? 1 : radioAnalisis / 1000
  const anillos: Array<{ m: number; c: [number, number, number] }> = [
    { m: 250 * escala, c: [34, 197, 94] },
    { m: 500 * escala, c: [234, 179, 8] },
    { m: 750 * escala, c: [249, 115, 22] },
    { m: 1000 * escala, c: [220, 38, 38] },
  ]
  const mpp = metrosPorPixel(centroLat, ZOOM_ENTORNO) // m por px del lienzo
  const pxMm = rect.w / CANVAS_W

  doc.saveGraphicsState()
  doc.rect(rect.x - 0.3, rect.y - 0.3, rect.w + 0.6, rect.h + 0.6)
  doc.clip()
  anillos.forEach((a, i) => {
    const rMm = (a.m / mpp) * pxMm
    doc.setDrawColor(a.c[0], a.c[1], a.c[2])
    doc.setLineWidth(0.55)
    doc.setLineDashPattern(i % 2 === 0 ? [2, 1.4] : [], 0)
    doc.circle(centro.x, centro.y, rMm, "S")
  })
  doc.setLineDashPattern([], 0)
  doc.restoreGraphicsState()
}

/** Líneas guía punteadas del inmueble a los 8 equipamientos más cercanos */
function dibujarLineasGuia(doc: jsPDF, centro: { x: number; y: number }, pos: PosicionMapa): void {
  doc.saveGraphicsState()
  doc.setDrawColor(...COLOR.white)
  doc.setLineWidth(0.22)
  doc.setLineDashPattern([1.1, 1.1], 0)
  pos.puntos.slice(0, 8).forEach((p) => {
    doc.line(centro.x, centro.y, p.x, p.y)
  })
  doc.setLineDashPattern([], 0)
  doc.restoreGraphicsState()
}

function mapaPlaceholder(doc: jsPDF, x: number, y: number, msg: string): void {
  doc.setFillColor(...COLOR.bgAlt)
  doc.rect(x, y, MAPA_FULL_W, MAPA_FULL_H, "F")
  doc.setTextColor(...COLOR.textMuted)
  doc.setFontSize(12)
  doc.setFont("helvetica", "italic")
  doc.text(msg, x + MAPA_FULL_W / 2, y + MAPA_FULL_H / 2, { align: "center" })
}

/** Barra navy bajo el mapa de ubicación: dirección + zona + coordenadas */
function dibujarBarraCoordenadas(doc: jsPDF, y: number, d: DatosAvaluo): void {
  const h = 10
  doc.setFillColor(...COLOR.primary)
  doc.roundedRect(MARGIN, y, FULL_W, h, 1.5, 1.5, "F")
  const celdas: Array<[string, string]> = [
    ["DIRECCIÓN", textOrDefault(d.direccion)],
    ["ZONA", textOrDefault(d.zona)],
    ["MUNICIPIO", textOrDefault(d.municipio)],
    ["LATITUD", d.latitud != null ? d.latitud.toFixed(6) : "—"],
    ["LONGITUD", d.longitud != null ? d.longitud.toFixed(6) : "—"],
  ]
  const cw = FULL_W / celdas.length
  celdas.forEach(([lab, val], i) => {
    const cx = MARGIN + i * cw
    doc.setTextColor(...COLOR.gold)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(6)
    doc.text(lab, cx + 4, y + 3.8)
    doc.setTextColor(...COLOR.white)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(8)
    doc.text(recortar(doc, val, cw - 8), cx + 4, y + 7.8)
    if (i > 0) {
      doc.setDrawColor(...COLOR.gold)
      doc.setLineWidth(0.2)
      doc.line(cx, y + 2, cx, y + h - 2)
    }
  })
}

/** Leyenda a ancho completo: badges en 2 filas (6 + 5) + inmueble */
function dibujarLeyendaEquipamientos(doc: jsPDF, y: number, d: DatosAvaluo): void {
  const h = 17
  doc.setFillColor(...COLOR.primary)
  doc.roundedRect(MARGIN, y, FULL_W, h, 1.5, 1.5, "F")

  const tipos = Object.keys(EQUIP_LABEL).slice(0, 11)
  const fila1 = tipos.slice(0, 6)
  const fila2 = tipos.slice(6)

  const dibujarBadge = (t: string, lx: number, ly: number): number => {
    const colorHex = COLOR_TIPO_EQUIPAMIENTO[t] ?? "#475569"
    const rgb = hexToRgb(colorHex)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(6.8)
    const labelW = doc.getTextWidth(EQUIP_LABEL[t])
    if (lx + 6.8 + labelW > MARGIN + FULL_W - 88) return 0 // no invade el bloque INMUEBLE
    doc.setFillColor(rgb[0], rgb[1], rgb[2])
    doc.roundedRect(lx, ly, 5.2, 5.2, 1.2, 1.2, "F")
    doc.setDrawColor(...COLOR.white)
    doc.setLineWidth(0.35)
    doc.roundedRect(lx, ly, 5.2, 5.2, 1.2, 1.2, "S")
    doc.setTextColor(...COLOR.white)
    doc.text(EQUIP_LABEL[t], lx + 6.8, ly + 4)
    return 6.8 + labelW + 4
  }

  // Fila 1 y fila 2 alineadas a la izquierda
  let lx = MARGIN + 4
  fila1.forEach((t) => {
    lx += dibujarBadge(t, lx, y + 3) - 0
  })
  lx = MARGIN + 4
  fila2.forEach((t) => {
    lx += dibujarBadge(t, lx, y + 9.6)
  })

  // Inmueble a la derecha (centrado verticalmente)
  const ix = MARGIN + FULL_W - 80
  doc.setFillColor(...COLOR.gold)
  doc.roundedRect(ix, y + 5.6, 6.2, 6.2, 1.3, 1.3, "F")
  doc.setTextColor(...COLOR.white)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(7.2)
  doc.text("INMUEBLE", ix + 9, y + 10)

  // Total identificado (esquina)
  doc.setTextColor(...COLOR.gold)
  doc.setFontSize(6.5)
  doc.text(`${d.equipamientos.length} IDENTIFICADOS`, MARGIN + FULL_W - 4, y + 3.6, { align: "right" })
}

/** Banda de análisis de entorno bajo el mapa de equipamientos */
function dibujarBandaAnalisis(doc: jsPDF, y: number, d: DatosAvaluo): void {
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8.2)
  const maxW = FULL_W - 118
  let lineas = doc.splitTextToSize(d.analisisEntorno, maxW)
  if (lineas.length > 2) {
    lineas = lineas.slice(0, 2)
    lineas[1] = lineas[1].replace(/\s+\S*$/, "") + "…"
  }
  const h = Math.max(13, 8 + lineas.length * 4.4)

  // Pestaña dorada con título
  doc.setFillColor(...COLOR.gold)
  doc.roundedRect(MARGIN, y, 104, h, 1.5, 1.5, "F")
  doc.setTextColor(...COLOR.primary)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(9.5)
  doc.text("ANÁLISIS DE ENTORNO", MARGIN + 52, y + h / 2 + 1, { align: "center" })

  // Caja del texto
  const tx = MARGIN + 108
  doc.setFillColor(...COLOR.bg)
  doc.roundedRect(tx, y, FULL_W - 108, h, 1.5, 1.5, "F")
  doc.setTextColor(...COLOR.text)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8.2)
  lineas.forEach((l: string, i: number) => {
    doc.text(l, tx + 5, y + 6 + i * 4.4)
  })
  doc.setFont("helvetica", "italic")
  doc.setFontSize(7)
  doc.setTextColor(...COLOR.textMuted)
  doc.text(
    `${d.equipamientos.length} equipamientos identificados dentro del radio de análisis`,
    tx + 5,
    y + h - 2.5,
  )
}

/** Sección 11: checklist de documentación del expediente (presentes y pendientes) */
function dibujarDocumentacionExpediente(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  documentos: DocumentoExpedientePDF[],
): number {
  const nTotal = TIPOS_DOCUMENTO_EXPEDIENTE.length
  const nPres = TIPOS_DOCUMENTO_EXPEDIENTE.filter((t) =>
    documentos.some((d) => d.tipo === t.tipo),
  ).length

  // ----- Barra resumen -----
  const nAnexos = documentos.filter((d) => d.anexo != null).length
  doc.setFont("helvetica", "bold")
  doc.setFontSize(9)
  doc.setTextColor(...COLOR.primary)
  const resumen =
    `Documentación presentada: ${nPres} de ${nTotal} tipos requeridos` +
    (nAnexos > 0 ? `  ·  ${nAnexos} archivo(s) adjunto(s) como anexo(s) al final` : "")
  doc.text(resumen, x, y)

  // Cuadritos de estado (uno por tipo, a la derecha)
  const sq = 3.2
  const sqGap = 1.5
  let sqX = x + w - (nTotal * sq + (nTotal - 1) * sqGap)
  TIPOS_DOCUMENTO_EXPEDIENTE.forEach((t) => {
    const presente = documentos.some((d) => d.tipo === t.tipo)
    doc.setFillColor(...(presente ? COLOR.green : COLOR.bgAlt))
    doc.rect(sqX, y - 3, sq, sq, "F")
    doc.setDrawColor(
      presente ? COLOR.green[0] : COLOR.border[0],
      presente ? COLOR.green[1] : COLOR.border[1],
      presente ? COLOR.green[2] : COLOR.border[2],
    )
    doc.setLineWidth(0.2)
    doc.rect(sqX, y - 3, sq, sq, "S")
    sqX += sq + sqGap
  })

  const ty = y + 5

  // ----- Tabla checklist -----
  const lh = 7
  const headerH = 5.5
  const colTipoW = w * 0.16
  const colEstadoW = w * 0.13
  const colCantW = w * 0.08
  const colArchX = x + colTipoW + colEstadoW + colCantW
  const colArchW = w - colTipoW - colEstadoW - colCantW

  // Encabezado
  doc.setFillColor(...COLOR.primary)
  doc.rect(x, ty - 4, w, headerH, "F")
  doc.setTextColor(...COLOR.white)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(8)
  doc.text("TIPO DE DOCUMENTO", x + 2, ty - 0.8)
  doc.text("ESTADO", x + colTipoW + 2, ty - 0.8)
  doc.text("CANT.", x + colTipoW + colEstadoW + colCantW / 2, ty - 0.8, { align: "center" })
  doc.text("ARCHIVO(S) ADJUNTO(S)", colArchX + 2, ty - 0.8)

  let yy = ty + headerH - 4 + lh
  TIPOS_DOCUMENTO_EXPEDIENTE.forEach((t, i) => {
    const docs = documentos.filter((d) => d.tipo === t.tipo)
    const presente = docs.length > 0
    const estadoColor = presente ? COLOR.green : COLOR.gold

    if (i % 2 === 0) {
      doc.setFillColor(...COLOR.bg)
      doc.rect(x, yy - 4.5, w, lh, "F")
    }

    // Tipo: punto de color + etiqueta
    doc.setFillColor(...estadoColor)
    doc.circle(x + 2.4, yy - 1.5, 1.3, "F")
    doc.setFont("helvetica", "bold")
    doc.setFontSize(8)
    doc.setTextColor(...COLOR.text)
    doc.text(t.label, x + 5.2, yy)

    // Estado: píldora PRESENTE / PENDIENTE
    const pillW = 20
    const pillH = 4.8
    const pillX = x + colTipoW + 1.5
    const pillY = yy - pillH + 0.6
    doc.setFillColor(...estadoColor)
    doc.roundedRect(pillX, pillY, pillW, pillH, 1.5, 1.5, "F")
    doc.setTextColor(...COLOR.white)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(6.5)
    doc.text(presente ? "PRESENTE" : "PENDIENTE", pillX + pillW / 2, pillY + 3.3, {
      align: "center",
    })

    // Cantidad
    doc.setFont("helvetica", "bold")
    doc.setFontSize(8)
    doc.setTextColor(...COLOR.text)
    doc.text(String(docs.length), x + colTipoW + colEstadoW + colCantW / 2, yy, {
      align: "center",
    })

    // Archivos (una sola línea por documento, recortada con elipsis)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.5)
    doc.setTextColor(...COLOR.textMuted)
    if (!presente) {
      doc.setFont("helvetica", "italic")
      doc.text("No presentado", colArchX + 2, yy)
    } else {
      const refs = docs
        .map((d) => d.nombreArchivo + (d.anexo != null ? ` (Anexo ${d.anexo})` : ""))
        .slice(0, 3)
        .join("  ·  ")
      const extra = docs.length > 3 ? `  (+${docs.length - 3} más)` : ""
      doc.text(recortar(doc, refs + extra, colArchW - 3), colArchX + 2, yy)
    }

    yy += lh
  })

  // Borde exterior de la tabla
  doc.setDrawColor(...COLOR.border)
  doc.setLineWidth(0.3)
  doc.rect(x, ty - 4, w, headerH + TIPOS_DOCUMENTO_EXPEDIENTE.length * lh, "S")

  return yy
}

/** Nota final + firma del valuador */
function dibujarNotaYFirma(doc: jsPDF, datos: DatosAvaluo): void {
  const y = PAGE_H - 30
  doc.setDrawColor(...COLOR.border)
  doc.setLineWidth(0.3)
  doc.line(MARGIN, y, MARGIN + FULL_W, y)

  // NOTA (izquierda, 60%)
  const notaW = FULL_W * 0.6
  doc.setTextColor(...COLOR.primary)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(7.5)
  doc.text("NOTA IMPORTANTE", MARGIN, y + 4)
  doc.setTextColor(...COLOR.textMuted)
  doc.setFont("helvetica", "italic")
  doc.setFontSize(5.8)
  const nota =
    "El presente avalúo ha sido elaborado por " +
    datos.empresa +
    " con fines informativos y técnicos. No constituye una tasación oficial para " +
    "entidades financieras. Este documento es válido únicamente con la firma y sello del valuador."
  const notaLines = doc.splitTextToSize(nota, notaW)
  doc.text(notaLines, MARGIN, y + 7.5, { lineHeightFactor: 1.15 })

  // FIRMA (derecha, 40%)
  const firmaX = MARGIN + notaW + 4
  const firmaW = FULL_W - notaW - 4
  doc.setDrawColor(...COLOR.text)
  doc.setLineWidth(0.4)
  doc.line(firmaX + 10, y + 14, firmaX + firmaW - 5, y + 14)
  doc.setTextColor(...COLOR.text)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(8)
  doc.text(textOrDefault(datos.valuadorNombre), firmaX + firmaW / 2, y + 18, { align: "center" })
  doc.setFont("helvetica", "normal")
  doc.setFontSize(6)
  doc.setTextColor(...COLOR.textMuted)
  doc.text("VALUADOR", firmaX + firmaW / 2, y + 21.5, { align: "center" })
  doc.text(
    `REG. ${textOrDefault(datos.valuadorRegistro ?? datos.codigo)}`,
    firmaX + firmaW / 2,
    y + 24.5,
    { align: "center" },
  )
}

// ============================================================
// UTILIDADES PÚBLICAS
// ============================================================

export function descargarPDF(doc: jsPDF, filename: string): void {
  doc.save(filename)
}

/** Descarga bytes PDF ya fusionados (informe + anexos) como archivo del navegador */
export function descargarPDFBytes(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
