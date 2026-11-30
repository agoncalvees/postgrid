import { defineConfig } from '@playwright/test'
import base from './playwright.config'

// Native Windows integration: panel in SSH tunnel mode against the readonly agent.
// Run with: node --env-file=.local/native/native.env node_modules/@playwright/test/cli.js test -c playwright.integration.config.ts
export default defineConfig({ ...base, testDir: 'tests/integration', timeout: 120_000 })
