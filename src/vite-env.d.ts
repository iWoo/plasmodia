/// <reference types="vite/client" />

/** The build number: how many commits the project had when the game was built (see vite.config.ts). */
declare const __BUILD__: string

/** The test language, made from en.json as the dev server hands it over (see vite.config.ts). */
declare module 'virtual:test-language' {
  const messages: unknown
  export default messages
}
