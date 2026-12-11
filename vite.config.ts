import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiKey = process.env.VITE_GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || '';
  const enforceRedirect = process.env.VITE_ENFORCE_ACC_REDIRECT || env.VITE_ENFORCE_ACC_REDIRECT || 'false';

  return {
    plugins: [react(), tailwindcss()],
    define: {
      'import.meta.env.VITE_GEMINI_API_KEY': JSON.stringify(apiKey),
      'process.env.VITE_GEMINI_API_KEY': JSON.stringify(apiKey),
      'import.meta.env.VITE_ENFORCE_ACC_REDIRECT': JSON.stringify(enforceRedirect),
      'process.env.VITE_ENFORCE_ACC_REDIRECT': JSON.stringify(enforceRedirect),
    },
    server: {
      port: 6173,
      strictPort: true,
      host: true,
    },
  };
});
