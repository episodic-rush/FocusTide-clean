import { defineConfig } from 'vitest/config'

export default defineConfig({
  // The root tsconfig.json extends .nuxt/tsconfig.json, which only exists after
  // a build/prepare. Provide the compiler options inline so the test suite can
  // always be transformed, even from a completely clean checkout.
  esbuild: {
    tsconfigRaw: {
      compilerOptions: {
        target: 'es2022',
        module: 'esnext',
        moduleResolution: 'bundler',
        strict: true,
        esModuleInterop: true,
        skipLibCheck: true
      }
    }
  },
  test: {
    include: ['tests/**/*.spec.ts'],
    environment: 'node',
    // Each spec boots (or reuses) the SSR server; keep spec files sequential
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 600_000,
    teardownTimeout: 30_000
  }
})
