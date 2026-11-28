"use client"

import { signOut as nextAuthSignOut } from "next-auth/react"
import { useRouter } from "next/navigation"
import { LogOut } from "lucide-react"
import { cn } from "@/lib/utils"

interface SignOutButtonProps {
  isCollapsed?: boolean
  variant?: "sidebar" | "header"
}

export function SignOutButton({ isCollapsed = false, variant = "sidebar" }: SignOutButtonProps) {
  const router = useRouter()

  const handleSignOut = async () => {
    try {
      // signOut de NextAuth (client) borra la cookie JWT REAL: incluye el CSRF
      // token que /api/auth/signout exige. El fetch manual anterior respondía
      // 400 y la sesión seguía activa tras "cerrar sesión".
      await nextAuthSignOut({ redirectTo: "/login" })
    } catch (error) {
      console.error("Error al cerrar sesión:", error)
      // En caso de error, igual redirigir al login
      router.push("/login")
    }
  }

  if (variant === "header") {
    return (
      <button
        onClick={handleSignOut}
        title="Cerrar sesión"
        className="flex items-center gap-2 px-3 sm:px-4 py-2 text-sm font-medium text-red-400 bg-red-600/15 hover:bg-red-600/30 rounded-lg transition-all duration-200 border border-red-500/30 hover:border-red-500/50"
      >
        <LogOut className="w-4 h-4" />
        <span className="hidden sm:inline">Cerrar sesión</span>
      </button>
    )
  }

  return (
    <button
      onClick={handleSignOut}
      className={cn(
        "w-full text-left flex items-center gap-3 py-2 px-3.5 rounded-lg",
        // === FIX #2: Hover solo en Desktop ===
        "md:hover:bg-slate-800/30 transition-all duration-200 ease-in-out group",
        isCollapsed && "justify-center"
      )}
    >
      <div className="p-1.5 rounded-md text-slate-400 md:group-hover:text-slate-200 transition-colors duration-200">
        <LogOut className="w-4.5 h-4.5" />
      </div>
      {!isCollapsed && (
        <span className="text-sm font-medium text-slate-400 md:group-hover:text-slate-200 transition-colors duration-200">
          Cerrar Sesión
        </span>
      )}
    </button>
  )
}
