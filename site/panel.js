(() => {
  const $ = (s) => document.querySelector(s)
  let clave = sessionStorage.getItem('clave') || '', datos = null
  const fecha = (f) => new Date(f).toLocaleString('es', { dateStyle: 'medium', timeStyle: 'short' })
  const filtradas = () => { const q = $('#buscar').value.trim().toLowerCase(); return datos.visitas.filter((v) => !q || `${v.nombre} ${v.ciudad} ${v.mensaje}`.toLowerCase().includes(q)) }

  function pintar() {
    const hoy = new Date().toDateString(), l = filtradas()
    $('#n-entradas').textContent = datos.entradas; $('#n-visitas').textContent = datos.visitas.length
    $('#n-personas').textContent = datos.visitas.reduce((a, v) => a + v.personas, 0)
    $('#n-hoy').textContent = datos.visitas.filter((v) => new Date(v.fecha).toDateString() === hoy).length
    $('tbody').replaceChildren(...l.map((v) => {
      const tr = document.createElement('tr')
      ;[v.numero, fecha(v.fecha), v.nombre, v.personas, v.ciudad || '–', v.mensaje || '–', v.publico ? 'Sí' : 'No'].forEach((t) => { const td = document.createElement('td'); td.textContent = t; tr.append(td) })
      const td = document.createElement('td'), b = document.createElement('button')
      b.type = 'button'; b.textContent = 'Eliminar'; b.setAttribute('aria-label', `Eliminar la visita de ${v.nombre}`)
      b.addEventListener('click', async () => {
        if (!confirm(`¿Eliminar la visita n.º ${v.numero} de ${v.nombre}? No se puede deshacer.`)) return
        try { await Visitas.borrar(clave, v.id); await cargar() } catch (e) { alert(e.error) }
      })
      td.append(b); tr.append(td); return tr
    }))
    $('.tabla').hidden = !l.length; $('#vacio').hidden = !!l.length
    $('#vacio').textContent = datos.visitas.length ? 'Ninguna visita coincide con la búsqueda.' : 'Todavía no hay visitas registradas.'
  }
  async function cargar() {
    datos = await Visitas.panel(clave); sessionStorage.setItem('clave', clave)
    $('#acceso').hidden = true; $('#datos').hidden = false; pintar()
  }
  $('#acceso').addEventListener('submit', async (e) => {
    e.preventDefault(); clave = $('#clave').value.trim(); $('#acceso .error').textContent = ''
    try { await cargar() } catch (err) { $('#acceso .error').textContent = err.error }
  })
  $('#buscar').addEventListener('input', pintar)
  $('#csv').addEventListener('click', () => {
    // el apóstrofo evita que Excel ejecute como fórmula un texto que empieza con = + - @
    const c = (v) => { let s = String(v); if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replaceAll('"', '""')}"` }
    const filas = [['N.º', 'Fecha', 'Nombre', 'Personas', 'Ciudad', 'Mensaje', 'En la web'], ...filtradas().map((v) => [v.numero, fecha(v.fecha), v.nombre, v.personas, v.ciudad, v.mensaje, v.publico ? 'Sí' : 'No'])]
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + filas.map((f) => f.map(c).join(';')).join('\r\n')], { type: 'text/csv' }))
    a.download = `visitas-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  })
  if (Visitas.local || clave) cargar().catch(() => { sessionStorage.removeItem('clave') })
})()
