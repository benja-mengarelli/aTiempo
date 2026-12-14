import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      // 'prompt': la versión nueva espera a que el usuario toque "Actualizar"
      // o a que la app pase a segundo plano (ver AvisoActualizacion.jsx)
      registerType: 'prompt',
      includeAssets: [
        'img/icono-192.png',
        'img/icono-512.png',
        'img/icono-180-ios.png',
        'img/icono-167-ios.png',
        'img/icono-152-ios.png'
      ],
      manifest: {
        name: 'A tiempo',
        short_name: 'A tiempo',
        description: 'Sistema de control de jornadas',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#000000',
        theme_color: '#000000',
        icons: [
          { src: '/img/icono-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/img/icono-512.png', sizes: '512x512', type: 'image/png' },
          { src: "/img/icono-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ]
      }
    })

    ],
})
