export interface Camera {lon: number; lat: number; zoom: 0 | 1 | 2}
export interface Marker {
  id: string
  lon: number
  lat: number
  kind: 'place' | 'event' | 'market'
  label: string
}
export type Profile = '3d' | '2d' | 'list'
export interface Scene {
  camera: Camera
  markers: Marker[]
  selectedId?: string
  solarTime?: number
  highContrast?: boolean
  moving?: boolean
  exploring?: boolean
}
export interface Group {
  ids: string[]
  x: number
  y: number
  label: string
  kind: Marker['kind']
}

export const radians = Math.PI / 180
export const wrap = (lon: number) => ((lon + 180) % 360 + 360) % 360 - 180
export const clampLatitude = (lat: number) => Math.min(89.99, Math.max(-89.99, lat))
export const radius = (w: number, h: number, zoom: Camera['zoom']) =>
  Math.min(w, h) * [0.453, 0.77, 1.48][zoom]!
export const worldWidth = (w: number, h: number, zoom: Camera['zoom']) =>
  Math.min(w * 0.96, h * 1.86) * [1, 2, 4][zoom]!
export type Vector = [number, number, number]

/** Direction of the sun in the same Earth-fixed frame as the fragment shader.
 * Low-precision solar coordinates, sufficient for an illustrative day/night layer. */
export function sunlight(utcMs: number): Vector {
  const days = utcMs / 86400000 - 10957.5 // days since J2000 noon UTC
  const anomaly = (357.529 + 0.98560028 * days) * radians
  const lambda = (280.459 + 0.98564736 * days + 1.915 * Math.sin(anomaly)
    + 0.02 * Math.sin(2 * anomaly)) * radians
  const epsilon = (23.439 - 0.00000036 * days) * radians
  const ra = Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda))
  const dec = Math.asin(Math.sin(epsilon) * Math.sin(lambda))
  const lon = ra - (280.46061837 + 360.98564736629 * days) * radians
  return [Math.sin(lon) * Math.cos(dec), Math.sin(dec), Math.cos(lon) * Math.cos(dec)]
}

export function project(m: Marker, camera: Camera, profile: Profile, w: number, h: number) {
  if (!Number.isFinite(m.lon) || !Number.isFinite(m.lat) || Math.abs(m.lat) > 90) return
  const delta = wrap(m.lon - camera.lon)
  let x = w / 2, y = h / 2
  if (profile === '3d') {
    const lon = delta * radians, lat = m.lat * radians, phi = camera.lat * radians
    const cosLat = Math.cos(lat), sinLat = Math.sin(lat)
    const z = cosLat * Math.cos(lon)
    if (z * Math.cos(phi) + sinLat * Math.sin(phi) < 0) return
    const r = radius(w, h, camera.zoom)
    x += r * cosLat * Math.sin(lon)
    y -= r * (sinLat * Math.cos(phi) - z * Math.sin(phi))
  } else if (profile === '2d') {
    const scale = worldWidth(w, h, camera.zoom) / 360
    x += delta * scale
    y -= (m.lat - camera.lat) * scale
  } else return
  if (x >= 0 && x <= w && y >= 0 && y <= h) return {x, y}
}

export function groupMarkers(scene: Scene, profile: Profile, w: number, h: number): Group[] {
  const groups: Group[] = []
  const first = scene.markers.find(m => m.id === scene.selectedId)
  const markers = first ? [first, ...scene.markers.filter(m => m !== first)] : scene.markers
  for (const m of markers) {
    const p = project(m, scene.camera, profile, w, h)
    if (!p) continue
    const group = !scene.moving && groups.find(g => (g.x - p.x) ** 2 + (g.y - p.y) ** 2 < 38 ** 2)
    if (group) group.ids.push(m.id)
    else groups.push({...p, ids: [m.id], label: m.label, kind: m.kind})
  }
  return groups
}

export function stressMarkers(): Marker[] {
  // Golden-angle spacing, with 20 coincident points on the Japan scenario.
  return Array.from({length: 200}, (_, i) => ({
    id: 'stress:' + i, label: 'Prueba ' + (i + 1), kind: 'event',
    lon: i < 20 ? 140 : wrap(137.507764 * i),
    lat: i < 20 ? 35 : Math.asin(2 * (i - 19.5) / 180 - 1) / radians,
  }))
}

export class FrameBudget {
  p95 = 0
  frames = 0
  level = 0
  private start?: number
  private prev = 0
  private samples: number[] = []
  private consecutive = 0

  pause() {
    this.start = undefined
    this.samples.length = 0
    this.consecutive = 0
  }

  /** Only record completed frames during continuous motion. */
  record(now: number, moving: boolean) {
    this.frames++
    if (!moving) { this.pause(); return }
    if (this.start === undefined) { this.start = this.prev = now; return }
    this.samples.push(now - this.prev)
    this.prev = now
    if (now - this.start < 5000) return
    this.p95 = this.samples.sort((a, b) => a - b)[Math.ceil(this.samples.length * 0.95) - 1]!
    this.samples.length = 0
    this.start = now
    this.consecutive = this.p95 > 40 ? this.consecutive + 1 : 0
    if (this.consecutive >= 2 && this.level < 3) {
      this.level++
      this.consecutive = 0
    }
  }
}
