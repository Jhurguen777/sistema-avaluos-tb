"use client"

import { useRef, useEffect } from "react"
import { MapContainer, TileLayer } from "react-leaflet"
import "leaflet/dist/leaflet.css"
import { SATELLITE_TILES, SATELLITE_LABELS, SATELLITE_TRANSPORT } from "./mapas-pdf-config"

export interface EquipamientoMapaPdf {
  tipo: string
  nombre: string
  distancia: number
  lat: number
  lng: number
}

interface MapaEquipamientosCapturaProps {
  lat: number
  lng: number
  radio: number
  equipamientos: EquipamientoMapaPdf[]
}

/**
 * Mapa de EQUIPAMIENTOS (evidencia): vista satelital híbrida limpia. El
 * círculo del radio y los puntos se dibujan como vectores directamente en
 * el PDF (lib/generar-pdf.ts), no como capas del mapa capturado.
 */
export const MapaEquipamientosCaptura = ({ lat, lng }: MapaEquipamientosCapturaProps) => {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (containerRef.current) {
      ;(window as unknown as Record<string, unknown>).__mapaEquipamientosRef = containerRef.current
    }
    return () => {
      delete (window as unknown as Record<string, unknown>).__mapaEquipamientosRef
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
