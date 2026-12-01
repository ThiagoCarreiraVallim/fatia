import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/__tests__/**/*.test.ts'],
    // Vários agentes dividem a máquina: no máximo 2 workers (kiro-redesign.md, 3b).
    maxWorkers: 2,
  },
});
