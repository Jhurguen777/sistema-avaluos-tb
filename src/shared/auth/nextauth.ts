/**
 * NextAuth Configuration
 * Configuración completa de autenticación NextAuth v5
 *
 * Seguridad:
 *  - Rate limiting por email Y por IP (5 intentos / 15 min → bloqueo 30 min).
 *  - Los errores de login se propagan con códigos (`USER_INACTIVE`,
 *    `RATE_LIMITED_*`) vía subclases de `CredentialsSignin` para que el
 *    cliente pueda mostrar el mensaje correcto.
 *  - El JWT se revalida contra la BD cada 60 s: desactivar o degradar a un
 *    usuario tiene efecto de inmediato (sin esperar la expiración de 8 h).
 *  - Cada intento de login se persiste en `LoginAttempt` con IP y user-agent.
 */

import NextAuth from "next-auth"
import Credentials from "next-auth/providers/credentials"
import { CredentialsSignin } from "next-auth"
import type { Role } from "@prisma/client"
import { prisma } from "@/shared/database/prisma"
import bcrypt from "bcryptjs"
import { z } from "zod"
import {
  isEmailBlocked,
  recordEmailAttempt,
  isIPBlocked,
  hasIPExceededLimit,
  recordIPAttempt,
} from "@/shared/security/rate-limiter"
import { loginAttemptRepository } from "@/modules/auth/repositories/login-attempt-repository"
import { getPermisosEfectivos, type PermisosUsuario } from "@/config/modulos-permisos"

/** Error de login con código de propagación al cliente */
class LoginError extends CredentialsSignin {
  constructor(code: string) {
    super()
    this.code = code
  }
}

/** Extrae la IP real del request (detrás de proxy inverso usa x-forwarded-for) */
function obtenerIPDeRequest(req?: Request): string {
  try {
    if (!req?.headers) return "desconocida"
    const fwd = req.headers.get("x-forwarded-for")
    if (fwd) return fwd.split(",")[0].trim()
    return req.headers.get("x-real-ip") ?? "desconocida"
  } catch {
    return "desconocida"
  }
}

// === Revalidación de sesión (caché en memoria, 60 s por usuario) ===
interface EstadoUsuarioCache {
  ts: number
  activo: boolean
  role?: string
  permisos?: PermisosUsuario
}
const cacheSesion = new Map<string, EstadoUsuarioCache>()
const REVALIDACION_MS = 60_000

