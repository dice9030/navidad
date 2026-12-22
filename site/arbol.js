/* Pino de Navidad hecho con unas 18 000 luces en un canvas WebGL2.
   Fases (repartidas en la duración): noche -> la luz dorada sube desde la base -> se enciende la estrella
   -> los colores bajan desde la punta. Devuelve { dibujar(avance 0..1, segundos), soltar() }. */
window.Arbol = function (canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true })
  if (!gl) return null
  const D = [], TAU = Math.PI * 2, az = (a = 1, b = 0) => b + Math.random() * (a - b)
  // x, y, z, tipo, tamaño, azar, color   ·   tipos: 0 aguja, 1 foco, 2 guirnalda, 3 estrella, 4 suelo, 5 nieve
  const punto = (x, y, z, tipo, tam, color = 0) => D.push(x, y, z, tipo, tam, Math.random(), color)
  const radio = (h) => .74 * Math.pow(1 - h, .92) + .015

  // ramas por pisos: salen del tronco, caen y levantan la punta
  const PISOS = 15
  for (let p = 0; p < PISOS; p++) {
    const h0 = Math.pow(p / PISOS, .93), R = radio(h0), n = Math.round(9 + 30 * (1 - h0))
    for (let b = 0; b < n; b++) {
      const a = (b + az(.8)) / n * TAU + p * 1.7, L = R * az(1.06, .8), y0 = h0 + az(.05, -.01)
      const pasos = Math.round(12 + 44 * L)
      for (let k = 0; k < pasos; k++) {
        const u = Math.pow((k + az()) / pasos, .8), r = u * L, ancho = .05 * L * (1.15 - u) + .006
        const cae = -.17 * L * u + .09 * L * u * u * u, lado = az(1, -1) * ancho
        punto(Math.cos(a) * r - Math.sin(a) * lado, y0 + cae + az(1, -1) * ancho * .55, Math.sin(a) * r + Math.cos(a) * lado, 0, az(1.25, .6))
      }
      if (Math.random() < .8) punto(Math.cos(a) * L, y0 - .085 * L, Math.sin(a) * L, 1, az(1.25, .75), Math.floor(az(5)))
      if (Math.random() < .35) punto(Math.cos(a + .1) * L * .7, y0 - .1 * L, Math.sin(a + .1) * L * .7, 1, az(.9, .6), Math.floor(az(5)))
    }
  }
  // guirnalda en espiral
  for (let i = 0; i < 1100; i++) {
    const h = i / 1100, a = h * TAU * 7.5, r = radio(h) * 1.02
    punto(Math.cos(a) * r, h - .05 * (1 - h) + .004 * Math.sin(i * .35), Math.sin(a) * r, 2, .85, Math.floor(i / 9) % 5)
  }
  for (let i = 0; i < 260; i++) { const a = az(TAU), r = .035 * Math.sqrt(az()); punto(Math.cos(a) * r, az(0, -.2), Math.sin(a) * r, 0, .8) }
  punto(0, 1.045, 0, 3, 1)
  // suelo: anillos de luz y polvo de nieve
  for (let k = 0; k < 9; k++) {
    const r = .3 + k * .125, n = Math.round(150 + r * 210)
    for (let i = 0; i < n; i++) { const a = i / n * TAU, e = r + az(.012, -.012); punto(Math.cos(a) * e, -.2, Math.sin(a) * e, 4, az(1, .5), k % 5) }
  }
  for (let i = 0; i < 1500; i++) { const a = az(TAU), r = 1.7 * Math.sqrt(az()); punto(Math.cos(a) * r, -.2 + az(.012), Math.sin(a) * r, 4, az(.7, .3), Math.floor(az(5))) }
  for (let i = 0; i < 380; i++) punto(az(1.8, -1.8), az(), az(1.3, -1.3), 5, az(1.3, .5))

  const VS = `#version 300 es
  layout(location=0) in vec3 p; layout(location=1) in vec4 q;
  uniform float uA, uT; uniform vec2 uRes;
  out vec3 vC; out float vE;
  vec3 paleta(float i){
    return i<.5 ? vec3(1.,.13,.10) : i<1.5 ? vec3(1.,.66,.16) : i<2.5 ? vec3(.12,.95,.34) : i<3.5 ? vec3(.22,.55,1.) : vec3(1.,.26,.72); }
  void main(){
    float tipo = q.x, az = q.z; vec3 P = p;
    if (tipo > 4.5) { P.y = mod(p.y - uT*(.05+.07*az), 1.)*1.75 - .3; P.x += .06*sin(uT*.8+az*30.); }
    float g = uT*.55, c = cos(g), s = sin(g);
    if (tipo < 4.5) P.xz = mat2(c,-s,s,c)*P.xz;
    // cámara un poco elevada
    P.y -= .37; float in_ = .2, cy = cos(in_), sy = sin(in_);
    P = vec3(P.x, P.y*cy - P.z*sy, P.y*sy + P.z*cy);
    float d = 3.4 - P.z, esc = min(uRes.y, uRes.x*1.45);
    vec2 px = P.xy/d*esc*1.6;
    gl_Position = vec4(px/uRes*2. + vec2(0.,.235), 0., 1.);

    // frentes de luz: uno dorado que sube, otro de colores que baja
    float h = tipo > 3.5 && tipo < 4.5 ? -.05 - length(p.xz)*.12 : p.y;
    float ruido = (az-.5)*.14;
    float fO = (uA-.07)/.45*1.35 - .25, fC = 1.15 - (uA-.60)/.26*1.5;
    float oro = smoothstep(-.02,.10, fO - h + ruido), chO = exp(-pow((fO-h)/.07,2.));
    float col = smoothstep(-.02,.10, h - fC + ruido), chC = exp(-pow((h-fC)/.07,2.))*step(.6,uA);
    float tit = .72 + .28*sin(uT*(2.+3.*az) + az*40.);
    vec3 ORO = vec3(1.,.60,.17), v = vec3(0.); float tam = 1.; vE = 0.;
    vec3 K = paleta(q.w);
    if (tipo < .5) {
      v = vec3(.085,.115,.10);                                  // silueta de noche
      v = mix(v, ORO*(.30+.55*az*az), oro);
      v = mix(v, vec3(.05,.52,.20)*(.55+.9*az) + ORO*.06, col);
      v += ORO*.7*chO + vec3(1.,.9,.75)*.3*chC; tam = 8.;
    } else if (tipo < 1.5) {
      v = vec3(.02); v = mix(v, ORO*1.15*tit, oro); v = mix(v, K*1.35*tit, col);
      v += vec3(1.,.8,.5)*(chO+chC)*.8; tam = 40.*(.35+.65*max(oro,col)); vE = 1.;
    } else if (tipo < 2.5) {
      v = vec3(.012); v = mix(v, ORO*.75*tit, oro); v = mix(v, mix(ORO,K,.75)*.85*tit, col);
      v += ORO*chO*.8; tam = 12.;
    } else if (tipo < 3.5) {
      float e = smoothstep(.50,.56,uA), fl = exp(-pow((uA-.58)/.045,2.));
      v = vec3(1.,.80,.40)*(e*(.95+.08*sin(uT*3.)) + fl*.9); tam = 190.*(.8+.6*fl); vE = 2.;
    } else if (tipo < 4.5) {
      v = vec3(.010); v = mix(v, ORO*.75*tit, oro); v = mix(v, mix(ORO,K,.6)*.8*tit, col);
      v += ORO*chO*.35; v *= smoothstep(1.7,.5,length(p.xz)); tam = 6.5;
    } else { v = mix(vec3(.16), vec3(.42,.34,.24), smoothstep(.1,.6,uA)); tam = 7.; }
    if (tipo < 2.5) v *= .5 + .5*smoothstep(-.7,.6,P.z);         // lo de atrás, más tenue
    vC = v;
    gl_PointSize = max(1.5, tam*q.y*esc/900.*3.4/d);
  }`
  const FS = `#version 300 es
  precision highp float; in vec3 vC; in float vE; out vec4 o;
  void main(){
    vec2 c = gl_PointCoord*2.-1.; float r = length(c); if (r > 1.) discard;
    float a = exp(-r*r*4.5)*(1.-r); vec3 v = vC*a;
    if (vE > 1.5) {                                              // estrella de cinco puntas con destellos
      const vec2 k1 = vec2(.809016994,-.587785252), k2 = vec2(-.809016994,-.587785252);
      vec2 p = vec2(abs(c.x),-c.y); p -= 2.*max(dot(k1,p),0.)*k1; p -= 2.*max(dot(k2,p),0.)*k2; p.x = abs(p.x); p.y -= .27;
      vec2 ba = .42*vec2(-k1.y,k1.x) - vec2(0.,1.); float h = clamp(dot(p,ba)/dot(ba,ba),0.,.27);
      float est = smoothstep(.015,-.015, length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y));
      float rayo = exp(-abs(c.x)*42.)*exp(-abs(c.y)*4.) + exp(-abs(c.y)*42.)*exp(-abs(c.x)*4.);
      v = vC*(est*1.3 + .55*exp(-r*5.) + .5*rayo)*(1.-r);
    } else if (vE > .5) v = vC*(.45*exp(-r*r*5.)*(1.-r) + 1.5*exp(-r*r*70.)) + dot(vC,vec3(.33))*vec3(.9)*exp(-r*r*160.);
    o = vec4(v, 0.);
  }`
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x }
  const pr = gl.createProgram()
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr)
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr))
  gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(D), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0)
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12)
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE)
  const [uA, uT, uRes] = ['uA', 'uT', 'uRes'].map((n) => gl.getUniformLocation(pr, n))
  return {
    luces: D.length / 7,
    dibujar(avance, seg) {
      const d = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d)
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h) }
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(uA, avance); gl.uniform1f(uT, seg); gl.uniform2f(uRes, w, h)
      gl.drawArrays(gl.POINTS, 0, D.length / 7)
    },
    soltar() { gl.getExtension('WEBGL_lose_context')?.loseContext() }
  }
}
