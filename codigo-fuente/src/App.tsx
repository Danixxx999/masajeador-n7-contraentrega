import { type ComponentChildren, type JSX } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import {
  CAMPOS, CONFIG, Rechazo, VACIO, buscarCiudad, cargarCiudades, digitos, enlaceAyuda, enlaceWhatsapp, evento, guardarPedido, haySupabase, iniciarPixel,
  laCiudad, limpio, miNumero, pesos, revisar, unidades, type Campo, type Ciudad, type Datos, type Orden
} from './lib/pedido'

export type Guardado = { datos?: Partial<Datos>; pack?: number }
type Modo = 'guardado' | 'whatsapp' | 'prueba'

const vibrar = (p: number | number[]) => { try { navigator.vibrate?.(p) } catch { /* el iPhone no vibra */ } }
const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches
// Solo nos aguantamos el video si la persona pidió ahorrar datos. Antes también
// bloqueaba con "3g", y Chrome le pone 3g a muchos 4g normales de Colombia: por eso
// a mucha gente nunca le arrancaba el video de arriba. Los videos pesan 270 kB.
const ahorrando = () => { const c = (navigator as any).connection; return !!c && !!c.saveData }
const base = CONFIG.packs[0].precio

/* ---------- Despertador común: el primer toque de la persona arranca lo que el celular bloqueó ----------
   El iPhone (sobre todo en modo de bajo consumo) y algunos Android se niegan a arrancar
   un video solos. Pero apenas la persona toca, desliza o mueve algo, ya SÍ dejan. Aquí
   guardamos todos los clips y los volvemos a intentar con cualquier señal de vida. */
const dormidos = new Set<() => void>()
let timbrando = false
function apuntarse(reintentar: () => void) {
  dormidos.add(reintentar)
  if (!timbrando) {
    timbrando = true
    const tocar = () => dormidos.forEach(f => f())
    // Cualquier cosa que haga la persona cuenta como permiso para reproducir
    const senales = ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click', 'keydown', 'scroll', 'wheel', 'focus', 'pageshow', 'visibilitychange', 'orientationchange', 'resize']
    senales.forEach(s => addEventListener(s, tocar, { passive: true, capture: true }))
    // Y aunque no toque nada: insistimos solos. Rapidito los primeros diez segundos,
    // que es cuando se decide la venta, y después de vez en cuando por si algo se cayó.
    let vueltas = 0
    const insistir = () => { tocar(); setTimeout(insistir, ++vueltas < 20 ? 500 : 2500) }
    setTimeout(insistir, 500)
  }
  return () => dormidos.delete(reintentar)
}

