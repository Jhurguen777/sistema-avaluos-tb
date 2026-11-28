"use client"

import { MapContainer, TileLayer, Marker, Popup, Circle } from "react-leaflet"
import "leaflet/dist/leaflet.css"
import { pinInmueble, pinEquipamiento } from "./pins-mapas"

export interface EquipamientoMapa {
  tipo: string
  nombre: string
  distancia: number
  lat: number
  lng: number
}

interface MapaAvaluoCapturaProps {
  lat: number
  lng: number
  radio: number
  equipamientos: EquipamientoMapa[]
}

/**
 * Mapa visible de "Ubicación y Entorno" en la página del avalúo.
 * Usa los mismos pines SVG que los mapas del PDF (paleta y estilos únicos
 * en pins-mapas.ts + mapas-pdf-config.ts) para que pantalla y PDF se vean iguales.
 */
export const MapaAvaluoCaptura = ({
  lat,
  lng,
  radio,
  equipamientos,
}: MapaAvaluoCapturaProps) => {
  if (!lat || !lng) {
    return (
      <div className="h-[300px] rounded-lg bg-slate-800/50 flex items-center justify-center text-slate-500 text-sm">
        Mapa no disponible (el inmueble no tiene coordenadas)
      </div>
    )
  }

  return (
    <div className="h-[300px] rounded-lg overflow-hidden border border-slate-700">
      <MapContainer
        center={[lat, lng]}
        zoom={15}
        style={{ height: "100%", width: "100%" }}
        scrollWheelZoom={false}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; OpenStreetMap'
          crossOrigin="anonymous"
        />

        {/* Radio del radar */}
        <Circle
          center={[lat, lng]}
          radius={radio}
          pathOptions={{ color: "#FAB90E", fillColor: "#FAB90E", fillOpacity: 0.05 }}
        />

        {/* Marcador de la propiedad */}
        <Marker position={[lat, lng]} icon={pinInmueble()}>
          <Popup>
            <strong>Inmueble</strong>
          </Popup>
        </Marker>

        {/* Marcadores de equipamientos */}
        {equipamientos.map((e, i) => (
          <Marker key={`${e.nombre}-${i}`} position={[e.lat, e.lng]} icon={pinEquipamiento(e.tipo)}>
            <Popup>
              <strong>{e.nombre}</strong>
              <br />
              {e.tipo} · {e.distancia}m
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  )
}
