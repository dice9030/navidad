(() => {
  const $ = (s) => document.querySelector(s)
  const f = $('#formulario'), listo = $('#listo'), enviar = f.querySelector('[type=submit]')
  const plural = (n, a, b) => `${n.toLocaleString('es')} ${n === 1 ? a : b}`

  // una entrada por sesión del navegador
  if (!sessionStorage.getItem('entro')) { sessionStorage.setItem('entro', '1'); Visitas.entrada().catch(() => {}) }

  async function pintar() {
    const ul = $('#ultimas'), tot = $('#totales')
    try {
      const d = await Visitas.publicas()
      tot.textContent = d.total ? `${plural(d.total, 'visita registrada', 'visitas registradas')}, ${plural(d.personas, 'persona', 'personas')} en total.` : 'Todavía no hay visitas. La primera puede ser la tuya.'
      ul.replaceChildren(...d.ultimas.map((v) => {
        const li = document.createElement('li'), q = document.createElement('p'), b = document.createElement('b'), s = document.createElement('span')
        b.textContent = v.nombre
        s.textContent = [v.ciudad, new Date(v.fecha).toLocaleDateString('es', { day: 'numeric', month: 'long' })].filter(Boolean).join(', ')
        q.append(b, ' ', s); li.append(q)
        if (v.mensaje) { const m = document.createElement('p'); m.className = 'dice'; m.textContent = v.mensaje; li.append(m) }
        return li
      }))
    } catch (e) { tot.textContent = e.error || 'No se pudo cargar el libro de visitas.' }
  }

  const error = (campo, txt) => {
    $('#e-' + campo).textContent = txt || ''
    const i = f.elements[campo]; if (i) i.toggleAttribute('aria-invalid', !!txt)
  }
  f.addEventListener('input', (e) => { if (['nombre', 'personas'].includes(e.target.name)) error(e.target.name) })
  f.querySelectorAll('[data-suma]').forEach((b) => b.addEventListener('click', () => {
    const i = f.elements.personas; i.value = Math.min(50, Math.max(1, (parseInt(i.value) || 1) + Number(b.dataset.suma))); error('personas')
  }))

  f.addEventListener('submit', async (e) => {
    e.preventDefault()
    ;['nombre', 'personas', 'general'].forEach((c) => error(c))
    const v = { nombre: f.elements.nombre.value, personas: Number(f.elements.personas.value), ciudad: f.elements.ciudad.value, mensaje: f.elements.mensaje.value, publico: f.elements.publico.checked }
    enviar.disabled = true; enviar.textContent = 'Registrando…'
    try {
      const r = await Visitas.registrar(v)
      listo.querySelector('.numero b').textContent = r.numero
      listo.querySelector('.gracias').textContent = `Gracias por venir, ${v.nombre.trim().split(' ')[0]}. Papá Noel ya sabe que pasaste por su casa.` + (Visitas.local ? ' En esta versión de muestra, el registro queda solo en tu navegador.' : '')
      f.hidden = true; listo.hidden = false; listo.focus({ preventScroll: true }); f.reset(); pintar()
    } catch (err) {
      if (err.errores) { for (const [c, t] of Object.entries(err.errores)) error(c, t); f.elements[Object.keys(err.errores)[0]].focus() }
      else error('general', err.error || 'No se pudo registrar. Prueba otra vez.')
    }
    enviar.disabled = false; enviar.textContent = 'Registrar mi visita'
  })
  $('#otra').addEventListener('click', () => { listo.hidden = true; f.hidden = false; f.elements.nombre.focus() })
  pintar()
})()