/* ---------- Video liviano: primero la foto; el video entra encima apenas pueda ---------- */
function Clip({ nombre, texto, primero }: { nombre: string; texto: string; primero?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [corre, setCorre] = useState(false)
  useEffect(() => {
    const v = ref.current!
    if (quieto() || ahorrando()) return

    // Mudo DE VERDAD. No basta con la propiedad: el iPhone mira el atributo en el HTML
    // antes de decidir si deja arrancar el video solo. Esto era lo que lo trababa.
    v.muted = true
    v.defaultMuted = true
    v.setAttribute('muted', '')
    v.setAttribute('playsinline', '')
    v.setAttribute('webkit-playsinline', '')

    let vivo = true
    let recaidas = 0
    const margen = primero ? 100 : 400
    const cerca = () => { const r = v.getBoundingClientRect(); return r.bottom > -margen && r.top < innerHeight + margen }
    const rodando = () => !v.paused && !v.ended && v.readyState >= 3 && v.currentTime > 0

    const revisar = () => { if (vivo && rodando()) setCorre(true) }

    const intentar = () => {
      if (!vivo) return
      if (document.hidden) return
      if (!cerca()) { if (!v.paused) v.pause(); return }
      if (!v.getAttribute('src')) { v.setAttribute('src', `media/${nombre}.mp4`); v.load() }
      if (!v.paused) return revisar()
      const p = v.play()
      if (p) p.then(revisar).catch(() => { /* el celular dijo que no: lo volvemos a intentar al primer toque */ })
    }

    // Si el archivo falla a medias (red que se cae en pleno camino), lo recogemos del suelo
    const tropiezo = () => {
      if (!vivo || recaidas++ > 2) return
      v.removeAttribute('src'); v.load()
      setTimeout(intentar, 600)
    }

    const eventos: [string, () => void][] = [
      ['loadeddata', intentar], ['canplay', intentar], ['canplaythrough', intentar],
      ['playing', revisar], ['timeupdate', revisar], ['stalled', intentar], ['suspend', intentar], ['error', tropiezo]
    ]
    eventos.forEach(([e, f]) => v.addEventListener(e, f))

    const ver = new IntersectionObserver(() => intentar(), { rootMargin: `${margen}px 0px` })
    ver.observe(v)
    const bajarse = apuntarse(intentar)

    // El de arriba no espera a que cargue toda la página: apenas la foto esté puesta, arranca.
    // Antes esperaba el "load" completo y por eso la primera pantalla se veía muerta un buen rato.
    const foto = v.previousElementSibling as HTMLImageElement | null
    if (primero && foto && !foto.complete) foto.addEventListener('load', intentar, { once: true })
    intentar()

    return () => {
      vivo = false
      ver.disconnect(); bajarse()
      eventos.forEach(([e, f]) => v.removeEventListener(e, f))
    }
  }, [])
  return (
    <div className={`clip ${corre ? 'vivo' : ''}`}>
      <img src={`media/${nombre}.jpg`} alt={texto} width={720} height={primero ? 654 : 800} loading={primero ? 'eager' : 'lazy'} decoding="async" />
      <video ref={ref} className={corre ? 'corre' : ''} loop muted playsInline autoPlay preload="none" tabIndex={-1} aria-hidden="true" />
    </div>
  )
}

/* ---------- Los 3 precios: el producto se sale de la tarjeta y salta al escogerlo ---------- */
function Precios({ pack, elegir }: { pack: number; elegir: (i: number) => void }) {
  return (
    <fieldset className="packs" style={{ '--x': pack } as any}>
      <legend>¿Cuántos quieres?</legend>
      <span className="fondo" aria-hidden="true" />
      {CONFIG.packs.map((p, i) => {
        const ahorro = base * p.cantidad - p.precio
        return (
          <label key={i} className={`pack ${pack === i ? 'activo' : ''}`}>
            <input type="radio" name="pack" value={i} checked={pack === i} onChange={() => elegir(i)} />
            {i === 1 && <span className="favorito" aria-hidden="true">El más pedido</span>}
            <span className={`cosas n${Math.min(p.cantidad, 3)}`} aria-hidden="true">
              <span className="sombra" />
              <span className="salto"><span className="flota">
                {Array.from({ length: Math.min(p.cantidad, 3) }, (_, n) => <img key={n} src="media/n7.webp" alt="" width={300} height={245} style={{ animationDelay: 0.12 + i * 0.1 + n * 0.07 + 's' }} />)}
              </span></span>
            </span>
            <span className="lleva">Llevas {p.cantidad}</span>
            <b data-precio={i}>{pesos(p.precio)}</b>
            <small>{i ? <>Ahorras<br /><span data-ahorro={i}>{pesos(ahorro)}</span></> : <>Precio del<br />anuncio</>}</small>
          </label>
        )
      })}
    </fieldset>
  )
}

/* ---------- Las tres razones para no cerrar la página, en fila y con su dibujito ---------- */
const Camion = () => (
  <svg viewBox="0 0 28 28" aria-hidden="true"><g className="trazo"><path d="M2.6 7.4h12.2v10.2H2.6z" /><path d="M14.8 10.6h4.4l3.8 3.9v3.1h-8.2z" /><path d="M2.6 14h12.2" /></g><circle cx="7.4" cy="20.3" r="2.3" /><circle cx="18.9" cy="20.3" r="2.3" /></svg>
)
const Billete = () => (
  <svg viewBox="0 0 28 28" aria-hidden="true"><g className="trazo"><path d="M2.4 6.6h23.2v11.6H2.4z" /><path d="M2.4 21.6h23.2" /></g><circle cx="14" cy="12.4" r="3.1" /></svg>
)
const Pin = () => (
  <svg viewBox="0 0 28 28" aria-hidden="true"><g className="trazo"><path d="M14 25.4s8.4-7.7 8.4-13.5a8.4 8.4 0 1 0-16.8 0C5.6 17.7 14 25.4 14 25.4z" /></g><circle cx="14" cy="11.6" r="3.1" /></svg>
)
const SELLOS = [[<Camion />, 'Envío gratis', 'va incluido en el precio'], [<Billete />, 'Pagas al recibir', 'en efectivo, en tu puerta'], [<Pin />, 'A toda Colombia', 'donde tú vivas']] as const
const Sellos = () => (
  <ul className="sellos">
    {SELLOS.map(([icono, fuerte, flojo]) => (
      <li key={fuerte}><span className="icono">{icono}</span><b>{fuerte}</b><small>{flojo}</small></li>
    ))}
  </ul>
)

/* ---------- Renglones de la etiqueta ---------- */
type PropsRenglon = {
  campo: Campo | 'detalle'; titulo: string; opcional?: boolean; larga?: boolean; valor: string; error?: string; bien?: boolean
  cambiar: (v: string) => void; salir?: () => void; children?: ComponentChildren; atributos?: JSX.IntrinsicElements['input'] & Record<string, unknown>
}
function Renglon({ campo, titulo, opcional, larga, valor, error, bien, cambiar, salir, children, atributos }: PropsRenglon) {
  const ref = useRef<HTMLTextAreaElement>(null)
  // Un texto largo hace crecer el campo hacia abajo: siempre se lee completo
  useEffect(() => {
    const t = ref.current
    if (!t) return
    const medir = () => { t.style.height = '0'; t.style.height = t.scrollHeight + 'px' }
    medir()
    addEventListener('resize', medir)
    return () => removeEventListener('resize', medir)
  }, [valor])
  const comunes = { id: 'f-' + campo, name: campo, value: valor, onBlur: salir, 'aria-invalid': !!error, 'aria-describedby': 'a-' + campo }
  return (
    <div className={`renglon ${error ? 'mal' : ''}`}>
      <label htmlFor={'f-' + campo}>{titulo}{opcional && <em> (opcional)</em>}</label>
      {larga
        ? <textarea ref={ref} rows={1} className="entrada larga" {...comunes} {...(atributos as any)}
            onInput={(e: any) => cambiar(e.currentTarget.value.replace(/\n+/g, ' '))}
            onKeyDown={(e: any) => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('pedir')!.click() } }} />
        : <input className={`entrada ${valor.length > 33 ? 'junta mas' : valor.length > 27 ? 'junta' : ''}`} {...comunes} {...(atributos as any)} onInput={(e: any) => cambiar(e.currentTarget.value)} />}
      {bien && <svg className="chulo" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="12" /><path d="M7 12.5l3.4 3.4L17 9.2" /></svg>}
      {children}
      <p className="aviso" id={'a-' + campo} role="alert">{error}</p>
    </div>
  )
}

