# Meridian TV

Last updated: 2026-12-18

**Explora la Tierra, sigue lo que ocurre y consulta los mercados desde el sofá.** Meridian TV es un proyecto para televisores LG con webOS. Atlas, Pulse y Ticker comparten un globo, un mando y una ruta de vuelta al lugar que estabas explorando.

[Plan de entregas](docs/roadmap.md) · [32 funcionalidades](docs/roadmap.md#índice-de-funcionalidades-y-dependencias) · [Guía de webOS](docs/platform/webos.md) · [Pruebas](docs/qa.md)

![Maqueta de Meridian TV. Desde Japón se puede abrir una noticia de Pulse y saltar a la referencia del yen en Ticker.](docs/design/pantalla.svg)

*Maqueta de la interfaz con [datos ficticios](docs/examples/japon.json) y [cartografía de Natural Earth](docs/features/atlas.md#procedencia-cartográfica).*

> **Fase de planificación.** El repositorio contiene el diseño del producto, las especificaciones y el plan de pruebas. Todavía no hay una aplicación instalable, conexiones a proveedores en producción ni pruebas ejecutadas en un televisor.

## Una vuelta por Japón

Elige Japón en **Atlas**. Al abrir «La referencia del yen», **Pulse** conserva el globo a la izquierda y explica el anuncio a la derecha. Pulsa **Ver en Ticker** para consultar el valor, la unidad y la fecha. Con Atrás vuelves a la noticia y luego al mapa, en el punto de partida.

Si abres el sismo del mismo ejemplo, verás su ubicación y magnitud. La ficha omite el enlace al yen porque compartir país y fecha no demuestra una relación financiera.

## Qué está previsto

| Componente | Primera experiencia | Ampliaciones |
|---|---|---|
| [Atlas · 8 funcionalidades](docs/features/atlas.md) | Girar el globo, buscar un lugar, acercarse y abrir su ficha | Luz diurna y nocturna, capas, recorridos, preguntas e historia |
| [Pulse · 9 funcionalidades](docs/features/pulse.md) | Filtrar acontecimientos, situarlos y consultar sus fuentes | Sismos, clima, espacio, ciencia, economía, geopolítica y relatos de 30 segundos |
| [Ticker · 8 funcionalidades](docs/features/ticker.md) | Ver una franja de instrumentos y abrir la serie relacionada | Divisas, gráficos, acciones, índices, seguimiento, avisos y cartera opcional |
| [Experiencia común · 7 funcionalidades](docs/features/experience.md) | Recorrer las tres vistas con la cruceta, OK y Atrás | Preferencias locales, fuentes, modo ambiental y resumen del día |

## Por dónde empezar

1. **[Probar el televisor](docs/platform/webos.md).** Tomar como referencia la familia LG UQ80 con webOS 22. Confirmar versión instalada, mando y capacidades gráficas. Comparar el globo 3D con un mapa 2D y conservar una lista accesible en ambos.
2. **[Construir la demostración local](docs/roadmap.md).** Reproducir la historia de Japón sin conexión. Validar el foco, el regreso y la lectura desde el sofá.
3. **[Conectar dos fuentes](docs/data.md).** Empezar por los sismos publicados por USGS y el cambio diario EUR/USD del BCE. Cada fuente conserva su fecha y su estado de actualización.
4. **[Medir la experiencia](docs/qa.md).** Ejecutar los casos de plataforma y de producto antes de ampliar cobertura, contratar datos o activar narración.

La [arquitectura propuesta](docs/architecture.md) separa el renderizado del globo, la navegación y los datos. El [índice de dependencias](docs/roadmap.md#índice-de-funcionalidades-y-dependencias) permite elegir una funcionalidad, localizar sus criterios de aceptación y encontrar las pruebas correspondientes.