// === Limpieza oportunista de LoginAttempt (una vez cada 24h por proceso) ===
// deleteOldAttempts existía pero nadie lo invocaba: la tabla crecía sin tope
let ultimaLimpiezaIntentos = 0
const LIMPIEZA_INTENTOS_MS = 24 * 60 * 60 * 1000
function limpiarIntentosSiToca(): void {
  if (Date.now() - ultimaLimpiezaIntentos < LIMPIEZA_INTENTOS_MS) return
  ultimaLimpiezaIntentos = Date.now()
  void loginAttemptRepository
    .deleteOldAttempts(90)
    .then((n) => {
      if (n > 0) console.log(`nextauth: ${n} intentos de login antiguos eliminados`)
    })
    .catch((e) => console.error("nextauth: limpieza de LoginAttempt falló:", e))
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60, // 8 horas (mejorado de 30 días)
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [
    Credentials({
      id: "credentials",
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" }
      },
      authorize: async (credentials, req) => {
        // Validar formato de credenciales
        const parsedCredentials = z
          .object({ email: z.string().email(), password: z.string().min(6) })
          .safeParse(credentials)

        if (!parsedCredentials.success) {
          return null
        }

        const { email, password } = parsedCredentials.data
        const ip = obtenerIPDeRequest(req)
        const userAgent = req?.headers.get("user-agent") ?? undefined
        limpiarIntentosSiToca()

        const registrarIntento = async (success: boolean) => {
          recordEmailAttempt(email, success)
          if (ip !== "desconocida") recordIPAttempt(ip, success)
          await loginAttemptRepository
            .create({ email, success, ipAddress: ip, userAgent })
            .catch((e) => console.error("Error registrando LoginAttempt:", e))
        }

        // Rate limiting por IP (password spraying desde una misma conexión).
        // Con IP "desconocida" (servidor expuesto directo, sin proxy de confianza:
        // el header x-forwarded-for es spoofable) NO se limita por IP: el bucket
        // compartido permitiría a UN atacante bloquear el login de TODOS los
        // usuarios 30 min. La protección por email sigue activa. Detrás del
        // proxy de producción la IP siempre está disponible.
        if (ip !== "desconocida" && (isIPBlocked(ip) || hasIPExceededLimit(ip))) {
          throw new LoginError("RATE_LIMITED_IP")
        }

        // Rate limiting por email
        if (isEmailBlocked(email)) {
          throw new LoginError("RATE_LIMITED_EMAIL")
        }

        // Buscar usuario
        const user = await prisma.user.findUnique({
          where: { email }
        })

        if (!user) {
          await registrarIntento(false)
          return null
        }

        // Usuario existe pero está inactivo
        if (!user.isActive) {
          await registrarIntento(false)
          throw new LoginError("USER_INACTIVE")
        }

        // Verificar password
        const passwordsMatch = await bcrypt.compare(password, user.password)

        if (!passwordsMatch) {
          await registrarIntento(false)
          return null
        }

        // Login exitoso - registrar intento y resetear contadores
        await registrarIntento(true)

        // Actualizar último login
        try {
          await prisma.user.update({
            where: { id: user.id },
            data: { lastLoginAt: new Date() }
          })
        } catch (error) {
          console.error("Error updating last login:", error)
        }

        const permisos = getPermisosEfectivos(user.permisos as PermisosUsuario | null, user.role)

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          permisos,
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        // Login recién realizado: guardar rol/permisos y sembrar la caché
        const u = user as unknown as { id?: string; role?: Role; permisos?: PermisosUsuario }
        token.role = u.role as Role
        token.id = u.id as string
        token.permisos = u.permisos as PermisosUsuario
        token.desactivado = false
        cacheSesion.set(u.id as string, {
          ts: Date.now(),
          activo: true,
          role: u.role,
          permisos: u.permisos,
        })
        return token
      }

      // Peticiones siguientes: revalidar contra BD con caché de 60 s para que
      // desactivar/eliminar/degradar a un usuario tenga efecto inmediato
      const id = token.id as string | undefined
      if (!id) return token

      let estado = cacheSesion.get(id)
      if (!estado || Date.now() - estado.ts > REVALIDACION_MS) {
        try {
          const db = await prisma.user.findUnique({
            where: { id },
            select: { isActive: true, role: true, permisos: true },
          })
          if (!db) {
            estado = { ts: Date.now(), activo: false }
          } else {
            estado = {
              ts: Date.now(),
              activo: db.isActive,
              role: db.role,
              permisos: getPermisosEfectivos(db.permisos as PermisosUsuario | null, db.role),
            }
          }
          cacheSesion.set(id, estado)
        } catch (error) {
          // Ante fallo de BD se conserva el estado conocido (fail-open para no
          // cerrar la sesión a todo el sistema por un problema transitorio)
          console.error("Error revalidando sesión JWT:", error)
        }
      }

      if (estado && !estado.activo) {
        token.desactivado = true
        return token
      }

      token.desactivado = false
      if (estado?.role) {
        token.role = estado.role as Role
        token.permisos = estado.permisos as PermisosUsuario
      }
      return token
    },
    async session({ session, token }) {
      // Usuario desactivado/eliminado: sesión inválida (auth() → null)
      if (token?.desactivado) {
        return null as unknown as typeof session
      }
      if (token) {
        session.user.id = token.id as string
        session.user.role = token.role
        session.user.permisos = token.permisos
      }
      return session
    },
  },
  trustHost: true,
  debug: process.env.NODE_ENV === 'development',
})
