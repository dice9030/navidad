/* Sonido hecho en el navegador (sin archivos): viento afuera, chimenea adentro. Empieza apagado. */
(() => {
  const b = document.querySelector('#sonido')
  let ctx, viento, fuego, maestro, activo = false
  const mezcla = { afuera: 1, pos: 0 }
  function crear() {
    ctx = new AudioContext()
    maestro = ctx.createGain(); maestro.gain.value = 0; maestro.connect(ctx.destination)
    const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = buf.getChannelData(0)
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
  window.Sonido = {
    mezclar(afuera, pos) {
      mezcla.afuera = afuera; mezcla.pos = pos
      if (!activo) return
      viento.g.gain.setTargetAtTime(afuera * .9, ctx.currentTime, .2)
      fuego.g.gain.setTargetAtTime((1 - afuera) * (Math.abs(pos - 2) < .5 ? .35 : .9), ctx.currentTime, .2)
    }
  }
})()
