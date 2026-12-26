import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/scenarios', testMatch:'**/*.spec.ts',
  workers: 1, reporter: 'list',
  use: {
    viewport: {width:1920,height:1080},
    locale:'es-ES',
    screenshot:'only-on-failure',
    trace:'retain-on-failure'
  }
})
