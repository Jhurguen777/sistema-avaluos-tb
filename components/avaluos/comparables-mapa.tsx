"use client"

import { useState, useMemo, useCallback, useEffect, useRef } from "react"
import dynamic from "next/dynamic"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Search, Loader2, MapPin, Check, X, Filter } from "lucide-react"
import { buscarComparablesCercanosAction } from "@/modules/comparables/actions"
import type { ComparableCercanoDTO } from "@/modules/comparables/types/comparable.types"
import { toast } from "@/components/ui/use-toast"

const LeafletMap = dynamic(() => import("@/components/leaflet-map-client").then(mod => ({ default: mod.LeafletMapClient })), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full flex items-center justify-center bg-slate-800">
      <Loader2 className="w-6 h-6 animate-spin text-slate-500" />
    </div>
  ),
})

interface ComparablesMapaProps {
  /** Coordenadas del inmueble a avaluar (centro de la búsqueda y del radar) */
  sujetoLat: number | null
  sujetoLng: number | null
  /** Categoría elegida en el paso 1 (ej. CASA): filtra automáticamente comparables del mismo tipo */
  categoria?: string | null
  /** Operación elegida en el paso 2 (VENTA/ALQUILER/ANTICRETICO) */
  operacion?: string | null
  /** Comparables ya seleccionados */
  seleccionados: ComparableCercanoDTO[]
  onSeleccionChange: (sels: ComparableCercanoDTO[]) => void
  /**
   * Máximo de comparables seleccionables (ej. 4 para VENTA según regla de negocio).
   * Si se omite, no hay tope (operaciones exentas: ALQUILER/ANTICRÉTICO).
   */
  maxSeleccion?: number
}

const RADIOS = [250, 500, 1000, 2000, 5000]

const CATEGORIA_LABELS: Record<string, string> = {
  CASA: "Casa",
  DEPARTAMENTO: "Departamento",
  PENTHOUSE: "Penthouse",
  TERRENO: "Terreno",
  LOCAL_COMERCIAL: "Local comercial",
  OFICINA: "Oficina",
  QUINTA: "Quinta",
  OTROS: "Otros",
}

const OPERACION_LABELS: Record<string, string> = {
  VENTA: "Venta",
  ALQUILER: "Alquiler",
  ANTICRETICO: "Anticrético",
}

const fmtRadio = (r: number) => (r >= 1000 ? `${r / 1000} km` : `${r} m`)

