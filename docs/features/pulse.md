# Pulse · Qué está pasando

Last updated: 2026-12-18

[Meridian TV](../../README.md) · [Plan de entregas](../roadmap.md) · [Datos y vigencia](../data.md)

**Diseño propuesto.** Pulse sitúa cada acontecimiento en el tiempo, muestra qué se sabe y permite comprobar la fuente. Atlas aporta el contexto espacial. Ticker permite consultar una serie relacionada cuando hay un vínculo documentado. La cobertura depende de las fuentes activas. Pulse carece de función de alerta de emergencias.

**Recorrido de ejemplo ficticio.** En la lista aparece un sismo en Japón. Al pulsar OK se abre la ficha con la magnitud preliminar, la hora y el proveedor. En «Ver en Atlas» se sitúa el epicentro. Al volver, la ficha indica si se ha revisado la magnitud. La lista conserva el lugar que ocupaba el espectador.

**Contrato compartido.** La ficha se identifica por `eventId`. Los vínculos a Atlas y Ticker usan `placeId` e `instrumentId` cuando proceden. Distinguir el instante del hecho (`occurredAt`), la revisión en origen (`updatedAt`), la consulta (`fetchedAt`) y el vencimiento de la copia (`expiresAt`).

## M1 · Probar el recorrido sin red

### P01 Lista, filtros y ficha

- **Mando.** Arriba y abajo recorren los titulares. «Filtros» permite elegir tema y región. OK abre una ficha y Atrás vuelve a la fila. Cada ficha identifica qué ocurrió, dónde, cuándo, última revisión, fuente y estado.
- **Datos.** Preparar casos locales con reloj fijo, incluidos un sismo, un anuncio económico y un lanzamiento previsto. Mantener «Demostración» visible en la lista, la ficha y el mapa. Distinguir la hora del suceso de la de publicación. Si solo se conoce el día, mostrar la fecha sin inventar una hora.
- **Fallos.** Con cero coincidencias ofrecer «Quitar filtros». Una fuente caída muestra su estado en lugar de «Sin acontecimientos». Una fila sin procedencia queda fuera de publicación.
- **Aceptación.** En modo sin conexión, filtrar, abrir un elemento y volver conserva filtros, posición y foco. Quitar el último filtro recupera la lista. Ninguna ficha de ejemplo aparece como noticia actual.

### P02 Saltar al lugar o al mercado y volver

- **Mando.** Desde la ficha, «Ver en Atlas» enfoca un punto o encuadra una región. «Ver en Ticker» abre el instrumento con su propia fecha de observación. Atrás recorre la ruta inversa y devuelve el foco al botón de origen.
- **Datos.** Cada vínculo registra destino, clase de relación, explicación visible y referencia. En la demostración, el comunicado simulado «La referencia del yen» sobre EUR/JPY enlaza ese par. Una coincidencia de país o fecha es insuficiente. Conservar por separado la fecha del acontecimiento y la de la serie.
- **Fallos.** Un hecho global sin geometría queda en la lista. Un vínculo caducado o sin respaldo se omite. Si el mapa falla, mantener la ficha textual. Un salto de precio por sí solo no genera un titular causal.
- **Aceptación.** Un sismo sin relación financiera ofrece únicamente el mapa. Un comunicado con un par identificado abre exactamente ese par. Un suceso global jamás crea un marcador en las coordenadas 0°, 0° por defecto.

## M2 · Primer canal verificable

### P03 Sismos de USGS

