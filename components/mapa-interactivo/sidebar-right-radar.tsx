"use client"

/**
 * Sidebar Derecho - Resultados del Radar (Drawer)
 * Se desliza desde la derecha con estilo drawer elegante.
 *
 * Pestañas:
 *  - Inmuebles: lista compacta de propiedades dentro del radio (promedio abajo).
 *  - Equipamientos: búsqueda en vivo (Overpass) de equipamientos dentro del
 *    MISMO radar; clic en uno → centra el mapa en él. No guarda en BD.
 *
 * El control del tamaño del radar (1km/2km, etc.) NO va aquí: se maneja
 * con RadarSizeControl flotante sobre el mapa.
 */

import { useState } from "react"
import {
  X,
  MapPin,
  Bed,
  Bath,
  Maximize,
  Navigation2,
  Settings,
  BarChart3,
  School,
  Loader2,
  Search,
  XCircle,
} from "lucide-react"
import { toast } from "@/components/ui/use-toast"
import type { Property } from "./mock-data"
import { buscarEquipamientosZonaAction } from "@/modules/radar/actions"

export interface SidebarRightRadarProps {
  isOpen: boolean
  onClose: () => void
  results: Property[]
  /** Centro actual del radar (para consultar equipamientos en vivo) */
  radarCentro: { lat: number; lng: number } | null
  /** Radio actual del radar en metros */
  radioMetros: number
  /** Centra/hace zoom en el mapa sobre una coordenada (click en equipamiento) */
  onCentrarPunto?: (lat: number, lng: number) => void
  /** Permite volver al modo configuración del radar (mover/resize). */
  onReconfigureRadar?: () => void
}

type Pestana = "inmuebles" | "equipamientos"

interface EquipamientoZonaUI {
  tipo: string
  tipoLabel: string
  nombre: string
  distancia: number
  lat: number
  lng: number
}

/** Colores por tipo (misma paleta de la leyenda del sistema) */
const COLOR_TIPO: Record<string, string> = {
  HOSPITAL: "#dc2626",
  CLINICA: "#ea580c",
  UNIVERSIDAD: "#7c3aed",
  COLEGIO: "#2563eb",
  MERCADO: "#ca8a04",
  PARQUE: "#16a34a",
  BANCO: "#0891b2",
  IGLESIA: "#c026d3",
  TRANSPORTE: "#475569",
  CENTRO_COMERCIAL: "#db2777",
  ENTIDAD_PUBLICA: "#0d9488",
}

