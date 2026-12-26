import { FrameBudget, groupMarkers, radius, type Group, type Profile, type Scene } from './geography'
import { Globe, paintFlat, surface } from './surface'

export * from './geography'
export * from './catalog'

/** Screen-space hit testing uses the same visible groups as the renderer. */
export function nearest(groups: Group[], x: number, y: number, threshold = 26): Group | undefined {
  let selected: Group | undefined
  let distance = threshold ** 2
  for (const g of groups) {
    const d = (g.x - x) ** 2 + (g.y - y) ** 2
    if (d < distance) { selected = g; distance = d }
  }
  return selected
}

const colors = {place: '#89f5d7', event: '#ffca79', market: '#e1c4ff'}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.stroke()
}

function drawPins(
  ctx: CanvasRenderingContext2D, groups: Group[], scene: Scene, w: number, h: number,
) {
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = 'bold 22px Arial, sans-serif'
  for (let i = groups.length - 1; i >= 0; i--) {
    const {x, y, ids, kind} = groups[i]
    const selected = ids[0] === scene.selectedId
    const count = ids.length
    const size = count > 1 ? (count >= 100 ? 24 : 18) : selected ? 9 : 6
    const tint = scene.highContrast ? '#fff' : colors[kind]
    if (selected) {
      ctx.strokeStyle = '#89f5d7'
      ctx.lineWidth = 2
      ring(ctx, x, y, size + 8)
      ctx.fillStyle = 'rgba(24,92,100,.55)'
      ctx.fill()
    }
    ctx.strokeStyle = '#06212f'
    ctx.lineWidth = 4
    ring(ctx, x, y, size)
    ctx.fillStyle = tint
    ctx.fill()
    if (count > 1) {
      ctx.fillStyle = '#06212f'
      ctx.fillText(String(count), x, y + 1)
    }
  }
  if (scene.exploring) {
    ctx.translate(w / 2, h / 2)
    for (const width of [6, 3]) {
      ctx.strokeStyle = width === 6 ? '#081422' : '#f7ffff'
      ctx.lineWidth = width
      ctx.beginPath()
      for (let i = 0; i < 4; i++) {
        ctx.arc(0, 0, 28, -0.5, 0.5)
        ctx.moveTo(29, 0)
        ctx.lineTo(39, 0)
        ctx.rotate(Math.PI / 2)
        ctx.moveTo(28 * Math.cos(-0.5), 28 * Math.sin(-0.5))
      }
      ctx.stroke()
    }
  }
  ctx.restore()
}

function fit(canvas: HTMLCanvasElement, w: number, h: number) {
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
}

/**
 * Owns one WebGL surface and a transparent 2D layer for pins or a flat map.
 * The application owns the camera, selected identifiers, focus and catalog.
 * Calling draw is sufficient. There is no independent animation loop.
 */
export class Atlas {
  private host: HTMLElement
  private layer = document.createElement('canvas')
  private sphere = document.createElement('canvas')
  private caption = document.createElement('span')
  private ctx: CanvasRenderingContext2D | null
  private globe?: Globe
  private scene?: Scene
  private tile?: HTMLCanvasElement
  private contrast = false
  private budget = new FrameBudget()
  private requested: Profile = '3d'
  private current: Profile = 'list'
  private result: Group[] = []
  private restoreAttempted = false
  private failedGL = false
  private maxTextureSize = 0
  private originalPosition: string

  constructor(host: HTMLElement) {
    this.host = host
    this.originalPosition = host.style.position
    if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
    for (const c of [this.sphere, this.layer]) {
      c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'
      c.setAttribute('aria-hidden', 'true')
      host.appendChild(c)
    }
    this.caption.style.cssText = 'position:absolute;pointer-events:none;white-space:nowrap;max-width:92%;overflow:hidden;text-overflow:ellipsis;transform:translateX(-50%);font:600 26px/1.3 Arial,sans-serif;color:#f4ffff;background:#081827ed;padding:6px 16px;border:1px solid #89f5d7;border-radius:8px'
    this.caption.hidden = true
    host.appendChild(this.caption)
    this.ctx = this.layer.getContext('2d')
    this.sphere.addEventListener('webglcontextlost', this.lost)
    this.sphere.addEventListener('webglcontextrestored', this.restored)
    document.addEventListener('visibilitychange', this.pause)
  }

  private pause = () => this.budget.pause()

