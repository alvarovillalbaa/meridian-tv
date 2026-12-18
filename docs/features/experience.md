# Una pantalla, tres formas de explorar

Last updated: 2026-12-18

[Meridian TV](../../README.md) · [Atlas](atlas.md) · [Pulse](pulse.md) · [Ticker](ticker.md) · [Pruebas](../qa.md)

![Diseño de una noticia económica ficticia en Japón, con acceso a Ticker y a Atlas](../design/pantalla.svg)

**Plano de interfaz de 1920 × 1080.** El globo conserva el lugar, la columna derecha explica lo seleccionado y la franja inferior permite consultar otra serie. La pestaña subrayada indica la sección. El botón sólido indica qué ocurrirá al pulsar OK. La etiqueta de demostración permanece visible durante todo el ejemplo. [Contenido sintético de la pantalla](../examples/japon.json).

## M1 · Interacción básica

### X01 Inicio y navegación compartida

La primera apertura local muestra Atlas con el foco en «Lugares». Después de M2 la edición conectada debe poder arrancar con el catálogo local aunque se interrumpa una fuente. La demostración será un modo separado que se elige explícitamente al disponer de datos reales.

| Zona con foco | Cruceta | OK | Atrás |
|---|---|---|---|
| Pestañas | Izquierda y derecha preseleccionan. Abajo devuelve al panel activo | Activa la sección y conserva el lugar | Devuelve al contenido o delega en LG desde la raíz |
| Panel principal | Arriba y abajo recorren opciones. Desde el primer elemento se sube a pestañas y desde el último se baja a la franja | Abre la acción indicada | Cierra el nivel o devuelve a la vista anterior |
| Panel de detalle | Recorrer acciones visibles, con izquierda y derecha entre botones contiguos | Abre el destino y recuerda el botón | Cierra el detalle |
| Globo en exploración | Desplaza la cámara | Inspecciona la selección | Devuelve el foco a «Explorar» |
| Franja inferior | Izquierda y derecha cambian de serie. Arriba recupera el último control | Abre Ticker en esa serie | Devuelve al panel de origen |
| Menú, teclado o gráfico | Recorrido interno hasta confirmar o salir | Confirma o inspecciona | Cierra solo esa capa |

- **Dependencias.** Un solo gestor de entrada y un registro de controles visibles. «Ajustes» y «Fuentes» aparecen entre las acciones del panel principal. El puntero es opcional. Al moverlo y pulsar la cruceta sucesivamente debe quedar un único foco.
- **Si falla.** Si desaparece un control, escoger el vecino disponible y después el título o acción principal de la sección. Mantener el foco dentro de un cuadro abierto. No usar hover, pulsación larga ni rueda como única vía.
- **Aceptación.** Llegar a todos los controles con las cuatro flechas, OK y Atrás. Mantener OK no repite acciones. La persona puede salir del mapa o del gráfico sin seleccionar nada.

### X02 Conservar el contexto al saltar entre secciones

El estado incluye sección, modo, lugar, evento, instrumento, posición de cámara, filtros, intervalo de gráfico y clave del foco. Cada navegación confirmada guarda una instantánea ligera de la vista anterior. Los refrescos de datos y el movimiento del foco no crean entradas de historial. Al elegir una pestaña global se inicia una nueva raíz de sección y se mantiene el lugar si procede.

1. Elegir **Japón** en Atlas. «Acontecimientos» abre los sucesos relacionados.
2. En Pulse, abrir **La referencia del yen**. El texto explica la vinculación al par EUR/JPY. **Ver en Ticker** abre su ficha de demostración.
3. **Atrás** recupera el botón «Ver en Ticker». Otra pulsación recupera la lista y la siguiente devuelve la ficha de Japón. Si se abre el comunicado directamente desde una tarjeta destacada del lugar, se omite la lista.
4. Repetir con un sismo. Las acciones se reducen a mapa y fuente, salvo que exista una referencia financiera independiente y comprobable.

- **Dependencias.** A03, P02 y T02 comparten el [contrato de vínculos](../data.md). «Ver todo el mundo» quita el filtro regional y lo anuncia. La franja general se identifica como global cuando no está filtrada.
- **Si falla.** Una ficha retirada permite volver al origen. Al recuperar una vista, revalidar su contenido. No restaurar la cifra antigua ni ejecutar acciones pendientes.
- **Aceptación.** Los dos caminos recuperan su propia secuencia de foco, incluso tras perder el mapa 3D. Una actualización intermedia conserva el lugar y muestra la revisión más reciente. Repetir saltos cíclicos sin crecimiento indefinido de memoria.

### X03 Lectura, movimiento y accesibilidad

