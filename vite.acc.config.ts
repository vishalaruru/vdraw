import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiKey = process.env.VITE_GEMINI_API_KEY || env.VITE_GEMINI_API_KEY || '';

  return {
    plugins: [react(), tailwindcss()],
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
      'process.env': JSON.stringify({ NODE_ENV: 'production' }),
      'import.meta.env.VITE_GEMINI_API_KEY': JSON.stringify(apiKey),
      'process.env.VITE_GEMINI_API_KEY': JSON.stringify(apiKey),
    },
    build: {
      outDir: 'dist-acc',
      emptyOutDir: true,
      lib: {
        entry: 'src/singleSpaEntry.ts',
        formats: ['system'],
        fileName: () => 'acc-datk.js',
      },
      rollupOptions: {
        output: {
          format: 'system',
          entryFileNames: 'acc-datk.js',
          assetFileNames: 'acc-datk.[ext]',
        },
      },
    },
  };
});
