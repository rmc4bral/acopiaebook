// Completa /docs para GitHub Pages: libros de muestra y archivo .nojekyll.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
const docs = new URL('../../docs/', import.meta.url)
mkdirSync(new URL('demo/', docs), { recursive: true })
for (const f of ['manual-de-lectura-lenta', 'cartografia-del-viento', 'pequena-guia-de-estrellas']) {
  cpSync(new URL(`../../sql/demo/${f}.pdf`, import.meta.url), new URL(`demo/${f}.pdf`, docs))
  cpSync(new URL(`../../sql/demo/${f}.jpg`, import.meta.url), new URL(`demo/${f}.jpg`, docs))
}
writeFileSync(new URL('.nojekyll', docs), '')
rmSync(new URL('logo-mark.svg', docs), { force: true })
