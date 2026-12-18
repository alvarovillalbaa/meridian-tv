# Ticker · Mercados desde el mapa

Last updated: 2026-12-18

[Meridian TV](../../README.md) · [Plan de entregas](../roadmap.md) · [Datos y fuentes](../data.md)

**Objetivo.** Al explorar una región, el espectador podrá consultar un indicador, entender qué mide y volver al lugar o al acontecimiento que estaba viendo. La primera serie real propuesta es el cambio de referencia EUR/USD del Banco Central Europeo (BCE). El producto será informativo, sin operaciones de compra o venta.

**Ejemplo simulado en M1.** Desde Japón en Atlas, abrir «Mercados de la región», elegir EUR/JPY y consultar la variación ficticia frente al día anterior. Desde la ficha se podrá abrir en Pulse «La referencia del yen». La etiqueta «El comunicado de prueba menciona el par EUR/JPY» explica el enlace. La coincidencia por sí sola no permite atribuir la variación a esa decisión.

## Plan por funcionalidad

### T01 Franja de mercados y ficha

**M1 · Demostración local.** Al enfocar la franja, detener su rotación. Izquierda y derecha cambian de instrumento, OK abre la ficha y Atrás devuelve el foco al mismo elemento. Mantener la franja quieta con movimiento reducido y ocultarla durante la narración a pantalla completa.

- **Datos y dependencias.** Preparar una divisa, una acción y un índice ficticios, con identificador estable, nombre, valor, unidad, fuente y fecha. Marcar franja y ficha como «Demostración». Mostrar el sentido de la variación con signo y texto, además del color.
- **Si falla.** Sin valor válido, indicar «Sin datos». Sin referencia comparable, conservar el valor y omitir la variación. Nunca completar con cero.
- **Aceptación.** Con la TV sin conexión, recorrer las tres fichas solo con la cruceta, OK y Atrás. Una actualización simulada no mueve el foco. El lector puede distinguir puntos, moneda y unidades por euro desde la franja.

### T02 Relaciones entre mercados, lugares y acontecimientos

**M1 · Demostración local.** Añadir «Ver en Atlas» y «Ver en Pulse» a la ficha cuando haya enlaces documentados. Mostrar el motivo antes de saltar. Conservar el lugar, la cámara, la selección y el intervalo para volver con Atrás.

| Relación | Evidencia necesaria | Etiqueta de ejemplo |
|---|---|---|
| Divisa y región | Catálogo de territorios que usan esa moneda, con fecha de vigencia | Moneda de la región |
| Acción y plaza | Identificador de la cotización y sede de la bolsa correspondiente | Cotiza aquí |
| Índice y región | Cobertura definida por el administrador del índice | Universo del índice |
| Acontecimiento e instrumento | La fuente menciona explícitamente al emisor, índice o moneda. Revisar la coincidencia entre entidades | Emisor mencionado |

- **Datos y dependencias.** T01, catálogo de Atlas y fichas de Pulse. Vincular `instrumentId` con `placeId` o `eventId`, guardando tipo de relación, fuente y vigencia. Si una divisa cubre varios países, ofrecer una lista en vez de asignarle una capital arbitraria.
- **Si falla.** Ocultar enlaces sin evidencia, ambiguos o vencidos. La cercanía geográfica, la coincidencia horaria y una caída simultánea nunca bastan para enlazar una noticia.
- **Aceptación.** Con dos noticias del mismo día, una sobre el emisor y otra sobre una tormenta cercana, enlazar solo la primera. Tras dos saltos y dos pulsaciones de Atrás se recupera la vista original. Sin noticias relacionadas el indicador sigue disponible.

### T03 Primera referencia verificable de divisas

**M2 · EUR/USD.** En la ficha se leerá «1 EUR = … USD», «Referencia diaria BCE», la fecha de observación y la variación frente a la publicación anterior. OK sobre «Fuente» mostrará el origen y la fecha de consulta por separado.

