/* Sonido hecho en el navegador (sin archivos): viento afuera, chimenea adentro. Empieza apagado. */
(() => {
  const b = document.querySelector('#sonido')
  let ctx, buf, viento, fuego, maestro, activo = false
  const mezcla = { afuera: 1, pos: 0 }
  function crear() {
    ctx = new AudioContext()
    maestro = ctx.createGain(); maestro.gain.value = 0; maestro.connect(ctx.destination)
    buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate); const d = buf.getChannelData(0)
    for (let i = 0, u = 0; i < d.length; i++) { u = (u + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = u * 3.4 }
    const fuente = (tipo, hz, q) => {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
      s.buffer = buf; s.loop = true; f.type = tipo; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0
      s.connect(f).connect(g).connect(maestro); s.start(); return { f, g }
    }
    viento = fuente('bandpass', 420, 1.4); fuego = fuente('lowpass', 260, .4)
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = .11; lg.gain.value = 190
    lfo.connect(lg).connect(viento.f.frequency); lfo.start()
    const chispa = () => {
      if (activo && mezcla.afuera < .9) {
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime
        s.buffer = buf; f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 2600; f.Q.value = 3
        g.gain.setValueAtTime((1 - mezcla.afuera) * (.4 + Math.random()), t); g.gain.exponentialRampToValueAtTime(.001, t + .03 + Math.random() * .05)
        s.connect(f).connect(g).connect(maestro); s.start(t, Math.random() * 3, .1)
      }
      setTimeout(chispa, 60 + Math.random() * 340)
    }
    chispa()
  }
  b.addEventListener('click', () => {
    if (!ctx) crear()
    activo = !activo; ctx.resume()
    maestro.gain.setTargetAtTime(activo ? .5 : 0, ctx.currentTime, .3)
    b.setAttribute('aria-pressed', activo); b.querySelector('span').textContent = activo ? 'Sonido activado' : 'Activar sonido'
  })
  const golpe = (tipo, hz, q, vol, dura, luego = 0) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + luego
    s.buffer = buf; f.type = tipo; f.frequency.value = hz * (.85 + Math.random() * .3); f.Q.value = q
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dura)
    s.connect(f).connect(g).connect(maestro); s.start(t, Math.random() * 3, dura + .05)
  }
  window.Sonido = {
    // nieve que cruje afuera, tabla de madera adentro
    paso(nieve) {
      if (!activo) return
      if (nieve) { golpe('bandpass', 1500, .7, 1.5, .13); golpe('bandpass', 2300, .8, 1.1, .11, .07) } else golpe('lowpass', 150, 1.2, 2.2, .16)
    },
    puerta() {
      if (!activo) return
      golpe('bandpass', 900, 3, 1.6, .06)
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + .08
      o.type = 'sawtooth'; o.frequency.setValueAtTime(62, t); o.frequency.linearRampToValueAtTime(105, t + .55); o.frequency.linearRampToValueAtTime(70, t + 1.2)
      f.type = 'bandpass'; f.frequency.value = 950; f.Q.value = 7
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.14, t + .15); g.gain.exponentialRampToValueAtTime(.0001, t + 1.2)
      o.connect(f).connect(g).connect(maestro); o.start(t); o.stop(t + 1.25)
    },
    mezclar(afuera, pos) {
      mezcla.afuera = afuera; mezcla.pos = pos
      if (!activo) return
      viento.g.gain.setTargetAtTime(afuera * .9, ctx.currentTime, .2)
      fuego.g.gain.setTargetAtTime((1 - afuera) * (Math.abs(pos - 2) < .5 ? .35 : .9), ctx.currentTime, .2)
    }
  }
})()
