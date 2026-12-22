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
     marco:  distancia de la cámara al marco (la imprime build.py); avance: cuánto camina antes de salir; tope: hasta dónde camina
     hoja:   el hueco tiene una puerta que se abre
     estar / salir: cuánto scroll dura cada parte, en alturas de pantalla */
  const ESC = [
    { img: 'puerta', camara: [[672, 378, 1.02], [672, 392, 1.1]], portal: [672, 405], hueco: [579, 185, 766, 575], hoja: true, marco: 2.476, avance: [0, 1.0], tope: 2.1,
      estar: 2.2, salir: 1.8 },
    { img: 'sala', entra: [705, 440, .86], camara: [[705, 400, 1.06], [420, 400, 1.14], [1090, 400, 1.22]], portal: [1090, 400], hueco: [952, 166, 1201, 622], marco: 2.039, avance: [0, .3], tope: .55,
      estar: 2.3, salir: 1.8, fuego: [708, 496, 122, 92], brasa: 1 },
    { img: 'taller', entra: [520, 400, .66], camara: [[640, 400, 1.05], [1000, 390, 1.2], [440, 392, 1.3]], portal: [440, 386], hueco: [317, 269, 503, 526], marco: 2.982, avance: [0, .3], tope: .55,
      estar: 2.3, salir: 1.8 },
    { img: 'lejos', entra: [975, 284, .35], camara: [[830, 390, 1.05]], estar: 2.8, salir: 0, fuego: [453, 458, 150, 132], brasa: .15, figura: 1.5, pecho: [985, 385, .006] }
  ]
  /* Papá Noel: se camina hacia él sobre la foto lejana y, cuando ambas coinciden, sigue la foto de cerca.
     La foto de cerca equivale a la lejana avanzada T, con el rumbo F y el ajuste Z, G (medido comparando las dos fotos). */
  const CERCA = { img: 'noel', camara: [880, 385, 1.13], fuego: [438, 506, 208, 168], brasa: 1.5, pecho: [880, 480, .014], cabeza: [905, 205, 190, .02], mano: [765, 305], ojos: [820, 175, 960, 265] }
  const PASEO = { D: 1.5, T: .8995, F: [1058, 368], Z: .833, G: [1078.6, 396], cara: [975, 284] }
  const uv = (a) => a.map((n, j) => n / (j % 2 ? PH : PW))
  const inicio = []; let total = 0
  ESC.forEach((e, i) => { inicio[i] = total; total += e.estar + e.salir })

  const raiz = $('#recorrido'), lienzo = $('#casa'), aire = $('#aire'), sombra = $('.sombra')
  const textos = [...document.querySelectorAll('.texto')], pasos = [...document.querySelectorAll('.pasos button')]
  raiz.style.height = `calc(${total} * 100svh + 100svh)`

  let motor
  const alCargar = (i) => { if (i === 0) document.body.classList.add('lista') }
  try {
    motor = window.Motor(lienzo, [...ESC, CERCA].map((e) => ({
      img: e.img, fuego: e.fuego && uv(e.fuego), brasa: e.brasa, figura: e.figura, ojos: e.ojos && uv(e.ojos), mano: e.mano && uv(e.mano),
      pecho: e.pecho && [e.pecho[0] / PW, e.pecho[1] / PH, quieto ? 0 : e.pecho[2]],
      cabeza: e.cabeza && [e.cabeza[0] / PW, e.cabeza[1] / PH, e.cabeza[2] / PH, quieto ? 0 : e.cabeza[3]]
    })), alCargar)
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

  /* Caminar: el paso depende del avance, no del reloj; si el scroll se detiene, la cámara se queda quieta */
  const PASOS = 2.7 // pasos por pantalla de scroll
  function vaiven(p, fuerza) {
    if (quieto) return [0, 0]
    const f = p * PASOS * Math.PI
    return [Math.sin(f) * .0035 * vh * fuerza, Math.abs(Math.sin(f)) * -.0085 * vh * fuerza]
  }
  const ABRE = [.5, 1.02] // tramo del acercamiento en que se abre la puerta

  /* Tramo final: k va de 0 (recién cruzado el arco) a 1 (frente a él) */
  function haciaNoel(te, m, vv, capa, uvde) {
    const { D, T, F, Z, G, cara } = PASEO, n = ESC.length, fin = encuadre(CERCA.camara), b0 = encuadre(ESC[n - 1].camara[0])
    const k = suave(seg(te, 0, .8)), MT = D / (D - T), M = Math.pow(MT, k), t = D * (1 - 1 / M)
    const S = b0[2] * Math.pow(Z * fin[2] / b0[2], k)
    const cerca = cara.map((v, j) => Z * MT * (v - F[j]) + G[j]) // la misma cara en la foto de cerca
    const s0 = pantalla(cara, b0), s1 = pantalla(cerca, fin), scr = [mez(s0[0], s1[0], k) + vv[0], mez(s0[1], s1[1], k) + vv[1]]
    const extra = 1 + .06 * suave(seg(te, .72, 1)), sn = Math.max(1, fin[2] * M * S / (MT * Z * fin[2]) * extra)
    const C = cara.map((v, j) => M * (v - F[j]) + F[j] - (scr[j] - (j ? vh : vw) / 2) / (cubre * S))
    const l = capa({ i: n - 1, m, c: uvde(C), s: S, f: uvde(F), t }), cc = encuadre([...centro(cerca, scr, sn), sn])
    const c = capa({ i: n, m: m.map((v) => v * .8), c: uvde(cc), s: sn, f: uvde(CERCA.camara), t: 0, alpha: junto })
    meta1 = k > .93 && motor.listo(n) ? 1 : 0
    return junto >= 1 ? [c] : junto <= 0 ? [l] : [l, c]
  }
  let junto = 0, meta1 = 0 // fundido entre las dos fotos: va por tiempo, así nunca queda a medias

  function capasEn(p) {
    let i = ESC.length - 1
    while (i > 0 && p < inicio[i]) i--
    const e = ESC[i], local = p - inicio[i], ultima = !e.salir
    const te = lim(local / e.estar), xs = ultima ? 0 : lim((local - e.estar) / e.salir), x = suave(xs)
    const base = ultima ? encuadre(e.camara[0]) : estado(i, te), foco = e.portal
    const m = quieto ? [0, 0] : [-raton.x * .022, -raton.y * .014]
    const capa = (o) => ({ m, blur: 0, alpha: 1, luz: 1, hueco: 0, ...o })
    const uvde = (c) => [c[0] / PW, c[1] / PH]
    const plano = quieto || motor.plano, hay = !ultima && motor.listo(i + 1)
    const fuerza = (ultima ? .6 * (1 - seg(te, .5, .8)) : .35 + .65 * Math.sin(Math.PI * xs)) * (i ? 1 : lim(te * 5))
    const vv = vaiven(p, fuerza)
    const mover = (c, s) => [c[0] - vv[0] / (cubre * s), c[1] - vv[1] / (cubre * s)]

    if (!ultima) junto = meta1 = 0
    if (plano) {
      const fin = encuadre(CERCA.camara), n = ESC.length
      if (ultima) return { i, xs, abierta: 1, capas: [capa({ i: n, c: uvde(fin), s: fin[2], f: [.5, .5], t: 0 })] }
      const capas = [capa({ i, c: uvde(base), s: base[2], f: uvde(foco), t: 0 })]
      if (xs > 0) { const u = i + 2 === n, b0 = u ? fin : encuadre(ESC[i + 1].camara[0]); capas.push(capa({ i: u ? n : i + 1, c: uvde(b0), s: b0[2], f: [.5, .5], t: 0, alpha: x })) }
      return { i, xs, capas, abierta: 1 }
    }
    if (ultima) return { i, xs, abierta: 0, capas: haciaNoel(te, m, vv, capa, uvde) }
    const paso = e.hoja ? te * te * (1.6 - .6 * te) : suave(te)
    const av = mez(e.avance[0], e.avance[1], paso)
    if (!hay || (xs <= 0 && !e.hoja)) return { i, xs, abierta: 0, capas: [capa({ i, c: uvde(mover(base, base[2])), s: base[2], f: uvde(foco), t: av })] }

    /* El marco está a distancia D. Al avanzar t crece D/(D-t); lo que hay detrás crece mucho menos.
       Se camina de verdad hasta 'tope' y el último tramo, ya con el marco casi fuera de la vista, se completa con zoom. */
    const sig = ESC[i + 1], b0 = encuadre(sig.camara[0]), q = sig.entra, D = e.marco
    const M0 = D / (D - e.avance[1]), z = Math.pow(ZMAX / M0 * 1.05, x)
    const M = xs > 0 ? M0 * z : D / (D - av)
    const t = Math.min(D * (1 - 1 / M), e.tope), sA = base[2] * M * (D - t) / D
    const u = (1 - 1 / z) / (1 - M0 / (ZMAX * 1.05))
    const scr0 = pantalla(e.portal, base), scr1 = pantalla(q, b0)
    const scr = [mez(scr0[0], scr1[0], u) + vv[0], mez(scr0[1], scr1[1], u) + vv[1]]
    const mA = [m[0] * (1 - x), m[1] * (1 - x)], mB = [m[0] * x, m[1] * x]
    // dónde queda el marco en pantalla (el mouse también lo corre un poco)
    const K = cubre * base[2] * M, kz = cubre * sA
    const org = [scr[0] - mA[0] * PW * kz / (D - t), scr[1] - mA[1] * PH * kz / (D - t)]
    const hu = e.hueco.map((v, j) => (v - e.portal[j % 2]) * K)
    const g = 6 + 6 * M
    const ox0 = Math.max(0, org[0] + hu[0] - g), ox1 = Math.min(vw, org[0] + hu[2] + g)
    const oy0 = Math.max(0, org[1] + hu[1] - g), oy1 = Math.min(vh, org[1] + hu[3] + g)

    // La foto de atrás siempre debe tapar la parte visible del hueco: si no alcanza, crece o se corre.
    const d0 = b0[2] / (q[2] * base[2]) - 1
    const sB = Math.max(b0[2] / (1 + d0 * (1 - u)), (ox1 - ox0) / (PW * cubre), (oy1 - oy0) / (PH * cubre)), kb = cubre * sB
    const scrB = [lim(scr[0], ox1 - (PW - q[0]) * kb, ox0 + q[0] * kb), lim(scr[1], oy1 - (PH - q[1]) * kb, oy0 + q[1] * kb)]
    const giro = e.hoja ? suave(seg(te, ...ABRE)) : 1
    const hueco = e.hoja ? 1 : suave(seg(xs, .02, .22))
    const blur = 2.4 * seg(x, .45, .95), capas = []
    if (giro > 0 && hueco > 0) capas.push(capa({ i: i + 1, m: mB, c: uvde(centro(q, scrB, sB)), s: sB, f: uvde(q), t: 0, corte: [ox0, oy0, ox1, oy1], luz: mez(.9, 1, u) }))
    if (e.hoja && xs < 1) capas.push({ hoja: true, i, alpha: 1, o: org, k: K, d: 1050 / (base[2] * M), ang: giro * 1.5 + .85 * suave(seg(x, .5, .97)), blur, luz: 1,
      rect: e.hueco.map((v, j) => v - e.portal[j % 2]), uv: [e.hueco[0] / PW, e.hueco[1] / PH, e.hueco[2] / PW, e.hueco[3] / PH] })
    if (xs < 1) capas.push(capa({ i, m: mA, c: uvde(centro(e.portal, scr, sA)), s: sA, f: uvde(e.portal), t, hueco, blur, luz: 1 - .3 * seg(x, .5, 1),
      calor: e.hoja ? [672 / PW, 590 / PH, giro * .95] : null }))
    return { i, xs, capas, abierta: giro }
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
      const ini = e.salir ? 0 : 1.95 // el último texto espera a que se llegue frente a Papá Noel
      const a = i === 0 ? 1 : suave(seg(l, ini, ini + .4))
      const fin = e.hoja ? .75 : e.estar - .1 // con puerta, el texto se va antes de que se abra
      const b = e.salir ? 1 - suave(seg(l, fin, fin + .4)) : 1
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
  let parpadea = 2500, abierta = 0, cur = null, antes = 0, visible = true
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
    junto = lim(junto + (meta1 ? 1 : -1) * dt / .45)
    // parpadeo: rápido y a intervalos irregulares
    if (ms > parpadea + 190) parpadea = ms + azar(1900, 5200)
    const o = (ms - parpadea) / 190
    motor.dibujar(r.capas, t, !quieto && o > 0 && o < 1 ? Math.min(1, Math.sin(o * Math.PI) * 1.5) : 0)
    const afuera = r.i === 0 ? 1 - suave(seg(r.xs, .25, .75)) : 0
    if (!quieto) pintarAire(cur, cur - prev, dt, t, afuera)
    pintarTextos(cur)
    if (window.Sonido) {
      window.Sonido.mezclar(afuera, r.i + r.xs)
      if (Math.floor(cur * PASOS) !== Math.floor(prev * PASOS)) window.Sonido.paso(afuera > .5)
      if (r.i === 0 && r.abierta > .02 && abierta <= .02) window.Sonido.puerta()
      abierta = r.i === 0 ? r.abierta : 1
    }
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
  boton.addEventListener('click', () => viajar(total, 28))
  aviso.addEventListener('click', parar)
  for (const ev of ['wheel', 'touchstart']) addEventListener(ev, (e) => { if (!aviso.contains(e.target)) parar() }, { passive: true })
  addEventListener('keydown', (e) => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ', 'Escape'].includes(e.key) && e.target !== aviso) parar() })
  pasos.forEach((b, i) => b.addEventListener('click', () => {
    const hasta = i === 0 ? 0 : inicio[i] + (i === ESC.length - 1 ? ESC[i].estar : .45)
    viajar(hasta, 1.4 + Math.abs(hasta - leer()) * .45)
  }))
  document.querySelectorAll('a[href="#registro"]').forEach((a) => a.addEventListener('click', parar))
})()
