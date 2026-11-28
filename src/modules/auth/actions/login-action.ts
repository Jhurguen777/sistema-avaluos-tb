/**
 * Server Action: inicio de sesión
 *
 * Envuelve `signIn("credentials")` del lado del servidor para poder leer el
 * código del error (CredentialsSignin) y traducirlo a un mensaje en español
 * para el cliente (el cliente `signIn` de next-auth/react pierde ese código).
 */

"use server"

import { signIn } from "@/shared/auth/nextauth"
import { CredentialsSignin } from "next-auth"

const MENSAJES_ERROR: Record<string, string> = {
  USER_INACTIVE:
    "Sus credenciales están desactivadas. Contáctese con un administrador.",
  RATE_LIMITED_EMAIL:
    "Demasiados intentos para este email. Espere 30 minutos antes de reintentar.",
  RATE_LIMITED_IP:
    "Demasiados intentos desde su conexión. Espere 30 minutos antes de reintentar.",
}

export interface LoginResult {
  ok: boolean
  error?: string
}

/** Autentica al usuario y establece la cookie de sesión */
export async function iniciarSesionAction(
  email: string,
  password: string,
): Promise<LoginResult> {
  try {
    await signIn("credentials", { email, password, redirect: false })
    return { ok: true }
  } catch (error) {
    if (error instanceof CredentialsSignin) {
      const code = (error as { code?: string }).code
      return {
        ok: false,
        error: MENSAJES_ERROR[code ?? ""] ?? "Credenciales inválidas. Verifique sus datos.",
      }
    }
    console.error("Error en login:", error)
    return { ok: false, error: "Error al iniciar sesión. Inténtelo nuevamente." }
  }
}
