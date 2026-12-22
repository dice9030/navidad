/* Pantalla de carga: el pino de arbol.js se ilumina durante 5 segundos.
   Si las fotos tardan más, espera hasta 12 segundos extra y luego abre igual. */
(() => {
  const DURA = 5000, EXTRA = 12000
  const c = document.querySelector('#carga'), frase = c.querySelector('.frase')
  const resto = [document.querySelector('.barra'), document.querySelector('main'), document.querySelector('footer')]
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
  document.documentElement.classList.add('cargando')
  resto.forEach((e) => { e.inert = true })

  let arbol = null, inicio = 0, vivo = true
  try { arbol = window.Arbol(c.querySelector('canvas')) } catch (e) { console.error('Árbol no disponible:', e) }
  function cuadro(ms) {
    if (!vivo) return
    const t = inicio ? Math.max(0, ms - inicio) : 0
    arbol.dibujar(Math.min(1, t / DURA), quieto ? .6 : t / 1000)
    requestAnimationFrame(cuadro)
  }
  if (arbol) requestAnimationFrame(cuadro)

  const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
  const fotos = new Promise((ok) => {
    const ver = () => document.body.classList.contains('lista') && (ok(), true)
    if (!ver()) { const o = new MutationObserver(() => ver() && o.disconnect()); o.observe(document.body, { attributeFilter: ['class'] }) }
  })
  // el tiempo cuenta desde que la pantalla ya se ve, no desde que empieza a bajar la página
  const visible = Promise.race([new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))), espera(1500)])
  visible.then(() => {
    inicio = performance.now()
    ;[[.07, 'dorado', 'Encendiendo las luces'], [.6, 'colores', 'Papá Noel ya sabe que vienes']].forEach(([a, clase, txt]) =>
      setTimeout(() => { c.classList.add(clase); frase.textContent = txt }, a * DURA))
    return Promise.all([espera(DURA), Promise.race([fotos, espera(DURA + EXTRA)])])
  }).then(() => {
    document.documentElement.classList.remove('cargando')
    resto.forEach((e) => { e.inert = false })
    c.classList.add('abre')
    setTimeout(() => { vivo = false; arbol?.soltar(); c.remove() }, 1000)
  })
})()
