# Atlas · Explorar la Tierra

Last updated: 2026-12-18

[Meridian TV](../../README.md) · [Plan de entregas](../roadmap.md) · [Experiencia con el mando](experience.md)

El espectador debe poder elegir un lugar desde la lista o señalándolo en el globo. Ambos caminos terminan en la misma ficha y dejan la misma selección al abrir [Pulse](pulse.md) o [Ticker](ticker.md). El objetivo visual es pasar de la Tierra iluminada por el sol a una región en pocos segundos. La primera versión tendrá detalle continental y regional, sin acercamiento a edificios.

## M1 · Del globo a un lugar

### A01 Tierra interactiva y vista alternativa

- **Interacción.** OK sobre «Explorar» activa la cámara. Una pulsación de la cruceta avanza un paso. Mantenerla acelera hasta un máximo y soltarla frena. Un retículo central y una etiqueta señalan el objetivo antes de seleccionarlo. OK abre la ficha o las opciones de cámara si el punto está vacío. Atrás termina la exploración manual.
- **Construcción.** Una esfera, costas y rejilla de coordenadas. Orientar el norte hacia arriba, limitar la inclinación junto a los polos y envolver la longitud al cruzar el antimeridiano. Conservar cámara, selección y nivel de detalle fuera del renderizador. Preparar tres pasos de zoom, «Mundo», «Región» y «Lugar», seleccionables desde «Vista».
- **Degradación.** Si falla WebGL, ofrecer una proyección plana con el mismo retículo. Si tampoco se dibuja el mapa, conservar el catálogo y los vínculos. La interfaz seguirá usando HTML.
- **Aceptación.** Girar 360°, pasar de 179° E a 179° O y volver, alcanzar ambos extremos de latitud y cambiar de vista durante una transición. El mando sigue respondiendo, la cámara evita giros completos innecesarios y la selección se mantiene al pasar a 2D.

### A02 Catálogo, búsqueda y desambiguación

- **Interacción.** «Lugares» abre regiones, países y ciudades en una lista por niveles. Incluir «Buscar» con teclado en pantalla y borrado accesible con la cruceta. Ofrecer accesos rápidos para el primer uso. Los nombres repetidos llevan país y división territorial.
- **Datos.** Arrancar con una selección local de al menos doce lugares de los seis continentes habitados. Incluir Japón, Tokio, España y dos ciudades llamadas Cartagena. Indexar por `placeId` estable, nombre, variantes locales y forma sin diacríticos. Mantener la grafía original para mostrarla. Las coordenadas de la cámara son orientativas y se distinguen de los límites administrativos.
- **Fallos.** Con cero resultados, permitir borrar el último carácter o salir sin alterar la vista. Una localidad sin geometría conserva ficha textual. Un nombre ambiguo exige seleccionar una opción.
- **Aceptación.** «Tokyo» y «Tokio» llevan a la misma ficha. «Cartagena» permite elegir entre España y Colombia. Cerrar el teclado, volver a la lista y salir al globo respeta el orden de navegación. Todo funciona sin conexión.

### A03 Vuelo, ficha y contexto regional

- **Interacción.** Seleccionar un resultado encuadra el lugar por el arco corto. El panel incluye nombre, región, procedencia y dos accesos cuando hay datos, «Acontecimientos» y «Mercados de la región». Permitir saltar el vuelo con OK sin que esa pulsación abra otra vista. Con movimiento reducido, cambiar directamente.
- **Dependencias.** A01–A02, P01–P02 y T01–T02. Una referencia de cámara sirve para encuadrar países. Un marcador preciso requiere coordenadas del hecho. El panel indica si la relación es regional, monetaria o de otra clase. Cada enlace conserva la ruta de regreso.
- **Fallos.** Si una selección nueva interrumpe la anterior, ignorar el fin de animación y las respuestas de la anterior. Distinguir «Sin cobertura» de «Sin coincidencias». Un fallo de Ticker no impide abrir Pulse.
- **Aceptación.** Elegir Japón, abrir directamente el comunicado simulado destacado, acceder a EUR/JPY y volver dos veces. Recuperar la ficha de Japón y su botón original. La cámara no cambia si se actualiza un precio. Una selección rápida Tokio → Madrid siempre termina en Madrid.

## M2 · Un mapa con datos fechados

### A04 Capas, agrupación y tiempo

- **Interacción.** «Capas» activa o desactiva lugares, acontecimientos y mercados. Cada capa presenta leyenda, intervalo temporal, procedencia y estado. Un grupo de puntos muestra cantidad. OK lista los integrantes y evita obligar a apuntar con precisión.
- **Datos.** A03, P03–P05 y T03. Mostrar solo el hemisferio visible. Agrupar por distancia en pantalla al terminar el movimiento. Mantener separados puntos, áreas y relaciones regionales. Un símbolo financiero se ancla únicamente a una plaza o territorio acreditado. Una divisa compartida puede corresponder a varios países.
- **Fallos.** Con muchos puntos, priorizar el seleccionado y agrupar el resto antes de eliminar etiquetas. Los hechos sin localización siguen en Pulse. Si la cobertura solo comprende un día, desactivar los intervalos mayores.
- **Aceptación.** Con 200 puntos sintéticos, incluidos 20 coincidentes, recuperar todos los identificadores mediante grupos o lista. La suma de los grupos coincide con los visibles tras filtrar. Un sismo fuera del intervalo y los puntos del hemisferio oculto no son seleccionables sobre el globo.

