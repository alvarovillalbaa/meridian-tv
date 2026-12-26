# Servicio de datos de Meridian TV

El servicio comparte una copia por fuente. La TV solo lee esos datos. Las solicitudes del cliente nunca disparan descargas de terceros. La demostración de Japón se distribuye con el cliente y queda fuera de esta API.

## Prueba local

Con Node.js 22.14 o superior y las dependencias del repositorio instaladas, ejecutar desde la raíz.

```sh
npm run feeds
curl -i 'http://127.0.0.1:8787/v1/sources'
curl -i 'http://127.0.0.1:8787/v1/events?channel=quakes'
curl -i 'http://127.0.0.1:8787/v1/series/eur-usd?days=30'
```

El servidor escucha en la interfaz local tras la primera consulta. Usa SQLite en memoria con la misma migración que D1. Para conservar la caché entre arranques, usar `MERIDIAN_DB=services/feeds/pilot.sqlite npm run feeds`. Es posible cambiar `PORT` y desactivar cada canal con `ENABLE_USGS=false` o `ENABLE_ECB=false`. La interfaz local es para el Mac. Un televisor necesita la dirección HTTPS del servicio.

## Contrato de lectura

El contrato TypeScript está en [types.ts](types.ts). Todas las respuestas JSON incluyen `schemaVersion: 1`. No se usan cookies, cuentas ni credenciales. CORS permite la lectura pública desde el paquete local. La API solo acepta GET y la negociación OPTIONS.

| Ruta | Resultado |
| --- | --- |
| `/v1/sources` | `sources` con atribución, cobertura, estado y fechas independientes |
| `/v1/events?channel=quakes` | `source`, `events` y, en la primera página, las retiradas confirmadas en `withdrawn`. Orden cronológico inverso, con desempate por identidad. Hasta 200 resultados por página |
| `/v1/events/{id}` | `source` y `event` por identificador estable, por ejemplo `usgs:us7000u8mq` si sigue en el intervalo |
| `/v1/series/eur-usd?days=30` | `source` e `instrument` con valores decimales como texto. Admite 7, 30 o 90 días naturales hasta la última observación |
| `/v1/extensions` | Fuentes opcionales, acontecimientos y mercados autorizados. Devuelve tres listas vacías sin importación y usa `Cache-Control: no-store` |

Si llega `nextCursor`, repetir la petición con `&cursor=` y el valor recibido. Ante 409, volver a la primera página. Usar `If-None-Match` con el último `ETag`. Un 304 conserva la fecha original. La API separa 200 vacío, 400 por parámetros inválidos, 404 por ausencia, 410 por retirada confirmada y 503 por indisponibilidad o canal desactivado. En este último caso el cliente descarta la copia local del canal. Una copia permitida con error devuelve 200 junto con su última fecha válida y el estado del origen. Respetar `Retry-After` y `source.retryAt`.

## Fuentes del piloto

Revisión de la documentación del proveedor el 26 de diciembre de 2026. Alcance informativo. El cliente puede comparar los datos visibles bajo demanda y mostrar avisos locales durante la sesión. El servicio carece de notificaciones remotas y operaciones financieras. Mantener por separado cualquier autorización futura de uso comercial, narración, IA o redistribución ampliada. El piloto no requiere claves de proveedores.

