/**
 * Fábrica de pines para los mapas del PDF y de pantalla.
 *
 * Diseño v5 — PUNTOS PLANOS: círculos concéntricos construidos solo con
 * divs anidados, `border-radius` y `border` sólidos. Sin box-shadow (se
 * rasteriza como halos cuadrados en foreignObject), sin filtros CSS y sin
 * texto SVG — las tres características que rompían las capturas anteriores.
 * El doble aro (navy + blanco) se logra con capas físicas, no con sombras.
 */

import L from "leaflet"
import { colorPorTipo } from "./mapas-pdf-config"

/** Casa (paths de lucide "house") en SVG de trazos, sin texto */
const CASA_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">
  <g fill="none" stroke="#0f1e47" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
    <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/>
    <path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
  </g>
</svg>`

/**
 * Punto del INMUEBLE: triple aro físico (navy → blanco → dorado) de 52 px
 * con la casa al centro. Anclado al centro del punto.
 */
export function pinInmueble(): L.DivIcon {
  const html = `<div style="width:52px;height:52px;border-radius:50%;background:#0f1e47;padding:3px;">
    <div style="width:46px;height:46px;border-radius:50%;background:#FAB90E;border:3px solid #ffffff;
      display:flex;align-items:center;justify-content:center;">${CASA_SVG}</div>
  </div>`
  return L.divIcon({ html, className: "", iconSize: [52, 52], iconAnchor: [26, 26] })
}

/**
 * Punto de EQUIPAMIENTO: triple aro físico (navy → blanco → color del tipo)
 * de 40 px con número blanco (texto HTML con contorno suave). Anclado al
 * centro del punto.
 */
export function pinEquipamiento(tipo: string, numero?: number): L.DivIcon {
  const color = colorPorTipo(tipo)
  const centro =
    numero != null
      ? `<span style="font-family:Arial,Helvetica,sans-serif;font-weight:800;line-height:1;
             font-size:${numero > 9 ? 14 : 16}px;color:#ffffff;
             text-shadow:0 0 3px #0f1e47,0 1px 2px #0f1e47;">${numero}</span>`
      : `<span style="display:block;width:11px;height:11px;border-radius:50%;background:#ffffff;"></span>`
  const html = `<div style="width:40px;height:40px;border-radius:50%;background:#0f1e47;padding:2.5px;">
    <div style="width:35px;height:35px;border-radius:50%;background:${color};border:2.5px solid #ffffff;
      display:flex;align-items:center;justify-content:center;">${centro}</div>
  </div>`
  return L.divIcon({ html, className: "", iconSize: [40, 40], iconAnchor: [20, 20] })
}
