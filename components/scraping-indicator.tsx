"use client"

/**
 * Indicador global de scraping en segundo plano.
 *
 * El estado del scraping vive en el proceso del servidor (ScraperRunner),
 * así que el lote sigue ejecutándose aunque el usuario navegue a otro
 * módulo. Este componente sondea el último job cada 15s y muestra una
 * pill flotante con el progreso mientras exista un job EJECUTANDO.
 *
 * Interacción:
 * - Click mantenido + arrastre → mueve la pill por la pantalla (mouse/touch).
 * - Click simple (sin arrastrar) → colapsa a un botón circular con anillo
 *   de progreso (%) y el icono del scraper (Bug, el mismo del submenú
 *   Datos → Scraper) al centro. Click sobre el mini-botón → expande.
 * - Posición y estado (colapsado/expandido) persisten en localStorage.
 * El botón "Ver" lleva a /dashboard/datos/scraper, que se auto-restaura
 * con el estado actual del job.
 */

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2, ExternalLink, Bug } from "lucide-react"
import { cn } from "@/lib/utils"
import { obtenerEstadoScrapingAction } from "@/modules/scraper/actions/scraper-action"
import type { ScraperJobInfo } from "@/modules/scraper/types/scraper.types"
import { toast } from "@/components/ui/use-toast"

/** Intervalo de sondeo del indicador global (ms) — ligero, lectura en memoria */
const INTERVALO_INDICADOR = 15000

/** Desplazamiento mínimo (px) para considerar un gesto como arrastre y no click */
const UMBRAL_DRAG = 5

/** Tamaño del botón colapsado (px) */
const TAM_MINI = 46

/** Margen mínimo desde los bordes de la ventana al arrastrar (px) */
const MARGEN_BORDE = 8

/** Claves de localStorage para persistir posición y estado colapsado */
const CLAVE_POS = "scraping-pill-pos"
const CLAVE_COLAPSADO = "scraping-pill-colapsado"

interface Posicion {
  x: number
  y: number
}

/** Hook compartido: estado del último job de scraping (pill + badge del sidebar) */
export function useScrapingActivo() {
  const [job, setJob] = useState<ScraperJobInfo | null>(null)
  /** Estado anterior para detectar la transición EJECUTANDO → finalizado */
  const estadoPrevio = useRef<string | null>(null)

  useEffect(() => {
    let cancelado = false
    /** true cuando el usuario no tiene permiso (no admin): se deja de sondear */
    let detenido = false
    /** dedupe: nunca solapar dos consultas en vuelo */
    let enVuelo = false
    let timer: ReturnType<typeof setInterval> | null = null

    const consultar = async () => {
      if (cancelado || detenido || enVuelo) return
      enVuelo = true
      try {
        const r = await obtenerEstadoScrapingAction()
        if (cancelado) return
        if (r.success && r.data) {
          setJob(r.data)

          // Transición a finalizado: avisar una sola vez con el resumen
          if (estadoPrevio.current === "EJECUTANDO" && r.data.estado !== "EJECUTANDO") {
            const completados = r.data.items.filter((i) => i.estado === "COMPLETADO").length
            const errores = r.data.items.filter((i) => i.estado === "ERROR").length
            const props = r.data.items.reduce(
              (acc, i) => acc + (i.totalPropiedades ?? i.propsAcumuladas ?? 0),
              0,
            )
            if (r.data.estado === "COMPLETADO") {
              toast.success(
                "Scraping finalizado",
                `${completados} URL${completados === 1 ? "" : "s"} completadas · ${props} propiedades. Continúa en Datos → Importación.`,
                8000,
              )
            } else {
              const titulo =
                r.data.estado === "CANCELADO"
                  ? "Scraping cancelado"
                  : "Scraping finalizado con errores"
              toast.warning(titulo, `${completados} completadas · ${errores} con error.`, 8000)
            }
          }
          estadoPrevio.current = r.data.estado
        } else if (r.error) {
          // Solo dejar de sondear si el error es PERMANENTE (no admin /
          // sin sesión). Cualquier otro error (red, compilación, timeout)
          // es transitorio: reintentar en el próximo tick.
          if (/no autenticado|no autorizado/i.test(r.error)) {
            detenido = true
            if (timer) clearInterval(timer)
            timer = null
          }
        }
      } catch {
        // Red caída o servidor reiniciado: reintentar en el próximo tick
      } finally {
        enVuelo = false
      }
    }

    // Re-consulta instantánea al volver a la pestaña o a la ventana
    // (sin esperar el siguiente tick de 15s)
    const reconsultar = () => {
      if (document.visibilityState === "visible") void consultar()
    }

    consultar()
    timer = setInterval(consultar, INTERVALO_INDICADOR)
    document.addEventListener("visibilitychange", reconsultar)
    window.addEventListener("focus", reconsultar)
    return () => {
      cancelado = true
      if (timer) clearInterval(timer)
      document.removeEventListener("visibilitychange", reconsultar)
      window.removeEventListener("focus", reconsultar)
    }
  }, [])

  const ejecutando = job?.estado === "EJECUTANDO"
  return { job, ejecutando }
}

