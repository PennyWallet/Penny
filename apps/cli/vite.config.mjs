// Bundles stellar-pay and everything it uses into one file, so it installs without this repo (see build.mjs).
// Run through the web app's Vite, as the merchants server is (D25), so the CLI gains no dependency.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const example = readFileSync(new URL('../../.env.example', import.meta.url), 'utf8');

// qrcode-terminal writes its colors as "\033", which isn't allowed in the strict module we build.
const modernEscapes = {
  name: 'modern-escapes',
  enforce: 'pre',
  transform: (code, id) =>
    id.includes('/qrcode-terminal/') ? code.replaceAll('\\033', '\\x1b') : undefined,
};

export default {
  root,
  plugins: [modernEscapes],
  logLevel: 'warn',
  define: { __PENNY_ENV_EXAMPLE__: JSON.stringify(example) },
  ssr: { noExternal: true, target: 'node' },
  build: {
    ssr: 'src/index.ts',
    outDir: 'dist',
    emptyOutDir: true,
    target: 'node22',
    minify: false,
    rollupOptions: {
      output: {
        format: 'esm',
        entryFileNames: 'stellar-pay.mjs',
        codeSplitting: false,
        banner: '#!/usr/bin/env node',
      },
    },
  },
};