  private lost = (event: Event) => {
    event.preventDefault()
    this.failedGL = true
    this.globe = undefined
    this.pause()
    if (this.scene) this.draw(this.scene)
  }

  private restored = () => {
    if (this.restoreAttempted) return
    this.restoreAttempted = true
    this.failedGL = false
    this.tile = undefined
    if (this.scene) this.draw(this.scene)
  }

  get profile(): Profile { return this.current }
  get groups(): Group[] { return this.result }
  get diagnostics() {
    const {p95, frames, level} = this.budget
    return {profile: this.profile, p95, frames, level, maxTextureSize: this.maxTextureSize}
  }

  setProfile(profile: Profile) {
    if (this.requested === profile) return
    this.requested = profile
    this.pause()
    if (this.scene) this.draw(this.scene)
  }

  pick(x = this.host.clientWidth / 2, y = this.host.clientHeight / 2) {
    return nearest(this.groups, x, y)
  }

  private texture(size: number, contrast = false) {
    if (this.tile?.width !== size || this.contrast !== contrast) {
      this.tile = surface(size, contrast)
      this.contrast = contrast
    }
    return this.tile
  }

  private render(scene: Scene, ctx: CanvasRenderingContext2D, w: number, h: number): Profile {
    const level = this.budget.level
    let size = level >= 2 ? 1024 : 2048
    if (this.requested === '3d' && !this.failedGL && level < 3) {
      try {
        this.globe ??= new Globe(this.sphere)
        this.maxTextureSize = this.globe.maxTextureSize
        size = Math.min(size, this.maxTextureSize)
        if (size < 256) throw Error('Textura no compatible')
        const scale = level >= 2 ? 2 / 3 : 1
        fit(this.sphere, Math.round(w * scale), Math.round(h * scale))
        this.globe.draw(this.texture(size, scene.highContrast), scene, w, h, !level && !scene.highContrast)
        if (!scene.camera.zoom && !level) {
          ctx.setLineDash([2, 8])
          ctx.strokeStyle = 'rgba(142,226,255,.44)'
          ctx.lineWidth = 2
          ring(ctx, w / 2, h / 2, radius(w, h, 0) + 15)
          ctx.setLineDash([])
        }
        return '3d'
      } catch {
        this.failedGL = true
        this.globe?.destroy()
        this.globe = undefined
      }
    }
    try {
      paintFlat(ctx, this.texture(1024, scene.highContrast), scene, w, h)
      return '2d'
    } catch {
      return 'list'
    }
  }

  draw(scene: Scene) {
    this.scene = scene
    const {clientWidth: w, clientHeight: h} = this.host
    const ctx = this.ctx
    this.current = 'list'
    this.caption.hidden = true
    this.result = []
    if (ctx && w && h && this.requested !== 'list') {
      fit(this.layer, w, h)
      ctx.clearRect(0, 0, w, h)
      this.current = this.render(scene, ctx, w, h)
      if (this.current !== 'list') {
        this.result = groupMarkers(scene, this.profile, w, h)
        drawPins(ctx, this.result, scene, w, h)
        const target = scene.exploring ? this.pick() : this.result.find(g => g.ids[0] === scene.selectedId)
        if (target && (!scene.moving || scene.exploring)) {
          this.caption.hidden = false
          this.caption.textContent = target.label + (target.ids.length > 1 ? ' · +' + (target.ids.length - 1) : '')
          this.caption.style.left = Math.max(w * 0.28, Math.min(target.x, w * 0.72)) + 'px'
          this.caption.style.top = (target.y + 105 < h ? target.y + 46 : target.y - 94) + 'px'
        }
        this.budget.record(performance.now(), !!scene.moving && this.current === '3d')
      }
    }
    this.sphere.style.display = this.profile === '3d' ? 'block' : 'none'
    this.layer.style.display = this.profile === 'list' ? 'none' : 'block'
    this.host.dataset.profile = this.profile
    return this.groups
  }

  destroy() {
    this.sphere.removeEventListener('webglcontextlost', this.lost)
    this.sphere.removeEventListener('webglcontextrestored', this.restored)
    document.removeEventListener('visibilitychange', this.pause)
    this.globe?.destroy()
    this.globe = undefined
    this.ctx = null
    this.tile = undefined
    this.scene = undefined
    this.result = []
    this.layer.remove()
    this.sphere.remove()
    this.caption.remove()
    this.host.style.position = this.originalPosition
    delete this.host.dataset.profile
  }
}
