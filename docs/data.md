# Datos, fuentes y vigencia

Last updated: 2026-12-18

[Índice](../README.md) · [Arquitectura](architecture.md) · [Pruebas](qa.md) · [Ejemplo JSON](examples/japon.json)

Cada dato debe poder responder a tres preguntas. ¿Qué mide? ¿A qué fecha corresponde? ¿Quién lo publicó? La hora a la que la TV descargó un dato solo acredita el momento de la consulta.

## Ensayo reproducible sin credenciales

[Japón · 17 de diciembre de 2026](examples/japon.json) contiene datos inventados para la [maqueta](design/pantalla.svg). El reloj fijo se lee de `asOf`. La muestra cubre una ruta de aceptación, no el catálogo completo de M1.

| Selección | Consecuencia esperada |
|---|---|
| Japón → La referencia del yen | Abrir la ficha de Pulse. La ubicación es regional. La cámara apunta a Japón sin representar un epicentro |
| Ver en Ticker | Mostrar 162,00 JPY por EUR y +1,25 % sobre 160,00. Fuente «Meridian · Escenario ficticio» |
| Japón → Sismo de prueba | Mostrar 35° N, 140° E y profundidad de 12 km. No ofrecer enlace financiero |
| Lanzamiento previsto | Mostrar en «Próximamente», sin pin ni mensaje de despegue confirmado |
| Franja global | Índice Faro, 995 puntos y −0,50 %. Nube, 51 EUR y +2,00 %. Ninguno tiene vínculo con Japón |

## Entidades compartidas

Los nombres siguientes definen la primera versión propuesta del intercambio. Los datos de demo heredan la fuente local y el reloj del escenario. Las fechas de caducidad y consulta corresponden únicamente al modo conectado.

| Objeto | Identidad y campos necesarios | Validación |
|---|---|---|
| Catálogo | `placeId`, nombres, ámbito, `cameraTarget` opcional y referencia a geometría versionada | Longitud entre −180 y 180, latitud entre −90 y 90. Separar encuadre de posición de un hecho |
| Evento | `eventId`, `revision`, `sourceId`, categoría, título, `updatedAt`, fecha de ocurrencia o previsión, ubicación opcional | Conservar alias del proveedor. Usar `occurredAt` o `scheduledAt` con zona, o una fecha civil separada si solo se conoce el día |
| Instrumento | `instrumentId`, tipo, nombre, unidad y, si procede, moneda base, plaza o administrador | Separar cotizaciones homónimas. Especificar cuántas unidades de la divisa cotizada equivalen a una de la base |
| Observación | Identificador de la serie, `observedOn` o `observedAt`, valor decimal como cadena, fuente y revisión | Una fecha civil o un instante, nunca convertir entre ambos para rellenar huecos. Calcular con decimales y redondear al presentar |
| Vínculo | `from`, `to`, `kind`, `reason`, `evidence` y revisión | Exigir extremos existentes, razón legible y evidencia vigente. El recorrido inverso usa la misma relación |
| Fuente | Identificador, nombre, URL original en producción, atribución, alcance, permisos, versión y calendario | Validar enlace y fecha de revisión. Mantener usos no autorizados desactivados |
| Copia conectada | `schemaVersion`, `sourceId`, `fetchedAt`, `expiresAt`, versión, cobertura, estado y datos | Instantes UTC en ISO 8601. Una respuesta o consulta fallida no renueva la vigencia. Mantener cada canal independiente |

**Vínculos.** Para eventos, `placeId` indica alcance geográfico. Una geometría puede existir sin asignación territorial. Para dibujar una relación financiera se necesita evidencia aparte. Mostrar una relación inversa solo si los datos de ambos extremos siguen permitidos. Un enlace no declara causalidad. El servidor rechaza relaciones entre modos de demostración y producción.

## Cadencias propuestas para M2

Los intervalos de consulta y vencimiento son decisiones de diseño que se deben contrastar con condiciones de servicio y carga medida. No representan garantías de los proveedores.

| Origen | Recogida y entrega | Cuándo dejar de marcarlo como vigente |
|---|---|---|
| [Natural Earth](features/atlas.md#procedencia-cartográfica) | Catálogo empaquetado con versión y fecha. Cambios revisados con cada publicación | Si el catálogo es incompatible, cargar el último local válido y ocultar capas incompatibles |
| [Sismos de USGS](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) | Un proceso compartido consulta el resumen M4,5+ de las últimas 24 h cada 60 s. TV visible consulta el servicio cada 60 s, con validación condicional | A los 5 min desde la generación en origen o desde la última verificación válida, lo que venza antes. Mostrar «Datos antiguos» y detener avisos. Recortar siempre a la ventana de 24 h |
| [EUR/USD del BCE](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.es.html) | Cargar hasta 90 días naturales. En días de publicación consultar cerca de la hora prevista, repetir cada 30 min durante dos horas si falta la nueva observación y luego cada 3 h hasta obtenerla. TV revalida al abrir y cuando vence su copia | Usar siguiente publicación esperada según calendario TARGET con margen operativo de 60 min. Si falta, conservar fecha anterior y rotular «Pendiente de actualización». Un domingo sin publicación esperada conserva la última referencia válida |

Para M2 probar, además del par inicial, la incorporación de EUR/JPY mediante una revisión independiente. El recorrido completo de la maqueta sigue disponible en la demo. Dos fuentes reales sin relación documentada deben producir dos vistas independientes conectadas mediante el mapa, sin fabricar un titular financiero para completar el recorrido.

## Errores y actualización

1. **Entrada.** Validar versión, límites de tamaño, unidades, procedencia y tiempos antes de sustituir la copia. Una lista válida vacía se distingue de una caída de red. Con filas inválidas aislarlas y anunciar cobertura parcial. Si todas fallan, invalidar el lote.
2. **Revisión.** Aplicar versiones crecientes por identidad. Registrar retiradas como tales. Una corrección invalida relaciones derivadas, gráficos, texto y audio de la versión anterior. Los cálculos de cambios comparan dos observaciones equivalentes según [Ticker](features/ticker.md).
3. **Entrega.** Una copia vencida permitida se presenta con fecha y estado, sin avisos. Con permiso caducado o retirada confirmada, dejar de servir y purgar según corresponda. Sin copia mostrar «Sin datos». Una pérdida de conectividad se indica aunque el último valor siga dentro de calendario.
4. **Recuperación.** En errores transitorios aplicar espera exponencial con variación aleatoria, límite de 15 minutos y prioridad a `Retry-After`. Las respuestas fuera de orden nunca sustituyen la última revisión. Ante reloj incoherente suspender expresiones relativas y avisos.
5. **Cambio de modo.** Vaciar las selecciones incompatibles y crear un almacén independiente. Una caída de red nunca activa por sí misma la demostración.

## Alta de otra fuente

Antes de activar cada canal de [Pulse](features/pulse.md) o [Ticker](features/ticker.md), registrar titular, URL, revisión de condiciones, alcance geográfico, atribución, cuota, presupuesto mensual, latencia, cobertura temporal y procedimiento de baja. Revisar por separado visualización en TV, redistribución, histórico, transformaciones, voz, uso en IA y conservación. Documentar una muestra válida, una errónea y una retirada. Si falta autorización para un uso, desactivar esa función. Los recursos de la demo deben poder distribuirse sin claves ni suscripciones.
