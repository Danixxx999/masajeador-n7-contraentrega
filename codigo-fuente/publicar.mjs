// Deja la carpeta "subir" lista con lo último: es la que mandas al hosting.
import fs from 'node:fs'
const destino = new URL('../subir/', import.meta.url)
fs.rmSync(destino, { recursive: true, force: true })
fs.cpSync(new URL('./dist/', import.meta.url), destino, { recursive: true })
console.log('\nListo: la carpeta "subir" quedó actualizada. Sube TODO lo que hay adentro a tu hosting.\n')