- **Diseño.** En el lienzo FHD reservar inicialmente márgenes de 88 px a los lados y 54 px verticales. Cuerpo de 34–40 px, etiquetas desde 26 px, titular de 64–84 px. Limitar a dos acciones primarias simultáneas. Los textos extensos abren una página con desplazamiento. Revisar a 2,5 y 3,5 metros. Son metas de diseño ajustables tras la prueba física.
- **Interacción.** Ajustes de texto ampliado, contraste alto, movimiento reducido, pausa y subtítulos. Con texto ampliado, sustituir la franja de tres elementos por uno y apilar botones. Usar símbolos, texto y signo para diferenciar datos. Mantener nombres accesibles, orden de lectura y alternativa textual al lienzo.
- **Si falla.** Ante recortes, priorizar valor, unidad, fecha y procedencia por delante de elementos decorativos. Ningún efecto puede ser necesario para entender un cambio.
- **Aceptación.** Verificar contraste objetivo mínimo de 4,5:1 en texto y 3:1 en foco frente al fondo adyacente. Aumentar texto al 125 %, silenciar el sonido, activar movimiento reducido y completar X02. Verificar por separado el lector de pantalla disponible en el televisor.

## M2 · Confianza y preferencias

### X04 Preferencias en una pantalla compartida

- **Acciones.** Desde Ajustes, escoger vista de entrada, idioma inicial español, visualización horaria local o UTC, regiones y temas seguidos. Prever opción de inglés en M3. Ofrecer «Recordar en esta TV» desactivado inicialmente, perfil de invitado y «Borrar mis preferencias» con confirmación.
- **Datos.** Versión del formato, identificadores, orden y ajustes visuales. Usar almacenamiento local solo si la prueba en webOS confirma que está disponible. Ajustar formatos de fecha y decimal sin convertir una observación diaria en un instante. No pedir cuentas ni ubicación precisa.
- **Fallos.** Con datos corruptos, recuperar valores iniciales y conservar la capacidad de borrar. Si falla la escritura, mostrar «Solo esta sesión». No guardar importes, posiciones ni la actividad de navegación.
- **Aceptación.** Cambiar UTC a hora local junto a un cambio de día sin alterar fechas de observación. En modo invitado, reiniciar sin preferencias nuevas. Tras confirmar borrado desaparecen favoritos, reglas y ajustes persistentes.

### X05 Fuentes, antigüedad y desconexión

- **Acciones.** La ficha muestra fuente y fecha. OK en «Fuente» abre procedencia, cobertura, última consulta válida, hora de actualización en origen si existe y referencia legible. Ofrecer «Reintentar» y cierre con Atrás. En M3 permitir QR opcional que abra solo la URL pública original aprobada.
- **Datos.** Calcular por fuente los estados del [contrato de datos](../data.md). Mantener separados los datos del proveedor y los cálculos de Meridian. Indicar «Demostración» tanto en la vista inicial como en cualquier detalle local simulado.
- **Fallos.** No mostrar una pantalla de error global si falla un solo canal. Ante reloj local incoherente, presentar fechas absolutas y suspender avisos. Reintentar una sola consulta compartida y respetar los tiempos de espera del servidor.
- **Aceptación.** Con USGS fuera de servicio, la serie del BCE conserva su estado independiente. Cambiar a demostración requiere una acción explícita. Los datos simulados desaparecen de todas las secciones al salir de ella.

## M3 · Experiencia continua

### X06 Modo ambiental

- **Acciones.** «Recorrido automático» alterna, mientras la aplicación esté visible, vistas de lugares, titulares y mercados autorizados cada 30 segundos. Sin audio por defecto. Desde ajustes elegir duración, categorías y visibilidad de la franja. OK pausa y muestra «Abrir ficha». Una dirección detiene el recorrido y devuelve el control. Atrás termina el modo.
- **Dependencias.** X03–X05, A05 y lista de contenidos elegibles. Ocultar preferencias privadas y excluir la cartera. Con movimiento reducido, ofrecer cambio por corte o una pantalla fija. Respetar suspensión y salvapantallas.
- **Fallos.** Omitir fichas vencidas o retiradas. Si no queda contenido actual, mostrar geografía local fechada. No acumular saltos mientras la app esté oculta ni reanudar audio automáticamente.
- **Aceptación.** Durante una hora de prueba nunca aparecen datos privados ni dos audios simultáneos. Una pulsación interrumpe el ciclo sin activar accidentalmente un botón. Tras volver desde Inicio permanece pausado.

### X07 Resumen del día

- **Acciones.** «Mi resumen» ofrece una cola de hasta cinco piezas que combina sucesos, lugares y mercados del ámbito elegido. Indicar cobertura y duración antes de iniciar. Permitir avanzar, retroceder, pausar, abrir el origen y volver al punto anterior.
- **Datos.** P05, P08 y T04. Componer en el cliente con material aprobado. Separar hechos de variaciones financieras, identificar cada fecha y agrupar por tema. La narración por IA de P09 es opcional en M4.
- **Fallos.** Si se retira una noticia, cancelar el segmento. Si faltan piezas, acortar el resumen y explicitar la cobertura. Nunca rellenar con ejemplos ficticios.
- **Aceptación.** Una edición con tres piezas dura como máximo 90 segundos de reproducción de contenido. Saltar dos veces no deja audio anterior. Cerrar una fuente devuelve a la misma pieza si sigue vigente.