function RenglonCiudad({ valor, error, bien, cambiar, salir, seguir }: { valor: string; error?: string; bien: boolean; cambiar: (v: string) => void; salir: () => void; seguir: () => void }) {
  const [lista, setLista] = useState<Ciudad[] | null>(null)
  const [cursor, setCursor] = useState(-1)
  const actual = useRef(valor)
  actual.current = valor
  const abrir = (v: string) => { setLista(buscarCiudad(v)); setCursor(v ? 0 : -1) }
  const escoger = (c: Ciudad) => { cambiar(c.texto); setLista(null); seguir() }
  const entrar = (e: any) => {
    if (laCiudad(valor)) return
    const f = e.currentTarget as HTMLInputElement
    cargarCiudades().then(() => { if (document.activeElement === f && !laCiudad(actual.current)) abrir(actual.current) })
    setTimeout(() => f.closest('.renglon')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 280)
  }
  const tecla = (e: KeyboardEvent) => {
    if (!lista?.length) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setCursor(c => (c + (e.key === 'ArrowDown' ? 1 : -1) + lista.length) % lista.length) }
    else if (e.key === 'Enter' && cursor >= 0) { e.preventDefault(); escoger(lista[cursor]) }
    else if (e.key === 'Escape') setLista(null)
  }
  return (
    <Renglon campo="ciudad" titulo="Ciudad o municipio" valor={valor} error={error} bien={bien}
      cambiar={v => { cambiar(v); abrir(v) }}
      salir={() => { const c = laCiudad(valor); if (c) cambiar(c.texto); setLista(null); salir() }}
      atributos={{ onFocus: entrar, onKeyDown: tecla as any, placeholder: 'Escribe y escógela', autocomplete: 'off', autocorrect: 'off', spellcheck: false, enterkeyhint: 'next', role: 'combobox', 'aria-expanded': !!lista?.length, 'aria-controls': 'l-ciudad', 'aria-autocomplete': 'list', 'aria-activedescendant': lista && cursor >= 0 ? 'c-' + cursor : undefined }}>
      {!!lista?.length && (
        <ul className="lista" id="l-ciudad" role="listbox" aria-label="Ciudades">
          {lista.map((c, i) => (
            <li key={c.texto} id={'c-' + i} role="option" aria-selected={i === cursor} onMouseDown={e => e.preventDefault()} onClick={() => escoger(c)}>
              {c.ciudad}{c.depto !== c.ciudad && <small>{c.depto}</small>}
            </li>
          ))}
        </ul>
      )}
    </Renglon>
  )
}

