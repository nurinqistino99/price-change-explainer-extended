// Nuxt configuration. All settings come from environment variables at run time (see .env.example).
// Rows from SQLite and regex groups are checked by the code itself, so unchecked index access is allowed.
const tsOptions = { compilerOptions: { noUncheckedIndexedAccess: false } }

export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  ssr: false, // pages are rendered in the browser; every piece of data comes from the checked API
  devtools: { enabled: false },
  modules: ['@nuxt/eslint'],
  css: ['~/assets/main.css'],
  app: {
    head: {
      title: 'Novaria Insight – Supplier & Cost Intelligence',
      htmlAttrs: { lang: 'en' },
      meta: [{ name: 'viewport', content: 'width=device-width, initial-scale=1' }],
    },
  },
  nitro: {
    preset: 'node-server',
    esbuild: { options: { target: 'es2022' } }, // BigInt for exact money arithmetic
    typescript: { tsConfig: tsOptions },
  },
  typescript: {
    strict: true,
    tsConfig: tsOptions,
    sharedTsConfig: tsOptions,
    nodeTsConfig: tsOptions,
  },
})
