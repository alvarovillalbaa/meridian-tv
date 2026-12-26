import land from './land.json'
import { radians, radius, sunlight, worldWidth, type Scene, type Vector } from './geography'

/**
 * Natural Earth 1:110m land, public domain, rounded to hundredths of a degree.
 * https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson
 * Upstream Git blob 04811d72fff2701ec67587e30ad8942675b511e3.
 * Each polygon contains flattened [longitude, latitude, …] rings (outer first).
 */
export function surface(size: number, contrast: boolean): HTMLCanvasElement {
  const tile = document.createElement('canvas')
  tile.width = size
  tile.height = size / 2
  const ctx = tile.getContext('2d')
  if (!ctx) throw Error('Cartografía no disponible')
  ctx.scale(size / 2048, size / 2048)
  const ocean = ctx.createLinearGradient(0, 0, 0, 1024)
  ocean.addColorStop(0, '#17577a')
  ocean.addColorStop(0.6, '#103a5b')
  ocean.addColorStop(1, '#0b2643')
  ctx.fillStyle = contrast ? '#000e22' : ocean
  ctx.fillRect(0, 0, 2048, 1024)
  const ground = ctx.createLinearGradient(0, 0, 0, 1024)
  ground.addColorStop(0, '#78c6bf')
  ground.addColorStop(0.5, '#397e92')
  ground.addColorStop(1, '#255675')
  ctx.fillStyle = contrast ? '#78bdb4' : ground
  ctx.strokeStyle = contrast ? '#ffffff' : '#93dcd7'
  ctx.lineWidth = contrast ? 2 : 1.1
  ctx.lineJoin = 'round'
  for (const polygon of land) {
    ctx.beginPath()
    for (const ring of polygon) {
      for (let i = 0; i < ring.length; i += 2) {
        const x = (18000 + ring[i]!) * 2048 / 36000
        const y = (9000 - ring[i + 1]!) * 2048 / 36000
        if (!i) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
    }
    ctx.fill('evenodd')
    ctx.stroke()
  }
  ctx.beginPath()
  for (let i = 1; i < 24; i++) {
    const d = 2048 * i / 24
    ctx.moveTo(d, 0)
    ctx.lineTo(d, 1024)
    if (i < 12) { ctx.moveTo(0, d); ctx.lineTo(2048, d) }
  }
  ctx.strokeStyle = contrast ? 'rgba(255,255,255,.32)' : 'rgba(198,239,255,.17)'
  ctx.lineWidth = 1
  ctx.stroke()
  return tile
}

export function paintFlat(
  ctx: CanvasRenderingContext2D, tile: HTMLCanvasElement, scene: Scene, w: number, h: number,
) {
  const {camera, solarTime} = scene
  const span = worldWidth(w, h, camera.zoom)
  const y = h / 2 + span * (camera.lat - 90) / 360
  const center = w / 2
  const x = center - span * (180 + camera.lon) / 360
  ctx.save()
  ctx.beginPath()
  ctx.rect(center - span / 2, y, span, span / 2)
  ctx.clip()
  for (const dx of [-span, 0, span]) {
    ctx.drawImage(tile, x + dx, y, span, span / 2)
  }
  if (solarTime !== undefined) {
    const [sx, sy, sz] = sunlight(solarTime)
    const noon = Math.atan2(sx, sz)
    const horizontal = Math.hypot(sx, sz)
    ctx.fillStyle = 'rgba(1,6,26,.58)'
    // At each screen row, solve n·sun < 0 for the two night boundaries.
    for (let row = Math.max(0, Math.floor(y)); row < Math.min(h, y + span / 2); row++) {
      const lat = (0.25 - (row + 0.5 - y) / span) * Math.PI * 2
      const cosH = -Math.tan(lat) * sy / horizontal
      const halfDay = Math.acos(Math.max(-1, Math.min(1, cosH))) / (Math.PI * 2)
      const left = x + span * (0.5 + noon / (2 * Math.PI) + halfDay)
      for (let i = -2; i <= 1; i++) ctx.fillRect(left + span * i, row, span * (1 - 2 * halfDay), 1)
    }
  }
  ctx.restore()
}

const vertex = `
attribute vec2 point;
varying vec2 view;
uniform vec2 scale;
void main(){
  view=point*scale;
  gl_Position=vec4(point,0.,1.);
}`

// Inverse orthographic projection. No mesh, depth buffer, or extra WebGL context.
const fragment = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 view;
uniform mat3 basis;
uniform sampler2D map;
uniform vec3 sun;
uniform float daylight;
uniform float effects;
void main(){
  float d=dot(view,view);
  if(d>1.) discard;
  vec3 n=vec3(view,sqrt(max(0.,1.-d)));
  vec3 local=basis*n;
  vec2 uv=vec2(0.5+atan(local.x,local.z)*0.15915494,0.5-asin(clamp(local.y,-1.,1.))*0.31830989);
  vec3 c=texture2D(map,uv).rgb;
  float night=1.-smoothstep(-.14,.14,dot(local,sun));
  c*=mix(1.,.34,daylight*night);
  if(effects>.5) {
    c*=.77+.34*max(0.,dot(n,vec3(.44,.55,.72)));
    c+=vec3(.07,.22,.28)*pow(1.-n.z,2.4);
  }
  c=mix(c,vec3(.58,.88,.97),smoothstep(.989,1.,d)*.8);
  gl_FragColor=vec4(c,1.);
}`

export class Globe {
  readonly maxTextureSize: number
  private program: WebGLProgram
  private texture: WebGLTexture
  private buffer: WebGLBuffer
  private readonly gl: WebGLRenderingContext
  private tile?: HTMLCanvasElement
  private readonly uniforms: Record<string, WebGLUniformLocation | null> = {}

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', {depth: false, stencil: false, antialias: false})
    if (!gl) throw Error('WebGL no disponible')
    this.gl = gl
    this.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE)
    const program = gl.createProgram()
    const texture = gl.createTexture()
    const buffer = gl.createBuffer()
    if (!program || !texture || !buffer) throw Error('Recursos gráficos no disponibles')
    this.program = program
    this.texture = texture
    this.buffer = buffer
    try {
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
        const shader = gl.createShader(type)
        if (!shader) throw Error('Shader no disponible')
        gl.shaderSource(shader, source)
        gl.compileShader(shader)
        gl.attachShader(program, shader)
        gl.deleteShader(shader)
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error('Shader incompatible')
      }
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('Programa WebGL incompatible')
      gl.useProgram(program)
      for (const key of ['scale', 'basis', 'sun', 'daylight', 'effects']) {
        this.uniforms[key] = gl.getUniformLocation(program, key)
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
      const point = gl.getAttribLocation(program, 'point')
      gl.enableVertexAttribArray(point)
      gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    } catch (error) {
      this.destroy()
      throw error
    }
  }

  draw(tile: HTMLCanvasElement, scene: Scene, w: number, h: number, effects: boolean) {
    const {camera, solarTime} = scene
    const {gl, uniforms: u} = this
    const check = this.tile !== tile
    if (check) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tile)
      this.tile = tile
    }
    const a = camera.lon * radians, b = camera.lat * radians
    const sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b)
    const sun: Vector = solarTime === undefined ? [0, 0, 1] : sunlight(solarTime)
    const r = radius(w, h, camera.zoom)
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.uniform2f(u.scale!, w / (2 * r), h / (2 * r))
    gl.uniformMatrix3fv(u.basis!, false, [ca, 0, -sa, -sa * sb, cb, -ca * sb, sa * cb, sb, ca * cb])
    gl.uniform3fv(u.sun!, sun)
    gl.uniform1f(u.daylight!, solarTime === undefined ? 0 : 1)
    gl.uniform1f(u.effects!, effects ? 1 : 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    if (check && gl.getError() !== gl.NO_ERROR) throw Error('Error de textura o dibujo WebGL')
  }

  destroy() {
    this.gl.deleteBuffer(this.buffer)
    this.gl.deleteTexture(this.texture)
    this.gl.deleteProgram(this.program)
    this.tile = undefined
  }
}
