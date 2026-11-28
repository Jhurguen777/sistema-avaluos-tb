/**
 * Prueba de humo del generador de PDF (lib/generar-pdf.ts)
 * Verifica que el informe se construye sin errores, produce 8 pÃ¡ginas
 * (portada + ficha + valoraciÃ³n + evidencia + 3 mapas a pÃ¡gina completa +
 * documentaciÃ³n/firma) y tolera expedientes con y sin documentos.
 */
import { describe, expect, it } from "vitest"
import { generarPDFAvaluo, type DatosAvaluo } from "@/lib/generar-pdf"

const base: DatosAvaluo = {
  codigo: "AV-2026-001",
  empresa: "GeoPricer S.R.L.",
  subtitulo: "Peritos valuadores",
  fechaElaboracion: "27 de octubre de 2026",
  solicitante: "Cliente Demo",
  valuadorNombre: "Valuador Prueba",
  valuadorRegistro: "REG-001",
  estado: "APROBADO",

  codigoInmueble: "PROP001",
  nombreInmueble: "Casa Prueba",
  tipoInmueble: "Casa",
  operacion: "VENTA",
  direccion: "Calle Falsa 123",
  zona: "Centro",
  municipio: "Cochabamba",
  provincia: "Cercado",
  departamento: "Cochabamba",
  callePrincipal: "Calle Falsa",
  numero: "123",
  entreCalles: null,
  codigoCatastral: null,
  folioReal: "1.23.45.678",
  manzano: null,
  superficieTerreno: 360,
  superficieConstruida: 200,
  anoConstruccion: 2015,
  servicios: ["Agua potable", "Alcantarillado"],
  habitaciones: 3,
  banos: 2,
  cocheras: 1,

  latitud: -17.3895,
  longitud: -66.1569,

  fotos: [],

  terrenoFrente: 12,
  terrenoFondo: 30,
  terrenoForma: "REGULAR",
  terrenoTipoVia: "AVENIDA",
  terrenoEsEsquina: false,
  terrenoValorUnitario: 120,
  terrenoValorTotal: 43200,

  construcciones: [
    {
      tipo: "VIVIENDA",
      categoria: "PRIMERA",
      estado: "BUENO",
      anioConstruccion: 2015,
      vidaUtil: 50,
      superficieM2: 200,
      valorUnitario: 450,
      valorReposicion: 90000,
      depreciacionTotal: 0,
      valorNeto: 90000,
    },
  ],

  factores: {
    factorUbicacion: 1.1,
    factorVia: 1.05,
    factorFrente: 1.0,
    factorEsquina: 1.0,
    factorMorfologico: 1.0,
    factorServicios: 1.1,
  },

  valorTerreno: 43200,
  valorReposicionTotal: 90000,
  depreciacionTotal: 0,
  valorNetoConstruccion: 90000,
  valorComercial: 133200,
  valorVentaRapida: 119880,
  valorAlquiler: 1065,
  valorCapitalComercial: 1065600,

  vidaUtilTotal: 50,
  anosTranscurridos: 11,
  vidaUtilRestante: 39,
  porcentajeDepreciacion: 22,

  radioAnalisis: 500,
  equipamientos: [
    { tipo: "COLEGIO", nombre: "Unidad Educativa", direccion: "Av. Heroínas", distancia: 250, lat: -17.3917, lng: -66.1584 },
    { tipo: "HOSPITAL", nombre: "Hospital Viedma", direccion: "Calle Chuquisaca", distancia: 400, lat: -17.3948, lng: -66.1541 },
    { tipo: "PARQUE", nombre: "Parque IBMETCruz", direccion: "Calle La Paz", distancia: 120, lat: -17.3884, lng: -66.1557 },
  ],
  analisisEntorno: "Zona con equipamiento educativo cercano.",

  documentos: [
    { tipo: "FOLIO_REAL", nombreArchivo: "folio.pdf", descripcion: null, fecha: "12/03/2026" },
    { tipo: "IMPUESTOS", nombreArchivo: "impuestos.pdf", descripcion: null, fecha: "12/03/2026" },
    { tipo: "OTRO", nombreArchivo: "acto-1.pdf", descripcion: null, fecha: "01/02/2026" },
    { tipo: "OTRO", nombreArchivo: "acto-2.pdf", descripcion: null, fecha: "01/02/2026" },
    { tipo: "OTRO", nombreArchivo: "acto-3.pdf", descripcion: null, fecha: "01/02/2026" },
    { tipo: "OTRO", nombreArchivo: "acto-4.pdf", descripcion: null, fecha: "01/02/2026" },
  ],
}

describe("generarPDFAvaluo â€” estructura del informe", () => {
  it("genera sin errores y produce 6 pÃ¡ginas", () => {
    const doc = generarPDFAvaluo(base)
    expect(doc.getNumberOfPages()).toBe(8)
  })

  it("genera sin errores cuando el expediente no tiene documentos", () => {
    const doc = generarPDFAvaluo({ ...base, documentos: [] })
    expect(doc.getNumberOfPages()).toBe(8)
  })

  it("genera sin errores sin fotos, mapa ni factores", () => {
    const doc = generarPDFAvaluo({ ...base, fotos: [], factores: null, equipamientos: [] })
    expect(doc.getNumberOfPages()).toBe(8)
  })
})