export function ComparablesMapa({ sujetoLat, sujetoLng, categoria, operacion, seleccionados, onSeleccionChange, maxSeleccion }: ComparablesMapaProps) {
  const [radio, setRadio] = useState(1000)
  const [buscando, setBuscando] = useState(false)
  const [resultados, setResultados] = useState<ComparableCercanoDTO[]>([])
  const [busquedaHecha, setBusquedaHecha] = useState(false)

  const filtrosLabel = useMemo(() => {
    const partes: string[] = []
    if (categoria) partes.push(CATEGORIA_LABELS[categoria] ?? categoria)
    if (operacion) partes.push(OPERACION_LABELS[operacion] ?? operacion)
    return partes.join(" · ")
  }, [categoria, operacion])

  const buscar = useCallback(async () => {
    if (sujetoLat == null || sujetoLng == null) {
      toast.error("Primero definí la ubicación del inmueble en el paso 2")
      return
    }
    setBuscando(true)
    try {
      const res = await buscarComparablesCercanosAction({
        lat: sujetoLat,
        lng: sujetoLng,
        radioMetros: radio,
        categoria: categoria ?? undefined,
        operacion: operacion ?? undefined,
      })
      if (!res.success) {
        toast.error(res.error || "Error al buscar comparables")
        return
      }
      setResultados(res.data ?? [])
      setBusquedaHecha(true)
      if ((res.data ?? []).length === 0) {
        toast.info(
          filtrosLabel
            ? `No hay ${filtrosLabel} dentro de ${fmtRadio(radio)}. Probá con un radio mayor.`
            : "No se encontraron propiedades en ese radio. Probá con un radio mayor."
        )
      }
    } catch (e) {
      const err = e as Error
      toast.error(err.message || "Error inesperado")
    } finally {
      setBuscando(false)
    }
  }, [sujetoLat, sujetoLng, radio, categoria, operacion, filtrosLabel])

  /**
   * Búsqueda automática al llegar al paso 9 (y si el usuario volvió atrás y
   * cambió categoría/operación, la clave cambia y re-busca solo).
   */
  const busquedaAutoRef = useRef<string | null>(null)
  useEffect(() => {
    if (sujetoLat == null || sujetoLng == null) return
    const key = `${sujetoLat},${sujetoLng}|${categoria ?? ""}|${operacion ?? ""}`
    if (busquedaAutoRef.current === key) return
    busquedaAutoRef.current = key
    void buscar()
  }, [sujetoLat, sujetoLng, categoria, operacion, buscar])

  /** Re-búsqueda automática al cambiar el radio (con debounce), si ya se buscó antes */
  const radioPrevRef = useRef(radio)
  useEffect(() => {
    if (!busquedaHecha) {
      radioPrevRef.current = radio
      return
    }
    if (radioPrevRef.current === radio) return
    radioPrevRef.current = radio
    const t = setTimeout(() => {
      void buscar()
    }, 500)
    return () => clearTimeout(t)
  }, [radio, busquedaHecha, buscar])

  /**
   * Si el usuario volvió a los pasos 1-2 y cambió categoría/operación, se
   * descartan los comparables seleccionados que ya no coinciden (una casa no
   * se compara con un departamento ni un terreno).
   */
  useEffect(() => {
    const coinciden = seleccionados.filter(
      (s) =>
        (categoria == null || s.categoria === categoria) &&
        (operacion == null || s.operacion === operacion),
    )
    if (coinciden.length !== seleccionados.length) {
      onSeleccionChange(coinciden)
      toast.info("Se quitaron comparables que no coinciden con la categoría/operación elegida")
    }
  }, [categoria, operacion, seleccionados, onSeleccionChange])

  const toggleSeleccion = useCallback((comp: ComparableCercanoDTO) => {
    const ya = seleccionados.some((s) => s.id === comp.id)
    if (ya) {
      onSeleccionChange(seleccionados.filter((s) => s.id !== comp.id))
    } else {
      // Tope de selección (regla de negocio: máx. 4 para VENTA)
      if (maxSeleccion != null && seleccionados.length >= maxSeleccion) {
        toast.info(`Podés seleccionar hasta ${maxSeleccion} comparables`)
        return
      }
      onSeleccionChange([...seleccionados, comp])
    }
  }, [seleccionados, onSeleccionChange, maxSeleccion])

  const seleccionIds = useMemo(() => new Set(seleccionados.map((s) => s.id)), [seleccionados])

  // Posición del radar (memoizada: identidad estable para el efecto del mapa)
  const radarPos = useMemo<[number, number] | null>(
    () => (sujetoLat != null && sujetoLng != null ? [sujetoLat, sujetoLng] : null),
    [sujetoLat, sujetoLng],
  )

  // Propiedades para el mapa: sujeto (centro, verde) + resultados (color real por operación)
  const properties = useMemo(() => {
    const sujeto =
      sujetoLat != null && sujetoLng != null
        ? [{
            id: "sujeto",
            codigoInmueble: "SUJETO",
            nombre: "Inmueble a avaluar",
            operacion: "VENTA" as const,
            color: "#10b981",
            categoria: categoria ?? undefined,
            lat: sujetoLat,
            lng: sujetoLng,
          }]
        : []
    const comps = resultados.map((r) => ({
      id: r.id,
      codigoInmueble: r.codigoInmueble,
      nombre: `${r.nombre} (${r.distanciaMetros}m)`,
      operacion: (r.operacion as "VENTA" | "ALQUILER" | "ANTICRETICO") ?? "ALQUILER" as const,
      categoria: r.categoria ?? undefined,
      lat: r.lat,
      lng: r.lng,
      precioUsd: r.precioUsd ?? undefined,
    }))
    return [...sujeto, ...comps]
  }, [sujetoLat, sujetoLng, categoria, resultados])

  return (
    <div className="space-y-4">
      {/* MAPA + RADAR VISUAL */}
      <Card className="border-2 border-slate-800 bg-slate-900/50 overflow-hidden">
        <div className="relative h-[300px] sm:h-[400px] bg-slate-800">
          <LeafletMap
            properties={properties}
            center={sujetoLat != null && sujetoLng != null ? [sujetoLat, sujetoLng] : [-17.3895, -66.1569]}
            zoom={14}
            radarVisual={radarPos != null}
            radarPosition={radarPos}
            radarRadius={radio}
          />
        </div>

        {/* CONTROL DE RADIO + BOTÓN BUSCAR */}
        <div className="p-4 border-t border-slate-800 bg-slate-900/70">
          {filtrosLabel && (
            <p className="text-xs text-cyan-300 mb-3 flex items-center gap-1.5 flex-wrap">
              <Filter className="w-3.5 h-3.5 shrink-0" />
              <span>
                Comparables filtrados automáticamente por{" "}
                <span className="font-medium text-white">{filtrosLabel}</span> (según el paso 1)
              </span>
            </p>
          )}
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 space-y-1.5">
              <Label className="text-xs text-slate-400">
                Radio de búsqueda: <span className="text-white font-medium">{fmtRadio(radio)}</span>
              </Label>
              <div className="flex gap-2 flex-wrap">
                {RADIOS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRadio(r)}
                    className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                      radio === r
                        ? "bg-primary text-white"
                        : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                    }`}
                  >
                    {r >= 1000 ? `${r / 1000} km` : `${r} m`}
                  </button>
                ))}
              </div>
            </div>
            <Button
              type="button"
              onClick={() => void buscar()}
              disabled={buscando || sujetoLat == null}
              className="bg-primary hover:bg-primary/90 h-11"
            >
              {buscando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Search className="w-4 h-4 mr-2" />}
              {buscando ? "Buscando..." : "Buscar comparables"}
            </Button>
          </div>
        </div>
      </Card>

      {/* RESULTADOS DE BÚSQUEDA */}
      {resultados.length > 0 && (
        <Card className="border-2 border-slate-800 bg-slate-900/50">
          <div className="p-4 sm:p-6">
            <div className="flex items-center justify-between mb-3 gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-sm font-semibold text-white">
                  Comparables cercanos ({resultados.length})
                </h4>
                {filtrosLabel && (
                  <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
                    <Filter className="w-3 h-3" />
                    {filtrosLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                Seleccionados:{" "}
                <span
                  className={`font-medium ${
                    maxSeleccion != null && seleccionados.length >= maxSeleccion
                      ? "text-emerald-300"
                      : "text-white"
                  }`}
                >
                  {seleccionados.length}
                </span>
                {maxSeleccion != null && <span className="text-slate-500"> / {maxSeleccion} máx.</span>}
              </p>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {resultados.map((r) => {
                const sel = seleccionIds.has(r.id)
                const bloqueado = !sel && maxSeleccion != null && seleccionados.length >= maxSeleccion
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleSeleccion(r)}
                    disabled={bloqueado}
                    className={`w-full text-left rounded-lg border p-3 transition-colors ${
                      sel
                        ? "bg-emerald-500/15 border-emerald-500/50"
                        : bloqueado
                          ? "bg-slate-800/20 border-slate-800 opacity-50 cursor-not-allowed"
                          : "bg-slate-800/40 border-slate-700 hover:bg-slate-800/70"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-white truncate">{r.nombre}</p>
                        <p className="text-xs text-slate-400 truncate">{r.direccion || "Sin dirección"}</p>
                        {(r.categoria || r.operacion) && (
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {r.categoria && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700/70 text-slate-200 border border-slate-600">
                                {CATEGORIA_LABELS[r.categoria] ?? r.categoria}
                              </span>
                            )}
                            {r.operacion && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-700/70 text-slate-200 border border-slate-600">
                                {OPERACION_LABELS[r.operacion] ?? r.operacion}
                              </span>
                            )}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5 text-xs">
                          <span className="text-slate-300">
                            <span className="text-slate-500">Precio:</span> ${r.precioUsd?.toLocaleString() ?? "—"}
                          </span>
                          <span className="text-slate-300">
                            <span className="text-slate-500">m²:</span> {r.superficieUtil ?? r.superficieConstruida ?? "—"}
                          </span>
                          <span className="text-emerald-400 font-medium">
                            ${r.precioM2?.toFixed(2) ?? "—"}/m²
                          </span>
                          <span className="text-slate-400">
                            <MapPin className="inline w-3 h-3 mr-0.5" />
                            {r.distanciaMetros >= 1000 ? `${(r.distanciaMetros / 1000).toFixed(1)} km` : `${r.distanciaMetros} m`}
                          </span>
                        </div>
                      </div>
                      <div
                        className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center border ${
                          sel ? "bg-emerald-500 border-emerald-500 text-white" : "border-slate-600 text-transparent"
                        }`}
                      >
                        <Check className="w-4 h-4" />
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        </Card>
      )}

      {/* SELECCIONADOS */}
      {seleccionados.length > 0 && (
        <Card className="border-2 border-emerald-500/30 bg-emerald-500/5">
          <div className="p-4 sm:p-6">
            <h4 className={`text-sm font-semibold mb-1 ${maxSeleccion != null && seleccionados.length >= maxSeleccion ? "text-emerald-300" : "text-amber-300"}`}>
              Comparables seleccionados ({seleccionados.length}
              {maxSeleccion != null ? `/${maxSeleccion}` : ""})
            </h4>
            {maxSeleccion != null && seleccionados.length < maxSeleccion && (
              <p className="text-xs text-slate-400 mb-3">
                Cuantos más comparables agregues (hasta {maxSeleccion}), más confiable será el promedio del valor unitario.
              </p>
            )}
            <div className="space-y-2">
              {seleccionados.map((r) => (
                <div key={r.id} className="flex items-center justify-between bg-slate-900/40 rounded p-2">
                  <div className="text-xs text-slate-300">
                    <span className="text-white font-medium">{r.nombre}</span> · ${r.precioM2?.toFixed(2)}/m²
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSeleccion(r)}
                    className="text-red-400 hover:text-red-300 p-1"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}
    </div>
  )
}
