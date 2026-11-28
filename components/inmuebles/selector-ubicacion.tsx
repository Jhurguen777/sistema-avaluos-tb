"use client"

/**
 * Selector de ubicación para formularios de inmueble.
 * Reemplaza los inputs manuales de lat/lng por un botón "Elegir en el mapa"
 * que abre un diálogo con mapa Leaflet clicable, GPS y pegado de link de
 * Google Maps. Incluye entrada manual como respaldo (coordenadas de catastro).
 */

import { useCallback, useState } from "react"
import dynamic from "next/dynamic"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  MapPin,
  LocateFixed,
  Link2,
  Navigation,
  Loader2,
  Pencil,
  X,
  Keyboard,
} from "lucide-react"
import { parseGoogleMapsUrl } from "@/lib/parse-google-maps"

const LeafletMap = dynamic(() => import("@/components/leaflet-map-client").then(mod => ({ default: mod.LeafletMapClient })), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full flex items-center justify-center bg-slate-800">
      <Loader2 className="w-6 h-6 animate-spin text-slate-500" />
    </div>
  ),
})

/** Coordenadas por defecto (Cochabamba) cuando no hay ubicación previa */
const CENTER_DEFAULT: [number, number] = [-17.3895, -66.1569]

interface SelectorUbicacionProps {
  lat: number | null
  lng: number | null
  onChange: (coords: { lat: number | null; lng: number | null }) => void
}

