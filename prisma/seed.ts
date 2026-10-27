import { PrismaClient } from "@prisma/client"
import bcrypt from "bcryptjs"

/**
 * Seed: Usuario administrador inicial.
 *
 * Crea (o confirma) el usuario ADMIN usando las variables de entorno
 * ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME. Es idempotente (upsert).
 *
 * Uso individual:  npx prisma db seed  (o integrado en seed-all.ts)
 *
 * @param prisma Cliente Prisma reutilizable.
 */
export async function seedAdmin(prisma: PrismaClient) {
  // Seguridad: NO hay credenciales por defecto. Si no se definen las env vars,
  // el seed falla en lugar de crear un admin con contraseña predecible.
  const email = process.env.ADMIN_EMAIL
  const password = process.env.ADMIN_PASSWORD
  if (!email || !password) {
    throw new Error(
      "Faltan ADMIN_EMAIL / ADMIN_PASSWORD en las variables de entorno. " +
        "Defínelas en .env con credenciales FUERTES antes de sembrar el admin.",
    )
  }
  if (password.length < 8) {
    throw new Error("ADMIN_PASSWORD debe tener al menos 8 caracteres.")
  }
  const name = process.env.ADMIN_NAME ?? "Administrador"

  const hashedPassword = await bcrypt.hash(password, 10)

  const admin = await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      name,
      password: hashedPassword,
      role: "ADMIN",
      isActive: true,
      emailVerified: new Date(),
    },
  })

  console.log(`✅ Usuario administrador: ${admin.email}`)
}

declare const require: NodeJS.Require

async function main() {
  const prisma = new PrismaClient()
  try {
    await seedAdmin(prisma)
  } catch (e) {
    console.error("❌ Error al sembrar admin:", e)
    process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main()
}
