import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'


export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          "react-vendor": ["react", "react-dom", "react-router-dom"],
          charts: ["recharts"],
          ocr: ["tesseract.js"],
          emoji: ["emoji-picker-react"],
          markdown: ["react-markdown", "remark-gfm"],
        },
      },
    },
  },
})
