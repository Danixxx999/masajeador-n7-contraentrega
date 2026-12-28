export type Pack = { cantidad: number; precio: number }
export type Datos = { nombre: string; celular: string; ciudad: string; direccion: string; detalle: string }
export type Campo = 'nombre' | 'celular' | 'ciudad' | 'direccion'
export type Ciudad = { ciudad: string; depto: string; texto: string; clave: string; todo: string; rango: number }
export type Orden = { id: string; cantidad: number; total: number; nombre: string; celular: string; direccion: string; detalle: string; ciudad: string; departamento: string }

export type Supabase = { url: string; llave: string }
export const CONFIG: { packs: Pack[]; whatsapp: string; supabase?: Supabase; hoja: string; pixel: string } = (globalThis as any).CONFIG
export const CAMPOS: Campo[] = ['nombre', 'celular', 'ciudad', 'direccion']
export const VACIO: Datos = { nombre: '', celular: '', ciudad: '', direccion: '', detalle: '' }

export const pesos = (n: number) => '$' + String(n).replace(/\B(?=(\d{3})+$)/g, '.')
export const limpio = (s: string) => s.replace(/\s+/g, ' ').trim()
export const plano = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
export const unidades = (n: number) => n + (n === 1 ? ' masajeador' : ' masajeadores')
export const digitos = (s: string) => { const d = s.replace(/\D/g, ''); return d.length === 12 && d.startsWith('57') ? d.slice(2) : d }
export const celularBonito = (d: string) => d.replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3')

/* ---------- Ciudades (DIVIPOLA, DANE) ---------- */
declare const MUNICIPIOS: Record<string, string[]>
const PRINCIPALES = ['Bogotá', 'Medellín', 'Cali', 'Barranquilla', 'Cartagena', 'Bucaramanga', 'Cúcuta', 'Pereira', 'Santa Marta', 'Ibagué', 'Soacha', 'Villavicencio', 'Manizales', 'Neiva', 'Pasto', 'Montería', 'Armenia', 'Valledupar', 'Popayán', 'Sincelejo', 'Tunja', 'Bello', 'Soledad', 'Itagüí', 'Envigado', 'Palmira']
const CORTOS: Record<string, string> = { 'Cartagena de Indias': 'Cartagena', 'Santiago de Cali': 'Cali', 'San José de Cúcuta': 'Cúcuta' }
const DEPTO: Record<string, string> = { Cartagena: 'Bolívar', Armenia: 'Quindío', Soledad: 'Atlántico' }
let guardadas: Ciudad[] = []
let cargando: Promise<boolean> | null = null
/** La lista de municipios se baja sola cuando la página ya abrió. Si el internet falla, el cliente igual puede pedir. */
export const cargarCiudades = () => cargando ||= new Promise<boolean>(ok => {
  const s = document.createElement('script')
  s.src = './municipios.js'
  s.onload = () => ok(true)
  s.onerror = () => { cargando = null; ok(false) }
  document.head.append(s)
})
export const hayLista = () => ciudades().length > 0
const ciudades = () => {
  if (guardadas.length || typeof MUNICIPIOS === 'undefined') return guardadas
  return guardadas = Object.entries(MUNICIPIOS).flatMap(([depto, lista]) => lista.map(n => {
    const ciudad = CORTOS[n] || n, puesto = PRINCIPALES.indexOf(ciudad)
    return {
      ciudad, depto, texto: ciudad === depto ? ciudad : ciudad + ', ' + depto,
      clave: plano(ciudad), todo: plano(ciudad + ' ' + depto),
      rango: puesto >= 0 && (!DEPTO[ciudad] || DEPTO[ciudad] === depto) ? puesto : 99
    }
  }))
}
const sinDC = (q: string) => plano(q).replace(/ (d c|dc)$/, '')
export const buscarCiudad = (texto: string) => {
  const q = sinDC(texto)
  if (!q) return ciudades().filter(c => c.rango < 6).sort((a, b) => a.rango - b.rango)
  const nota = (c: Ciudad) => c.clave === q ? 0 : c.clave.startsWith(q) ? 1 : (' ' + c.clave).includes(' ' + q) ? 2 : c.todo.startsWith(q) ? 3 : (' ' + c.todo).includes(' ' + q) ? 4 : 9
  return ciudades().map(c => [nota(c), c] as const).filter(x => x[0] < 9)
    .sort((a, b) => a[0] - b[0] || a[1].rango - b[1].rango || a[1].texto.localeCompare(b[1].texto, 'es')).slice(0, 7).map(x => x[1])
}
export const laCiudad = (texto: string) => {
  const q = plano(texto)
  if (!q) return null
  const justa = ciudades().find(c => plano(c.texto) === q)
  if (justa) return justa
  const mismas = ciudades().filter(c => c.clave === sinDC(texto))
  return mismas.length === 1 ? mismas[0] : null
}