### A05 Día, noche y relieve

- **Interacción.** «Vista» permite escoger mapa de alto contraste, aspecto natural e iluminación solar. Indicar fecha de la imagen y hora empleada para la luz. La posición del sol será una aproximación calculada para ese instante.
- **Datos.** Probar texturas diurnas de [Blue Marble](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-topography-bathymetry/) y nocturnas de [Black Marble](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/) tras revisar [créditos y condiciones por recurso](https://www.nasa.gov/nasa-brand-center/images-and-media/). Preparar tamaños alternativos fuera del televisor. El relieve inicial se representa mediante sombreado. Las luces históricas no indican actividad actual.
- **Fallos.** Si falla una textura, se excede el presupuesto gráfico o el reloj es dudoso, recuperar el mapa de costas. Mantener siempre las etiquetas y la selección legibles.
- **Aceptación.** Con dos instantes de prueba separados por doce horas, comprobar la inversión aproximada del lado iluminado cerca del ecuador. Revisar solsticio y equinoccio, costura del meridiano y transición de noche. Simular una textura ausente sin dejar el globo negro.

## M3 · Descubrir destinos

### A06 Lugares guardados y rutas guiadas

- **Interacción.** Guardar una ubicación con una estrella. Crear una ruta local de dos a ocho paradas desde la lista y reordenarlas con la cruceta. «Recorrer» abre una secuencia pausada por defecto con una breve explicación por parada y accesos al contexto actual. OK avanza y Atrás vuelve al índice.
- **Datos.** A02–A04 y las preferencias de X04. Guardar identificadores, orden y vista preferida. Para la primera ruta editorial preparar tres lugares con texto propio, imágenes autorizadas y referencias. El trazado representa un itinerario visual, sin indicaciones de navegación.
- **Fallos.** Omitir paradas retiradas con aviso y permitir repararlas. Sin almacenamiento, mantener la ruta hasta cerrar. Desactivar todo desplazamiento automático al activar movimiento reducido.
- **Aceptación.** Cambiar el orden, borrar una parada, reiniciar y recuperar la ruta autorizada. En una ruta cuya segunda parada ha desaparecido se puede llegar a la tercera. Al borrar preferencias se elimina la ruta personal.

### A07 Preguntas sobre un lugar

- **Interacción.** Ofrecer «¿Qué estoy viendo?», «¿Qué ha pasado aquí?» y «¿Qué mercado puedo consultar?». Responder primero con texto breve y fuentes. La narración es voluntaria. Para temas sin cobertura, explicar qué falta y ofrecer la lista disponible.
- **Datos.** A03, P06 y P08. Componer la respuesta con descripciones verificadas del catálogo, fechas de eventos y relaciones válidas. Preparar transcripción. En M4, P09 podrá reformular el guion tras validar las afirmaciones.
- **Fallos.** Sin hechos recientes, ofrecer únicamente contexto geográfico. Si cambia un dato mientras se prepara la pieza, descartar el guion. Respetar las restricciones de audio y redistribución.
- **Aceptación.** Probar un lugar con y sin noticias y otro sin relación financiera. La respuesta muestra el alcance correcto, cada cifra tiene procedencia y el mando detiene el audio al salir.

## M4 · Pasado y presente

### A08 Explorar otra fecha

- **Interacción.** «Fecha» entra en una vista con año o intervalo destacado. La cruceta recorre cortes publicados. «Volver a hoy» restablece la selección actual. Permitir comparar dos cortes de un mismo lugar.
- **Dependencias.** Catálogo geográfico versionado, fuentes históricas autorizadas, periodos de vigencia por geometría y archivo de observaciones. Primer experimento acotado a una región con dos mapas fechados y revisados. Mostrar cómo se trataron cambios de nombre, fronteras y disputas.
- **Fallos.** Ocultar cotizaciones actuales y noticias en directo durante la vista histórica. No extrapolar un límite territorial a otra época. Si solo existe un corte, mostrar su fecha y desactivar la comparación.
- **Aceptación.** Al cambiar de año, geometrías, rótulos, sucesos y observaciones pertenecen al corte elegido o indican ausencia de cobertura. Ninguna alerta actual interrumpe el recorrido. Salir recupera la vista anterior tras revalidar datos.

## Procedencia cartográfica

La [maqueta](../design/pantalla.svg) emplea una proyección ortográfica de las [costas 1:110 millones de Natural Earth](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/) a partir de [este fichero](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson) (objeto Git `04811d72fff2701ec67587e30ad8942675b511e3`). El conjunto está en [dominio público](https://www.naturalearthdata.com/about/terms-of-use/). Es una ilustración de escala mundial.

Para el futuro catálogo evaluar [localidades](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-populated-places/) y [países](https://www.naturalearthdata.com/downloads/110m-cultural-vectors/110m-admin-0-countries/). Natural Earth usa por defecto una representación de facto. Documentar la versión, las excepciones y el tratamiento de límites disputados antes de activar la capa política.