/** Pill flotante arrastrable y colapsable con el progreso del scraping activo */
export function IndicadorScraping() {
  const { job, ejecutando } = useScrapingActivo()
  const router = useRouter()

  /** null = posición por defecto (esquina inferior derecha) */
  const [pos, setPos] = useState<Posicion | null>(null)
  const [colapsado, setColapsado] = useState(false)
  const [arrastrando, setArrastrando] = useState(false)

  const pillRef = useRef<HTMLDivElement | null>(null)
  /** Datos del gesto en curso (origen del puntero y de la pill) */
  const dragInfo = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
    activo: boolean
  } | null>(null)

  // Restaurar posición y estado colapsado entre navegaciones (localStorage).
  // Debe ser post-mount para no romper la hidratación SSR (localStorage solo
  // existe en el browser), por eso el setState síncrono dentro del efecto.
  useEffect(() => {
    try {
      const c = localStorage.getItem(CLAVE_COLAPSADO)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- patrón legítimo: sync con storage del browser tras el mount (evita mismatch de hidratación SSR)
      if (c !== null) setColapsado(c === "true")
      const p = localStorage.getItem(CLAVE_POS)
      if (p) {
        const guardada = JSON.parse(p) as Posicion
        // Clamp por si la ventana es más chica que cuando se guardó
        const x = Math.min(Math.max(MARGEN_BORDE, guardada.x), window.innerWidth - TAM_MINI - MARGEN_BORDE)
        const y = Math.min(Math.max(MARGEN_BORDE, guardada.y), window.innerHeight - TAM_MINI - MARGEN_BORDE)
        setPos({ x, y })
      }
    } catch {
      // localStorage indisponible: usar valores por defecto
    }
  }, [])

  if (!ejecutando || !job) return null

  const terminados = job.items.filter(
    (i) => i.estado !== "PENDIENTE" && i.estado !== "EJECUTANDO",
  ).length
  const total = job.items.length
  const itemActual = job.items.find((i) => i.estado === "EJECUTANDO") ?? null
  const pct = total > 0 ? Math.round((terminados / total) * 100) : 0
  const conError = job.items.some((i) => i.estado === "ERROR")

  /** Ancla el movimiento dentro de la ventana visible */
  const clampPos = (x: number, y: number): Posicion => {
    const rect = pillRef.current?.getBoundingClientRect()
    const w = rect?.width ?? (colapsado ? TAM_MINI : 288)
    const h = rect?.height ?? (colapsado ? TAM_MINI : 150)
    return {
      x: Math.min(Math.max(MARGEN_BORDE, x), window.innerWidth - w - MARGEN_BORDE),
      y: Math.min(Math.max(MARGEN_BORDE, y), window.innerHeight - h - MARGEN_BORDE),
    }
  }

  const onPointerDown = (e: React.PointerEvent) => {
    // Solo botón principal (ignora click derecho / multitouch extra)
    if (e.button !== 0) return
    const rect = pillRef.current?.getBoundingClientRect()
    if (!rect) return
    dragInfo.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: rect.left,
      originY: rect.top,
      activo: false,
    }
    // Capturar el puntero: los move/up siguen llegando aunque salga de la pill
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragInfo.current
    if (!d) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    // Umbral: un gesto pequeño sigue siendo click, no arrastre
    if (!d.activo && Math.hypot(dx, dy) > UMBRAL_DRAG) d.activo = true
    if (d.activo) {
      setArrastrando(true)
      setPos(clampPos(d.originX + dx, d.originY + dy))
    }
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const d = dragInfo.current
    dragInfo.current = null
    setArrastrando(false)
    ;(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId)
    if (!d) return

    if (d.activo) {
      // Terminó un arrastre: persistir dónde quedó
      if (pos) {
        try {
          localStorage.setItem(CLAVE_POS, JSON.stringify(pos))
        } catch {
          // localStorage indisponible
        }
      }
      return
    }

    // Click simple: colapsar/expandir, salvo que el click sea sobre un
    // botón de acción interno ("Ver detalle" navega y no colapsa)
    const enAccionInterna = (e.target as HTMLElement).closest("[data-pill-accion]")
    if (enAccionInterna) return
    setColapsado((prev) => {
      const nuevo = !prev
      try {
        localStorage.setItem(CLAVE_COLAPSADO, String(nuevo))
      } catch {
        // localStorage indisponible
      }
      return nuevo
    })
  }

  // ---- Render: botón colapsado (anillo de progreso + punto pulsante) ----
  if (colapsado) {
    const radio = 18
    const circunferencia = 2 * Math.PI * radio
    return (
      <div
        ref={pillRef}
        className={cn(
          "fixed z-50 select-none touch-none",
          !pos && "bottom-4 right-4",
          arrastrando ? "cursor-grabbing" : "cursor-pointer",
        )}
        style={pos ? { left: pos.x, top: pos.y } : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        <button
          title={`Scraper en ejecución · ${pct}% — click para expandir`}
          className="relative block h-[46px] w-[46px] rounded-full border border-slate-700/60 bg-slate-900/95 backdrop-blur-xl shadow-2xl transition-transform hover:scale-105 active:scale-95"
        >
          {/* Anillo de progreso */}
          <svg
            width="46"
            height="46"
            viewBox="0 0 46 46"
            className="-rotate-90"
          >
            <circle
              cx="23"
              cy="23"
              r={radio}
              stroke="rgb(51, 65, 85)"
              strokeWidth="4"
              fill="none"
            />
            <circle
              cx="23"
              cy="23"
              r={radio}
              stroke={conError ? "rgb(251, 191, 36)" : "#FAB90E"}
              strokeWidth="4"
              fill="none"
              strokeLinecap="round"
              strokeDasharray={circunferencia}
              strokeDashoffset={circunferencia * (1 - pct / 100)}
              className="transition-all duration-500"
            />
          </svg>

          {/* Icono del scraper (mismo del submenú Datos → Scraper) al centro */}
          <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <Bug
              className={cn(
                "w-[18px] h-[18px]",
                conError ? "text-amber-400" : "text-[#FAB90E]",
              )}
            />
          </span>
        </button>
      </div>
    )
  }

  // ---- Render: pill expandida ----
  return (
    <div
      ref={pillRef}
      className={cn(
        "fixed z-50 animate-fadeIn select-none touch-none",
        !pos && "bottom-4 right-4",
        arrastrando ? "cursor-grabbing" : "cursor-grab",
      )}
      style={pos ? { left: pos.x, top: pos.y } : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
    >
      <div className="w-72 rounded-xl border border-slate-700/60 bg-slate-900/95 backdrop-blur-xl shadow-2xl overflow-hidden">
        {/* Cabecera */}
        <div className="flex items-center gap-2.5 px-4 pt-3.5 pb-2">
          <Loader2 className="w-4 h-4 text-[#FAB90E] animate-spin shrink-0" />
          <p className="flex-1 text-sm font-semibold text-white">Scraper en ejecución</p>
          <span
            className={cn(
              "text-xs font-mono px-2 py-0.5 rounded-full border",
              conError
                ? "text-amber-400 border-amber-500/30 bg-amber-500/10"
                : "text-emerald-400 border-emerald-500/30 bg-emerald-500/10",
            )}
          >
            {terminados}/{total}
          </span>
        </div>

        {/* Barra de progreso del lote */}
        <div className="px-4 pb-2">
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#FAB90E] to-blue-500 rounded-full transition-all duration-500"
              style={{ width: `${Math.max(4, pct)}%` }}
            />
          </div>
        </div>

        {/* Detalle del item actual */}
        <div className="px-4 pb-3 space-y-0.5">
          <p className="text-xs text-slate-300 truncate">
            {itemActual ? itemActual.etiqueta : "Preparando siguiente URL…"}
          </p>
          {itemActual?.paginaActual && itemActual.paginasTotales ? (
            <p className="text-[11px] text-slate-500">
              Página {itemActual.paginaActual} de {itemActual.paginasTotales}
              {itemActual.totalPropiedades
                ? ` · ${itemActual.totalPropiedades} propiedades`
                : itemActual.propsAcumuladas
                  ? ` · ${itemActual.propsAcumuladas} acumuladas`
                  : ""}
            </p>
          ) : null}
        </div>

        {/* Acción (data-pill-accion: su click NO colapsa la pill) */}
        <button
          data-pill-accion
          onClick={() => router.push("/dashboard/datos/scraper")}
          className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-blue-400 bg-slate-800/60 hover:bg-slate-800 hover:text-blue-300 transition-colors cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          Ver detalle y consola
        </button>
      </div>
    </div>
  )
}
