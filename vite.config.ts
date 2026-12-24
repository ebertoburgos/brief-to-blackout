import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths let the built game run from any folder, including GitHub Pages.
  base: './',
  plugins: [react()],
  test: { include: ['tests/**/*.test.ts'] },
});
