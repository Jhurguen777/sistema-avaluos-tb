"use client"

import { useEffect, useRef, useState } from "react"
import { useSession } from "next-auth/react"
import Image from "next/image"

/** Tiempo mínimo visible del modal (ms): evita el parpadeo cuando la sesión resuelve al instante */
const MINIMO_VISIBLE_MS = 800

/**
 * Modal de carga del panel: cubre el contenido con "Cargando datos de usuario…"
 * mientras la sesión se resuelve. Al desaparecer, el sidebar ya tiene el rol y
 * los permisos reales (resolución en components/sidebar.tsx).
 *
 * SIN redirects desde el cliente: si realmente no hay sesión, cada página del
 * panel redirige a /login por su cuenta (server-side, con auth()).
 *
 * ⚠️ El login se hace con signIn en una SERVER ACTION: la cookie se crea en el
 * servidor, pero el caché del SessionProvider del navegador puede quedar en
 * "unauthenticated" al entrar por primera vez (y solo se refresca al recargar).
 * Por eso, si al montar la sesión no está lista, se dispara UN solo update()
 * que re-consulta /api/auth/session con la cookie ya existente — esto evita el
 * modal trabado que solo se arreglaba con F5.
 */
export function GateSesion({ children }: { children: React.ReactNode }) {
  const { status, update } = useSession()
  const [minimoCumplido, setMinimoCumplido] = useState(false)
  /** Garantiza UN sola re-consulta por montaje (evita bucles con el provider) */
  const refetchDisparado = useRef(false)

  useEffect(() => {
    const t = setTimeout(() => setMinimoCumplido(true), MINIMO_VISIBLE_MS)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    if (refetchDisparado.current) return
    if (status === "unauthenticated" || status === "loading") {
      refetchDisparado.current = true
      // Re-consulta la sesión al servidor: trae la sesión fresca de la cookie
      void update()?.catch(() => {
        /* fallo de red: las páginas del panel deciden por su cuenta */
      })
    }
  }, [status, update])

  // Cubre mientras la sesión no esté lista o el mínimo de tiempo no se cumpla
  const mostrandoModal = status !== "authenticated" || !minimoCumplido

  return (
    <>
      {children}
      {mostrandoModal && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-6 p-8 sm:p-10 rounded-2xl bg-slate-900/90 border border-slate-700/60 shadow-2xl">
            <div className="relative">
              <div className="absolute inset-0 bg-gradient-to-tr from-purple-500/20 to-blue-500/20 rounded-xl blur-xl" />
              <Image
                src="/logo-365soft-icono-blanco.png"
                alt="Avalúos 365soft"
                width={64}
                height={64}
                className="relative w-16 h-16 object-contain animate-pulse"
                priority
              />
            </div>
            <div className="flex items-center gap-3">
              <div className="w-6 h-6 border-4 border-[#FAB90E] border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-slate-300">Cargando datos de usuario…</p>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
