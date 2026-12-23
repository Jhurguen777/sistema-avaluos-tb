"use client"

import { useState, useMemo, useEffect, useRef } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import {
  ChevronRight,
  ChevronLeft,
  Home,
  Building,
  Store,
  Building2,
  MapPin,
  Crown,
  TreePine,
  Loader2,
  Check,
  FileText,
  Ruler,
  Sparkles,
  Radar as RadarIcon,
  Calculator,
} from "lucide-react"
import { useRouter } from "next/navigation"
import { toast } from "@/components/ui/use-toast"
import { crearAvaluoAction } from "@/modules/avaluos/actions"
import {
  MIN_COMPARABLES_VENTA,
  MAX_COMPARABLES_VENTA,
  JUSTIFICACION_MIN_LEN,
} from "@/modules/avaluos/validators/avaluo-validator"
import { valorSugerido } from "@/config/valores-reposicion"
import { HOMOLOGACION_CONFIG } from "@/config/homologacion"
import { obtenerConfigAvaluoAction } from "@/shared/config/config-action"
import type { ConfigAvaluo } from "@/shared/config/config-loader"
import { MapaUbicacion } from "@/components/avaluos/mapa-ubicacion"
import { TablaReposicion } from "@/components/avaluos/tabla-reposicion"
import { DocumentosWizard, type DocumentoWizard } from "@/components/avaluos/documentos-wizard"
import { ComparablesMapa } from "@/components/avaluos/comparables-mapa"
import { StepperHorizontal } from "@/components/avaluos/stepper-horizontal"
import type { MetodoCalculoTerreno } from "@/modules/avaluos/types/avaluo.types"
import type { ComparableCercanoDTO } from "@/modules/comparables/types/comparable.types"
import type { CategoriaConstructiva } from "@/constants/categorias-constructivas"
import type { EstadoConservacion } from "@/constants/estados-conservacion"

type PropertyCategory = "CASA" | "DEPARTAMENTO" | "PENTHOUSE" | "TERRENO" | "LOCAL_COMERCIAL" | "OFICINA" | "QUINTA" | "OTROS"
type OperationType = "VENTA" | "ALQUILER" | "ANTICRETICO"
type AvaluoTipo = "COMERCIAL" | "ALQUILER" | "VENTA_RAPIDA" | "CAPITAL_COMERCIAL"

const categories: { value: PropertyCategory; label: string; icon: React.ComponentType<{ className?: string }>; description: string }[] = [
  { value: "CASA", label: "Casa", icon: Home, description: "Vivienda unifamiliar con terreno" },
  { value: "DEPARTAMENTO", label: "Departamento", icon: Building2, description: "Unidad en edificio multifamiliar" },
  { value: "PENTHOUSE", label: "Penthouse", icon: Crown, description: "Apartamento de lujo en última planta" },
  { value: "TERRENO", label: "Terreno", icon: MapPin, description: "Lote sin construcción" },
  { value: "LOCAL_COMERCIAL", label: "Local Comercial", icon: Store, description: "Espacio para actividades comerciales" },
  { value: "OFICINA", label: "Oficina", icon: Building, description: "Espacio para actividades administrativas" },
  { value: "QUINTA", label: "Quinta", icon: TreePine, description: "Propiedad de esparcimiento con terreno" },
]

const operations: { value: OperationType; label: string; description: string; color: string }[] = [
  { value: "VENTA", label: "Venta", description: "Avalúo para compraventa de propiedad", color: "from-blue-500 to-cyan-500" },
  { value: "ALQUILER", label: "Alquiler", description: "Avalúo para contrato de arrendamiento", color: "from-red-500 to-pink-500" },
  { value: "ANTICRETICO", label: "Anticrético", description: "Avalúo para contrato de anticrético", color: "from-yellow-500 to-orange-500" },
]

const tiposAvaluo: { value: AvaluoTipo; label: string; descuento: string }[] = [
  { value: "COMERCIAL", label: "Comercial", descuento: "Sin descuento (valor de mercado)" },
  { value: "VENTA_RAPIDA", label: "Venta Rápida", descuento: "−15% sobre el valor comercial" },
  { value: "CAPITAL_COMERCIAL", label: "Capital Comercial", descuento: "−10% sobre el valor comercial" },
  { value: "ALQUILER", label: "Alquiler", descuento: "0.8% mensual del valor comercial" },
]

/**
 * Descuento legible por tipo de avalúo, con los PORCENTAJES REALES de la
 * configuración de la DB (no los hardcodeados), para que el preview coincida
 * con lo que calcula el servidor.
 */
const descuentoTipoAvaluo = (t: AvaluoTipo, config: ConfigAvaluo | null): string => {
  switch (t) {
    case "COMERCIAL":
      return "Sin descuento (valor de mercado)"
    case "VENTA_RAPIDA":
      return `−${Math.round((config?.descuentoVentaRapida ?? 0.15) * 100)}% sobre el valor comercial`
    case "CAPITAL_COMERCIAL":
      return `−${Math.round((config?.descuentoCapitalComercial ?? 0.1) * 100)}% sobre el valor comercial`
    case "ALQUILER":
      return `${((config?.alquilerMensual ?? 0.008) * 100).toFixed(1)}% mensual del valor comercial`
  }
}

const FORMAS_LOTE = [
  { value: "REGULAR", label: "Regular" },
  { value: "IRREGULAR", label: "Irregular" },
  { value: "RECTANGULAR", label: "Rectangular" },
  { value: "CUADRADO", label: "Cuadrado" },
]

const TIPOS_VIA = [
  { value: "CALLE", label: "Calle" },
  { value: "AVENIDA", label: "Avenida" },
  { value: "PASAJE", label: "Pasaje" },
  { value: "CARRETERA", label: "Carretera" },
  { value: "CAMINO", label: "Camino" },
]

const CATEGORIAS_CONSTR = [
  { value: "LUJO", label: "Lujo" },
  { value: "PRIMERA", label: "Primera" },
  { value: "ESTANDAR", label: "Estándar" },
  { value: "ECONOMICA", label: "Económica" },
]

const ESTADOS_CONSERV = [
  { value: "EXCELENTE", label: "Excelente" },
  { value: "BUENO", label: "Bueno" },
  { value: "REGULAR", label: "Regular" },
  { value: "MALO", label: "Malo" },
  { value: "DEMOLICION", label: "Demolición" },
]

const FACTORES_LABELS: { key: string; label: string; descripcion: string }[] = [
  { key: "factorUbicacion", label: "Fub - Ubicación", descripcion: "Zona / Barrio" },
  { key: "factorVia", label: "Fvia - Vía", descripcion: "Tipo de calle / accesibilidad" },
  { key: "factorFrente", label: "Fff - Frente-Fondo", descripcion: "Relación frente-fondo del lote" },
  { key: "factorEsquina", label: "Fi - Esquina", descripcion: "Ubicación en esquina (factor ≥ 1)" },
  { key: "factorMorfologico", label: "Fm - Morfología", descripcion: "Forma del lote" },
  { key: "factorServicios", label: "Fs - Servicios", descripcion: "Servicios básicos disponibles" },
]

/** Clave del factor en la config de homologación (fuente única de rangos min/max) */
const FACTOR_CONFIG_KEY: Record<string, keyof typeof HOMOLOGACION_CONFIG.factores> = {
  factorUbicacion: "UBICACION",
  factorVia: "VIA",
  factorFrente: "FRENTE",
  factorEsquina: "ESQUINA",
  factorMorfologico: "MORFOLOGICO",
  factorServicios: "SERVICIOS",
}

/** Clave de localStorage del borrador del wizard (protege contra pérdida de datos en campo) */
const BORRADOR_KEY = "avaluo-wizard-borrador-v1"

const steps = [
  { id: 1, name: "Categoría y Operación" },
  { id: 2, name: "Ubicación" },
  { id: 3, name: "Terreno" },
  { id: 4, name: "Comodidades" },
  { id: 5, name: "Documentos" },
  { id: 6, name: "Construcción" },
  { id: 7, name: "Factores" },
  { id: 8, name: "Comparables" },
  { id: 9, name: "Radar" },
  { id: 10, name: "Finalizar" },
]

interface ConstrForm {
  id: string
  categoria: string
  estado: string
  anoConstruccion: string
  superficieM2: string
  tipo: string
}

