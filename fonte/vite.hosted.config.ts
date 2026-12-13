import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import { viteSingleFile } from "vite-plugin-singlefile"
// Build em arquivo HTML único (para hospedar como página). O build normal continua em vite.config.ts.
export default defineConfig({ plugins: [react(), viteSingleFile()], build: { outDir: "dist-hosted", chunkSizeWarningLimit: 4000 } })
