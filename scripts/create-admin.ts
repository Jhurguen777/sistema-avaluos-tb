/**
 * Script para crear usuario administrador inicial
 * Uso: npx ts-node scripts/create-admin.ts
 *
 * Requiere las variables de entorno ADMIN_EMAIL y ADMIN_PASSWORD (mínimo 8
 * caracteres). NO usa credenciales por defecto para evitar admins
 * predecibles; si no hay env vars, el script falla.
 */

import { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"

const prisma = new PrismaClient()

async function createAdmin() {
  try {
    const email = process.env.ADMIN_EMAIL
    const password = process.env.ADMIN_PASSWORD

    if (!email || !password) {
      throw new Error(
        "Faltan ADMIN_EMAIL / ADMIN_PASSWORD en las variables de entorno. " +
          "Defínelas en .env con credenciales FUERTES antes de crear el admin.",
      )
    }
    if (password.length < 8) {
      throw new Error("ADMIN_PASSWORD debe tener al menos 8 caracteres.")
    }

    // Verificar si ya existe un admin con ese email
    const existingAdmin = await prisma.user.findUnique({
      where: { email }
    })

    if (existingAdmin) {
      console.log(`✅ Ya existe un usuario administrador con email ${email}`)
      return
    }

    // Generar hash del password
    const hashedPassword = await bcrypt.hash(password, 10)

    // Crear usuario admin
    const admin = await prisma.user.create({
      data: {
        email,
        name: process.env.ADMIN_NAME ?? "Administrador del Sistema",
        password: hashedPassword,
        role: "ADMIN",
        isActive: true,
        emailVerified: new Date(),
      }
    })

    console.log("✅ Usuario administrador creado exitosamente")
    console.log("📧 Email:", admin.email)
    console.log("🔑 Password: (definido en ADMIN_PASSWORD — no se muestra)")
    console.log("⚠️  Por favor, cambia el password después del primer login")

  } catch (error) {
    console.error("❌ Error creando administrador:", error)
    throw error
  } finally {
    await prisma.$disconnect()
  }
}

createAdmin()
  .then(() => {
    console.log("\n✨ Script finalizado")
    process.exit(0)
  })
  .catch((error) => {
    console.error("\n💥 Script falló:", error)
    process.exit(1)
  })
