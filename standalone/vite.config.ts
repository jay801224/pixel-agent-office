import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

const shimPath = path.resolve(__dirname, 'src', 'vscodeApi.ts')
const standaloneNodeModules = path.resolve(__dirname, 'node_modules')

export default defineConfig({
  plugins: [react()],
  root: path.resolve(__dirname),
  build: {
    outDir: 'dist/renderer',
    emptyOutDir: true,
  },
  base: './',
  resolve: {
    alias: [
      // Redirect all vscodeApi imports to the Electron IPC shim
      {
        find: /^(\.\.?\/)+(vscodeApi)(\.js)?$/,
        replacement: shimPath,
      },
      // Force single React instance from standalone's node_modules
      {
        find: 'react',
        replacement: path.join(standaloneNodeModules, 'react'),
      },
      {
        find: 'react-dom',
        replacement: path.join(standaloneNodeModules, 'react-dom'),
      },
    ],
  },
})