const Total = ({ valor }: { valor: string }) => <b key={valor} className="total">{valor}</b>

/* El código de barras se imprime a medida que la etiqueta queda completa */
const BARRAS = [2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 3, 2, 1, 1, 2, 3, 1, 2, 1, 4, 1, 2, 2, 1, 3, 1, 1, 2]
const CodigoBarras = ({ listos }: { listos: number }) => (
  <span className="barras" aria-hidden="true">
    {BARRAS.map((w, i) => <i key={i} style={{ flexGrow: w, transitionDelay: `${(i % 7) * 40}ms` }} className={i < listos * 7 ? 'tinta' : ''} />)}
  </span>
)

/* ---------- La probadita. El botón de sostener parte de la idea de HoldButton, de React Bits ---------- */
const PUNTAS = [[34, 31.1], [23.2, 38.9], [20.6, 48], [23, 58]]
const LARGO = 2600
/* El celular amasa al mismo ritmo que la mano de la foto: cuatro apretones por
   vuelta de 1,1 s, fuerte-suave fuerte-suave, como unos dedos de verdad.
   Suma 2.595 ms, o sea que vibra hasta el último suspiro del botón. */
const AMASAR = [170, 105, 120, 155, 170, 105, 120, 155, 170, 105, 120, 155, 170, 105, 120, 155, 170, 105, 120]
/* Y al completarlo, el premio: dos toquecitos y un suspiro largo */
const REMATE = [55, 45, 55, 45, 240]
function Probadita() {
  const [fase, setFase] = useState<'quieta' | 'amasa' | 'lista'>('quieta')
  const reloj = useRef(0)
  const empezar = () => {
    if (fase !== 'quieta') return
    setFase('amasa'); vibrar(AMASAR)
    reloj.current = window.setTimeout(() => {
      setFase('lista'); vibrar(REMATE)
      reloj.current = window.setTimeout(() => setFase('quieta'), 3000)
    }, LARGO)
  }
  const soltar = () => { if (fase === 'amasa') { clearTimeout(reloj.current); setFase('quieta'); vibrar(0) } }
  const letrero = fase === 'lista' ? 'Así, pero en tu cuello' : 'Mantén el dedo aquí'
  return (
    <section className="probadita">
      <h2 data-wao="sube"><i>¿Y si tuvieras</i> unas manos <small>dándote masaje cuando quieras?</small></h2>
      <div className="caja" data-wao="foto">
        <div className={`mano ${fase === 'amasa' ? 'amasa' : ''}`}>
          <img src="media/mano.jpg" alt="Los cuatro deditos del masajeador, de cerca" loading="lazy" decoding="async" width={720} height={1279} />
          {PUNTAS.map(([x, y], i) => <span key={i} className="onda" style={{ left: x + '%', top: y + '%', animationDelay: i * 0.16 + 's' }} aria-hidden="true" />)}
        </div>
      </div>
      <button type="button" className={`sostener ${fase}`} aria-label="Mantén el dedo aquí para ver cómo amasa"
        onPointerDown={e => { if (e.isPrimary && e.button === 0) empezar() }} onPointerUp={soltar} onPointerCancel={soltar} onPointerLeave={soltar} onContextMenu={e => e.preventDefault()}
        onKeyDown={e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); empezar() } }} onKeyUp={soltar} onBlur={soltar}>
        <span>{letrero}</span><span className="lleno" aria-hidden="true">{letrero}</span>
      </button>
    </section>
  )
}