- **USGS y red de origen.** [Resumen GeoJSON](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) de las últimas 24 horas, magnitud 4,5 o superior. Una descarga por minuto. La vigencia vence cinco minutos después de la generación o la verificación, lo que suceda antes. Se conservan las revisiones y los alias de cada sismo. Las ausencias recientes se consultan en el [catálogo](https://earthquake.usgs.gov/fdsnws/event/1/) con un máximo de tres comprobaciones por ciclo y una espera de cinco minutos por caso. Solo una retirada explícita genera un registro de retirada, conservado hasta 48 horas tras la revisión. Mantener el crédito de USGS y la red, según su [guía de atribución](https://www.usgs.gov/faqs/are-usgs-reportspublications-copyrighted).
- **Banco Central Europeo.** Serie [EXR.D.USD.EUR.SP00.A](https://data.ecb.europa.eu/data/datasets/EXR/EXR.D.USD.EUR.SP00.A) en USD por EUR, con hasta 90 días de historia. Publicación prevista alrededor de las 16:00 de Europa central en [días de apertura TARGET](https://www.ecb.europa.eu/ecb/contacts/working-hours/html/index.en.html). Tras una hora de margen el estado pasa a pendiente. Si falta la nueva fecha, reintentar cada media hora durante dos horas y cada tres horas después. Mantener los valores y metadatos de origen. Identificar la variación como cálculo de Meridian según la [política de reutilización](https://www.ecb.europa.eu/stats/ecb_statistics/governance_and_quality_framework/html/usage_policy.en.html).

Cada descarga tiene un límite de ocho segundos y 1,5 MB. Un error transitorio aplica espera exponencial con variación aleatoria de hasta 15 minutos, o más si el proveedor especifica `Retry-After`. Solo se sustituye la instantánea cuando se ha validado. Si fallan algunas filas se marca cobertura parcial. Al desactivar una fuente, la lectura se bloquea de inmediato y el siguiente ciclo elimina la fila de caché.

## Preparación de un piloto en Cloudflare

La configuración incluida mantiene ambos canales desactivados. No lleva identificadores de cuenta ni crea recursos por sí sola. Antes de desplegar, confirmar cuenta, cuota disponible y alcance permitido. El objetivo es coste adicional cero. Si se agota la cuota o se excede el presupuesto de CPU, detener el piloto y revisar la carga.

1. Desde este directorio, con Wrangler v4 autenticado en la cuenta elegida, copiar `wrangler.toml` en `wrangler.pilot.toml` y crear o reutilizar una base D1 dedicada llamada `meridian-tv-feeds`. En la copia sustituir el valor de `database_id`. La copia local está excluida de Git.
2. Aplicar la migración con `wrangler d1 migrations apply meridian-tv-feeds --remote --config wrangler.pilot.toml`. Cambiar a `"true"` únicamente las variables de los canales autorizados.
3. Ejecutar `wrangler deploy --config wrangler.pilot.toml`. El programador llama al servicio cada minuto. Cada fuente tiene su propio bloqueo de 45 segundos, que evita escrituras de tareas antiguas. Revisar `/v1/sources` después del primer ciclo y probar las rutas de la tabla desde el origen del paquete.
4. Comprobar la duración de las ejecuciones, los errores de red y validación, las consultas a D1 y la antigüedad de cada fuente. No registrar identificadores de TV ni preferencias. Para retirar una fuente, desactivarla y desplegar de nuevo. Verificar el estado `disabled` y el borrado en D1 tras el siguiente ciclo antes de retirar el programador.

## Verificación

Desde la raíz, `npm test -- services/feeds` ejecuta ensayos con reloj fijo sin solicitar la red. Incluye una muestra USGS y las observaciones publicadas del [23 y 24 de diciembre de 2026](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-usd.en.html). Esas muestras están fuera del código distribuido. Comprobar además dos días efectivos y un boletín USGS contra los originales en cada piloto conectado. Una muestra sin conexión no acredita una descarga real, la ejecución del Worker ni la conexión desde un televisor.

## Extensiones de noticias y mercados

`GET /v1/extensions` entrega `events`, `instruments` y `sources` con `schemaVersion: 1`. Usa `Cache-Control: no-store`. El cliente debe descartar cualquier dato al vencer `expiresAt`, recibir una revocación o perder la autorización. Sin importación devuelve las tres colecciones vacías. La declaración de tipos está en [extensions.ts](extensions.ts).

El operador aporta una instantánea JSON completa en la variable privada `MERIDIAN_IMPORT` del proceso local o del Worker. Se admite un máximo de 64 000 caracteres, 24 fuentes y 100 filas por fuente, sujeto al límite del entorno. Para probar en el Mac, guardar el JSON autorizado fuera del repositorio y arrancar desde la raíz con `MERIDIAN_IMPORT="$(cat "$HOME/meridian-import.json")" npm run feeds`. Para actualizar o revocar una licencia, reemplazar la instantánea, retirar el material no autorizado de cualquier copia gestionada por el operador y reiniciar el proceso o actualizar el secreto del Worker. El servidor revalida el contenido en cada lectura. No lo escribe en D1 ni admite cargas por HTTP.

### Alta y permisos

- El objeto raíz usa `schemaVersion: 1` y una lista `sources`. Cada entrada incluye un `sourceId` único, `name`, `coverage`, `url` HTTPS, `channel`, `enabled`, `reviewedOn`, `expiresAt`, `grants` e `items`. Las fechas son civiles en formato AAAA-MM-DD. Los instantes usan ISO 8601 UTC con el sufijo Z.
- Cada fuente requiere autorización vigente y explícita de `tv`, `redistribute` y `retain`. Solo tras revisar el uso previsto se activa `enabled`. Son permisos independientes `alerts`, `charts`, `variation`, `voice`, `stories` y `assisted`. Todos los permisos son booleanos y se deniegan por defecto. La existencia de una fuente pública o un RSS no acredita esos derechos.
- Las filas llevan `id`, `url` en el dominio HTTPS de la fuente y `expiresAt`. El límite efectivo es el primero entre fila y permiso. Una fila con `withdrawn: true` retira el identificador de esa fuente. Para limitar la retirada a una plaza, incluir `venue`. En noticias, incluir el enlace original para retirar también los duplicados. Si faltan credenciales de uso o caducan, la fuente figura desactivada. Las filas inválidas se aíslan.
- [Los ensayos de publicación](publication.test.ts) muestran la forma de cada entrada con datos ficticios. Las muestras de [demostración](topics-demo.ts) quedan fuera de la API. El operador debe importar exclusivamente material real autorizado. No incluir claves, condiciones privadas, textos con derechos pendientes ni información de usuarios.

### Canales editoriales P06

Las filas incluyen `title`, `summary`, `revision` entera creciente, `status`, `placeId` del catálogo o nulo y `updatedAt`. Usar `occurredAt` para hechos y `scheduledAt` para previsiones. El paso del tiempo nunca confirma un lanzamiento. Se elige una sola revisión por original y por identificador. Si las perspectivas difieren, acreditar a cada emisor por separado con su propio enlace.

| Canal | Estados admitidos | Información adicional |
| --- | --- | --- |
| `climate` | Observación, Pronóstico, Cierre aproximado | `positions` conserva hasta 30 pares de `at` y `coordinates` en longitud y latitud. El marcador representa la posición más reciente |
| `space` | Prevista, Aplazada, Cancelada, Confirmada | Una misión aplazada se fecha por el anuncio |
| `science` | Estudio publicado, Comunicado sin estudio publicado | Un estudio exige `studyUrl` del emisor o de doi.org |
| `geopolitics` | Declaración, Declaración disputada, Acuerdo, En vigor | Requiere `reviewed: true` y atribución explícita |
| `economy` | Anunciada, En vigor, Rectificación | `effectiveOn` y `referencePeriod` separan el efecto y el periodo del anuncio |

### Acciones e índices T05

Usar `channel: "market"`. El identificador de cada instrumento se compone de la fuente, la plaza o administrador `venue` y el identificador permanente `id`. Reutilizar un símbolo nunca cambia la identidad. Cada fila necesita `symbol`, `name`, `kind` (equity o index), `unit` (divisa de tres letras o pts), `timezone` IANA, `calendar`, `session`, `priceType`, `delayMinutes`, `observedAt` y `observations`. Cada observación incluye `observedOn` y un decimal positivo `value` como texto.

El proveedor declara la sesión como open, closed, suspended o unknown, teniendo en cuenta festivos y cierres anticipados. Un calendario unknown obliga a mostrar sesión desconocida. Los precios delayed requieren un retraso explícito positivo en minutos. Los datos close y realtime usan cero. Ante una operación que rompa la comparación indicar `comparable: false`. Si falta autorización para calcular variaciones o la serie no es comparable, se entrega únicamente la última observación. Sin permiso de gráfico se limita el histórico comparable a dos publicaciones.

### Ensayo editorial P09

Está desactivado por defecto. El servicio selecciona fragmentos de una propuesta extractiva aportada por el operador. No llama a un modelo externo ni genera audio. Solo se evalúa una propuesta cuando `ENABLE_ASSISTED=true`, los permisos `stories` y `assisted` están activos y se aporta `draft`. Exigir revisión editorial explícita con `reviewed: true` y `unresolved: false`. Las declaraciones disputadas quedan excluidas.

La propuesta incluye `eventId` (topic, fuente e identificador separados por dos puntos), `sourceId`, `issuer`, `url`, `revision`, `claims` y `approved`. Publicarla exige `draft.approved: true`, incluso si ya se revisó el boletín original. Se acepta una ordenación del resumen completo y el estado, opcionalmente con el titular. Todos los fragmentos deben coincidir literalmente con la revisión autorizada. El límite es de 55 palabras y 350 caracteres incluida la atribución. El rechazo registra identificador, revisión y motivo, sin guardar el texto. Una pieza sin propuesta válida conserva la plantilla cuando su licencia lo permite. Ejecutar los casos Q18 antes de activar el ensayo y desactivarlo si alguno falla.

#### Preparar propuestas sin conexión

La orden local requiere la ruta absoluta de un ejecutable de confianza que funcione sin red. La aplicación y el Worker nunca lo invocan. El operador elige el programa y sus modelos locales. La orden no instala modelos, contacta con proveedores ni modifica la instantánea. El proceso hijo se ejecuta con acceso normal del usuario, sin aislamiento de red. Usar únicamente programas verificados para el tratamiento de estos datos.

Desde la raíz, con archivos privados fuera del repositorio, ejecutar lo siguiente.

```sh
MERIDIAN_RANKER=/ruta/absoluta/ordenador-local npm run --silent draft:stories \
  < "$HOME/meridian-import.json" > "$HOME/meridian-revision.json"
```

Para cada revisión elegible sin propuesta previa, el programa recibe por entrada estándar un objeto JSON con `fragments` y tres cadenas, `title`, `summary` y `status`. Devuelve por salida estándar un único array JSON de claves, por ejemplo `["status","summary"]`. Se puede añadir `"title"` en cualquier posición. Las claves de resumen y estado deben aparecer exactamente una vez. No se admiten texto generado, duplicados ni propiedades adicionales. El proceso dispone de cinco segundos y un máximo de 4096 bytes de salida. Se ejecuta directamente sin argumentos, sin intérprete de comandos y con un entorno reducido a PATH y LANG.

La salida contiene `schemaVersion: 1` y `candidates`. Cada propuesta queda pendiente de revisión con `approved: false`. Si falla un intento se registra el identificador, la revisión y el motivo en la salida de errores y la orden devuelve código 1. Los casos válidos permanecen disponibles para revisión. Si no existen hechos autorizados la lista queda vacía.

Revisar el sentido de cada frase, la atribución, la fecha y las advertencias. Tras la aprobación humana, incorporar únicamente la propuesta aceptada al campo `draft` de la misma fila y cambiar su `approved` a `true`. La activación del servicio sigue dependiendo de `ENABLE_ASSISTED` y de los permisos vigentes. Una actualización de la fuente exige una propuesta nueva. Las pruebas en [publication.test.ts](publication.test.ts) usan una función simulada para comprobar el protocolo sin instalar un modelo.
