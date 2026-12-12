import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
export default defineConfig({
  testDir: './tests',
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.NETOPS_FRONTEND || 'http://127.0.0.1:5173',
    launchOptions: existsSync(edge) ? { executablePath: edge } : {},
  },
})