const Tarjeta = ({ color, titulo, children }: { color: string; titulo: string; children: ComponentChildren }) =>
  <article className={'tarjeta ' + color} data-wao="3d"><h3>{titulo}</h3><div className="marco">{children}</div></article>

const CORREA = ['Cuello', 'Hombros', 'En casa', 'En la oficina', 'Donde quieras']

/* La cinta de arriba: lo que más vende, dando vueltas sin parar */
const CINTA = ['Envío gratis', 'Contraentrega', 'Pagas en tu casa', 'Hoy no pagas nada', 'A toda Colombia']
const Cinta = () => (
  <div className="cinta" role="img" aria-label={CINTA.join('. ') + '.'}>
    <div>{[0, 1, 2, 3].map(n => <p key={n} aria-hidden="true">{CINTA.map(t => <span key={t}>{t}</span>)}</p>)}</div>
  </div>
)

export default function App({ guardado }: { guardado?: Guardado }) {
  const [pack, setPack] = useState(0)
  const [datos, setDatos] = useState<Datos>(VACIO)
  const [errores, setErrores] = useState<Partial<Record<Campo, string>>>({})
  const [aceptada, setAceptada] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [fallo, setFallo] = useState('')
  const [listo, setListo] = useState<{ orden: Orden; modo: Modo } | null>(null)
  const [otroBoton, setOtroBoton] = useState(true)
  const [, refrescar] = useState(0)
  const empezo = useRef(false)
  const ultimos = useRef(datos)
  const numero = useRef('')

  const p = CONFIG.packs[pack]
  const total = pesos(p.precio)
  const faltan = CAMPOS.filter(c => revisar(c, datos, aceptada))

  useEffect(() => {
    if (guardado?.pack) setPack(guardado.pack)
    if (guardado?.datos && Object.keys(guardado.datos).length) setDatos(ultimos.current = { ...VACIO, ...guardado.datos })
    // Lo que no hace falta para pedir espera a que la página ya esté abierta
    const despues = () => setTimeout(() => {
      iniciarPixel(); evento('ViewContent', CONFIG.packs[0])
      cargarCiudades().then(() => refrescar(1))
    }, 200)
    document.readyState === 'complete' ? despues() : addEventListener('load', despues, { once: true })

    // Lo que está más abajo entra con movimiento al deslizar. Sin este código, igual se ve todo.
    if (quieto()) return
    const piezas = [...document.querySelectorAll<HTMLElement>('[data-wao]')].filter(x => x.getBoundingClientRect().top > innerHeight * 0.9)
    piezas.forEach(x => x.classList.add('espera'))
    const mostrar = (x: Element) => { x.classList.add('entra'); x.classList.remove('espera') }
    const ver = new IntersectionObserver(es => es.forEach(x => {
      if (x.isIntersecting || x.boundingClientRect.top < 0) { mostrar(x.target); ver.unobserve(x.target) }
    }), { rootMargin: '0px 0px -9% 0px' })
    piezas.forEach(x => ver.observe(x))

    // Red de seguridad: el vigia a veces se duerme (al deslizar rapido, al volver con
    // el boton de atras, o cuando el celular esta ahorrando bateria) y deja un bloque
    // invisible estando a la vista. Esto lo rescata. Mas vale verlo sin animacion que
    // no verlo: un pedazo en blanco es una venta perdida.
    const rescatar = () => {
      const quedan = document.querySelectorAll<HTMLElement>('.espera')
      quedan.forEach(x => { if (x.getBoundingClientRect().top < innerHeight * 0.95) { mostrar(x); ver.unobserve(x) } })
      if (!document.querySelector('.espera')) clearInterval(reloj)
    }
    const reloj = setInterval(rescatar, 400)
    addEventListener('scroll', rescatar, { passive: true })
    addEventListener('pageshow', rescatar)
    addEventListener('visibilitychange', rescatar)
    return () => {
      ver.disconnect(); clearInterval(reloj)
      removeEventListener('scroll', rescatar); removeEventListener('pageshow', rescatar)
      removeEventListener('visibilitychange', rescatar)
    }
  }, [])
  useEffect(() => { (window as any).claude?.hot?.snapshot?.(() => ({ datos, pack })) }, [datos, pack])
  useEffect(() => {
    // La barra solo sale cuando los precios, el formulario y el botón final están fuera de la vista
    const vistos = new Set<Element>()
    const ver = new IntersectionObserver(es => {
      es.forEach(x => x.isIntersecting ? vistos.add(x.target) : vistos.delete(x.target))
      setOtroBoton(vistos.size > 0)
    })
    document.querySelectorAll('.compra,.cierre').forEach(x => ver.observe(x))
    return () => ver.disconnect()
  }, [listo])

  const cambiar = (campo: keyof Datos) => (v: string) => {
    if (!empezo.current) { empezo.current = true; evento('InitiateCheckout', p) }
    ultimos.current = { ...ultimos.current, [campo]: v }
    setDatos(ultimos.current)
    setErrores(e => ({ ...e, [campo]: '' }))
  }
  const salir = (campo: Campo) => () => { const d = ultimos.current; if (d[campo].trim()) setErrores(e => ({ ...e, [campo]: revisar(campo, d, aceptada) })) }
  const elegir = (i: number) => { if (i !== pack) { setPack(i); vibrar(12) } }
  const ir = (campo?: string) => {
    if (!campo) return document.getElementById('etiqueta')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    const f = document.getElementById('f-' + campo)!
    f.focus({ preventScroll: true })
    f.closest('.renglon')!.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }
  const pedirAhora = () => listo ? document.getElementById('listo')?.scrollIntoView({ block: 'center', behavior: 'smooth' }) : ir(faltan[0])

  const enviar = async (e: Event) => {
    e.preventDefault()
    if (enviando) return
    const d = ultimos.current
    const malos = CAMPOS.map(c => [c, revisar(c, d, aceptada)] as const).filter(x => x[1])
    setErrores(Object.fromEntries(malos))
    if (malos.length) {
      if (malos.some(x => x[0] === 'direccion')) setAceptada(limpio(d.direccion))
      return ir(malos[0][0])
    }
    const c = laCiudad(d.ciudad)
    numero.current = numero.current || 'N7-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase()
    const orden: Orden = { id: numero.current, cantidad: p.cantidad, total: p.precio, nombre: limpio(d.nombre), celular: digitos(d.celular), direccion: limpio(d.direccion), detalle: limpio(d.detalle), ciudad: c ? c.ciudad : limpio(d.ciudad), departamento: c ? c.depto : '' }
    setFallo('')
    let modo: Modo = 'prueba'
    if (haySupabase() || CONFIG.hoja) {
      setEnviando(true)
      try { await guardarPedido(orden) } catch (err) {
        setEnviando(false)
        return (err instanceof Rechazo ? err.message : '') === 'limite'
          ? setFallo('Ya tenemos varios pedidos de hoy con ese celular. Tranquilo: te llamamos para confirmarlos.')
          : setFallo('No se pudo enviar. Dale otra vez; tus datos siguen aquí.')
      }
      setEnviando(false)
      evento('Purchase', p, { eventID: orden.id })
      numero.current = ''
      modo = 'guardado'
    } else if (CONFIG.whatsapp) {
      evento('Lead', p, { eventID: orden.id })
      modo = 'whatsapp'
      setTimeout(() => { location.href = enlaceWhatsapp(orden) }, 900)
    }
    setListo({ orden, modo })
    vibrar([30, 40, 60])
    setTimeout(() => {
      const s = document.getElementById('listo')
      s?.scrollIntoView({ block: 'center' }); s?.focus({ preventScroll: true })
    }, 60)
    if (modo !== 'whatsapp' && !quieto()) import('canvas-confetti').then(m => m.default({ particleCount: 70, spread: 100, startVelocity: 34, ticks: 110, origin: { y: 0.15 }, colors: ['#43702f', '#f3d98f', '#fffaf0', '#c8752f'] })).catch(() => {})
  }

  const o = listo?.orden
  return (
    <>
      <Cinta />

      <main className="compra">
        <div className="foto">
          <Clip nombre="hero" texto="Mujer con el Masajeador N7 puesto en el cuello" primero />
          <span className="estampilla" aria-hidden="true"><small>Envío</small><b>Gratis</b></span>
        </div>

        <div className="panel">
          <header className="nombre">
            <h1><i>Masajeador</i> N7</h1>
            <p className="promesa">Unas manos que te amasan el cuello y los hombros <i>cuando tú quieras</i>. Lo pides hoy y lo pagas <b>en tu casa</b>, cuando ya lo tengas puesto.</p>
            <Sellos />
          </header>

          {!listo && (
            <form id="pedido" noValidate onSubmit={enviar}>
              <Precios pack={pack} elegir={elegir} />

              <section className="etiqueta" id="etiqueta" aria-label="Etiqueta de envío">
                <header>
                  <h2>¿A dónde te lo mandamos?</h2>
                  {faltan.length ? <CodigoBarras listos={4 - faltan.length} /> : <span className="sello">Listo para salir</span>}
                </header>
                <Renglon campo="nombre" titulo="Nombre y apellido" valor={datos.nombre} error={errores.nombre} bien={!faltan.includes('nombre')} cambiar={cambiar('nombre')} salir={salir('nombre')} atributos={{ autocomplete: 'name', autocapitalize: 'words', enterkeyhint: 'next', placeholder: 'Como sale en tu cédula' }} />
                <Renglon campo="celular" titulo="Celular" valor={datos.celular} error={errores.celular} bien={!faltan.includes('celular')} cambiar={cambiar('celular')} salir={salir('celular')} atributos={{ type: 'tel', inputmode: 'tel', autocomplete: 'tel-national', enterkeyhint: 'next', placeholder: '300 000 0000' }} />
                <RenglonCiudad valor={datos.ciudad} error={errores.ciudad} bien={!faltan.includes('ciudad')} cambiar={cambiar('ciudad')} salir={salir('ciudad')} seguir={() => document.getElementById('f-direccion')?.focus()} />
                <Renglon larga campo="direccion" titulo="Dirección" valor={datos.direccion} error={errores.direccion} bien={!faltan.includes('direccion')} cambiar={cambiar('direccion')} salir={salir('direccion')} atributos={{ autocomplete: 'street-address', enterkeyhint: 'next', placeholder: 'Calle 45 # 12-30' }} />
                <Renglon larga campo="detalle" titulo="Barrio, apto o conjunto" opcional valor={datos.detalle} cambiar={cambiar('detalle')} atributos={{ autocomplete: 'off', enterkeyhint: 'done', placeholder: 'Barrio La Paz, apto 301' }} />
                <footer>
                  <span>Va adentro<b>{unidades(p.cantidad)}</b></span>
                  <span>Pagas en la puerta<Total valor={total} /></span>
                </footer>
              </section>

              <button type="submit" id="pedir" className="pedir" disabled={enviando}>{enviando ? 'Enviando tu pedido…' : `Pedir ${p.cantidad} por ${total}`}</button>
              {fallo && <p className="aviso centro" role="alert">{fallo}</p>}
              <p className="nota"><b>Hoy no pagas nada.</b> Es contraentrega: le pagas en efectivo al mensajero en tu casa, cuando ya tengas el masajeador en la mano.<br />Al pedir autorizas que usemos tus datos para entregarte este pedido.</p>
            </form>
          )}

          {o && listo && (
            <section id="listo" className="listo" tabIndex={-1}>
              <img src="media/mesa.jpg" alt="" width={720} height={640} />
              <h2>{{ guardado: `¡Listo, ${o.nombre.split(' ')[0]}! Tu pedido ya quedó hecho`, whatsapp: `${o.nombre.split(' ')[0]}, falta un toque`, prueba: 'Vista de prueba: todo funciona' }[listo.modo]}</h2>
              <p>{{
                guardado: `No tienes que hacer nada más: nosotros te lo despachamos. Ten listos ${pesos(o.total)} en efectivo para pagarle al mensajero cuando te lo entregue en la puerta.`,
                whatsapp: 'Envía el mensaje que te abrimos en WhatsApp. Con eso queda hecho tu pedido.',
                prueba: 'Este pedido no se envió a ninguna parte. Falta conectar tu Supabase o tu WhatsApp en config.js.'
              }[listo.modo]}</p>
              <p>{unidades(o.cantidad)} para {[o.direccion, o.detalle, o.ciudad].filter(Boolean).join(', ')}.</p>
              {listo.modo === 'guardado'
                ? CONFIG.whatsapp && <p className="ayuda">¿Algo quedó mal? Escríbenos al <a href={enlaceAyuda(o)} target="_blank" rel="noopener">{miNumero()}</a></p>
                : <>
                    {CONFIG.whatsapp && <a href={enlaceWhatsapp(o)} target="_blank" rel="noopener">Abrir WhatsApp</a>}
                    <button type="button" onClick={() => { setListo(null); setTimeout(() => ir(), 60) }}>Corregir mis datos</button>
                  </>}
            </section>
          )}
        </div>
      </main>

      <div className="correa" role="img" aria-label="Cuello, hombros, en casa, en la oficina, donde quieras">
        <div>{[0, 1, 2, 3].map(n => <p key={n} aria-hidden="true">{CORREA.map(t => <span key={t}>{t}</span>)}</p>)}</div>
      </div>

      <Probadita />

      <section className="pila" aria-label="Así se usa">
        <Tarjeta color="crema" titulo="Te lo pones en segundos"><Clip nombre="poner" texto="Dos manos toman el masajeador y se lo ponen en el cuello con la correa" /></Tarjeta>
        <Tarjeta color="oro" titulo="Sus deditos hacen todo el trabajo"><Clip nombre="deditos" texto="Primer plano de los dedos del masajeador" /></Tarjeta>
        <Tarjeta color="verde" titulo="Y tú, a descansar cuello y hombros"><div className="clip"><img src="media/cuello.jpg" loading="lazy" decoding="async" width={576} height={640} alt="Mujer en el sofá con el masajeador apoyado entre cuello y hombros" /></div></Tarjeta>
      </section>

      <section className="cierre">
        <div className="podio" data-wao="podio">
          <span className="sombra" aria-hidden="true" />
          <img src="media/n7-grande.webp" loading="lazy" decoding="async" alt="Masajeador N7 verde" width={558} height={455} />
        </div>
        <div>
          <h2>Antes de pedir</h2>
          <dl>
            <div data-wao="sube"><dt>¿Cuándo y cómo pago?</dt><dd>Contraentrega: le pagas en efectivo al mensajero en la puerta de tu casa, cuando ya tengas el paquete en la mano. Aquí no te pedimos tarjeta, ni consignación, ni un peso por adelantado.</dd></div>
            <div data-wao="sube"><dt>¿Me cobran el envío aparte?</dt><dd>No. El envío va incluido: el precio que ves es exactamente lo que pagas en la puerta.</dd></div>
            <div data-wao="sube"><dt>¿Y si al verlo no lo quiero?</dt><dd>No lo recibes y no pagas nada. Como pagas solo al recibir, no arriesgas plata.</dd></div>
            <div data-wao="sube"><dt>¿Y si la dirección queda mal?</dt><dd>Revisa la etiqueta antes de darle al botón: así como la lees, así sale el paquete.</dd></div>
          </dl>
          <button type="button" className="pedir dorado" onClick={pedirAhora}>Pedir el mío</button>
          {CONFIG.whatsapp && <p className="soporte">¿Dudas o algún problema? Escríbenos al <a href={`https://wa.me/${CONFIG.whatsapp}`} target="_blank" rel="noopener">{miNumero()}</a></p>}
          <p className="credito">Lista de municipios: DIVIPOLA, DANE (CC BY-SA 4.0).</p>
        </div>
      </section>

      <div className={`fija ${otroBoton || listo ? 'fuera' : ''}`}>
        <p>{faltan.length === 4 ? 'Contraentrega' : faltan.length ? `Te falta${faltan.length > 1 ? 'n' : ''} ${faltan.length} dato${faltan.length > 1 ? 's' : ''}` : 'Todo listo'}<Total valor={total} /></p>
        <button className="pedir plano" type="button" onClick={() => faltan.length ? pedirAhora() : ir()}>{faltan.length && faltan.length < 4 ? 'Terminar pedido' : 'Pedir ahora'}</button>
      </div>
    </>
  )
}
