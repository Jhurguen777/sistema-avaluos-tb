import { defineConfig } from "vitest/config"
import { fileURLToPath } from "node:url"

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
  resolve: {
    alias: [
      // Los alias específicos deben ir antes del genérico "@"
      { find: "@/components", replacement: r("components") },
      { find: "@/app", replacement: r("app") },
      { find: "@/lib", replacement: r("lib") },
      { find: "@/shared", replacement: r("src/shared") },
      { find: "@/modules", replacement: r("src/modules") },
      { find: "@/config", replacement: r("src/config") },
      { find: "@/constants", replacement: r("src/constants") },
      { find: "@/types", replacement: r("src/types") },
      { find: "@", replacement: r(".") },
    ],
  },
})