export function SidebarRightRadar({
  isOpen,
  onClose,
  results,
  radarCentro,
  radioMetros,
  onCentrarPunto,
  onReconfigureRadar,
}: SidebarRightRadarProps) {
  const promedio = calcularPromedio(results)
  const [pestana, setPestana] = useState<Pestana>("inmuebles")
  const [equipamientos, setEquipamientos] = useState<EquipamientoZonaUI[] | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [tipoFiltro, setTipoFiltro] = useState<string | null>(null)

  /** Consulta Overpass con el centro/radio actuales del radar */
  const buscarEquipamientos = async () => {
    if (!radarCentro || buscando) return
    setBuscando(true)
    try {
      const res = await buscarEquipamientosZonaAction(radarCentro.lat, radarCentro.lng, radioMetros)
      if (res.success && res.data) {
        setEquipamientos(res.data)
      } else {
        toast.error("Error al buscar equipamientos", res.error)
      }
    } catch (e) {
      console.error("Error buscando equipamientos de zona:", e)
      toast.error("No se pudieron consultar los equipamientos")
    } finally {
      setBuscando(false)
    }
  }

  const contarPorTipo = (lista: EquipamientoZonaUI[]): Array<{ tipo: string; label: string; n: number }> => {
    const mapa = new Map<string, { label: string; n: number }>()
    lista.forEach((e) => {
      const prev = mapa.get(e.tipo)
      if (prev) prev.n += 1
      else mapa.set(e.tipo, { label: e.tipoLabel, n: 1 })
    })
    return Array.from(mapa.entries())
      .map(([tipo, v]) => ({ tipo, label: v.label, n: v.n }))
      .sort((a, b) => b.n - a.n)
  }

  const listaFiltrada = (equipamientos ?? []).filter(
    (e) => !tipoFiltro || e.tipo === tipoFiltro,
  )

  return (
    <>
      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[1999] transition-opacity"
          onClick={onClose}
        />
      )}

      {/* Sidebar - Drawer estilo */}
      <div
        className={`
          fixed top-0 right-0 h-full z-[2000] bg-white shadow-2xl
          transition-transform duration-300 ease-in-out flex flex-col
          w-[80vw] max-w-[340px] md:w-[400px]
          ${isOpen ? "translate-x-0" : "translate-x-full"}
        `}
      >
        {/* Header */}
        <div className="shrink-0 bg-gradient-to-r from-cyan-500 to-blue-600 text-white p-4 flex items-center justify-between z-10">
          <div>
            <h2 className="text-xl font-bold flex items-center gap-2">
              <Navigation2 className="w-6 h-6" />
              Radar
            </h2>
            <p className="text-sm text-cyan-100">Radio de {radioMetros} m</p>
          </div>
          <div className="flex items-center gap-2">
            {onReconfigureRadar && (
              <button
                onClick={onReconfigureRadar}
                className="p-2 hover:bg-white/20 rounded-full transition-colors"
                title="Ajustar radar"
              >
                <Settings className="w-5 h-5" />
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2 hover:bg-white/20 rounded-full transition-colors"
              aria-label="Cerrar resultados"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Pestañas */}
        <div className="shrink-0 grid grid-cols-2 border-b border-gray-200">
          <button
            onClick={() => setPestana("inmuebles")}
            className={`py-3 text-sm font-semibold transition-colors ${
              pestana === "inmuebles"
                ? "text-blue-600 border-b-2 border-blue-600 bg-blue-50/50"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Inmuebles ({results.length})
          </button>
          <button
            onClick={() => setPestana("equipamientos")}
            className={`py-3 text-sm font-semibold transition-colors ${
              pestana === "equipamientos"
                ? "text-emerald-600 border-b-2 border-emerald-600 bg-emerald-50/50"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            Equipamientos{equipamientos ? ` (${equipamientos.length})` : ""}
          </button>
        </div>

        {/* Contenido según pestaña */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {pestana === "inmuebles" ? (
            <>
              {results.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <MapPin className="w-8 h-8 text-gray-400" />
                  </div>
                  <p className="text-gray-600 font-medium">No se encontraron propiedades</p>
                  <p className="text-sm text-gray-500 mt-1">Probá con un radio mayor</p>
                </div>
              ) : (
                results.map((property) => (
                  <PropertyCardCompact key={property.id} property={property} />
                ))
              )}
            </>
          ) : (
            <>
              {/* Botón de consulta: Overpass se consulta explícitamente */}
              <div className="flex items-center gap-2 mb-2">
                <button
                  onClick={buscarEquipamientos}
                  disabled={buscando || !radarCentro}
                  className="flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  {buscando ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Consultando OpenStreetMap...
                    </>
                  ) : (
                    <>
                      <Search className="w-4 h-4" />
                      Buscar equipamientos en el radio
                    </>
                  )}
                </button>
                {equipamientos && !buscando && (
                  <button
                    onClick={() => {
                      setEquipamientos(null)
                      setTipoFiltro(null)
                    }}
                    title="Limpiar resultados"
                    className="p-2.5 rounded-lg border border-gray-200 text-gray-500 hover:text-red-500 hover:border-red-200 transition-colors"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                )}
              </div>

              {!equipamientos && !buscando && (
                <div className="text-center py-10 px-4">
                  <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mx-auto mb-4">
                    <School className="w-8 h-8 text-emerald-400" />
                  </div>
                  <p className="text-gray-600 font-medium">Equipamientos cercanos</p>
                  <p className="text-sm text-gray-500 mt-1">
                    Consulta colegios, hospitales, parques y más dentro del radio del radar
                    (datos reales de OpenStreetMap).
                  </p>
                </div>
              )}

              {buscando && equipamientos === null && (
                <div className="space-y-2">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="h-16 rounded-xl bg-gray-100 animate-pulse" />
                  ))}
                </div>
              )}

              {equipamientos && equipamientos.length === 0 && (
                <div className="text-center py-10">
                  <p className="text-gray-600 font-medium">Sin equipamientos en el radio</p>
                  <p className="text-sm text-gray-500 mt-1">Probá con un radio mayor</p>
                </div>
              )}

              {equipamientos && equipamientos.length > 0 && (
                <>
                  {/* Conteo por tipo (chips de filtro) */}
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    <button
                      onClick={() => setTipoFiltro(null)}
                      className={`px-2 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                        tipoFiltro === null
                          ? "bg-slate-800 text-white border-slate-800"
                          : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      Todos: {equipamientos.length}
                    </button>
                    {contarPorTipo(equipamientos).map(({ tipo, label, n }) => (
                      <button
                        key={tipo}
                        onClick={() => setTipoFiltro(tipoFiltro === tipo ? null : tipo)}
                        className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-[11px] font-semibold border transition-colors ${
                          tipoFiltro === tipo
                            ? "bg-slate-800 text-white border-slate-800"
                            : "bg-white text-gray-600 border-gray-200 hover:bg-gray-50"
                        }`}
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ background: COLOR_TIPO[tipo] ?? "#475569" }}
                        />
                        {label}: {n}
                      </button>
                    ))}
                  </div>

                  {/* Lista ordenada por distancia */}
                  {listaFiltrada.map((e, i) => (
                    <button
                      key={`${e.tipo}-${e.nombre}-${i}`}
                      onClick={() => onCentrarPunto?.(e.lat, e.lng)}
                      className="w-full text-left bg-white border border-gray-200 rounded-xl p-3 hover:border-emerald-300 hover:shadow-sm transition-all group"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-3.5 h-3.5 rounded-full border-2 border-white ring-1 ring-black/20 shrink-0"
                          style={{ background: COLOR_TIPO[e.tipo] ?? "#475569" }}
                        />
                        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wide shrink-0">
                          {e.tipoLabel}
                        </span>
                        <span className="ml-auto text-xs font-bold text-emerald-600 shrink-0">
                          {e.distancia} m
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-gray-900 mt-1 truncate group-hover:text-emerald-700 transition-colors">
                        {e.nombre}
                      </p>
                    </button>
                  ))}
                </>
              )}
            </>
          )}
        </div>

        {/* Footer — según pestaña */}
        <div className="shrink-0 p-4 bg-gradient-to-r from-emerald-50 to-green-50 border-t border-emerald-200">
          {pestana === "inmuebles" ? (
            results.length > 0 ? (
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center shrink-0">
                  <BarChart3 className="w-5 h-5 text-emerald-600" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-emerald-700 font-medium">Promedio del radar</p>
                  <p className="text-xl font-bold text-emerald-700 truncate">
                    US$ {promedio.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[10px] text-gray-500">propiedades</p>
                  <p className="text-lg font-bold text-gray-700">{results.length}</p>
                </div>
              </div>
            ) : (
              <p className="text-center text-sm text-gray-500">
                Activá el radar sobre el mapa para ver propiedades cercanas.
              </p>
            )
          ) : equipamientos && equipamientos.length > 0 ? (
            <p className="text-center text-sm text-gray-500">
              Haz clic en un equipamiento para centrarlo en el mapa.
            </p>
          ) : (
            <p className="text-center text-sm text-gray-500">
              Datos en vivo de OpenStreetMap — no se guardan en el sistema.
            </p>
          )}
        </div>
      </div>
    </>
  )
}

