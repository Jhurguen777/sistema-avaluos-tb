"use client"

import { useRef, useEffect } from "react"
import { MapContainer, TileLayer } from "react-leaflet"
import "leaflet/dist/leaflet.css"
import { SATELLITE_TILES, SATELLITE_LABELS, SATELLITE_TRANSPORT } from "./mapas-pdf-config"

interface MapaUbicacionCapturaProps {
  lat: number
  lng: number
  direccion?: string | null
}

/**
 * Mapa de UBICACIÓN del inmueble para el PDF: vista satelital limpia a
 * zoom alto. Sin marcadores DOM: el punto del inmueble se dibuja sobre la
 * imagen directamente en el PDF (proyección Mercator en lib/generar-pdf.ts),
 * lo que garantiza nitidez e independencia del rasterizador de captura.
 * Se captura con html2canvas desde la página de detalle.
 */
export const MapaUbicacionCaptura = ({ lat, lng }: MapaUbicacionCapturaProps) => {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (containerRef.current) {
      ;(window as unknown as Record<string, unknown>).__mapaUbicacionRef = containerRef.current
    }
    return () => {
      delete (window as unknown as Record<string, unknown>).__mapaUbicacionRef
    }
  }, [])

  if (!lat || !lng) return null

  return (
    <div
      ref={containerRef}
      style={{
        width: 1100,
        height: 550,
        background: "#0f1e47",
        borderRadius: 8,
        overflow: "hidden",
      }}
    >
      <MapContainer
        center={[lat, lng]}
        zoom={17}
        style={{ height: "100%", width: "100%", background: "#0a1430" }}
        scrollWheelZoom={false}
        zoomControl={false}
        attributionControl={false}
      >
        <TileLayer url={SATELLITE_TILES.url} crossOrigin="anonymous" maxZoom={SATELLITE_TILES.maxZoom} />
        <TileLayer url={SATELLITE_TRANSPORT.url} crossOrigin="anonymous" maxZoom={SATELLITE_TRANSPORT.maxZoom} />
        <TileLayer url={SATELLITE_LABELS.url} crossOrigin="anonymous" maxZoom={SATELLITE_LABELS.maxZoom} />
      </MapContainer>
    </div>
  )
}
