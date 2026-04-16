import path from "path"
import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes("mapbox-gl") || id.includes("react-map-gl")) return "mapbox"
          if (id.includes("recharts")) return "charts"
          if (id.includes("@radix-ui/react-accordion") || id.includes("@radix-ui/react-dialog")) return "ui"
          return undefined
        },
      },
    },
  },
})
