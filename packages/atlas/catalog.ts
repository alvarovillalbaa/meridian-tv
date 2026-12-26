/** Camera targets, in [longitude, latitude]. These are for framing, not borders. */
export interface Place {
  placeId: string
  name: string
  aliases: string[]
  region: string
  country: string
  division?: string
  scope: 'country' | 'city'
  cameraTarget: [number, number]
}

function location(
  slug: string, name: string, region: string, cameraTarget: [number, number],
  aliases: string[] = [], country = name, division?: string,
): Place {
  return {
    placeId: 'place:' + slug, name, region, cameraTarget, aliases, country,
    ...(division ? {division} : {}), scope: division ? 'city' : 'country',
  }
}

export const places: Place[] = [
  location('jp', 'Japón', 'Asia', [139.69, 35.68], ['Japan', 'Nihon', '日本']),
  location('tokyo', 'Tokio', 'Asia', [139.69, 35.68], ['Tokyo', '東京'], 'Japón', 'Tokio'),
  location('es', 'España', 'Europa', [-3.73, 40.3], ['Spain']),
  location('madrid', 'Madrid', 'Europa', [-3.7, 40.42], [], 'España', 'Comunidad de Madrid'),
  location('cartagena-es', 'Cartagena', 'Europa', [-0.98, 37.6], [], 'España', 'Región de Murcia'),
  location('co', 'Colombia', 'América del Sur', [-73, 4]),
  location('cartagena-co', 'Cartagena', 'América del Sur', [-75.5, 10.4], ['Cartagena de Indias'], 'Colombia', 'Bolívar'),
  location('ar', 'Argentina', 'América del Sur', [-64, -35]),
  location('buenos-aires', 'Buenos Aires', 'América del Sur', [-58.38, -34.6], ['CABA'], 'Argentina', 'Ciudad Autónoma'),
  location('us', 'Estados Unidos', 'América del Norte', [-98, 39], ['USA', 'United States', 'EE. UU.']),
  location('new-york', 'Nueva York', 'América del Norte', [-74.01, 40.71], ['New York', 'NYC'], 'Estados Unidos', 'Nueva York'),
  location('mx', 'México', 'América del Norte', [-102, 23.5]),
  location('cdmx', 'Ciudad de México', 'América del Norte', [-99.13, 19.43], ['Mexico City', 'CDMX'], 'México', 'Ciudad de México'),
  location('ke', 'Kenia', 'África', [37.9, 0.02], ['Kenya']),
  location('nairobi', 'Nairobi', 'África', [36.82, -1.29], [], 'Kenia', 'Nairobi'),
  location('eg', 'Egipto', 'África', [30, 26.8], ['Egypt', 'مصر']),
  location('cairo', 'El Cairo', 'África', [31.24, 30.04], ['Cairo', 'القاهرة'], 'Egipto', 'El Cairo'),
  location('au', 'Australia', 'Oceanía', [134, -25]),
  location('sydney', 'Sídney', 'Oceanía', [151.21, -33.87], ['Sydney'], 'Australia', 'Nueva Gales del Sur'),
  location('nz', 'Nueva Zelanda', 'Oceanía', [173, -41], ['New Zealand', 'Aotearoa']),
  location('auckland', 'Auckland', 'Oceanía', [174.76, -36.85], ['Tāmaki Makaurau'], 'Nueva Zelanda', 'Auckland'),
  location('in', 'India', 'Asia', [78, 22], ['भारत']),
  location('delhi', 'Nueva Delhi', 'Asia', [77.21, 28.61], ['New Delhi'], 'India', 'Delhi'),
]

const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const index = places.map(place => ({place, terms: [place.name, ...place.aliases].map(normalize)}))
export function searchPlaces(query: string): Place[] {
  const q = normalize(query)
  return index.filter(({terms}) => terms.some(term => term.includes(q))).map(({place}) => place)
}