export function SelectorUbicacion({ lat, lng, onChange }: SelectorUbicacionProps) {
  // Estado del diálogo de mapa
  const [mapOpen, setMapOpen] = useState(false)
  const [tmp, setTmp] = useState<{ lat: number; lng: number } | null>(null)
  const [mapCenter, setMapCenter] = useState<[number, number] | null>(null)
  const [linkInput, setLinkInput] = useState("")
  const [locating, setLocating] = useState(false)
  const [geoError, setGeoError] = useState<string | null>(null)

  // Entrada manual (respaldo)
  const [manualOpen, setManualOpen] = useState(false)
  const [localLat, setLocalLat] = useState("")
  const [localLng, setLocalLng] = useState("")
  const [manualError, setManualError] = useState<string | null>(null)

  const hasCoords = lat != null && lng != null

  // Sincroniza props → inputs manuales durante el render (patrón recomendado
  // por React para derivar estado de props; se commita solo al salir del campo)
  const [prevCoords, setPrevCoords] = useState<{ lat: number | null; lng: number | null }>({ lat, lng })
  if (lat !== prevCoords.lat || lng !== prevCoords.lng) {
    setPrevCoords({ lat, lng })
    setLocalLat(lat != null ? lat.toFixed(6) : "")
    setLocalLng(lng != null ? lng.toFixed(6) : "")
  }

  const openMap = () => {
    setTmp(hasCoords ? { lat, lng: lng! } : null)
    setMapCenter(hasCoords ? [lat!, lng!] : null)
    setLinkInput("")
    setGeoError(null)
    setMapOpen(true)
  }

  const confirmMap = () => {
    if (tmp) {
      onChange(tmp)
      setMapOpen(false)
    }
  }

  /** Click/tap en el mapa: mueve el pin temporal (sin recentrar) */
  const handleMapSelect = useCallback(
    (property: { id?: string; lat?: number; lng?: number }) => {
      if (typeof property?.lat === "number" && typeof property?.lng === "number") {
        setTmp({ lat: property.lat, lng: property.lng })
      }
    },
    [],
  )

  const handleGeo = () => {
    if (!navigator.geolocation) {
      setGeoError("Tu dispositivo no soporta geolocalización")
      return
    }
    setLocating(true)
    setGeoError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords
        setTmp({ lat: latitude, lng: longitude })
        setMapCenter([latitude, longitude])
        setLocating(false)
      },
      (err) => {
        setGeoError(
          err.code === err.PERMISSION_DENIED
            ? "Permiso de ubicación denegado. Activa el GPS en tu navegador."
            : "No se pudo obtener tu ubicación. Intenta de nuevo.",
        )
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    )
  }

  const handleLink = () => {
    const coords = parseGoogleMapsUrl(linkInput)
    if (!coords) {
      setGeoError("No se pudieron extraer coordenadas del link. Pegá un link válido de Google Maps.")
      return
    }
    setTmp({ lat: coords.lat, lng: coords.lng })
    setMapCenter([coords.lat, coords.lng])
    setGeoError(null)
    setLinkInput("")
  }

  /** Valida y aplica coordenadas escritas a mano (onBlur / Enter) */
  const commitManual = () => {
    if (localLat.trim() === "" && localLng.trim() === "") {
      onChange({ lat: null, lng: null })
      setManualError(null)
      return
    }
    const la = parseFloat(localLat)
    const ln = parseFloat(localLng)
    if (Number.isNaN(la) || Number.isNaN(ln) || la < -90 || la > 90 || ln < -180 || ln > 180) {
      setManualError("Coordenadas fuera de rango (lat: -90 a 90, lng: -180 a 180)")
      return
    }
    setManualError(null)
    onChange({ lat: la, lng: ln })
  }

  // Pin temporal sobre el mapa
  const pinProperties = tmp
    ? [{ id: "sujeto", codigoInmueble: "", nombre: "", operacion: "VENTA" as const, lat: tmp.lat, lng: tmp.lng }]
    : []

  return (
    <div className="space-y-3">
      {/* ESTADO ACTUAL / ACCIÓN PRINCIPAL */}
      {hasCoords ? (
        <div className="bg-slate-800/50 border border-slate-700 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Navigation className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-slate-400 text-xs">Ubicación seleccionada</p>
              <p className="text-white font-medium font-mono text-sm truncate">
                {lat!.toFixed(5)}, {lng!.toFixed(5)}
              </p>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={openMap}
              className="border-slate-700 text-white hover:bg-slate-800 h-9"
            >
              <Pencil className="w-3.5 h-3.5 mr-1.5" />
              Cambiar
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onChange({ lat: null, lng: null })}
              className="border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-red-400 h-9"
              title="Quitar ubicación"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      ) : (
        <Button
          type="button"
          onClick={openMap}
          className="w-full bg-primary hover:bg-primary/90 text-white h-12"
        >
          <MapPin className="w-4 h-4 mr-2" />
          Elegir en el mapa
        </Button>
      )}

      {/* TOGGLE ENTRADA MANUAL */}
      <button
        type="button"
        onClick={() => setManualOpen((v) => !v)}
        className="text-xs text-slate-400 hover:text-slate-200 transition-colors inline-flex items-center gap-1.5"
      >
        <Keyboard className="w-3.5 h-3.5" />
        {manualOpen ? "Ocultar coordenadas manuales" : "O ingresar coordenadas manualmente"}
      </button>

      {/* PANEL MANUAL */}
      {manualOpen && (
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="sel-lat" className="text-xs text-slate-400">Latitud</Label>
            <Input
              id="sel-lat"
              type="text"
              inputMode="decimal"
              value={localLat}
              onChange={(e) => setLocalLat(e.target.value)}
              onBlur={commitManual}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  commitManual()
                }
              }}
              className="bg-slate-800 border-slate-700 text-white font-mono text-sm"
              placeholder="-17.7833"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sel-lng" className="text-xs text-slate-400">Longitud</Label>
            <Input
              id="sel-lng"
              type="text"
              inputMode="decimal"
              value={localLng}
              onChange={(e) => setLocalLng(e.target.value)}
              onBlur={commitManual}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  commitManual()
                }
              }}
              className="bg-slate-800 border-slate-700 text-white font-mono text-sm"
              placeholder="-63.1821"
            />
          </div>
          {manualError && (
            <p className="col-span-2 text-xs text-red-400">{manualError}</p>
          )}
        </div>
      )}

      {/* DIÁLOGO DE MAPA */}
      <Dialog open={mapOpen} onOpenChange={setMapOpen}>
        <DialogContent className="bg-slate-900 border-slate-800 text-white p-0 sm:p-0 gap-0 flex flex-col w-[95vw] max-w-2xl">
          <DialogHeader className="p-4 pb-3 border-b border-slate-800 text-left">
            <DialogTitle className="text-base sm:text-lg pr-8">Elegir ubicación en el mapa</DialogTitle>
            <DialogDescription className="text-slate-400 text-xs sm:text-sm">
              Toca o haz clic en el mapa para marcar la ubicación del inmueble
            </DialogDescription>
          </DialogHeader>

          {/* MAPA */}
          <div className="relative h-[45dvh] min-h-[240px] max-h-[480px] sm:h-[420px] sm:max-h-none bg-slate-800">
            <LeafletMap
              properties={pinProperties}
              center={mapCenter ?? CENTER_DEFAULT}
              zoom={mapCenter ? 16 : 12}
              selectable={true}
              onPropertySelect={handleMapSelect}
            />
          </div>

          {/* CONTROLES */}
          <div className="p-4 space-y-3 border-t border-slate-800">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Button
                type="button"
                onClick={handleGeo}
                disabled={locating}
                className="bg-emerald-600 hover:bg-emerald-700 text-white h-11 w-full"
              >
                {locating ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <LocateFixed className="w-4 h-4 mr-2" />
                )}
                {locating ? "Obteniendo ubicación..." : "Mi ubicación actual"}
              </Button>

              <div className="flex gap-2">
                <Input
                  type="text"
                  value={linkInput}
                  onChange={(e) => setLinkInput(e.target.value)}
                  placeholder="Pegar link de Google Maps"
                  className="bg-slate-800 border-slate-700 text-white h-11"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleLink()
                    }
                  }}
                />
                <Button
                  type="button"
                  onClick={handleLink}
                  className="bg-blue-600 hover:bg-blue-700 text-white h-11 px-3 shrink-0"
                  title="Extraer coordenadas del link"
                >
                  <Link2 className="w-4 h-4" />
                </Button>
              </div>
            </div>

            {geoError && (
              <div className="bg-red-500/10 border border-red-500/30 text-red-300 text-sm rounded-lg p-3">
                {geoError}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="text-xs sm:text-sm font-mono text-slate-300 min-h-[1.25rem] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                {tmp ? `${tmp.lat.toFixed(5)}, ${tmp.lng.toFixed(5)}` : "Ningún punto seleccionado"}
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setMapOpen(false)}
                  className="border-slate-700 text-white hover:bg-slate-800 h-11 flex-1 sm:flex-none"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={confirmMap}
                  disabled={!tmp}
                  className="bg-primary hover:bg-primary/90 text-white h-11 flex-1 sm:flex-none"
                >
                  <MapPin className="w-4 h-4 mr-2" />
                  Confirmar ubicación
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