export default function CrearAvaluoPage() {
  const router = useRouter()
  const [currentStep, setCurrentStep] = useState(1)
  const [selectedCategory, setSelectedCategory] = useState<PropertyCategory | null>(null)
  const [selectedOperation, setSelectedOperation] = useState<OperationType | null>(null)
  const [selectedTipoAvaluo, setSelectedTipoAvaluo] = useState<AvaluoTipo | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [createdCodigo, setCreatedCodigo] = useState<string | null>(null)
  const [createdId, setCreatedId] = useState<string | null>(null)

  // PASO 3 - Ubicación
  const [ubicacion, setUbicacion] = useState({
    direccion: "",
    zona: "",
    lat: null as number | null,
    lng: null as number | null,
  })

  // PASO 4 - Terreno
  const [terreno, setTerreno] = useState({
    superficieUtil: "",          // m² totales del lote
    superficieConstruida: "",    // m² edificados
    frente: "",
    fondo: "",
    formaLote: "",
    esquina: false,
    tipoVia: "CALLE",
    valorUnitarioManual: "",     // solo si no hay comparables
  })

  // PASO 5 - Amenities + servicios
  const [amenities, setAmenities] = useState({
    habitaciones: "",
    banos: "",
    cocheras: "",
    ambientes: "",
  })
  const [servicios, setServicios] = useState({
    luz: false,
    agua: false,
    alcantarillado: false,
    gas: false,
    otros: "",
  })

  // PASO 6 - Documentos
  const [documentos, setDocumentos] = useState<DocumentoWizard[]>([])

  // PASO 7 - Construcción (única, simplificada; vacía = terreno puro)
  const [tieneConstruccion, setTieneConstruccion] = useState(true)
  const [construccion, setConstruccion] = useState<ConstrForm>({
    id: "1",
    categoria: "",
    estado: "",
    anoConstruccion: "",
    superficieM2: "",
    tipo: "Principal",
  })

  // PASO 8 - Factores del sujeto
  const [factores, setFactores] = useState<Record<string, string>>({
    factorUbicacion: "1.0",
    factorVia: "1.0",
    factorFrente: "1.0",
    factorEsquina: "1.0",
    factorMorfologico: "1.0",
    factorServicios: "1.0",
  })

  // PASO 9 - Comparables
  const [comparablesSel, setComparablesSel] = useState<ComparableCercanoDTO[]>([])
  const [metodoCalculo, setMetodoCalculo] = useState<MetodoCalculoTerreno>("SIMPLE")
  /** Factores de homologación por comparable (id → 6 factores, precargados en 1 = sin ajuste) */
  const [factoresComparables, setFactoresComparables] = useState<
    Record<string, Record<string, string>>
  >({})

  // PASO 8 - Excepción sin comparables (solo VENTA): zona sin mercado → método
  // MANUAL con justificación escrita que el servidor anexa a las observaciones.
  const [sinComparablesJustificado, setSinComparablesJustificado] = useState(false)
  const [justificacionSinComparables, setJustificacionSinComparables] = useState("")

  // Configuración de avalúos cargada de la DB (valores de reposición + descuentos reales)
  const [configAvaluo, setConfigAvaluo] = useState<ConfigAvaluo | null>(null)

  // DATOS GENERALES (paso 6 también incluye solicitante/propietario)
  const [datosGenerales, setDatosGenerales] = useState({
    solicitante: "",
    propietario: "",
    observaciones: "",
  })

  // ───────────── Config real de la DB (preview = lo que se guarda) ─────────────
  useEffect(() => {
    void (async () => {
      try {
        const res = await obtenerConfigAvaluoAction()
        if (res.success) setConfigAvaluo(res.data)
      } catch (e) {
        console.error("Error cargando config de avalúos:", e)
        // Sin config: el preview usa los defaults TS (valorSugerido/0.15/0.10/0.008)
      }
    })()
  }, [])

  // NOTA: los factores por comparable NO se precargan en estado — los inputs y
  // los cálculos hacen fallback a "1" (sin ajuste); el estado solo guarda lo
  // que el valuador ajusta explícitamente.

  // ───────────── Borrador en localStorage ─────────────
  // El wizard se usa en campo: si el navegador se cierra o se recarga, se
  // restaura todo lo capturado. Los ARCHIVOS de documentos no se persisten
  // (no son serializables): el usuario debe volver a adjuntarlos.
  const borradorHidratado = useRef(false)

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(BORRADOR_KEY)
      if (!raw) {
        borradorHidratado.current = true
        return
      }
      const d = JSON.parse(raw)
      if (d.currentStep != null) {
        // Remapea borradores viejos (11 pasos): los pasos 3+ corren uno a la izquierda
        const oldStep = Math.max(1, Number(d.currentStep) || 1)
        setCurrentStep(Math.min(steps.length, Math.max(1, oldStep >= 3 ? oldStep - 1 : 1)))
      }
      if (d.selectedCategory) setSelectedCategory(d.selectedCategory)
      if (d.selectedOperation) setSelectedOperation(d.selectedOperation)
      if (d.selectedTipoAvaluo) setSelectedTipoAvaluo(d.selectedTipoAvaluo)
      if (d.ubicacion) setUbicacion((prev) => ({ ...prev, ...d.ubicacion }))
      if (d.terreno) setTerreno((prev) => ({ ...prev, ...d.terreno }))
      if (d.amenities) setAmenities((prev) => ({ ...prev, ...d.amenities }))
      if (d.servicios) setServicios((prev) => ({ ...prev, ...d.servicios }))
      if (d.tieneConstruccion != null) setTieneConstruccion(!!d.tieneConstruccion)
      if (d.construccion) setConstruccion((prev) => ({ ...prev, ...d.construccion }))
      if (d.factores) setFactores((prev) => ({ ...prev, ...d.factores }))
      if (d.datosGenerales) setDatosGenerales((prev) => ({ ...prev, ...d.datosGenerales }))
      if (d.metodoCalculo) setMetodoCalculo(d.metodoCalculo)
      if (Array.isArray(d.comparablesSel)) setComparablesSel(d.comparablesSel)
      if (typeof d.sinComparablesJustificado === "boolean") setSinComparablesJustificado(d.sinComparablesJustificado)
      if (typeof d.justificacionSinComparables === "string") setJustificacionSinComparables(d.justificacionSinComparables)
      if (d.factoresComparables && typeof d.factoresComparables === "object") {
        // Solo entradas válidas (id → objeto de strings)
        const fc: Record<string, Record<string, string>> = {}
        for (const [id, f] of Object.entries(d.factoresComparables as Record<string, unknown>)) {
          if (f && typeof f === "object") fc[id] = f as Record<string, string>
        }
        setFactoresComparables(fc)
      }
      if (d.selectedCategory || d.ubicacion?.lat != null) {
        toast.info("Se restauró el borrador anterior. Los documentos adjuntos deben volver a cargarse.")
      }
    } catch {
      // Borrador corrupto: se ignora silenciosamente
    }
    borradorHidratado.current = true
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!borradorHidratado.current) return
    try {
      window.localStorage.setItem(
        BORRADOR_KEY,
        JSON.stringify({
          currentStep,
          selectedCategory,
          selectedOperation,
          selectedTipoAvaluo,
          ubicacion,
          terreno,
          amenities,
          servicios,
          tieneConstruccion,
          construccion,
          factores,
          datosGenerales,
          metodoCalculo,
          comparablesSel,
          factoresComparables,
          sinComparablesJustificado,
          justificacionSinComparables,
        }),
      )
    } catch {
      // Cuota llena o almacenamiento no disponible: no bloquear al usuario
    }
  }, [
    currentStep,
    selectedCategory,
    selectedOperation,
    selectedTipoAvaluo,
    ubicacion,
    terreno,
    amenities,
    servicios,
    tieneConstruccion,
    construccion,
    factores,
    datosGenerales,
    metodoCalculo,
    comparablesSel,
    factoresComparables,
    sinComparablesJustificado,
    justificacionSinComparables,
  ])

  const limpiarBorrador = () => {
    try {
      window.localStorage.removeItem(BORRADOR_KEY)
    } catch {
      // ignorar
    }
  }

  /** Resetea TODOS los estados del wizard (usado por "Crear otro" para no heredar datos del avalúo recién creado) */
  const resetWizard = () => {
    setCurrentStep(1)
    setSelectedCategory(null)
    setSelectedOperation(null)
    setSelectedTipoAvaluo(null)
    setUbicacion({ direccion: "", zona: "", lat: null, lng: null })
    setTerreno({
      superficieUtil: "",
      superficieConstruida: "",
      frente: "",
      fondo: "",
      formaLote: "",
      esquina: false,
      tipoVia: "CALLE",
      valorUnitarioManual: "",
    })
    setAmenities({ habitaciones: "", banos: "", cocheras: "", ambientes: "" })
    setServicios({ luz: false, agua: false, alcantarillado: false, gas: false, otros: "" })
    setDocumentos([])
    setTieneConstruccion(true)
    setConstruccion({ id: "1", categoria: "", estado: "", anoConstruccion: "", superficieM2: "", tipo: "Principal" })
    setFactores({
      factorUbicacion: "1.0",
      factorVia: "1.0",
      factorFrente: "1.0",
      factorEsquina: "1.0",
      factorMorfologico: "1.0",
      factorServicios: "1.0",
    })
    setComparablesSel([])
    setFactoresComparables({})
    setMetodoCalculo("SIMPLE")
    setSinComparablesJustificado(false)
    setJustificacionSinComparables("")
    setDatosGenerales({ solicitante: "", propietario: "", observaciones: "" })
    limpiarBorrador()
  }

  // ───────────── Derived ─────────────

  const factorTotal = useMemo(() => {
    return (
      (parseFloat(factores.factorUbicacion) || 1) *
      (parseFloat(factores.factorVia) || 1) *
      (parseFloat(factores.factorFrente) || 1) *
      (parseFloat(factores.factorEsquina) || 1) *
      (parseFloat(factores.factorMorfologico) || 1) *
      (parseFloat(factores.factorServicios) || 1)
    )
  }, [factores])

  const valorUnitarioConstruccion = useMemo(() => {
    if (!construccion.categoria || !construccion.estado) return null
    if (construccion.estado === "DEMOLICION") return 0
    // Config real de la DB (si cargó): punto medio del rango, igual que el servidor
    if (configAvaluo) {
      const tabla = configAvaluo.valoresReposicion as unknown as Record<
        string,
        Record<string, { min?: number; max?: number }>
      >
      const celda = tabla[construccion.categoria]?.[construccion.estado]
      if (celda?.min != null && celda?.max != null) return (celda.min + celda.max) / 2
    }
    return valorSugerido(construccion.categoria as CategoriaConstructiva, construccion.estado as EstadoConservacion)
  }, [construccion.categoria, construccion.estado, configAvaluo])

  const valorConstruccion = useMemo(() => {
    if (!tieneConstruccion) return 0
    if (valorUnitarioConstruccion == null) return 0
    const sup = parseFloat(construccion.superficieM2) || 0
    return valorUnitarioConstruccion * sup
  }, [tieneConstruccion, valorUnitarioConstruccion, construccion.superficieM2])

  /** Comparables con precio/m² válido (> 0): los únicos que alimentan el promedio */
  const comparablesValidos = useMemo(
    () => comparablesSel.filter((c) => (c.precioM2 ?? 0) > 0),
    [comparablesSel],
  )

  /**
   * Regla de negocio (paridad con avaluo-validator): solo VENTA exige
   * comparables de mercado (rango 1..MAX). ALQUILER/ANTICRÉTICO exentos.
   */
  const comparablesExigidos = selectedOperation === "VENTA"

  /** Excepción MANUAL habilitada: checkbox activo + justificación con longitud mínima */
  const justificacionValida =
    sinComparablesJustificado &&
    justificacionSinComparables.trim().length >= JUSTIFICACION_MIN_LEN

  /** Seleccionar comparables limpia la excepción justificada (son caminos excluyentes) */
  const handleComparablesChange = (sels: ComparableCercanoDTO[]) => {
    setComparablesSel(sels)
    if (sels.length > 0 && sinComparablesJustificado) {
      setSinComparablesJustificado(false)
      setJustificacionSinComparables("")
    }
  }

  const promedioSimpleComparables = useMemo(() => {
    if (comparablesValidos.length === 0) return 0
    const suma = comparablesValidos.reduce((acc, c) => acc + (c.precioM2 ?? 0), 0)
    return suma / comparablesValidos.length
  }, [comparablesValidos])

  /** Claves de factores por comparable (mismo orden que FACTOR_CONFIG_KEY) */
  const FACTORES_COMPARABLE_KEYS = Object.keys(FACTOR_CONFIG_KEY)

  /** Vh homologado por comparable: PU ÷ producto de sus factores (clamp a rangos de config) */
  const vhComparables = useMemo(
    () =>
      comparablesValidos.map((c) => {
        let producto = 1
        for (const key of FACTORES_COMPARABLE_KEYS) {
          const cfgKey = FACTOR_CONFIG_KEY[key]
          const { min, max } = HOMOLOGACION_CONFIG.factores[cfgKey]
          const raw = parseFloat(factoresComparables[c.id]?.[key] ?? "1")
          const v = Number.isFinite(raw) ? Math.min(max, Math.max(min, raw)) : 1
          producto *= v
        }
        const pu = c.precioM2 ?? 0
        return { id: c.id, nombre: c.nombre, pu, vh: producto > 0 ? pu / producto : null }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [comparablesValidos, factoresComparables],
  )

  const promedioHomogeneoComparables = useMemo(() => {
    const conVh = vhComparables.filter((v) => v.vh != null)
    if (conVh.length === 0) return null
    return conVh.reduce((acc, v) => acc + (v.vh as number), 0) / conVh.length
  }, [vhComparables])

  /**
   * Método EFECTIVO del terreno: para avalúos de ALQUILER los comparables son
   * rentas mensuales y NO valoran el terreno (el servidor los excluye), por lo
   * que el terreno se valora SIEMPRE con el valor unitario manual.
   */
  const metodoTerrenoEfectivo: MetodoCalculoTerreno =
    selectedOperation === "ALQUILER" ? "MANUAL" : metodoCalculo

  const valorUnitarioTerreno = useMemo(() => {
    const manual = parseFloat(terreno.valorUnitarioManual) || 0
    if (comparablesValidos.length === 0) {
      // Sin comparables válidos: usar valor manual (un comparable sin precio/m²
      // válido NO debe arrastrar el promedio a 0)
      return manual
    }
    // El preview SIEMPRE refleja el método efectivo = lo que guardará el servidor
    if (metodoTerrenoEfectivo === "MANUAL") return manual
    if (metodoTerrenoEfectivo === "HOMOLOGEO" && promedioHomogeneoComparables != null) {
      return promedioHomogeneoComparables * factorTotal
    }
    return promedioSimpleComparables * factorTotal
  }, [
    comparablesValidos.length,
    terreno.valorUnitarioManual,
    metodoTerrenoEfectivo,
    promedioHomogeneoComparables,
    promedioSimpleComparables,
    factorTotal,
  ])

  const valorTerreno = useMemo(() => {
    const sup = parseFloat(terreno.superficieUtil) || 0
    return valorUnitarioTerreno * sup
  }, [valorUnitarioTerreno, terreno.superficieUtil])

  const valorComercial = useMemo(() => valorTerreno + valorConstruccion, [valorTerreno, valorConstruccion])

  const valorSegunTipo = useMemo(() => {
    // Porcentajes REALES de la config de la DB (preview = servidor)
    const dvr = configAvaluo?.descuentoVentaRapida ?? 0.15
    const dcc = configAvaluo?.descuentoCapitalComercial ?? 0.1
    const alq = configAvaluo?.alquilerMensual ?? 0.008
    switch (selectedTipoAvaluo) {
      case "VENTA_RAPIDA":
        return valorComercial * (1 - dvr)
      case "CAPITAL_COMERCIAL":
        return valorComercial * (1 - dcc)
      case "ALQUILER":
        return valorComercial * alq
      default:
        return valorComercial
    }
  }, [valorComercial, selectedTipoAvaluo, configAvaluo])

  // ───────────── Validators por paso ─────────────

  const canProceed = (step: number): boolean => {
    switch (step) {
      case 1: return selectedCategory !== null && selectedOperation !== null && selectedTipoAvaluo !== null
      case 2: return ubicacion.lat != null && ubicacion.lng != null
      case 3: return parseFloat(terreno.superficieUtil) > 0
      case 4: return true
      case 5: return true
      case 6: return !tieneConstruccion || (!!construccion.categoria && !!construccion.estado && !!construccion.anoConstruccion && !!construccion.superficieM2)
      case 7: return true
      case 8:
        // VENTA exige entre MIN y MAX comparables, o la excepción justificada.
        // ALQUILER/ANTICRÉTICO quedan exentos.
        if (!comparablesExigidos) return true
        return (
          (comparablesSel.length >= MIN_COMPARABLES_VENTA && comparablesSel.length <= MAX_COMPARABLES_VENTA) ||
          justificacionValida
        )
      case 9: return true
      case 10: return true
      default: return false
    }
  }

  // ───────────── Submit ─────────────

  const handleSubmit = async () => {
    if (selectedCategory === null || selectedOperation === null || selectedTipoAvaluo === null) {
      toast.error("Faltan datos básicos")
      return
    }
    if (ubicacion.lat == null || ubicacion.lng == null) {
      toast.error("Definí la ubicación en el mapa (paso 2)")
      return
    }
    const supUtil = parseFloat(terreno.superficieUtil) || 0
    if (supUtil <= 0) {
      toast.error("Definí la superficie del terreno (paso 3)")
      return
    }
    const valorManual = parseFloat(terreno.valorUnitarioManual) || 0
    // El método MANUAL exige valor cargado (con o sin comparables: si elegiste
    // comparables y pasaste a MANUAL, el campo manual es el que se guarda)
    if (metodoCalculo === "MANUAL" && valorManual <= 0) {
      toast.error("El método MANUAL necesita un valor unitario manual mayor a 0 (paso 3)")
      return
    }
    if (comparablesSel.length === 0 && valorManual <= 0) {
      toast.error(
        "Sin comparables necesitás un valor unitario manual mayor a 0 (paso 3) para valorar el terreno",
      )
      return
    }

    // Regla de negocio (paridad con el servidor): VENTA exige comparables
    // de mercado (rango 1..MAX) o la excepción justificada. Exentos: los demás.
    if (comparablesExigidos) {
      const invalido = comparablesSel.find((c) => (c.precioM2 ?? 0) <= 0)
      if (invalido) {
        toast.error(`El comparable "${invalido.nombre}" no tiene precio por m² válido. Quitálo o buscá otro (paso 8)`)
        return
      }
      const n = comparablesSel.length
      if (n === 0 && !justificacionValida) {
        toast.error(
          `Un avalúo de VENTA necesita entre ${MIN_COMPARABLES_VENTA} y ${MAX_COMPARABLES_VENTA} comparables. ` +
            `Si la zona no tiene, activá la excepción y escribí la justificación (paso 8)`,
        )
        return
      }
      if (n > MAX_COMPARABLES_VENTA) {
        toast.error(`Máximo ${MAX_COMPARABLES_VENTA} comparables (seleccionaste ${n}) (paso 8)`)
        return
      }
    }

    setIsSubmitting(true)
    try {
      const construcciones =
        tieneConstruccion &&
        construccion.categoria &&
        construccion.estado &&
        construccion.anoConstruccion &&
        construccion.superficieM2
          ? [{
              categoria: construccion.categoria,
              estado: construccion.estado,
              anoConstruccion: parseInt(construccion.anoConstruccion),
              superficieM2: parseFloat(construccion.superficieM2),
              tipo: construccion.tipo || "Principal",
            }]
          : []

      // ALQUILER: las rentas no valoran el terreno → MANUAL. Sin comparables: MANUAL.
      const metodo: MetodoCalculoTerreno =
        selectedOperation === "ALQUILER" || comparablesSel.length === 0
          ? "MANUAL"
          : metodoCalculo

      // Los comparables de ALQUILER se guardan como alquileres (rentas mensuales);
      // solo los de VENTA/ANTICRETICO alimentan el valor del terreno.
      const tipoComparable: "VENTA" | "ALQUILER" = selectedOperation === "ALQUILER" ? "ALQUILER" : "VENTA"

      const input = {
        categoria: selectedCategory,
        operacion: selectedOperation,
        tipo: selectedTipoAvaluo,
        direccion: ubicacion.direccion || null,
        zona: ubicacion.zona || null,
        lat: ubicacion.lat,
        lng: ubicacion.lng,
        terreno: {
          superficieM2: supUtil,
          superficieUtil: supUtil,
          superficieConstruida: parseFloat(terreno.superficieConstruida) || null,
          valorUnitario: metodo === "MANUAL" ? valorManual : valorUnitarioTerreno,
          frente: parseFloat(terreno.frente) || null,
          fondo: parseFloat(terreno.fondo) || null,
          formaLote: terreno.formaLote || null,
          esEsquina: terreno.esquina,
          tipoVia: terreno.tipoVia,
        },
        amenities: {
          habitaciones: parseInt(amenities.habitaciones) || null,
          banos: parseInt(amenities.banos) || null,
          cocheras: parseInt(amenities.cocheras) || null,
          ambientes: parseInt(amenities.ambientes) || null,
        },
        servicios: {
          luz: servicios.luz,
          agua: servicios.agua,
          alcantarillado: servicios.alcantarillado,
          gas: servicios.gas,
          otros: servicios.otros || null,
        },
        construcciones,
        factores: {
          factorUbicacion: parseFloat(factores.factorUbicacion) || 1,
          factorVia: parseFloat(factores.factorVia) || 1,
          factorFrente: parseFloat(factores.factorFrente) || 1,
          factorEsquina: parseFloat(factores.factorEsquina) || 1,
          factorMorfologico: parseFloat(factores.factorMorfologico) || 1,
          factorServicios: parseFloat(factores.factorServicios) || 1,
        },
        comparables: comparablesSel.map((c) => {
          const fc = factoresComparables[c.id]
          const num = (k: string) => {
            // Idéntico al preview: clamp al rango del factor (inválidos → 1)
            const raw = parseFloat(fc?.[k] ?? "1")
            if (!Number.isFinite(raw)) return 1
            const { min, max } = HOMOLOGACION_CONFIG.factores[FACTOR_CONFIG_KEY[k]]
            return Math.min(max, Math.max(min, raw))
          }
          return {
            direccion: c.direccion || c.nombre,
            precioOferta: c.precioUsd ?? 0,
            precioM2: c.precioM2 ?? 0,
            superficie: c.superficieUtil ?? c.superficieConstruida ?? 0,
            tipo: tipoComparable,
            lat: c.lat,
            lng: c.lng,
            distancia: c.distanciaMetros,
            factorUbicacion: num("factorUbicacion"),
            factorVia: num("factorVia"),
            factorFrente: num("factorFrente"),
            factorEsquina: num("factorEsquina"),
            factorMorfologico: num("factorMorfologico"),
            factorServicios: num("factorServicios"),
          }
        }),
        metodoCalculoTerreno: metodo,
        // Excepción sin comparables (solo VENTA): el servidor la anexa a las
        // observaciones del avalúo y queda documentada en el PDF.
        justificacionSinComparables:
          sinComparablesJustificado && justificacionSinComparables.trim() !== ""
            ? justificacionSinComparables.trim()
            : null,
        solicitante: datosGenerales.solicitante || null,
        propietario: datosGenerales.propietario || null,
        observaciones: datosGenerales.observaciones || null,
      }

      const res = await crearAvaluoAction(input)
      if (!res.success) {
        toast.error(res.error || "Error al crear el avalúo")
        setIsSubmitting(false)
        return
      }

      const detalle = res.data
      setCreatedCodigo(detalle.codigo)
      setCreatedId(detalle.id)
      // El avalúo se creó: el borrador ya no es necesario
      limpiarBorrador()

      // Subir TODOS los documentos del wizard en una sola tanda (una llamada).
      if (documentos.length > 0) {
        try {
          const { subirDocumentoAction } = await import("@/modules/documentos/actions")
          const fd = new FormData()
          fd.append("avaluoId", detalle.id)
          for (const d of documentos) {
            fd.append("file", d.file)
            fd.append("tipo", d.tipo)
            fd.append("descripcion", d.descripcion ?? "")
          }
          const resDoc = await subirDocumentoAction(fd)
          if (resDoc.success) {
            const fallidos = resDoc.data?.fallidos ?? []
            if (fallidos.length > 0) {
              const nombres = fallidos.map((f) => `${f.nombre} (${f.error})`).join(" · ")
              toast.warning(
                `Documentos: ${documentos.length - fallidos.length} subidos, ${fallidos.length} fallidos. Podés reintentarlos desde el detalle. Fallidos: ${nombres}`,
              )
            }
          } else {
            toast.warning(
              "Avalúo creado, pero los documentos no pudieron subirse. Podés subirlos desde el detalle.",
            )
          }
        } catch (docErr) {
          console.error("Error subiendo documentos del wizard:", docErr)
          toast.warning(
            "Avalúo creado, pero los documentos no pudieron subirse. Podés subirlos desde el detalle.",
          )
        }
      }

      // El PDF se genera desde la página de detalle (con todos los datos, mapas y fotos)
      setShowSuccessModal(true)
      setIsSubmitting(false)
    } catch (e) {
      const err = e as Error
      console.error("Error submit:", err)
      toast.error(err.message || "Error inesperado")
      setIsSubmitting(false)
    }
  }

  // El PDF completo se genera desde la página de detalle del avalúo.

  // ───────────── Render del paso actual ─────────────

  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="max-w-4xl mx-auto space-y-6">
            {/* CATEGORÍA */}
            <div>
              <h3 className="text-lg font-semibold text-white mb-3">Categoría</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                {categories.map((cat) => {
                  const Icon = cat.icon
                  const active = selectedCategory === cat.value
                  return (
                    <button
                      key={cat.value}
                      onClick={() => setSelectedCategory(cat.value)}
                      className={`p-3 sm:p-4 rounded-xl border-2 text-left transition-all ${
                        active
                          ? "border-primary bg-primary/10"
                          : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                      }`}
                    >
                      <Icon className={`w-5 h-5 sm:w-6 sm:h-6 mb-2 ${active ? "text-primary" : "text-slate-400"}`} />
                      <h3 className="text-white font-semibold text-sm mb-0.5">{cat.label}</h3>
                      <p className="text-[10px] text-slate-500 leading-tight">{cat.description}</p>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* OPERACIÓN */}
            <div>
              <h3 className="text-lg font-semibold text-white mb-3">Operación</h3>
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                {operations.map((op) => {
                  const active = selectedOperation === op.value
                  return (
                    <button
                      key={op.value}
                      onClick={() => setSelectedOperation(op.value)}
                      className={`p-3 sm:p-4 rounded-xl border-2 text-left transition-all ${
                        active ? "border-primary bg-primary/10" : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                      }`}
                    >
                      <h4 className="text-white font-semibold text-sm mb-0.5">{op.label}</h4>
                      <p className="text-[10px] text-slate-500 leading-tight">{op.description}</p>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* TIPO DE AVALÚO */}
            <div>
              <h3 className="text-lg font-semibold text-white mb-3">Tipo de avalúo</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                {tiposAvaluo.map((t) => {
                  const active = selectedTipoAvaluo === t.value
                  return (
                    <button
                      key={t.value}
                      onClick={() => setSelectedTipoAvaluo(t.value)}
                      className={`p-3 sm:p-4 rounded-xl border-2 text-left transition-all ${
                        active ? "border-primary bg-primary/10" : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
                      }`}
                    >
                      <h4 className="text-white font-semibold text-sm mb-0.5">{t.label}</h4>
                      <p className="text-[10px] text-slate-400 leading-tight">
                        {descuentoTipoAvaluo(t.value, configAvaluo)}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        )

      case 2:
        return (
          <div className="max-w-4xl mx-auto">
            <MapaUbicacion
              lat={ubicacion.lat}
              lng={ubicacion.lng}
              direccion={ubicacion.direccion}
              zona={ubicacion.zona}
              onChange={(u) => setUbicacion(u)}
            />
          </div>
        )

      case 3:
        return (
          <div className="max-w-4xl mx-auto">
            <Card className="border-2 border-slate-800 bg-slate-900/50">
              <div className="p-4 sm:p-6 space-y-4">
                <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                  <Ruler className="w-5 h-5 text-primary" />
                  Superficies y medidas
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-400">
                      Superficie útil (terreno total) m² *
                    </Label>
                    <Input
                      type="number"
                      value={terreno.superficieUtil}
                      onChange={(e) => setTerreno({ ...terreno, superficieUtil: e.target.value })}
                      className="bg-slate-800 border-slate-700 text-white"
                      placeholder="300"
                    />
                    <p className="text-[10px] text-slate-500">Todos los m² del lote</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-400">
                      Superficie construida m²
                    </Label>
                    <Input
                      type="number"
                      value={terreno.superficieConstruida}
                      onChange={(e) => setTerreno({ ...terreno, superficieConstruida: e.target.value })}
                      className="bg-slate-800 border-slate-700 text-white"
                      placeholder="200"
                    />
                    <p className="text-[10px] text-slate-500">m² edificados (ej: 300 totales, 200 construidos)</p>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-400">Frente (m)</Label>
                    <Input
                      type="number"
                      value={terreno.frente}
                      onChange={(e) => setTerreno({ ...terreno, frente: e.target.value })}
                      className="bg-slate-800 border-slate-700 text-white"
                      placeholder="10"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-400">Fondo (m)</Label>
                    <Input
                      type="number"
                      value={terreno.fondo}
                      onChange={(e) => setTerreno({ ...terreno, fondo: e.target.value })}
                      className="bg-slate-800 border-slate-700 text-white"
                      placeholder="30"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-400">Forma del lote</Label>
                    <Select
                      value={terreno.formaLote}
                      onValueChange={(v) => setTerreno({ ...terreno, formaLote: v })}
                    >
                      <SelectTrigger className="bg-slate-800 border-slate-700 text-white h-10">
                        <span className="text-white text-sm">
                          {terreno.formaLote
                            ? (FORMAS_LOTE.find((x) => x.value === terreno.formaLote)?.label ?? terreno.formaLote)
                            : "Seleccionar..."}
                        </span>
                      </SelectTrigger>
                      <SelectContent className="bg-slate-800 border-slate-700">
                        {FORMAS_LOTE.map((x) => (
                          <SelectItem key={x.value} value={x.value} className="text-white focus:bg-slate-700">
                            {x.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-400">Tipo de vía</Label>
                    <Select
                      value={terreno.tipoVia}
                      onValueChange={(v) => setTerreno({ ...terreno, tipoVia: v })}
                    >
                      <SelectTrigger className="bg-slate-800 border-slate-700 text-white h-10">
                        <span className="text-white text-sm">
                          {TIPOS_VIA.find((x) => x.value === terreno.tipoVia)?.label ?? terreno.tipoVia}
                        </span>
                      </SelectTrigger>
                      <SelectContent className="bg-slate-800 border-slate-700">
                        {TIPOS_VIA.map((x) => (
                          <SelectItem key={x.value} value={x.value} className="text-white focus:bg-slate-700">
                            {x.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={terreno.esquina}
                    onChange={(e) => setTerreno({ ...terreno, esquina: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-700 bg-slate-800 text-primary focus:ring-primary"
                  />
                  <span className="text-sm text-slate-300">Es un lote de esquina</span>
                </label>

                <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3">
                  <p className="text-xs text-blue-200">
                    {selectedOperation === "VENTA"
                      ? "El valor del m² del terreno se calculará en el paso 8 con comparables de mercado (obligatorio entre 1 y 4 para VENTA). Si la zona no tiene comparables, podrás activar una excepción justificada y usar el valor manual."
                      : "El valor del m² del terreno se calculará en el paso 8 (Comparables). Si no agregás comparables, se usará el valor unitario manual."}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs text-slate-400">
                    Valor unitario manual del terreno (USD/m²) — solo si no hay comparables
                  </Label>
                  <Input
                    type="number"
                    value={terreno.valorUnitarioManual}
                    onChange={(e) => setTerreno({ ...terreno, valorUnitarioManual: e.target.value })}
                    className="bg-slate-800 border-slate-700 text-white"
                    placeholder="Se ignora si hay comparables"
                  />
                </div>
              </div>
            </Card>
          </div>
        )

      case 4:
        return (
          <div className="max-w-4xl mx-auto space-y-4">
            <Card className="border-2 border-slate-800 bg-slate-900/50">
              <div className="p-4 sm:p-6">
                <h3 className="text-base font-semibold text-white mb-3 flex items-center gap-2">
                  <Home className="w-5 h-5 text-primary" />
                  Comodidades (informativo)
                </h3>
                <p className="text-xs text-slate-500 mb-4">
                  Estos datos no afectan el cálculo del avalúo. Van al PDF como información descriptiva.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-400">Habitaciones</Label>
                    <Input
                      type="number"
                      min="0"
                      value={amenities.habitaciones}
                      onChange={(e) => setAmenities({ ...amenities, habitaciones: e.target.value })}
                      className="bg-slate-800 border-slate-700 text-white"
                      placeholder="3"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-400">Baños</Label>
                    <Input
                      type="number"
                      min="0"
                      value={amenities.banos}
                      onChange={(e) => setAmenities({ ...amenities, banos: e.target.value })}
                      className="bg-slate-800 border-slate-700 text-white"
                      placeholder="2"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-400">Cocheras</Label>
                    <Input
                      type="number"
                      min="0"
                      value={amenities.cocheras}
                      onChange={(e) => setAmenities({ ...amenities, cocheras: e.target.value })}
                      className="bg-slate-800 border-slate-700 text-white"
                      placeholder="1"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-400">Ambientes</Label>
                    <Input
                      type="number"
                      min="0"
                      value={amenities.ambientes}
                      onChange={(e) => setAmenities({ ...amenities, ambientes: e.target.value })}
                      className="bg-slate-800 border-slate-700 text-white"
                      placeholder="5"
                    />
                  </div>
                </div>
              </div>
            </Card>

            <Card className="border-2 border-slate-800 bg-slate-900/50">
              <div className="p-4 sm:p-6">
                <h3 className="text-base font-semibold text-white mb-3 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-primary" />
                  Servicios básicos
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {([
                    { key: "luz", label: "Luz eléctrica" },
                    { key: "agua", label: "Agua potable" },
                    { key: "alcantarillado", label: "Alcantarillado" },
                    { key: "gas", label: "Gas domiciliario" },
                  ] as const).map((s) => (
                    <label
                      key={s.key}
                      className={`flex items-center gap-2 p-3 rounded-lg border cursor-pointer transition-colors ${
                        servicios[s.key]
                          ? "bg-emerald-500/10 border-emerald-500/40"
                          : "bg-slate-800/40 border-slate-700"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={servicios[s.key]}
                        onChange={(e) => setServicios({ ...servicios, [s.key]: e.target.checked })}
                        className="w-4 h-4 rounded border-slate-700 bg-slate-800 text-primary"
                      />
                      <span className={`text-sm ${servicios[s.key] ? "text-emerald-300" : "text-slate-300"}`}>
                        {s.label}
                      </span>
                    </label>
                  ))}
                </div>
                <div className="mt-3 space-y-1.5">
                  <Label className="text-xs text-slate-400">Otros servicios</Label>
                  <Input
                    type="text"
                    value={servicios.otros}
                    onChange={(e) => setServicios({ ...servicios, otros: e.target.value })}
                    className="bg-slate-800 border-slate-700 text-white"
                    placeholder="Internet, alcantarilla pluvial, etc."
                  />
                </div>
              </div>
            </Card>
          </div>
        )

      case 5:
        return (
          <div className="max-w-4xl mx-auto space-y-4">
            <DocumentosWizard documentos={documentos} onChange={setDocumentos} />

            <Card className="border-2 border-slate-800 bg-slate-900/50">
              <div className="p-4 sm:p-6 space-y-4">
                <h3 className="text-base font-semibold text-white flex items-center gap-2">
                  <FileText className="w-5 h-5 text-primary" />
                  Datos del avalúo
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-400">Solicitante</Label>
                    <Input
                      value={datosGenerales.solicitante}
                      onChange={(e) => setDatosGenerales({ ...datosGenerales, solicitante: e.target.value })}
                      className="bg-slate-800 border-slate-700 text-white"
                      placeholder="Ej: Banco Unión"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-slate-400">Propietario</Label>
                    <Input
                      value={datosGenerales.propietario}
                      onChange={(e) => setDatosGenerales({ ...datosGenerales, propietario: e.target.value })}
                      className="bg-slate-800 border-slate-700 text-white"
                      placeholder="Nombre del propietario"
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label className="text-xs text-slate-400">Observaciones</Label>
                    <Input
                      value={datosGenerales.observaciones}
                      onChange={(e) => setDatosGenerales({ ...datosGenerales, observaciones: e.target.value })}
                      className="bg-slate-800 border-slate-700 text-white"
                      placeholder="Observaciones adicionales"
                    />
                  </div>
                </div>
              </div>
            </Card>
          </div>
        )

      case 6:
        return (
          <div className="max-w-4xl mx-auto space-y-4">
            <TablaReposicion
              categoriaSel={tieneConstruccion ? (construccion.categoria as CategoriaConstructiva) || "" : ""}
              estadoSel={tieneConstruccion ? (construccion.estado as EstadoConservacion) || "" : ""}
              valorUnitarioActual={valorUnitarioConstruccion}
            />

            <Card className="border-2 border-slate-800 bg-slate-900/50">
              <div className="p-4 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-white flex items-center gap-2">
                    <Building2 className="w-5 h-5 text-primary" />
                    Construcción
                  </h3>
                  <label className="flex items-center gap-2 cursor-pointer text-sm">
                    <input
                      type="checkbox"
                      checked={!tieneConstruccion}
                      onChange={(e) => setTieneConstruccion(!e.target.checked)}
                      className="w-4 h-4 rounded border-slate-700 bg-slate-800 text-primary"
                    />
                    <span className="text-slate-300">Terreno puro (sin construcción)</span>
                  </label>
                </div>

                {tieneConstruccion ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs text-slate-400">Tipo</Label>
                        <Input
                          type="text"
                          value={construccion.tipo}
                          onChange={(e) => setConstruccion({ ...construccion, tipo: e.target.value })}
                          className="bg-slate-800 border-slate-700 text-white"
                          placeholder="Principal"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs text-slate-400">Año de construcción *</Label>
                        <Input
                          type="number"
                          min="1900"
                          max={new Date().getFullYear()}
                          value={construccion.anoConstruccion}
                          onChange={(e) => setConstruccion({ ...construccion, anoConstruccion: e.target.value })}
                          className="bg-slate-800 border-slate-700 text-white"
                          placeholder="2010"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs text-slate-400">Estado conservación *</Label>
                        <Select
                          value={construccion.estado}
                          onValueChange={(v) => setConstruccion({ ...construccion, estado: v })}
                        >
                          <SelectTrigger className="bg-slate-800 border-slate-700 text-white h-10">
                            <span className="text-white text-sm">
                              {construccion.estado
                                ? (ESTADOS_CONSERV.find((x) => x.value === construccion.estado)?.label ?? construccion.estado)
                                : "Seleccionar..."}
                            </span>
                          </SelectTrigger>
                          <SelectContent className="bg-slate-800 border-slate-700">
                            {ESTADOS_CONSERV.map((x) => (
                              <SelectItem key={x.value} value={x.value} className="text-white focus:bg-slate-700">
                                {x.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs text-slate-400">Categoría *</Label>
                        <Select
                          value={construccion.categoria}
                          onValueChange={(v) => setConstruccion({ ...construccion, categoria: v })}
                        >
                          <SelectTrigger className="bg-slate-800 border-slate-700 text-white h-10">
                            <span className="text-white text-sm">
                              {construccion.categoria
                                ? (CATEGORIAS_CONSTR.find((x) => x.value === construccion.categoria)?.label ?? construccion.categoria)
                                : "Seleccionar..."}
                            </span>
                          </SelectTrigger>
                          <SelectContent className="bg-slate-800 border-slate-700">
                            {CATEGORIAS_CONSTR.map((x) => (
                              <SelectItem key={x.value} value={x.value} className="text-white focus:bg-slate-700">
                                {x.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs text-slate-400">Superficie construida (m²) *</Label>
                        <Input
                          type="number"
                          value={construccion.superficieM2}
                          onChange={(e) => setConstruccion({ ...construccion, superficieM2: e.target.value })}
                          className="bg-slate-800 border-slate-700 text-white"
                          placeholder="200"
                        />
                      </div>
                    </div>

                    {valorUnitarioConstruccion != null && construccion.superficieM2 && (
                      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3">
                        <p className="text-xs text-emerald-300">Valor de la construcción</p>
                        <p className="text-xl font-bold text-white">
                          ${valorConstruccion.toLocaleString()}
                          <span className="text-xs text-slate-500 font-normal">
                            {" "}(USD {valorUnitarioConstruccion.toLocaleString()}/m² × {construccion.superficieM2} m²)
                          </span>
                        </p>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="bg-slate-800/30 border border-slate-700 rounded-lg p-4 text-center">
                    <p className="text-sm text-slate-400">
                      Avalúo de terreno puro. No se calculará valor de construcción.
                    </p>
                  </div>
                )}
              </div>
            </Card>
          </div>
        )

      case 7:
        return (
          <div className="max-w-4xl mx-auto">
            <Card className="border-2 border-slate-800 bg-slate-900/50">
              <div className="p-4 sm:p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-white flex items-center gap-2">
                    <Calculator className="w-5 h-5 text-primary" />
                    Factores de homologación del sujeto
                  </h3>
                  <p className="text-xs text-slate-500">Rango por factor: 0.80 - 1.50</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {FACTORES_LABELS.map((f) => {
                    const cfg = HOMOLOGACION_CONFIG.factores[FACTOR_CONFIG_KEY[f.key]]
                    return (
                      <div key={f.key} className="space-y-1.5">
                        <Label className="text-xs text-slate-400">{f.label}</Label>
                        <Input
                          type="number"
                          step="0.01"
                          min={cfg.min}
                          max={cfg.max}
                          value={factores[f.key]}
                          onChange={(e) => {
                            const v = parseFloat(e.target.value)
                            if (!Number.isNaN(v)) {
                              const clamped = Math.min(cfg.max, Math.max(cfg.min, v))
                              setFactores({ ...factores, [f.key]: String(clamped) })
                            } else {
                              setFactores({ ...factores, [f.key]: e.target.value })
                            }
                          }}
                          className="bg-slate-800 border-slate-700 text-white"
                        />
                        <p className="text-[10px] text-slate-500">
                          {f.descripcion} · rango {cfg.min} - {cfg.max}
                        </p>
                      </div>
                    )
                  })}
                </div>

                <div className="bg-primary/10 border border-primary/30 rounded-lg p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-slate-400">Factor total (multiplicación)</p>
                      <p className="text-2xl font-bold text-primary">{factorTotal.toFixed(4)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500">Rango válido por factor</p>
                      <p className="text-sm text-slate-300">según configuración</p>
                    </div>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        )

      case 8:
        return (
          <div className="max-w-5xl mx-auto space-y-4">
            <ComparablesMapa
              sujetoLat={ubicacion.lat}
              sujetoLng={ubicacion.lng}
              categoria={selectedCategory}
              operacion={selectedOperation}
              seleccionados={comparablesSel}
              onSeleccionChange={handleComparablesChange}
              maxSeleccion={comparablesExigidos ? MAX_COMPARABLES_VENTA : undefined}
            />

            {comparablesSel.length > 0 && (
              <Card className="border-2 border-slate-800 bg-slate-900/50">
                <div className="p-4 sm:p-6 space-y-3">
                  <div>
                    <h4 className="text-sm font-semibold text-white">Factores de homologación por comparable</h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Ajustá los factores según las condiciones reales de cada comparable (avenida, esquina,
                      servicios…). Todos precargados en 1 = sin ajuste respecto a tu inmueble.
                    </p>
                  </div>
                  <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                    {comparablesSel.map((c) => {
                      const vh = vhComparables.find((v) => v.id === c.id)
                      return (
                        <div key={c.id} className="bg-slate-800/40 rounded-lg p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-medium text-white truncate">{c.nombre}</p>
                            <span className="text-xs text-slate-400 shrink-0">
                              PU ${c.precioM2?.toFixed(2)} → Vh{" "}
                              <span className="text-cyan-300 font-semibold">
                                ${vh?.vh != null ? vh.vh.toFixed(2) : "—"}/m²
                              </span>
                            </span>
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                            {FACTORES_LABELS.map((f) => {
                              const { min, max } = HOMOLOGACION_CONFIG.factores[FACTOR_CONFIG_KEY[f.key]]
                              return (
                                <div key={f.key} className="space-y-0.5">
                                  <Label className="text-[10px] text-slate-500">{f.label.split(" - ")[1]}</Label>
                                  <input
                                    type="number"
                                    step="0.05"
                                    min={min}
                                    max={max}
                                    value={factoresComparables[c.id]?.[f.key] ?? "1"}
                                    onChange={(e) =>
                                      setFactoresComparables((prev) => ({
                                        ...prev,
                                        [c.id]: { ...prev[c.id], [f.key]: e.target.value },
                                      }))
                                    }
                                    className="w-full h-8 px-1.5 bg-slate-900 border border-slate-700 rounded text-xs text-white focus:border-cyan-500 focus:outline-none"
                                  />
                                </div>
                              )
                            })}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </Card>
            )}

            {comparablesSel.length === 0 ? (
              comparablesExigidos ? (
                <Card className={`border-2 ${sinComparablesJustificado ? "border-amber-500/30 bg-amber-500/5" : "border-red-500/40 bg-red-500/5"}`}>
                  <div className="p-4 sm:p-6 space-y-3">
                    <h4 className={`text-sm font-semibold ${sinComparablesJustificado ? "text-amber-300" : "text-red-300"}`}>
                      Comparables obligatorios para VENTA
                    </h4>
                    <p className="text-xs text-amber-200/90">
                      Un avalúo de VENTA necesita entre {MIN_COMPARABLES_VENTA} y {MAX_COMPARABLES_VENTA} comparables de
                      mercado para calcular el valor del terreno. Ampliá el radio de búsqueda arriba o, si la zona
                      realmente no tiene comparables, activá la excepción:
                    </p>

                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sinComparablesJustificado}
                        onChange={(e) => {
                          setSinComparablesJustificado(e.target.checked)
                          if (!e.target.checked) setJustificacionSinComparables("")
                        }}
                        className="mt-0.5 w-4 h-4 rounded border-slate-700 bg-slate-800 text-primary focus:ring-primary"
                      />
                      <span className="text-sm text-slate-300">
                        No hay comparables disponibles en la zona (usar valor manual con justificación)
                      </span>
                    </label>

                    {sinComparablesJustificado && (
                      <div className="space-y-2">
                        <div className="space-y-1.5">
                          <Label className="text-xs text-slate-400">
                            Justificación de la ausencia (mínimo {JUSTIFICACION_MIN_LEN} caracteres) *
                          </Label>
                          <textarea
                            value={justificacionSinComparables}
                            onChange={(e) => setJustificacionSinComparables(e.target.value)}
                            rows={3}
                            className="w-full bg-slate-800 border border-slate-700 rounded-md px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                            placeholder="Ej: zona rural sin propiedades similares registradas en un radio de 5 km"
                          />
                          <p
                            className={`text-[10px] ${
                              justificacionSinComparables.trim().length >= JUSTIFICACION_MIN_LEN
                                ? "text-emerald-400"
                                : "text-slate-500"
                            }`}
                          >
                            {justificacionSinComparables.trim().length}/{JUSTIFICACION_MIN_LEN} caracteres mínimos ·
                            se anexa a las observaciones del avalúo (visible en el PDF)
                          </p>
                        </div>
                        <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded p-2">
                          El terreno se valorará con el valor unitario manual del paso 3 (
                          {terreno.valorUnitarioManual || "—"} USD/m²)
                          {!(parseFloat(terreno.valorUnitarioManual) > 0) &&
                            " — cargá el valor manual en el paso 3 o el terreno quedará en $0"}
                        </p>
                      </div>
                    )}
                  </div>
                </Card>
              ) : (
                <Card className="border-2 border-blue-500/30 bg-blue-500/5">
                  <div className="p-4 sm:p-6">
                    <h4 className="text-sm font-semibold text-blue-300 mb-2">
                      Sin comparables seleccionados
                    </h4>
                    <p className="text-xs text-blue-200">
                      Se usará el valor unitario manual del paso 3 ({terreno.valorUnitarioManual || "—"} USD/m²).
                      Agregá comparables si querés un cálculo automático basado en el mercado.
                    </p>
                  </div>
                </Card>
              )
            ) : (
              <Card className="border-2 border-slate-800 bg-slate-900/50">
                <div className="p-4 sm:p-6 space-y-3">
                  <h4 className="text-sm font-semibold text-white">Resumen del cálculo</h4>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-slate-800/50 rounded-lg p-3">
                      <p className="text-xs text-slate-500">Comparables</p>
                      <p className="text-lg font-semibold text-white">{comparablesSel.length}</p>
                    </div>
                    <div className="bg-slate-800/50 rounded-lg p-3">
                      <p className="text-xs text-slate-500">PU promedio simple</p>
                      <p className="text-lg font-semibold text-white">
                        ${promedioSimpleComparables.toFixed(2)}
                        <span className="text-xs text-slate-500">/m²</span>
                      </p>
                    </div>
                    <div className="bg-slate-800/50 rounded-lg p-3">
                      <p className="text-xs text-slate-500">PU promedio homogéneo</p>
                      <p className="text-lg font-semibold text-white">
                        ${promedioHomogeneoComparables != null ? promedioHomogeneoComparables.toFixed(2) : "—"}
                        <span className="text-xs text-slate-500">/m²</span>
                      </p>
                    </div>
                    <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-3">
                      <p className="text-xs text-emerald-300">Valor unitario final</p>
                      <p className="text-lg font-bold text-emerald-300">
                        ${valorUnitarioTerreno.toFixed(2)}
                        <span className="text-xs text-slate-400">/m²</span>
                      </p>
                    </div>
                  </div>

                  {selectedOperation === "ALQUILER" && (
                    <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded p-2">
                      Avalúo de ALQUILER: los comparables de renta documentan la renta del inmueble,
                      pero el TERRENO se valora con el valor unitario manual (paso 3).
                    </p>
                  )}

                  <div className="bg-slate-800/30 rounded-lg p-3 text-xs text-slate-400">
                    {metodoTerrenoEfectivo === "MANUAL"
                      ? `Valor manual ${terreno.valorUnitarioManual || "—"} USD/m² (el terreno se valora manualmente)`
                      : metodoTerrenoEfectivo === "HOMOLOGEO"
                        ? `Promedio homogéneo ${(promedioHomogeneoComparables ?? 0).toFixed(2)} × factor sujeto (${factorTotal.toFixed(4)}) = ${valorUnitarioTerreno.toFixed(2)} USD/m²`
                        : `Promedio simple ${promedioSimpleComparables.toFixed(2)} × factor sujeto (${factorTotal.toFixed(4)}) = ${valorUnitarioTerreno.toFixed(2)} USD/m²`}
                    <br />
                    Superficie útil {terreno.superficieUtil || 0} m² × {valorUnitarioTerreno.toFixed(2)} = ${valorTerreno.toLocaleString()}
                  </div>

                  <div>
                    <Label className="text-xs text-slate-400">Método de cálculo a utilizar</Label>
                    <div className="flex gap-2 mt-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setMetodoCalculo("SIMPLE")}
                        disabled={selectedOperation === "ALQUILER"}
                        className={`px-3 py-2 rounded text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed ${
                          metodoTerrenoEfectivo === "SIMPLE" ? "bg-primary text-white" : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        Promedio simple
                      </button>
                      <button
                        type="button"
                        onClick={() => setMetodoCalculo("HOMOLOGEO")}
                        disabled={selectedOperation === "ALQUILER"}
                        className={`px-3 py-2 rounded text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed ${
                          metodoTerrenoEfectivo === "HOMOLOGEO" ? "bg-primary text-white" : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        Promedio homogéneo
                      </button>
                      <button
                        type="button"
                        onClick={() => setMetodoCalculo("MANUAL")}
                        className={`px-3 py-2 rounded text-xs font-medium ${
                          metodoTerrenoEfectivo === "MANUAL" ? "bg-primary text-white" : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        Manual ({terreno.valorUnitarioManual || "—"} USD/m²)
                      </button>
                    </div>
                  </div>
                </div>
              </Card>
            )}
          </div>
        )

      case 9:
        return (
          <div className="max-w-4xl mx-auto">
            <Card className="border-2 border-slate-800 bg-slate-900/50">
              <div className="p-4 sm:p-6">
                <div className="flex items-start gap-3">
                  <RadarIcon className="w-8 h-8 text-cyan-400 shrink-0 mt-1" />
                  <div className="space-y-2">
                    <h3 className="text-base font-semibold text-white">Radar de equipamientos</h3>
                    <p className="text-sm text-slate-400">
                      El análisis de equipamientos (hospitales, colegios, parques, bancos, etc.) se genera automáticamente
                      <span className="text-white font-medium"> después de crear el avalúo</span>, en la página de detalle,
                      consultando OpenStreetMap.
                    </p>
                    <p className="text-xs text-slate-500">
                      Esta información se incluirá en el PDF cuando lo generes o regeneres desde el detalle.
                    </p>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        )

      case 10:
        return (
          <div className="max-w-4xl mx-auto space-y-4">
            <Card className="border-2 border-slate-800 bg-slate-900/50">
              <div className="p-4 sm:p-6">
                <h3 className="text-lg font-semibold text-white mb-4">Resumen del avalúo</h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
                  <div className="bg-slate-800/40 rounded p-3">
                    <p className="text-xs text-slate-500">Categoría</p>
                    <p className="text-sm font-medium text-white">
                      {categories.find((c) => c.value === selectedCategory)?.label ?? "—"}
                    </p>
                  </div>
                  <div className="bg-slate-800/40 rounded p-3">
                    <p className="text-xs text-slate-500">Operación / Tipo</p>
                    <p className="text-sm font-medium text-white">
                      {operations.find((o) => o.value === selectedOperation)?.label ?? "—"} ·{" "}
                      {tiposAvaluo.find((t) => t.value === selectedTipoAvaluo)?.label ?? "—"}
                    </p>
                  </div>
                  <div className="bg-slate-800/40 rounded p-3 sm:col-span-2">
                    <p className="text-xs text-slate-500">Ubicación</p>
                    <p className="text-sm font-medium text-white">
                      {ubicacion.direccion || "Sin dirección"} · {ubicacion.zona || "Sin zona"}
                    </p>
                    {ubicacion.lat != null && (
                      <p className="text-[10px] text-slate-500 font-mono">
                        {ubicacion.lat.toFixed(5)}, {ubicacion.lng?.toFixed(5)}
                      </p>
                    )}
                  </div>
                  <div className="bg-slate-800/40 rounded p-3">
                    <p className="text-xs text-slate-500">Superficie útil</p>
                    <p className="text-sm font-medium text-white">{terreno.superficieUtil || "—"} m²</p>
                  </div>
                  <div className="bg-slate-800/40 rounded p-3">
                    <p className="text-xs text-slate-500">Superficie construida</p>
                    <p className="text-sm font-medium text-white">{terreno.superficieConstruida || "—"}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between bg-slate-800/40 rounded p-3">
                    <span className="text-sm text-slate-400">Valor del terreno</span>
                    <span className="text-base font-semibold text-white">
                      ${valorTerreno.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-slate-800/40 rounded p-3">
                    <span className="text-sm text-slate-400">Valor de la construcción</span>
                    <span className="text-base font-semibold text-white">
                      ${valorConstruccion.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex items-center justify-between bg-primary/10 border border-primary/30 rounded p-3">
                    <span className="text-sm text-primary font-medium">
                      Valor final ({tiposAvaluo.find((t) => t.value === selectedTipoAvaluo)?.label})
                    </span>
                    <span className="text-2xl font-bold text-primary">
                      ${valorSegunTipo.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                <div className="mt-4 text-xs text-slate-500 space-y-1">
                  <p>
                    Comparables: {comparablesSel.length} · Método: {comparablesSel.length === 0 ? "MANUAL" : metodoCalculo}
                  </p>
                  <p>Factor total: {factorTotal.toFixed(4)} · Documentos: {documentos.length}</p>
                  {comparablesExigidos && comparablesSel.length === 0 && (
                    <p className="text-amber-300">
                      Avalúo de VENTA sin comparables (excepción justificada): el terreno se valora con el valor manual
                      y la justificación queda anexada a las observaciones del PDF.
                    </p>
                  )}
                </div>
              </div>
            </Card>

            <Button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="w-full h-14 bg-emerald-600 hover:bg-emerald-700 text-white text-base font-semibold"
            >
              {isSubmitting ? (
                <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              ) : (
                <FileText className="w-5 h-5 mr-2" />
              )}
              {isSubmitting ? "Creando avalúo y generando PDF..." : "Crear y Generar PDF"}
            </Button>
          </div>
        )

      default:
        return null
    }
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div className="max-w-6xl mx-auto">
        {/* HEADER */}
        <div className="mb-6 sm:mb-8 space-y-1">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-[#FAB90E]">Crear Avalúo</h1>
          <p className="text-sm sm:text-base text-muted-foreground">
            Paso {currentStep} de {steps.length}: {steps[currentStep - 1].name}
          </p>
        </div>

        {/* STEPPER HORIZONTAL */}
        <div className="mb-6 sm:mb-8">
          <StepperHorizontal
            steps={steps}
            currentStep={currentStep}
            onStepClick={(id) => setCurrentStep(id)}
          />
        </div>

        {/* CONTENIDO DEL PASO */}
        {renderStep()}

        {/* NAVEGACIÓN */}
        <div className="mt-6 sm:mt-8 flex items-center justify-between">
          <Button
            onClick={() => setCurrentStep(Math.max(1, currentStep - 1))}
            disabled={currentStep === 1 || isSubmitting}
            variant="outline"
            className="border-slate-700 text-white hover:bg-slate-800"
          >
            <ChevronLeft className="w-4 h-4 mr-1" />
            Anterior
          </Button>

          {currentStep < steps.length ? (
            <Button
              onClick={() => setCurrentStep(Math.min(steps.length, currentStep + 1))}
              disabled={!canProceed(currentStep) || isSubmitting}
              className="bg-primary hover:bg-primary/90"
            >
              Siguiente
              <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          ) : (
            <div className="w-24" />
          )}
        </div>
      </div>

      {/* MODAL DE ÉXITO (compacto: sin scroll vertical ni horizontal) */}
      <Dialog open={showSuccessModal} onOpenChange={setShowSuccessModal}>
        <DialogContent className="max-w-md gap-3 p-5 sm:p-6">
          <DialogHeader>
            <div className="w-12 h-12 bg-emerald-500/10 rounded-full flex items-center justify-center mx-auto">
              <Check className="w-6 h-6 text-emerald-400" />
            </div>
            <DialogTitle className="text-center text-xl mt-2">¡Avalúo creado!</DialogTitle>
          </DialogHeader>
          <div className="text-center">
            <p className="text-xs text-slate-400">El código del avalúo es</p>
            <p className="text-xl font-bold text-white">{createdCodigo}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={() => {
                setShowSuccessModal(false)
                if (createdId) router.push(`/dashboard/avaluos/${createdId}`)
              }}
              className="bg-primary hover:bg-primary/90 col-span-2 text-xs sm:text-sm"
            >
              Ver detalle
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setShowSuccessModal(false)
                resetWizard()
              }}
              className="border-slate-700 text-white hover:bg-slate-800 text-xs sm:text-sm"
            >
              Crear otro
            </Button>
            <Button
              onClick={() => {
                setShowSuccessModal(false)
                router.push("/dashboard/avaluos")
              }}
              variant="ghost"
              className="text-slate-400 hover:text-white text-xs sm:text-sm"
            >
              Ir al listado
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
