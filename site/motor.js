/* Motor del recorrido: dibuja las fotos en un canvas WebGL2 como si fueran espacios.
   - Canal R del mapa = profundidad: lo cercano se mueve más que lo lejano.
   - Canal G del mapa = portal: el hueco de la puerta o del arco, por donde se ve la escena siguiente.
   Cada capa: { i, c:[x,y] centro de cámara en uv, s: escala, f:[x,y] foco, t: avance, m:[x,y] mouse,
                hueco, blur, alpha, luz } */
window.Motor = function (canvas, escenas, alCargar) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: false })
  const movil = matchMedia('(max-width: 760px)').matches
  const S = escenas.map((e) => ({ ...e, listo: false }))
  const cargar = (src) => new Promise((ok, mal) => { const im = new Image(); im.onload = () => ok(im); im.onerror = mal; im.src = src })
  let W = 0, H = 0, calidad = 1 // calidad baja sola si el equipo no llega a dibujar fluido
  function medir() {
    const dpr = Math.min(devicePixelRatio || 1, movil ? 1.5 : 1.6)
    const w = Math.round(canvas.clientWidth * dpr * calidad), h = Math.round(canvas.clientHeight * dpr * calidad)
    if (w !== W || h !== H) { W = canvas.width = w; H = canvas.height = h; if (gl) gl.viewport(0, 0, w, h) }
  }

  /* ---- Respaldo sin WebGL2: mismo recorrido con canvas 2D y fundidos ---- */
  if (!gl) {
    const g = canvas.getContext('2d')
    S.forEach((s, i) => cargar(`img/${s.img}.webp`).then((im) => { s.im = im; s.listo = true; alCargar(i) }))
    return {
      plano: true, listo: (i) => S[i].listo, get calidad() { return calidad }, set calidad(v) { calidad = v },
      dibujar(capas) {
        medir(); g.clearRect(0, 0, W, H)
        for (const c of capas) {
          const im = S[c.i].im; if (!im) continue
          const k = Math.max(W / im.width, H / im.height) * c.s
          g.globalAlpha = c.alpha
          g.drawImage(im, W / 2 - c.c[0] * im.width * k, H / 2 - c.c[1] * im.height * k, im.width * k, im.height * k)
        }
        g.globalAlpha = 1
      }
    }
  }

  const N = 48, COL = 8, FIL = 6, FPS = 20 // atlas de llamas: lo arma assets-src/fuego.py
  const PASOS = movil ? 16 : 20
  const VS = `#version 300 es
  in vec2 p; out vec2 v; void main(){ v = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`
  const FS = `#version 300 es
  precision highp float;
  in vec2 v; out vec4 o;
  uniform sampler2D uImg, uMap;
  uniform vec2 uRes, uC, uF, uM;
  uniform float uS, uT, uHueco, uBlur, uAlpha, uLuz, uTime;
  uniform sampler2D uLlama, uOjo;
  uniform vec4 uFuego;   // base de las llamas y su tamaño (uv)
  uniform vec4 uCabeza, uOjos; uniform vec2 uMano; uniform float uBrasa, uParpado, uFigura;
  uniform vec3 uCalor;   // luz cálida que sale por la puerta: centro y fuerza
  uniform vec3 uPecho;   // centro y fuerza de la respiración
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float ruido(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
  float dist(vec2 u){ return 1./(.24+.76*texture(uMap,u).r); }  // 1 = cerca, ~4 = lejos
  void main(){
    float A = uRes.x/uRes.y, B = 16./9.;
    vec2 span = A > B ? vec2(1., B/A) : vec2(A/B, 1.);
    vec2 p = uC + (v-.5)*span/uS - uF;
    vec2 q = p, qf = p; float fig = 0.;
    if (uT > .001 || dot(uM,uM) > 1e-9) {
      float Dn = max(1., uT+.12), Df = 4.2, a = Dn, b = Dn; bool toca = false;
      // figura rígida: se comprueba en su plano exacto; los pasos del recorrido podrían saltarse su borde
      if (uFigura > 0.) { vec2 r = (p*(uFigura-uT)+uM)/uFigura; fig = texture(uMap, uF+r).b; qf = r; }
      if (fig < .99) for (int i=0;i<=${PASOS};i++){
        b = mix(Dn, Df, float(i)/float(${PASOS}));
        q = (p*(b-uT)+uM)/b;
        if (dist(uF+q) <= b){ toca = true; break; }
        a = b;
      }
      if (toca) for (int k=0;k<4;k++){
        float m = .5*(a+b); vec2 r = (p*(m-uT)+uM)/m;
        if (dist(uF+r) <= m){ b = m; q = r; } else a = m;
      }
    }
    vec2 uv = uF+(fig > .5 ? qf : q), borde = uF+(fig > .5 ? q : qf); // el contorno se mezcla para que no quede dentado
    float hueco = texture(uMap, uv).g * uHueco;

    // Papá Noel vivo: el pecho sube y baja, la cabeza se ladea y asiente, la mano acerca la galleta
    if (uPecho.z > 0.) {
      vec2 d = (uv-uPecho.xy)*vec2(B,1.); uv -= (uv-uPecho.xy)*exp(-dot(d,d)/.03)*uPecho.z*(.5+.5*sin(uTime*1.35));
    }
    if (uCabeza.w > 0.) {
      vec2 d = (uv-uCabeza.xy)*vec2(B,1.); float g = smoothstep(uCabeza.z, uCabeza.z*.45, length(d));
      vec2 r = (uv-uCabeza.xy-vec2(0.,uCabeza.z*.8))*vec2(B,1.);
      float a = uCabeza.w*(sin(uTime*.62)*.7+sin(uTime*1.07+1.)*.3);
      uv -= g*(vec2(-r.y,r.x)*a + vec2(0.,.0032*sin(uTime*.9+.6)))/vec2(B,1.);
      vec2 h = (uv-uMano)*vec2(B,1.); uv -= vec2(.0012,-.0042)*exp(-dot(h,h)/.005)*(.5+.5*sin(uTime*.75));
    }
    vec3 col = mix(texture(uImg, uv, uBlur).rgb, textureLod(uImg, borde, 0.).rgb, fig > .01 && fig < .99 ? min(fig, 1.-fig) : 0.);
    if (uParpado > 0.) {
      vec2 e = (uv-uOjos.xy)/(uOjos.zw-uOjos.xy);
      if (e.x > 0. && e.x < 1. && e.y > 0. && e.y < 1.) {
        vec2 a = (e-vec2(.31,.62))/vec2(.21,.2), b = (e-vec2(.635,.59))/vec2(.23,.2);
        col = mix(col, texture(uOjo, e).rgb, uParpado*smoothstep(1.,.55,min(dot(a,a),dot(b,b))));
      }
    }
    // luz del fuego sobre la habitación
    float fg = 0.;
    if (uFuego.z > 0.) {
      vec2 rd = (uv-uFuego.xy+vec2(0.,uFuego.w*.4))*vec2(B,1.); float r2 = dot(rd,rd);
      float flick = ruido(vec2(uTime*3.1, 2.))*.6 + ruido(vec2(uTime*8.3, 9.))*.4 - .5;
      col *= 1. + flick*(.34*exp(-r2/.05) + .13*exp(-r2/.3));
      fg = exp(-r2/(uFuego.w*uFuego.w));
      // ladrillos encendidos por las llamas
      vec2 bd = (uv-uFuego.xy+vec2(0.,uFuego.w*.35))/uFuego.zw;
      col += uBrasa*(.75+flick*.7)*exp(-dot(bd,bd)*4.5)*vec3(1.,.42,.1)*(.10+2.6*col);
      // llamas simuladas en 3D, por cuadros
      vec2 l = (uv-uFuego.xy)/uFuego.zw + vec2(.5,1.);
      if (l.x > .003 && l.x < .997 && l.y > .003 && l.y < .997) {
        float n = float(${N}), k = mod(uTime*${FPS}., n), k0 = floor(k);
        vec2 g = vec2(${COL}.,${FIL}.), c0 = vec2(mod(k0,g.x), floor(k0/g.x)), k1v = vec2(mod(k0+1.,n), 0.);
        vec2 c1 = vec2(mod(k1v.x,g.x), floor(k1v.x/g.x));
        vec3 f = mix(texture(uLlama,(c0+l)/g).rgb, texture(uLlama,(c1+l)/g).rgb, k-k0);
        f *= f*.35+.75; col = col*(1.-.55*max(f.r,f.g)) + f*1.12;
      }
    }
    // focos que titilan
    // solo picos de luz pequeños (bombillas), no superficies iluminadas
    vec3 alrededor = textureLod(uImg, uv, 4.5).rgb;
    float foco = smoothstep(.16,.4,dot(col-alrededor,vec3(.5,.4,.1)))*smoothstep(.75,.95,col.r)*(1.-fg);
    col *= 1. + foco*.42*sin(uTime*1.9 + 14.*ruido(uv*vec2(46.,26.)));
    if (uCalor.z > 0.) { vec2 k = (uv-uCalor.xy)*vec2(B*2.6,2.3); col *= 1. + uCalor.z*vec3(1.15,.66,.24)*exp(-dot(k,k)*2.2); }
    o = vec4(col*uLuz, uAlpha*(1.-hueco));
  }`
  const sh = (tipo, src) => {
    const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
    return s
  }
  const pr = gl.createProgram()
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr)
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr))
  gl.useProgram(pr)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const lp = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(lp); gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0)
  const U = {}
  for (const n of ['uImg', 'uMap', 'uRes', 'uC', 'uF', 'uM', 'uS', 'uT', 'uHueco', 'uBlur', 'uAlpha', 'uLuz', 'uTime', 'uFuego', 'uPecho', 'uCalor', 'uLlama', 'uOjo', 'uCabeza', 'uOjos', 'uMano', 'uBrasa', 'uParpado', 'uFigura']) U[n] = gl.getUniformLocation(pr, n)
  /* ---- Hoja de la puerta: un plano que gira sobre sus bisagras, con perspectiva real ---- */
  const VH = `#version 300 es
  uniform vec4 uR, uT4; uniform vec2 uO, uVW; uniform float uK, uD, uAng; out vec2 h; out float w;
  void main(){
    vec2 e = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
    float a = e.x*(uR.z-uR.x), per = (uD + a*sin(uAng))/uD;
    vec2 s = uO + vec2(uR.x + a*cos(uAng), mix(uR.y, uR.w, e.y))*uK/per;
    gl_Position = vec4((s.x/uVW.x*2.-1.)*per, (1.-s.y/uVW.y*2.)*per, 0., per);
    h = mix(uT4.xy, uT4.zw, e); w = e.x;
  }`
  const FH = `#version 300 es
  precision highp float; in vec2 h; in float w; out vec4 o; uniform sampler2D uImg; uniform float uAng, uBlur, uLuz;
  void main(){
    float g = sin(uAng); vec3 c = texture(uImg, h, uBlur-.4*g).rgb;
    c *= mix(1., .62, g); c += c*vec3(1.,.55,.2)*g*w*.9;   // se oscurece al girar y recibe la luz de la sala
    o = vec4(c*uLuz, 1.);
  }`
  const ph = gl.createProgram()
  gl.attachShader(ph, sh(gl.VERTEX_SHADER, VH)); gl.attachShader(ph, sh(gl.FRAGMENT_SHADER, FH)); gl.linkProgram(ph)
  if (!gl.getProgramParameter(ph, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(ph))
  const P = {}
  for (const n of ['uR', 'uT4', 'uO', 'uVW', 'uK', 'uD', 'uAng', 'uBlur', 'uLuz', 'uImg']) P[n] = gl.getUniformLocation(ph, n)
  function hoja(c, s) {
    gl.useProgram(ph); gl.disable(gl.SCISSOR_TEST)
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s.tx); gl.uniform1i(P.uImg, 0)
    gl.uniform4f(P.uR, ...c.rect); gl.uniform4f(P.uT4, ...c.uv); gl.uniform2f(P.uO, ...c.o); gl.uniform2f(P.uVW, canvas.clientWidth, canvas.clientHeight)
    gl.uniform1f(P.uK, c.k); gl.uniform1f(P.uD, c.d); gl.uniform1f(P.uAng, c.ang); gl.uniform1f(P.uBlur, c.blur); gl.uniform1f(P.uLuz, c.luz)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.useProgram(pr)
  }
  gl.uniform1i(U.uImg, 0); gl.uniform1i(U.uMap, 1); gl.uniform1i(U.uLlama, 2); gl.uniform1i(U.uOjo, 3)
  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  function textura(im, mip) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im)
    // espejo en los bordes: si la cámara asoma fuera de la foto no aparece un corte
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    if (mip) gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
    return t
  }
  // llamas y párpados: hasta que cargan, la foto se ve con sus brasas
  const extra = [null, null], negro = document.createElement('canvas'); negro.width = negro.height = 1
  const nada = textura(negro, false)
  ;['fuego', 'ojos'].forEach((n, k) => cargar(`img/${n}.webp`).then((im) => { extra[k] = textura(im, false) }).catch((e) => console.error('No cargó', n, e)))
  S.forEach((s, i) => Promise.all([cargar(`img/${s.img}.webp`), cargar(`img/${s.img}-map.png`)]).then(([a, b]) => {
    s.tx = textura(a, true); s.mp = textura(b, false); s.listo = true; alCargar(i)
  }).catch((e) => console.error('No cargó la escena', s.img, e)))

  return {
    plano: false, listo: (i) => S[i].listo, get calidad() { return calidad }, set calidad(v) { calidad = v },
    dibujar(capas, tiempo, parpado = 0) {
      medir(); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uTime, tiempo)
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, extra[0] || nada)
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, extra[1] || nada)
      for (const c of capas) {
        const s = S[c.i]; if (!s.listo || c.alpha <= 0) continue
        if (c.hoja) { hoja(c, s); continue }
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s.tx)
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, s.mp)
        gl.uniform2f(U.uC, ...c.c); gl.uniform2f(U.uF, ...c.f); gl.uniform2f(U.uM, ...c.m)
        gl.uniform1f(U.uS, c.s); gl.uniform1f(U.uT, c.t); gl.uniform1f(U.uHueco, c.hueco)
        gl.uniform1f(U.uBlur, c.blur); gl.uniform1f(U.uAlpha, c.alpha); gl.uniform1f(U.uLuz, c.luz)
        gl.uniform3f(U.uCalor, ...(c.calor || [0, 0, 0])); gl.uniform4f(U.uFuego, ...(s.fuego && extra[0] ? s.fuego : [0, 0, 0, 0])); gl.uniform1f(U.uBrasa, s.brasa || 0); gl.uniform1f(U.uFigura, s.figura || 0)
        gl.uniform3f(U.uPecho, ...(s.pecho || [0, 0, 0])); gl.uniform4f(U.uCabeza, ...(s.cabeza || [0, 0, 0, 0])); gl.uniform2f(U.uMano, ...(s.mano || [0, 0]))
        gl.uniform4f(U.uOjos, ...(s.ojos || [0, 0, 1, 1])); gl.uniform1f(U.uParpado, s.ojos && extra[1] ? parpado : 0)
        // recorte: de la escena de atrás solo se dibuja lo que se ve por el hueco
        if (c.corte) {
          const e = W / canvas.clientWidth, [x0, y0, x1, y1] = c.corte
          gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(x0 * e), Math.floor(H - y1 * e), Math.ceil((x1 - x0) * e) + 1, Math.ceil((y1 - y0) * e) + 1)
        } else gl.disable(gl.SCISSOR_TEST)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
    }
  }
}
