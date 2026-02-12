import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import svgr from 'vite-plugin-svgr';

export default defineConfig({
  plugins: [react(), svgr()],
  root: '.',
  build: {
    outDir: '../dist/webview-sidebar',
    emptyOutDir: true,
    rollupOptions: {
      input: 'index.html'
    },
    assetsInlineLimit: 0
  },
  assetsInclude: ['**/*.svg']
});




