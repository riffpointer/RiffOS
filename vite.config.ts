import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [
    preact(),
    {
      // Keep the SMC scripts on the same browser branch in dev and production.
      // Bundling their CommonJS branch skips registration of the parser globals.
      name: 'smc-browser',
      enforce: 'pre',
      transform(code, id) {
        if (!id.includes('/smc/src/') || !id.endsWith('.js')) return;
        return code.replaceAll('typeof module', "'undefined'").replaceAll('typeof require', "'undefined'");
      },
    },
  ],
  base: './',
  build: {
    target: 'esnext',
    outDir: 'dist',
    sourcemap: false,
  },
  server: {
    port: 8080,
    strictPort: false,
  },
});
