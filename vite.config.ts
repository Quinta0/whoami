import { defineConfig } from 'vite'

// two pages: the mountain at /, the classic style at /classic
export default defineConfig({ base: './', build: { rolldownOptions: { input: ['index.html', 'classic.html'] } } })
