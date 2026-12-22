/* Acceso a las visitas. En GitHub Pages no hay servidor: ahí se guardan solo en el navegador. */
window.Visitas = (() => {
  const local = location.hostname.endsWith('github.io')
  const K = 'casa-noel-visitas'
  const leer = () => { try { return JSON.parse(localStorage.getItem(K)) || { entradas: 0, visitas: [] } } catch { return { entradas: 0, visitas: [] } } }
  const poner = (d) => localStorage.setItem(K, JSON.stringify(d))
  async function pedir(ruta, op = {}) {
    let r
    try { r = await fetch(ruta, { ...op, headers: { 'Content-Type': 'application/json', ...op.headers } }) }
    catch { throw { error: 'No hay conexión con el servidor. Revisa tu internet y prueba otra vez.' } }
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw { estado: r.status, error: 'No se pudo completar. Prueba otra vez.', ...d }
    return d
  }
  if (!local) return {
    local,
    entrada: () => pedir('/api/entradas', { method: 'POST' }),
    registrar: (v) => pedir('/api/visitas', { method: 'POST', body: JSON.stringify(v) }),
    publicas: () => pedir('/api/visitas'),
    panel: (clave) => pedir('/api/panel', { headers: { 'x-clave': clave } }),
    borrar: (clave, id) => pedir('/api/panel/' + id, { method: 'DELETE', headers: { 'x-clave': clave } })
  }
  return {
    local,
    async entrada() { const d = leer(); d.entradas++; poner(d) },
    async registrar(v) {
      if (v.nombre.trim().length < 2) throw { errores: { nombre: 'Escribe tu nombre.' } }
      if (!(v.personas >= 1 && v.personas <= 50)) throw { errores: { personas: 'Indica entre 1 y 50 personas.' } }
      const d = leer(), numero = (d.visitas.at(-1)?.numero || 0) + 1
      d.visitas.push({ id: crypto.randomUUID(), numero, fecha: new Date().toISOString(), ...v }); poner(d); return { numero }
    },
    async publicas() {
      const { visitas } = leer()
      return { total: visitas.length, personas: visitas.reduce((a, x) => a + x.personas, 0), ultimas: visitas.filter((x) => x.publico).slice(-12).reverse().map((x) => ({ ...x, nombre: x.nombre.split(' ')[0] })) }
    },
    async panel() { const d = leer(); return { entradas: d.entradas, visitas: d.visitas.reverse() } },
    async borrar(_, id) { const d = leer(); d.visitas = d.visitas.filter((x) => x.id !== id); poner(d) }
  }
})()
