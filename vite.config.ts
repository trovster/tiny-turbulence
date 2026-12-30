import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const site = (loadEnv(mode, '.', 'VITE_').VITE_SITE_URL || 'https://tiny-turbulence.games.trovster.com/').replace(/\/?$/, '/')
  return {
    base: './', // works at a domain root or a GitHub Pages repository subpath
    server: { host: '0.0.0.0' },
    plugins: [{ name: 'site-metadata', transformIndexHtml: (html) => html.replaceAll('__SITE_URL__', site) }],
  }
})