/** Calcula el promedio de precios de los resultados. */
function calcularPromedio(resultados: Property[]): number {
  if (resultados.length === 0) return 0
  const total = resultados.reduce((acc, p) => acc + (p.price ?? 0), 0)
  return total / resultados.length
}

// ============================================================================
// CARD COMPACTA PARA RESULTADOS DEL RADAR
// ============================================================================

function PropertyCardCompact({ property }: { property: Property }) {
  const estado =
    property.status === "available"
      ? "Disponible"
      : property.status === "sold"
      ? "Vendido"
      : "Alquilado"

  const estadoColor =
    property.status === "available"
      ? "bg-emerald-100 text-emerald-700"
      : property.status === "sold"
      ? "bg-red-100 text-red-700"
      : "bg-blue-100 text-blue-700"

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-3 hover:border-blue-300 hover:shadow-sm transition-all">
      {/* Fila 1: precio + estado */}
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-base font-bold text-blue-600">
          US$ {property.price.toLocaleString()}
        </span>
        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${estadoColor}`}>
          {estado}
        </span>
      </div>

      {/* Fila 2: título + dirección */}
      <p className="text-sm font-semibold text-gray-900 leading-tight truncate">
        {property.title}
      </p>
      <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5 truncate">
        <MapPin className="w-3 h-3 shrink-0" />
        <span className="truncate">
          {property.city ? `${property.address}, ${property.city}` : property.address}
        </span>
      </p>

      {/* Fila 3: características compactas */}
      <div className="flex items-center gap-3 text-xs text-gray-600 mt-2">
        {property.bedrooms > 0 && (
          <div className="flex items-center gap-1">
            <Bed className="w-3.5 h-3.5" />
            <span>{property.bedrooms}</span>
          </div>
        )}
        {property.bathrooms > 0 && (
          <div className="flex items-center gap-1">
            <Bath className="w-3.5 h-3.5" />
            <span>{property.bathrooms}</span>
          </div>
        )}
        <div className="flex items-center gap-1">
          <Maximize className="w-3.5 h-3.5" />
          <span>{property.area} m²</span>
        </div>
      </div>
    </div>
  )
}