/* ---------- Revisión de los datos: '' quiere decir que está bien ---------- */
const RURAL = /\b(vereda|vda|finca|corregimiento|km|kilometro|via|lote|hacienda|parcela|sector|caserio)\b/
export const revisar = (campo: Campo, d: Datos, aceptada = ''): string => {
  if (campo === 'nombre') {
    const v = limpio(d.nombre)
    return !v ? 'Escribe tu nombre.' : v.split(' ').filter(p => p.length > 1).length < 2 ? 'Falta el apellido.' : ''
  }
  if (campo === 'celular') {
    const c = digitos(d.celular)
    return !c ? 'Escribe tu celular.' : c.length !== 10 ? `Un celular tiene 10 números y aquí hay ${c.length}.` : c[0] !== '3' ? 'El celular empieza por 3.' : ''
  }
  if (campo === 'ciudad' && !hayLista()) return plano(d.ciudad).length > 2 ? '' : 'Escribe tu ciudad.'
  if (campo === 'ciudad') return laCiudad(d.ciudad) ? '' : d.ciudad.trim() ? 'Escoge tu ciudad de la lista.' : 'Escribe tu ciudad.'
  const v = limpio(d.direccion)
  if (!v) return 'Escribe tu dirección.'
  if (v === aceptada) return ''
  const numeros = (v.match(/\d+/g) || []).length
  if (RURAL.test(plano(v)) ? v.length >= 8 : numeros >= 2) return ''
  return 'Parece que falta el número de la casa. Ejemplo: Calle 45 # 12-30. Si así está bien, dale otra vez al botón.'
}

/* ---------- Pixel de Meta ---------- */
export const iniciarPixel = () => {
  const w = window as any
  if (!CONFIG.pixel || w.fbq) return
  const n: any = w.fbq = (...a: any[]) => n.callMethod ? n.callMethod(...a) : n.queue.push(a)
  w._fbq = n; n.push = n; n.loaded = true; n.version = '2.0'; n.queue = []
  const s = document.createElement('script')
  s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js'
  document.head.append(s)
  // autoConfig en false: el pixel no se pone a adivinar clics por su cuenta. Los eventos
  // que importan (ver, empezar y comprar) los mandamos nosotros, con el valor en pesos.
  w.fbq('set', 'autoConfig', false, CONFIG.pixel)
  w.fbq('init', CONFIG.pixel); w.fbq('track', 'PageView')
}
export const evento = (nombre: string, p: Pack, extra?: object) =>
  (window as any).fbq?.('track', nombre, { value: p.precio, currency: 'COP', content_name: 'Masajeador N7', content_ids: ['N7'], content_type: 'product', num_items: p.cantidad }, extra)

/* ---------- Envío ---------- */
/** Línea chiquita de ayuda: el pedido YA quedó hecho, esto es solo por si algo salió mal. */
export const enlaceAyuda = (o: Orden) => `https://wa.me/${CONFIG.whatsapp}?text=` + encodeURIComponent(
  `Hola, acabo de hacer el pedido ${o.id} a nombre de ${o.nombre} y necesito corregir un dato.`)
export const miNumero = () => celularBonito(digitos(CONFIG.whatsapp))
export const enlaceWhatsapp = (o: Orden) => `https://wa.me/${CONFIG.whatsapp}?text=` + encodeURIComponent(
  `Hola, quiero ${unidades(o.cantidad)} N7 por ${pesos(o.total)}, pago al recibir.\n\nNombre: ${o.nombre}\nCelular: ${o.celular}\nDirección: ${o.direccion}${o.detalle ? '\nDetalle: ' + o.detalle : ''}\nCiudad: ${[o.ciudad, o.departamento].filter(Boolean).join(', ')}`)
export const enviarAHoja = async (o: Orden) => {
  const r = await fetch(CONFIG.hoja, { method: 'POST', body: JSON.stringify(o) })
  if (!(await r.json()).ok) throw new Error('La hoja no guardó el pedido')
}

/* Supabase. Se usa la llave publicable: solo puede crear pedidos, por la función crear_pedido.
   Quién puede hacer qué, y los precios, los manda la base de datos (ver supabase.sql). */
const PRODUCTO = 'Masajeador N7'  // Igual que en la tabla "precios"
/** La base contestó y dijo que no. No sirve de nada volver a intentar. */
export class Rechazo extends Error {}
export const haySupabase = () => !!(CONFIG.supabase?.url && CONFIG.supabase?.llave)
const enviarASupabase = async (o: Orden) => {
  const { url, llave } = CONFIG.supabase!
  const corte = new AbortController(), reloj = setTimeout(() => corte.abort(), 12000)
  try {
    const r = await fetch(url.replace(/\/+$/, '') + '/rest/v1/rpc/crear_pedido', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: llave },
      body: JSON.stringify({ p: { ...o, producto: PRODUCTO } }),
      signal: corte.signal
    })
    if (!r.ok) throw new Error('Respuesta ' + r.status)
    const j = await r.json()
    if (!j?.ok) throw new Rechazo(j?.motivo || '')
  } finally { clearTimeout(reloj) }
}
/** Si falla el internet, lo intenta otra vez solo. El número es el mismo, así que nunca queda doble. */
const conReintento = async (o: Orden) => {
  try { await enviarASupabase(o) } catch (e) {
    if (e instanceof Rechazo) throw e
    await new Promise(ok => setTimeout(ok, 1200))
    await enviarASupabase(o)
  }
}

/** Guarda el pedido donde esté configurado. Devuelve false si no hay a dónde (modo prueba). */
export const guardarPedido = async (o: Orden) => {
  if (haySupabase()) { await conReintento(o); return true }
  if (CONFIG.hoja) { await enviarAHoja(o); return true }
  return false
}
