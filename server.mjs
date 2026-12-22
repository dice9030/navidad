/* Servidor del demo: sirve site/ y guarda las visitas en data/visitas.json. Sin dependencias (Node 18+). */
import { createServer } from 'node:http'
import { readFile, writeFile, rename, mkdir, stat } from 'node:fs/promises'
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { randomBytes, randomUUID, timingSafeEqual, createHash } from 'node:crypto'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = fileURLToPath(new URL('.', import.meta.url))
const SITE = join(RAIZ, 'site')
const DATA = process.env.DATA_DIR || join(RAIZ, 'data')
const PORT = Number(process.env.PORT || 5300), HOST = process.env.HOST || '127.0.0.1'
mkdirSync(DATA, { recursive: true })

// Clave del panel: variable ADMIN_CLAVE o una aleatoria guardada en data/clave-panel.txt
const archivoClave = join(DATA, 'clave-panel.txt')
if (!process.env.ADMIN_CLAVE && !existsSync(archivoClave)) writeFileSync(archivoClave, randomBytes(5).toString('hex'))
const CLAVE = process.env.ADMIN_CLAVE || readFileSync(archivoClave, 'utf8').trim()
const huella = (s) => createHash('sha256').update(String(s)).digest()
const autorizado = (req) => timingSafeEqual(huella(req.headers['x-clave'] || ''), huella(CLAVE))

const ARCHIVO = join(DATA, 'visitas.json')
let db = { siguiente: 1, entradas: 0, visitas: [] }
if (existsSync(ARCHIVO)) db = JSON.parse(readFileSync(ARCHIVO, 'utf8'))
let cola = Promise.resolve()
function guardar() {
  const tarea = cola.then(async () => {
    await mkdir(DATA, { recursive: true })
    await writeFile(ARCHIVO + '.tmp', JSON.stringify(db, null, 2)); await rename(ARCHIVO + '.tmp', ARCHIVO)
  })
  cola = tarea.catch(() => {})
  return tarea
}

const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' }
const SEG = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'SAMEORIGIN', 'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:"
}
const json = (res, cod, obj) => { res.writeHead(cod, { ...SEG, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)) }

async function cuerpo(req) {
  let n = 0; const partes = []
  for await (const p of req) { n += p.length; if (n > 4096) throw Object.assign(new Error('Demasiado largo'), { cod: 413 }); partes.push(p) }
  try { return JSON.parse(Buffer.concat(partes).toString('utf8') || '{}') } catch { throw Object.assign(new Error('Formato no válido'), { cod: 400 }) }
}

// Límite simple por IP: 8 registros cada 10 minutos y 10 claves erradas cada 10 minutos
const intentos = new Map()
function excede(clave, max) {
  const ahora = Date.now(), l = (intentos.get(clave) || []).filter((t) => ahora - t < 600000)
  if (l.length >= max) { intentos.set(clave, l); return true }
  l.push(ahora); intentos.set(clave, l); return false
}
setInterval(() => { const a = Date.now(); for (const [k, l] of intentos) if (a - l.at(-1) > 600000) intentos.delete(k) }, 600000).unref()

const limpio = (v, max) => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)
function validar(b) {
  const v = { nombre: limpio(b?.nombre, 60), ciudad: limpio(b?.ciudad, 60), mensaje: limpio(b?.mensaje, 200), personas: Number(b?.personas), publico: b?.publico === true }
  const errores = {}
  if (v.nombre.length < 2) errores.nombre = 'Escribe tu nombre.'
  if (!Number.isInteger(v.personas) || v.personas < 1 || v.personas > 50) errores.personas = 'Indica entre 1 y 50 personas.'
  return { v, errores }
}

async function api(req, res, ruta) {
  const ip = req.socket.remoteAddress
  if (req.method === 'POST' && ruta === '/api/entradas') {
    db.entradas++; await guardar(); return json(res, 201, { ok: true })
  }
  if (req.method === 'POST' && ruta === '/api/visitas') {
    const { v, errores } = validar(await cuerpo(req))
    if (Object.keys(errores).length) return json(res, 422, { errores })
    if (excede('reg:' + ip, 8)) return json(res, 429, { error: 'Son muchos registros seguidos. Prueba en unos minutos.' })
    const visita = { id: randomUUID(), numero: db.siguiente++, fecha: new Date().toISOString(), ...v }
    db.visitas.push(visita)
    try { await guardar() } catch (e) { db.visitas = db.visitas.filter((x) => x !== visita); throw e }
    return json(res, 201, { numero: visita.numero })
  }
  if (req.method === 'GET' && ruta === '/api/visitas') {
    return json(res, 200, {
      total: db.visitas.length, personas: db.visitas.reduce((a, x) => a + x.personas, 0),
      ultimas: db.visitas.filter((x) => x.publico).slice(-12).reverse().map(({ numero, nombre, ciudad, mensaje, fecha }) => ({ numero, nombre: nombre.split(' ')[0], ciudad, mensaje, fecha }))
    })
  }
  if (ruta.startsWith('/api/panel')) {
    if (!autorizado(req)) return excede('clave:' + ip, 10) ? json(res, 429, { error: 'Demasiados intentos. Espera unos minutos.' }) : json(res, 401, { error: 'La clave no es correcta.' })
    if (req.method === 'GET' && ruta === '/api/panel') return json(res, 200, { entradas: db.entradas, visitas: [...db.visitas].reverse() })
    const m = ruta.match(/^\/api\/panel\/([\w-]{36})$/)
    if (req.method === 'DELETE' && m) {
      const n = db.visitas.length; db.visitas = db.visitas.filter((x) => x.id !== m[1])
      if (n === db.visitas.length) return json(res, 404, { error: 'Ese registro ya no existe.' })
      await guardar(); return json(res, 200, { ok: true })
    }
  }
  json(res, 404, { error: 'No existe' })
}

createServer(async (req, res) => {
  try {
    const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    if (ruta.startsWith('/api/')) return await api(req, res, ruta)
    if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, SEG); return res.end() }
    const f = normalize(join(SITE, ruta.endsWith('/') ? ruta + 'index.html' : ruta))
    if (!f.startsWith(SITE + sep) || !(await stat(f).catch(() => null))?.isFile()) { res.writeHead(404, { ...SEG, 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('No encontrado') }
    res.writeHead(200, { ...SEG, 'Content-Type': TIPOS[extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' })
    res.end(req.method === 'HEAD' ? undefined : await readFile(f))
  } catch (e) {
    if (!e.cod && !(e instanceof URIError)) console.error(e)
    if (!res.headersSent) json(res, e.cod || (e instanceof URIError ? 400 : 500), { error: e.cod ? e.message : 'No se pudo completar.' })
    else res.end()
  }
}).listen(PORT, HOST, () => console.log(`Casa de Papá Noel: http://localhost:${PORT}  ·  Panel: /visitas.html (clave en data/clave-panel.txt)`))
