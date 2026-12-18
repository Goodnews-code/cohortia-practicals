import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { devTerminalRunnerPlugin } from './devTerminalRunner';

export default defineConfig({
  plugins: [react(), tailwindcss(), devTerminalRunnerPlugin()],
  server: {
    host: '127.0.0.1',
    open: true,
    strictPort: true,
  },
});
