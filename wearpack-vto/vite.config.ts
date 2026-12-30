import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Serves MediaPipe WASM files directly from node_modules during dev/preview
 * without duplicating 30 MB of binary assets into public/ (Zero-Trash).
 */
function serveLocalMediapipeWasm(): Plugin {
  const wasmDir = path.resolve(import.meta.dirname, 'node_modules/@mediapipe/tasks-vision/wasm');
  return {
    name: 'serve-local-mediapipe-wasm',
    configureServer(server) {
      server.middlewares.use('/mediapipe-wasm', (req, res, next) => {
        const cleanName = path.basename((req.url ?? '').split('?')[0]);
        if (!cleanName) return next();
        const target = path.join(wasmDir, cleanName);
        if (!fs.existsSync(target)) return next();

        res.setHeader(
          'Content-Type',
          cleanName.endsWith('.wasm') ? 'application/wasm' : 'application/javascript',
        );
        fs.createReadStream(target).pipe(res);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), serveLocalMediapipeWasm()],
  server: {
    host: true,
    port: 5173,
    allowedHosts: [ 'app.daffadev.my.id' ]
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 700,
  },
});