- **Mando.** «Sismos» muestra el alcance «USGS · magnitud 4,5 o superior · últimas 24 h». OK revela profundidad, tipo de magnitud, estado automático o revisado, fecha de consulta y acceso a la referencia original.
- **Datos.** El servidor lee el [resumen diario GeoJSON](https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson). USGS [actualiza ese resumen cada minuto](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php). La actualización en pantalla sigue la [política de datos](../data.md). Atribuir a USGS y a la red cuando corresponda, con [crédito y procedencia](https://www.usgs.gov/faqs/are-usgs-reportspublications-copyrighted).
- **Conversión.** Admitir registros de tipo `earthquake`. Leer `id`, `ids`, `mag`, `magType`, `place`, `status`, `url` y la geometría en orden longitud, latitud, profundidad en km. Interpretar `time` y `updated` en milisegundos UTC. Conservar `metadata.generated` como fecha de generación del conjunto. Ver el [diccionario ComCat](https://earthquake.usgs.gov/data/comcat/data-eventterms.php).
- **Fallos.** Aislar registros inválidos y marcar cobertura parcial. Con una respuesta ilegible, mantener la última copia permitida con su antigüedad y suspender avisos. Nunca traducir el campo `tsunami` en una advertencia, ni deducir daños a partir de la magnitud.
- **Aceptación.** Con un punto artificial `[140, 35, 12]`, Atlas muestra 35° N y 140° E y la ficha indica 12 km. Un evento automático se identifica como preliminar. Una respuesta válida vacía, un fallo de red y una respuesta completamente inválida producen estados distintos.

### P04 Duplicados, rectificaciones y retiradas

- **Mando.** Si cambia una ficha abierta, mostrar «Actualización disponible». OK permite comparar valor anterior, valor vigente y hora de revisión. Una retirada confirmada interrumpe el relato y sustituye los datos por un aviso de retirada.
- **Datos.** Conservar una identidad interna y los alias de cada proveedor. El [identificador preferido de USGS puede cambiar](https://earthquake.usgs.gov/data/comcat/data-eventterms.php). Para un alias inequívoco, aplicar solo versiones más recientes. Una revisión invalida el audio, las cifras destacadas y los avisos pendientes de la versión anterior.
- **Fallos.** Un registro ausente puede haber salido de la ventana o caído por debajo del umbral. Sacarlo de la lista activa y comprobar las retiradas dudosas contra el [catálogo de USGS](https://earthquake.usgs.gov/fdsnws/event/1/) con `eventid`, `format=geojson` e `includedeleted=true`. Ante alias incompatibles, retener la actualización para revisión. La proximidad espacial nunca basta para fusionar sucesos.
- **Aceptación.** Reproducir la secuencia «5,2 automático → duplicado → 5,0 revisado con alias → 5,2 antiguo». Debe quedar una ficha de 5,0 con una rectificación. Una retirada explícita elimina el punto y bloquea reapariciones de versiones anteriores. Dos réplicas con identificadores disjuntos siguen separadas.

### P05 Orden estable y explicable

- **Mando.** Elegir «Recientes» o «Siguiendo». Una banda discreta «Ver novedades» permite actualizar el orden sin desplazar el elemento enfocado.
- **Datos.** Excluir retiradas y aplicar los filtros antes de ordenar. «Recientes» prioriza la hora del suceso, o publicación si se etiqueta así. «Siguiendo» prioriza primero coincidencias con temas o regiones guardados, luego la misma cronología. Desempatar por identidad estable. Separar previsiones en «Próximamente», por fecha ascendente.
- **Fallos.** Si se pierde una preferencia, volver a «Recientes». Si desaparece la fila seleccionada, ofrecer la siguiente o, en lista vacía, «Filtros». Evitar que una corrección menor haga pasar un suceso antiguo por nuevo.
- **Aceptación.** Tres órdenes de llegada del mismo conjunto dan la misma secuencia final. Al insertar dos titulares mientras se lee el tercero, OK sigue abriendo el elemento original. Un lanzamiento futuro jamás encabeza la lista de sucesos ocurridos.

## M3 · Ampliar la cobertura y explicar

### P06 Canales temáticos con fuentes identificables

Activar cada canal por separado después de comprobar cobertura, uso permitido, atribución, frecuencia y tratamiento de correcciones. La existencia de un RSS solo resuelve la detección de novedades.

| Canal | Fuente candidata | Tratamiento editorial |
|---|---|---|
| Clima y fenómenos naturales | [NASA EONET v3](https://eonet.gsfc.nasa.gov/docs/v3) | Conservar geometrías fechadas y fuentes originales. Distinguir observación y pronóstico. La fecha de cierre puede ser aproximada. |
| Espacio | [Agenda de NASA](https://www.nasa.gov/events/) | Separar previsto, aplazado, cancelado y confirmado. Una cuenta atrás agotada nunca confirma un lanzamiento. |
| Ciencia | [Canales de NASA](https://www.nasa.gov/rss-feeds/) | Atribuir el comunicado y enlazar el estudio original si existe. Explicitar su alcance y cualquier incertidumbre. |
| Geopolítica | [Consejo de la UE](https://www.consilium.europa.eu/en/about-site/rss/) | Distinguir declaraciones institucionales, acuerdos y entrada en vigor. Identificar al emisor. Exigir revisión editorial antes de presentar hechos controvertidos. |
| Economía | [Comunicados del BCE](https://www.ecb.europa.eu/home/html/rss.en.html) | Separar anuncio, periodo de referencia y fecha efectiva. Usar P02 solo si la relación con una serie se puede justificar. |

- **Mando y fallos.** «Fuentes» muestra emisor, fecha, referencia y estado de cada canal. Si una fuente falla, el resto sigue disponible. Dos publicaciones sobre el mismo comunicado comparten ficha si enlazan al mismo original. Mantener perspectivas discrepantes atribuidas por separado.
- **Aceptación.** Probar un huracán con dos posiciones fechadas, una misión aplazada, un comunicado sin estudio, una declaración disputada y una decisión con fecha efectiva posterior. Cada uno conserva su matiz al filtrar y al abrir la ficha. Un canal pendiente de autorización queda desactivado.

### P07 Avisos personales dentro de la aplicación

- **Mando.** En «Seguir» elegir tema y región y confirmar. Ofrecer «Silenciar» y «Dejar de seguir» desde la misma ficha. Los avisos se activan de forma voluntaria y solo mientras la aplicación esté visible.
- **Datos.** Guardar reglas locales. Entregar una vez por regla y acontecimiento, agrupando reglas coincidentes. Mostrar las correcciones como tales. Al reanudar, ofrecer un recuento en vez de reproducir avisos acumulados.
- **Fallos.** Suprimir avisos con datos vencidos, en demostración o en segundo plano. Con almacenamiento indisponible, indicar que la preferencia solo durará la sesión.
- **Aceptación.** Dos reglas coincidentes y tres consultas repetidas producen un único aviso silencioso, sin mover el foco. Silenciar bloquea el siguiente. Al ocultar la app, cesan los avisos.

### P08 Explicación audiovisual de 30 segundos

- **Mando.** «Entender en 30 s» inicia un relato con subtítulos. OK pausa o reanuda. Atrás detiene imagen y sonido y vuelve a la ficha. Ofrecer transcripción, fuentes y una vista estática con movimiento reducido.
- **Datos.** Construir un guion por plantillas con campos verificados de una sola revisión. De 0 a 6 s, situar el lugar. De 6 a 18 s, explicar el hecho y la hora. De 18 a 25 s, aportar contexto medible. De 25 a 30 s, mostrar incertidumbre, revisión y fuentes. Usar gráficos propios y recursos con derechos registrados.
- **Fallos.** Sin audio disponible, ofrecer texto. Si faltan hechos, acortar la pieza. Si llega una corrección, detener la versión obsoleta y ofrecer abrir la vigente. Al ocultarse la app, detener la reproducción.
- **Aceptación.** Una pieza completa dura como máximo 30 s de reproducción. Todas las cifras coinciden con la revisión de origen. Sin sonido ni animaciones se entiende el mismo contenido. Salir a mitad de frase corta el audio.

## M4 · Experimento editorial

### P09 Narración asistida por IA

- **Mando.** Identificar las piezas asistidas por IA y permitir alternar entre el resumen y las fuentes con OK. La plantilla de P08 queda disponible.
- **Datos.** Generar en servidor a partir de hechos estructurados y textos autorizados. Vincular cada afirmación con una fuente y una revisión. Comprobar nombres, cifras, unidades, fechas, negaciones y atribuciones antes de aprobar el guion. Reservar la revisión de temas sensibles al equipo editorial.
- **Fallos.** Si una afirmación carece de respaldo, hay contradicciones no resueltas o se supera el tiempo permitido, volver a P08. Excluir en todo caso predicciones de mercado, recomendaciones de inversión y conexiones causales inferidas por coincidencia temporal.
- **Aceptación.** Un conjunto de prueba con fechas alteradas, cifras inventadas, citas inexistentes, comunicados retirados y causalidad espuria debe bloquear todos esos guiones antes de producir audio. Registrar revisión y motivo de rechazo. Mantener desactivada la generación si falla algún caso.
