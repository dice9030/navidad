/* Recorrido por la casa: el scroll mueve la cámara; la puerta y los arcos son portales a la escena siguiente. */
(() => {
  'use strict'
  const $ = (s) => document.querySelector(s)
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
  const lim = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
  const seg = (v, a, b) => lim((v - a) / (b - a))
  const suave = (x) => x * x * (3 - 2 * x)
  const mez = (a, b, t) => a + (b - a) * t
  const PW = 1344, PH = 756 // medidas de las fotos: todas las coordenadas de abajo van en estos píxeles

  /* camara: puntos [x, y, zoom] por los que pasa la vista antes de salir
     portal: centro del hueco hacia la escena siguiente
     hueco:  rectángulo que ocupa la puerta o el arco [x0, y0, x1, y1]
     entra:  punto de esta foto que se alinea con el portal anterior, y su tamaño inicial dentro del hueco
     estar / salir: cuánto scroll dura cada parte, en alturas de pantalla */
  const ESC = [
    { img: 'puerta', camara: [[672, 378, 1.02], [684, 400, 1.16]], portal: [684, 413], hueco: [587, 188, 762, 578], avance: [0, .42, .66],
      estar: 1.0, salir: 1.7, fuego: [684, 418, 20, 22] },
    { img: 'sala', entra: [705, 458, .8], camara: [[705, 400, 1.06], [420, 400, 1.14], [1120, 400, 1.26]], portal: [1120, 400], hueco: [1046, 275, 1193, 541], avance: [0, .3, .5],
      estar: 2.3, salir: 1.6, fuego: [705, 464, 46, 34] },
    { img: 'taller', entra: [700, 400, .52], camara: [[700, 390, 1.06], [1030, 390, 1.2], [412, 400, 1.3]], portal: [412, 408], hueco: [319, 284, 504, 523], avance: [0, .3, .5],
      estar: 2.3, salir: 1.7, fuego: [330, 412, 13, 20] },
    { img: 'noel', entra: [770, 420, .37], camara: [[770, 390, 1.05], [880, 385, 1.13]], avance: [0, .05, .05],
      estar: 1.5, salir: 0, fuego: [430, 440, 78, 76], pecho: [880, 480, .012] }
  ]
  const uv = (a) => a.map((n, j) => n / (j % 2 ? PH : PW))
  const inicio = []; let total = 0
  ESC.forEach((e, i) => { inicio[i] = total; total += e.estar + e.salir })

  const raiz = $('#recorrido'), lienzo = $('#casa'), aire = $('#aire'), sombra = $('.sombra')
  const textos = [...document.querySelectorAll('.texto')], pasos = [...document.querySelectorAll('.pasos button')]
  raiz.style.height = `calc(${total} * 100svh + 100svh)`

  let motor
  const alCargar = (i) => { if (i === 0) document.body.classList.add('lista') }
  try {
    motor = window.Motor(lienzo, ESC.map((e) => ({ img: e.img, fuego: uv(e.fuego), pecho: e.pecho && [e.pecho[0] / PW, e.pecho[1] / PH, quieto ? 0 : e.pecho[2]] })), alCargar)
  } catch (err) { console.error('Motor no disponible:', err); motor = { plano: true, listo: () => false, dibujar() {} } }

  /* ---------- Cámara ---------- */
  let vw = 1, vh = 1, cubre = 1
  const medir = () => { vw = lienzo.clientWidth; vh = lienzo.clientHeight; cubre = Math.max(vw / PW, vh / PH) }
  // no deja que la vista se salga de la foto
  function encuadre([x, y, s]) {
    const mx = vw / (2 * cubre * s), my = vh / (2 * cubre * s)
    return [lim(x, Math.min(mx, PW / 2), Math.max(PW - mx, PW / 2)), lim(y, Math.min(my, PH / 2), Math.max(PH - my, PH / 2)), s]
  }
  // curva continua por 2 o 3 puntos, con salida y llegada suaves
  function curva(k, t) {
    const n = k.length - 1, x = t * n, i = Math.min(n - 1, Math.floor(x)), u = x - i
    const tan = (j) => (j === 0 || j === n ? [0, 0, 0] : k[j + 1].map((v, d) => (v - k[j - 1][d]) / 2))
    const a = k[i], b = k[i + 1], ta = tan(i), tb = tan(i + 1), u2 = u * u, u3 = u2 * u
    return a.map((v, d) => (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * ta[d] + (3 * u2 - 2 * u3) * b[d] + (u3 - u2) * tb[d])
  }
  const estado = (i, t) => encuadre(curva(ESC[i].camara.map(encuadre), t))
  const pantalla = (p, c) => [vw / 2 + (p[0] - c[0]) * cubre * c[2], vh / 2 + (p[1] - c[1]) * cubre * c[2]]
  const centro = (p, scr, s) => [p[0] - (scr[0] - vw / 2) / (cubre * s), p[1] - (scr[1] - vh / 2) / (cubre * s)]
  const ZMAX = 13 // cuánto crece el marco antes de quedar fuera de la vista

  const raton = { x: 0, y: 0, tx: 0, ty: 0 }
  if (!quieto && matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => {
    raton.tx = e.clientX / innerWidth - .5; raton.ty = e.clientY / innerHeight - .5
  }, { passive: true })

  function capasEn(p) {
    let i = ESC.length - 1
    while (i > 0 && p < inicio[i]) i--
    const e = ESC[i], local = p - inicio[i]
    const te = lim(local / e.estar), xs = e.salir ? lim((local - e.estar) / e.salir) : 0
    const base = estado(i, te), foco = e.portal || e.camara[1]
    const m = quieto ? [0, 0] : [-raton.x * .022, -raton.y * .014]
    const capa = (o) => ({ m, blur: 0, alpha: 1, luz: 1, hueco: 0, ...o })
    const uvde = (c) => [c[0] / PW, c[1] / PH]
    const plano = quieto || motor.plano
    const av = plano ? 0 : e.avance[0] + (e.avance[1] - e.avance[0]) * suave(te)

    if (xs <= 0) return { i, xs: 0, capas: [capa({ i, c: uvde(base), s: base[2], f: uvde(foco), t: av })] }

    const sig = ESC[i + 1], hay = motor.listo(i + 1)
    const x = suave(xs), b0 = encuadre(sig.camara[0]), q = sig.entra
    if (plano) return { i, xs, capas: [
      capa({ i, c: uvde(base), s: base[2], f: uvde(foco), t: 0 }),
      capa({ i: i + 1, c: uvde(b0), s: b0[2], f: [.5, .5], t: 0, alpha: x })] }

    // Al acercarnos a distancia (1-u) del marco, éste crece 1/(1-u); lo que hay detrás crece mucho menos.
    const z = Math.pow(ZMAX, x), u = (1 - 1 / z) / (1 - 1 / ZMAX)
    const scr0 = pantalla(e.portal, base), scr1 = pantalla(q, b0)
    const scr = [mez(scr0[0], scr1[0], u), mez(scr0[1], scr1[1], u)]
    const sA = base[2] * z
    const d0 = b0[2] / (q[2] * base[2]) - 1
    let sB = b0[2] / (1 + d0 * (1 - u))
    // La foto de atrás siempre debe tapar la parte visible del hueco: si no alcanza, crece o se corre.
    const HOLGURA = 1.3, ko = cubre * sA * HOLGURA, hu = e.hueco
    const ox0 = Math.max(0, scr[0] + (hu[0] - e.portal[0]) * ko), ox1 = Math.min(vw, scr[0] + (hu[2] - e.portal[0]) * ko)
    const oy0 = Math.max(0, scr[1] + (hu[1] - e.portal[1]) * ko), oy1 = Math.min(vh, scr[1] + (hu[3] - e.portal[1]) * ko)
    sB = Math.max(sB, (ox1 - ox0) / (PW * cubre), (oy1 - oy0) / (PH * cubre))
    const kb = cubre * sB
    const scrB = [lim(scr[0], ox1 - (PW - q[0]) * kb, ox0 + q[0] * kb), lim(scr[1], oy1 - (PH - q[1]) * kb, oy0 + q[1] * kb)]
    const abre = hay ? suave(seg(xs, .02, .22)) : 0
    const capas = []
    if (abre > 0) capas.push(capa({ i: i + 1, c: uvde(centro(q, scrB, sB)), s: sB, f: uvde(q), t: 0, corte: [ox0, oy0, ox1, oy1], luz: mez(.86, 1, u) }))
    if (xs < 1) capas.push(capa({ i, c: uvde(centro(e.portal, scr, sA)), s: sA, f: uvde(e.portal), t: mez(av, e.avance[2], x), hueco: abre, blur: 3.2 * seg(x, .3, .9), luz: 1 - .35 * seg(x, .4, 1) }))
    return { i, xs, capas }
  }

  /* ---------- Aire: nieve afuera, chispas y polvo de luz adentro ---------- */
  const g = aire.getContext('2d')
  const azar = (a, b) => a + Math.random() * (b - a)
  const copos = Array.from({ length: matchMedia('(max-width: 760px)').matches ? 90 : 190 }, () => ({ x: azar(-1, 1), y: azar(-1, 1), z: azar(.12, 1), f: azar(0, 6.3) }))
  const motas = Array.from({ length: 34 }, () => ({ x: Math.random(), y: Math.random(), v: azar(.012, .05), r: azar(.6, 1.9), f: azar(0, 6.3) }))
  function pintarAire(p, dp, dt, t, afuera) {
    const d = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(vw * d), h = Math.round(vh * d)
    if (aire.width !== w || aire.height !== h) { aire.width = w; aire.height = h }
    g.clearRect(0, 0, w, h)
    if (afuera > .01) {
      g.fillStyle = '#f4f8ff'
      for (const c of copos) {
        c.y += dt * .16; c.x += Math.sin(t * .7 + c.f) * dt * .05; c.z -= dt * .02 + dp * .55
        if (c.z < .1) c.z += .9; else if (c.z > 1) c.z -= .9
        if (c.y > 1) c.y -= 2
        const px = w / 2 + (c.x / c.z) * w * .5, py = h / 2 + (c.y / c.z) * h * .5
        if (px < -9 || px > w + 9 || py < -9 || py > h + 9) continue
        g.globalAlpha = afuera * Math.min(.85, (1 - c.z) * 1.6) * seg(c.z, .1, .2)
        g.beginPath(); g.arc(px, py, (1.1 / c.z) * d * .9, 0, 6.3); g.fill()
      }
    }
    const dentro = 1 - afuera
    if (dentro > .01) {
      g.fillStyle = '#ffc873'
      for (const m of motas) {
        m.y -= m.v * dt; m.x += Math.sin(t * .5 + m.f) * dt * .008
        if (m.y < -.02) { m.y = 1.02; m.x = Math.random() }
        g.globalAlpha = dentro * .5 * (.55 + .45 * Math.sin(t * 1.7 + m.f))
        g.beginPath(); g.arc(m.x * w, m.y * h, m.r * d, 0, 6.3); g.fill()
      }
    }
    g.globalAlpha = 1
  }

  /* ---------- Textos y pasos ---------- */
  let activo = -1
  function pintarTextos(p) {
    let on = 0, hayTexto = 0
    ESC.forEach((e, i) => {
      const l = p - inicio[i]
      const a = i === 0 ? 1 : suave(seg(l, .0, .4))
      const b = e.salir ? 1 - suave(seg(l, e.estar - .1, e.estar + .3)) : 1
      const v = l < 0 && i ? 0 : Math.min(a, b), el = textos[i]
      hayTexto = Math.max(hayTexto, v)
      el.style.opacity = v.toFixed(3); el.style.visibility = v > .01 ? 'visible' : 'hidden'; el.inert = v < .5
      if (!quieto) el.style.transform = `translate3d(0,${((1 - a) * 26 - (1 - b) * 20).toFixed(1)}px,0)`
      if (p >= inicio[i] - .8) on = i
    })
    sombra.style.opacity = (.35 + .65 * hayTexto).toFixed(3)
    if (on !== activo) {
      activo = on
      pasos.forEach((b, j) => { if (j === on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); b.classList.toggle('hecho', j < on) })
    }
  }

  /* ---------- Bucle ---------- */
  let cur = null, antes = 0, visible = true
  const alto = () => $('.escenario').clientHeight
  const leer = () => lim((scrollY - raiz.offsetTop) / alto(), 0, total)
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) pedir() }).observe(raiz)
  // la cabecera es del recorrido: se retira al llegar al libro de visitas
  new IntersectionObserver(([e]) => $('.barra').classList.toggle('fuera', e.isIntersecting), { rootMargin: '0px 0px -85% 0px' }).observe($('#registro'))
  let pedido = 0
  const pedir = () => { if (!pedido) pedido = requestAnimationFrame(cuadro) }
  // En movimiento revisa la fluidez y baja la resolución si hace falta; al detenerse recupera nitidez
  let dibujada = false, nc = 0, tc = 0, ligera = 1, movio = 0
  function vigilar(ms) {
    const enMarcha = ms - movio < 300
    motor.calidad = enMarcha ? ligera : Math.max(ligera, .85)
    if (!enMarcha || ms - antes > 250) { nc = 0; tc = ms; return }
    if (++nc < 30) return
    const media = (ms - tc) / nc; nc = 0; tc = ms
    if (media > 21) ligera = Math.max(.55, ligera * .85)
  }
  function cuadro(ms) {
    pedido = 0; vigilar(ms)
    // mientras se ve la pantalla de carga, deja la tarjeta gráfica libre para el árbol
    if (dibujada && document.documentElement.classList.contains('cargando')) { antes = ms; return pedir() }
    dibujada = motor.listo(0)
    const dt = Math.min(.05, (ms - antes) / 1000 || .016); antes = ms
    medir()
    const meta = leer(); if (cur === null) cur = meta
    const prev = cur
    cur = quieto ? meta : cur + (meta - cur) * (1 - Math.exp(-dt * 8))
    if (Math.abs(meta - cur) < .0004) cur = meta
    if (Math.abs(cur - prev) > .0004) movio = ms
    raton.x += (raton.tx - raton.x) * Math.min(1, dt * 4); raton.y += (raton.ty - raton.y) * Math.min(1, dt * 4)
    const r = capasEn(cur), t = quieto ? 0 : ms / 1000
    motor.dibujar(r.capas, t)
    const afuera = r.i === 0 ? 1 - suave(seg(r.xs, .25, .75)) : 0
    if (!quieto) pintarAire(cur, cur - prev, dt, t, afuera)
    pintarTextos(cur)
    if (window.Sonido) window.Sonido.mezclar(afuera, r.i + r.xs)
    if (visible && !document.hidden) pedir()
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pedir() })
  addEventListener('resize', pedir); addEventListener('scroll', pedir, { passive: true })
  pedir()

  /* ---------- Entrar: recorre la casa como un video; cualquier gesto devuelve el control ---------- */
  const boton = $('#entrar'), aviso = $('#pausa')
  let viaje = 0
  const parar = () => { if (viaje) { cancelAnimationFrame(viaje); viaje = 0; aviso.hidden = true } }
  function viajar(hasta, seg_) {
    parar()
    const y0 = scrollY, y1 = raiz.offsetTop + hasta * alto(), t0 = performance.now()
    if (quieto) return scrollTo(0, y1)
    aviso.hidden = false
    const paso = (ms) => {
      const x = lim((ms - t0) / (seg_ * 1000)), r = .12
      // arranque y llegada suaves, velocidad pareja en medio
      const y = x < r ? x * x / (2 * r) : x > 1 - r ? 1 - r - (1 - x) * (1 - x) / (2 * r) : x - r / 2
      scrollTo(0, y0 + (y1 - y0) * y / (1 - r))
      if (x < 1) viaje = requestAnimationFrame(paso); else parar()
    }
    viaje = requestAnimationFrame(paso)
  }
  boton.addEventListener('click', () => viajar(total, 24))
  aviso.addEventListener('click', parar)
  for (const ev of ['wheel', 'touchstart']) addEventListener(ev, (e) => { if (!aviso.contains(e.target)) parar() }, { passive: true })
  addEventListener('keydown', (e) => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ', 'Escape'].includes(e.key) && e.target !== aviso) parar() })
  pasos.forEach((b, i) => b.addEventListener('click', () => {
    const hasta = i === 0 ? 0 : inicio[i] + (i === ESC.length - 1 ? 1.5 : .45)
    viajar(hasta, 1.4 + Math.abs(hasta - leer()) * .45)
  }))
  document.querySelectorAll('a[href="#registro"]').forEach((a) => a.addEventListener('click', parar))
})()
