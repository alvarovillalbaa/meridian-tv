import type { TopicEvent } from './extensions'

const local = {
  sourceId: 'demo:local', issuer: 'Meridian · Escenario ficticio', revision: 1, alerts: false, voice: true, stories: true,
  expiresAt: '2026-12-19T17:00:00Z', url: '', geometry: null, placeId: null,
}

export const demoTopics: TopicEvent[] = [
  {
    ...local, eventId: 'demo:cyclone', category: 'climate', placeId: 'place:mx',
    title: 'Dos posiciones del huracán Bruma', status: 'Observación',
    summary: 'El centro se desplazó hacia el oeste entre las dos mediciones. La segunda posición no indica su trayectoria futura.',
    occurredAt: '2026-12-17T09:00:00Z', updatedAt: '2026-12-17T12:00:00Z',
    positions: [
      { at: '2026-12-17T09:00:00Z', coordinates: [-88, 23] },
      { at: '2026-12-17T12:00:00Z', coordinates: [-89, 23.5] },
    ],
    geometry: { type: 'Point', coordinates: [-89, 23.5] },
  },
  {
    ...local, eventId: 'demo:postponed', category: 'space',
    title: 'Se aplaza la misión Linde', status: 'Aplazada',
    summary: 'El equipo ha suspendido la cuenta atrás. Todavía no ha anunciado una nueva fecha de lanzamiento.',
    occurredAt: '2026-12-17T10:00:00Z', updatedAt: '2026-12-17T10:30:00Z',
  },
  {
    ...local, eventId: 'demo:science', category: 'science', placeId: 'place:au',
    title: 'Sensores para estudiar los arrecifes', status: 'Comunicado sin estudio publicado',
    summary: 'El equipo describe una prueba con tres sensores. El comunicado no incluye resultados ni un estudio que permita evaluarlos.',
    occurredAt: '2026-12-17T07:00:00Z', updatedAt: '2026-12-17T07:00:00Z',
  },
  {
    ...local, eventId: 'demo:disputed', category: 'geopolitics', issuer: 'Consejo insular ficticio',
    title: 'Dos versiones sobre el acuerdo marítimo', status: 'Declaración disputada',
    summary: 'El Consejo insular afirma que se pactó el paso de barcos. La delegación costera dice que siguen las conversaciones. No hay un texto firmado.',
    occurredAt: '2026-12-17T08:00:00Z', updatedAt: '2026-12-17T08:45:00Z',
  },
  {
    ...local, eventId: 'demo:effective', category: 'economy', placeId: 'place:es',
    title: 'El calendario de una nueva tarifa', status: 'Anunciada',
    summary: 'El anuncio se publicó hoy. La tarifa de prueba no entrará en vigor hasta el 1 de enero de 2027.',
    occurredAt: '2026-12-17T06:00:00Z', updatedAt: '2026-12-17T06:05:00Z',
    effectiveOn: '2027-01-01', referencePeriod: 'Primer trimestre de 2027',
  },
]
