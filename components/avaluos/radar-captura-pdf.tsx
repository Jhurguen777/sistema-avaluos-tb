"use client"

import { useRef, useEffect } from "react"
import { MapContainer, TileLayer } from "react-leaflet"
import "leaflet/dist/leaflet.css"
import { SATELLITE_TILES, SATELLITE_LABELS, SATELLITE_TRANSPORT } from "./mapas-pdf-config"

export interface EquipamientoRadar {
  tipo: string
  nombre: string
  distancia: number
  lat: number
  lng: number
}

interface RadarCapturaPdfProps {
  lat: number
  lng: number
  radioMax: number
  equipamientos: EquipamientoRadar[]
}

/**
 * Mapa RADAR para el PDF: vista satelital híbrida limpia. Sin anillos ni
 * marcadores DOM: los anillos concéntricos, las líneas guía y los puntos se
 * dibujan como vectores directamente en el PDF (lib/generar-pdf.ts) con la
 * misma proyección Mercator — así quedan siempre bien posicionados.
 */
export const RadarCapturaPdf = ({ lat, lng }: RadarCapturaPdfProps) => {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (containerRef.current) {
      ;(window as unknown as Record<string, unknown>).__mapaRadarRef = containerRef.current
    }
    return () => {
      delete (window as unknown as Record<string, unknown>).__mapaRadarRef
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
        zoom={15}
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