- **Datos y dependencias.** El adaptador de servidor leerá la [serie diaria EXR.D.USD.EUR.SP00.A](https://data.ecb.europa.eu/data/datasets/EXR/EXR.D.USD.EUR.SP00.A) mediante la [API de datos del BCE](https://data.ecb.europa.eu/help/api/data). Validar divisa, denominador EUR, frecuencia diaria, fecha y valor decimal positivo. Ordenar por fecha y sustituir las revisiones en vez de duplicarlas.
- **Calendario.** El [BCE publica los tipos](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.es.html) habitualmente hacia las 16:00 CET en días laborables salvo cierres de TARGET. Consultar desde el servidor según ese calendario y compartir la respuesta entre televisores. La hora prevista no acredita la hora efectiva de publicación. Guardar la fecha en `observedOn`, sin fabricar un instante `observedAt`. Separar la consulta `fetchedAt` del límite de vigencia `expiresAt`.
- **Si falla.** Si falta la publicación esperada, mostrar «Pendiente de actualización» junto a la última fecha válida. Un error de red añade «Sin conexión». Sin copia válida, ocultar valor y variación. No rellenar festivos ni presentar esta serie como cotización en directo.
- **Aceptación.** Contrastar dos fechas con la tabla oficial. En una prueba sintética, pasar de 1,1000 a 1,1110 USD por euro produce +1,00 % mediante `100 × (actual / anterior − 1)`. El domingo conserva el dato del viernes si fue el último día de publicación. Una revisión del viernes sustituye el valor y recalcula el porcentaje.
- **Atribución.** Identificar al BCE como fuente y señalar «Variación calculada por Meridian TV». Revisar las [condiciones de reutilización del BCE](https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.es.html) antes de distribuir los datos o introducir una suscripción. Ampliar a EUR/JPY y EUR/GBP tras repetir la validación por serie.

### T04 Gráfico histórico legible desde el sofá

**M2 · Serie diaria.** Elegir 7, 30 o 90 días con la cruceta. OK entra en el gráfico, izquierda y derecha recorren observaciones y Atrás devuelve el foco al intervalo. Ofrecer un resumen textual con fechas, valores de ambos extremos y cambio porcentual.

- **Datos y dependencias.** T03 y su histórico con las mismas unidades. Usar días naturales hasta la última fecha observada, ordenar los puntos en el eje temporal y calcular los extremos a partir de las observaciones presentes. Mantener el tiempo real entre fechas.
- **Si falla.** Una publicación esperada ausente corta la línea. Con una sola observación mostrar el punto y su fecha, sin porcentaje. Con cero observaciones ofrecer ampliar el intervalo. Una serie constante mantiene una escala legible.
- **Aceptación.** Probar una semana con festivo, una omisión inesperada y una corrección. El cursor visita una vez cada observación existente. El resumen coincide con los puntos extremos después de la corrección. No se inventan precios durante el fin de semana.

### T05 Acciones, índices y estado de sesión

**M3 · Condicionada a permisos.** Permitir escoger mercado y abrir un valor por nombre con el mando. Mostrar la plaza o el administrador, la moneda o los puntos, el momento del último dato y la base de comparación. Separar sesión, tipo de dato y vigencia.

| Dimensión | Estados de interfaz previstos |
|---|---|
| Sesión | Abierta, cerrada, suspendida, desconocida o no aplicable |
| Tipo de dato | Referencia diaria, cierre, diferido con su demora documentada o tiempo real autorizado |
| Vigencia | Al día según calendario, pendiente de actualización o sin datos |

- **Datos y dependencias.** T01 y T04. Resolver una cotización por identificador y mercado, un índice por administrador y serie. Exigir calendario, zona horaria, ajustes y referencia comparable del proveedor. Para acciones, omitir la variación si una operación corporativa rompe la comparación con el cierre anterior.
- **Permisos.** Registrar para cada fuente si permite visualización en TV, redistribución, conservación, generación de gráficos y alertas. [Euronext distingue el uso interno de la redistribución](https://www.euronext.com/en/data/pricing-specs-agreements/data-agreements-types), incluso para datos diferidos. Es un ejemplo de revisión, sin proveedor contratado. Mantener desactivado cada uso pendiente de autorización.
- **Si falla.** Con calendario desconocido no inferir que la sesión está abierta. Si caducan los derechos, retirar la serie afectada y su copia según las condiciones pactadas. El resto de Ticker continúa.
- **Aceptación.** Probar dos empresas con el mismo símbolo en bolsas distintas, cierre anticipado, cambio de hora, suspensión y una licencia revocada. Una sesión abierta puede mostrar un precio diferido. Al cerrar, la hora de consulta nunca sustituye a la del último dato.

### T06 Seguimiento personal

**M3 · Lista local.** OK sobre la estrella añade o retira un instrumento. En «Editar lista», seleccionar un elemento, moverlo con la cruceta y confirmar con OK. Atrás descarta el cambio pendiente.

- **Datos y dependencias.** Catálogo de T03 y, cuando proceda, T05. Guardar identificadores y orden solo en el dispositivo con consentimiento. Permitir ocultar la lista en modo ambiental y borrar preferencias.
- **Si falla.** Si el almacenamiento no está disponible, avisar de que la lista durará esta sesión. Un instrumento retirado queda marcado «No disponible», sin reasignarlo a otro con el mismo símbolo.
- **Aceptación.** Añadir dos veces el mismo instrumento deja una entrada. Tras reiniciar con persistencia activa se conserva el orden. Después de borrar la lista, reiniciar no recupera favoritos.

### T07 Avisos de umbral durante la sesión

**M3 · Primer plano.** Elegir «Supera» o «Baja de», ajustar el umbral con el mando y confirmar unidad y frecuencia. Mostrar un aviso discreto que no cambie el foco. Permitir desactivarlo desde la ficha.

- **Datos y dependencias.** T03 o T05 con permiso de cálculo. Evaluar solo observaciones nuevas, válidas y vigentes del mismo instrumento. «Supera» exige un paso de un valor menor o igual al umbral a otro estrictamente mayor. Invertir la regla para «Baja de».
- **Si falla.** Pausar al ocultar la app, perder conexión o cambiar de unidad. Al volver, establecer una nueva referencia sin reconstruir avisos pasados. No prometer ejecución en segundo plano.
- **Aceptación.** Con umbral 100 y secuencia 99, 100, 101, 101, 102 aparece un solo aviso. Una nueva caída a 99 y subida a 101 genera un segundo aviso. Repetir una publicación o corregirla sin avanzar de fecha no dispara otro aviso diario.

### T08 Cartera privada opcional

**M4 · Exploración.** Activación explícita desde ajustes. Permitir introducir cantidades manuales y consultar una valoración por moneda durante la sesión. Ocultar los importes al abrir la ficha y requerir OK en «Mostrar». No conectar intermediarios ni pedir credenciales financieras.

- **Datos y dependencias.** T05 y revisión de privacidad para pantalla compartida. Multiplicar cantidades por precios comparables, indicar sus fechas y separar subtotales por moneda. Mantener posiciones solo en memoria local. Excluirlas de peticiones, registros, métricas, notificaciones y modo ambiental.
- **Si falla.** Una posición sin precio se marca «Sin valorar». Mostrar cuántas quedan fuera del subtotal. Al salir, ocultar la aplicación o pasar a modo ambiental, borrar las cantidades y limpiar la vista.
- **Aceptación.** Con dos posiciones en monedas distintas y una tercera sin precio se ven dos subtotales y una exclusión. Al reanudar, verificar que no reaparecen importes ni siquiera durante el primer fotograma. Comprobar con datos ficticios que las cantidades están ausentes del tráfico y del almacenamiento persistente.
