import { defineConfig } from 'vite';

// The D1 contracts live in ../../packages/contracts (ARCHITECTURE §7), outside this app's folder.
// __DEMO__: the simulated adapter exists only in the dev server and in `--mode preview` (the website's labelled design
// preview). A normal `vite build` — what goes into the APK — compiles it out: no simulated people, positions or counts ship.
export default defineConfig(({ command, mode }) => ({
  define: { __DEMO__: JSON.stringify(command === 'serve' || mode === 'preview') },
  server: { fs: { allow: ['..', '../../packages'] } },
  build: { target: 'es2022', assetsInlineLimit: 0 },
}));
