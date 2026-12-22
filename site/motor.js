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

  const PASOS = movil ? 16 : 20
  const VS = `#version 300 es
  in vec2 p; out vec2 v; void main(){ v = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`
  const FS = `#version 300 es
  precision highp float;
  in vec2 v; out vec4 o;
  uniform sampler2D uImg, uMap;
  uniform vec2 uRes, uC, uF, uM;
  uniform float uS, uT, uHueco, uBlur, uAlpha, uLuz, uTime;
  uniform vec4 uFuego;   // centro y radio (uv)
  uniform vec3 uPecho;   // centro y fuerza de la respiración
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float ruido(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
  float dist(vec2 u){ return 1./(.24+.76*texture(uMap,u).r); }  // 1 = cerca, ~4 = lejos
  void main(){
    float A = uRes.x/uRes.y, B = 16./9.;
    vec2 span = A > B ? vec2(1., B/A) : vec2(A/B, 1.);
    vec2 p = uC + (v-.5)*span/uS - uF;
    vec2 q = p;
    if (uT > .001 || dot(uM,uM) > 1e-9) {
      float Dn = max(1., uT+.18), Df = 4.2, a = Dn, b = Dn; bool toca = false;
      for (int i=0;i<=${PASOS};i++){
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
    vec2 uv = uF+q;
    float hueco = texture(uMap, uv).g * uHueco;

    // respiración: el pecho sube y baja apenas
    if (uPecho.z > 0.) {
      vec2 d = (uv-uPecho.xy)*vec2(B,1.); float g = exp(-dot(d,d)/.03);
      uv -= (uv-uPecho.xy)*g*uPecho.z*(.5+.5*sin(uTime*1.35));
    }
    // llamas: el fuego ondula hacia arriba
    vec2 fd = (uv-uFuego.xy)/uFuego.zw;
    float fg = exp(-dot(fd,fd)*1.6);
    vec2 nq = vec2(uv.x*70., uv.y*46.+uTime*3.2);
    uv += fg*uFuego.zw*vec2(.34*(ruido(nq)-.5), .42*(ruido(nq+31.)-.5));

    vec3 col = texture(uImg, uv, uBlur).rgb;
    // luz del fuego sobre la habitación
    vec2 rd = (uv-uFuego.xy)*vec2(B,1.);
    float flick = ruido(vec2(uTime*3.1, 2.))*.6 + ruido(vec2(uTime*8.3, 9.))*.4 - .5;
    col *= 1. + flick*(.30*exp(-dot(rd,rd)/.05) + .10*exp(-dot(rd,rd)/.3));
    // focos que titilan
    // solo picos de luz pequeños (bombillas), no superficies iluminadas
    vec3 alrededor = textureLod(uImg, uv, 4.5).rgb;
    float foco = smoothstep(.16,.4,dot(col-alrededor,vec3(.5,.4,.1)))*smoothstep(.75,.95,col.r)*(1.-fg);
    col *= 1. + foco*.42*sin(uTime*1.9 + 14.*ruido(uv*vec2(46.,26.)));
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
  for (const n of ['uImg', 'uMap', 'uRes', 'uC', 'uF', 'uM', 'uS', 'uT', 'uHueco', 'uBlur', 'uAlpha', 'uLuz', 'uTime', 'uFuego', 'uPecho']) U[n] = gl.getUniformLocation(pr, n)
  gl.uniform1i(U.uImg, 0); gl.uniform1i(U.uMap, 1)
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
  S.forEach((s, i) => Promise.all([cargar(`img/${s.img}.webp`), cargar(`img/${s.img}-map.png`)]).then(([a, b]) => {
    s.tx = textura(a, true); s.mp = textura(b, false); s.listo = true; alCargar(i)
  }).catch((e) => console.error('No cargó la escena', s.img, e)))

  return {
    plano: false, listo: (i) => S[i].listo, get calidad() { return calidad }, set calidad(v) { calidad = v },
    dibujar(capas, tiempo) {
      medir(); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uTime, tiempo)
      for (const c of capas) {
        const s = S[c.i]; if (!s.listo || c.alpha <= 0) continue
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s.tx)
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, s.mp)
        gl.uniform2f(U.uC, ...c.c); gl.uniform2f(U.uF, ...c.f); gl.uniform2f(U.uM, ...c.m)
        gl.uniform1f(U.uS, c.s); gl.uniform1f(U.uT, c.t); gl.uniform1f(U.uHueco, c.hueco)
        gl.uniform1f(U.uBlur, c.blur); gl.uniform1f(U.uAlpha, c.alpha); gl.uniform1f(U.uLuz, c.luz)
        gl.uniform4f(U.uFuego, ...s.fuego); gl.uniform3f(U.uPecho, ...(s.pecho || [0, 0, 0]))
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
