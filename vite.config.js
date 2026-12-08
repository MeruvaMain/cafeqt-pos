import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Project cafeqt-pos: chỉ có trang Bán hàng, chạy ở gốc "/".
// Dùng chung database Supabase với project github-admin (trang quản trị).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // GitHub Pages: trang nằm ở https://<tài-khoản>.github.io/cafeqt-pos/
  base: '/cafeqt-pos/',
  define: { __CAFEQT_APP__: JSON.stringify('pos') },
  server: { port: 5174 },
  build: { chunkSizeWarningLimit: 1200 },
})
