# Cómo validar Meridian TV

Last updated: 2026-12-18

[Índice](../README.md) · [Plan de entregas](roadmap.md) · [Preparar la LG y el paquete](platform/webos.md)

**Estado inicial • Todo pendiente.** Las metas y los resultados esperados de este documento son propuestas. No hay mediciones de televisor, resultados de ejecución ni certificación de compatibilidad. La matriz cubre los 32 requisitos de [experiencia](features/experience.md), [Atlas](features/atlas.md), [Pulse](features/pulse.md) y [Ticker](features/ticker.md).

## M0 · Ensayo de capacidad en LG

Usar un paquete local de prueba con mapa, marcadores, panel de detalle y franja en movimiento. Fijar datos y reloj. Registrar las series por equipo, firmware y perfil gráfico. Probar primero en simulador para detectar problemas de entrada y repetir en el televisor con el mando físico. La decisión sobre el renderizado depende de este último.

| Caso | Método | Meta propuesta en la LG |
|---|---|---|
| LG01 · Arranque | Cerrar el proceso por completo entre 20 aperturas. Con la red desactivada, filmar desde la confirmación de apertura hasta el primer foco visible que admita una flecha. Separar el tiempo interno desde el inicio de JS para diagnosticar demoras. | p95 inferior a 4 s. Un arranque sin foco bloquea la entrega. |
| LG02 · Entrada | Grabar a 120 fotogramas/s o más, en el mismo plano, mando y pantalla. Medir desde la pulsación física hasta el primer cambio visible en 100 pulsaciones individuales, repartidas entre cruceta, OK y Atrás. Anotar aparte eventos perdidos y dobles. | p95 de 120 ms o menos. Cero pulsaciones perdidas o dobles. |
| LG03 · Giro | Medir intervalos entre fotogramas **dibujados** mientras gira el globo, con la franja activa. Agrupar en ventanas consecutivas de 5 s. Contrastar el contador con vídeo de pantalla para detectar cuadros repetidos. | Objetivo de 30 fps. Dos ventanas seguidas con p95 superior a 40 ms en cada una activan la reducción de calidad. Repetir en el perfil inferior y aplicar el [orden de degradación](platform/webos.md) hasta estabilizar la escena o pasar a 2D. |
| LG04 · Estabilidad | Ejecutar 60 min con diez salidas a Inicio y retornos. Alternar giros y fichas. Contar solicitudes, manejadores activos y memoria al volver al mismo punto. Repetir desde M3 con el modo ambiental. | Cero cierres imprevistos y una sola secuencia de refresco por fuente. Investigar aumentos sostenidos de memoria antes de aprobar. En segundo plano, sin animación, audio ni consultas nuevas. |
| LG05 · Pérdida de capacidad | Probar arranque sin WebGL, fallo de textura, pérdida del contexto con ficha abierta y fallo de mapa 2D. Repetir el salto entre secciones con cruceta y, si está disponible, Magic Remote. | Sigue disponible la lista con el mismo lugar, foco y navegación de regreso. Anotar el máximo perfil estable demostrado. La aprobación en 2D deja el 3D pendiente. |

Calcular p95 ordenando los tiempos y tomando el elemento en posición `ceil(0,95 × n)`, contando desde uno. Corresponde al 19.º arranque y a la 95.ª pulsación de las series ordenadas. Conservar también el máximo y los fallos. Si la precisión de la grabación no permite decidir cerca de un umbral, repetir con mayor resolución temporal. Repetir LG01–LG05 con la compilación candidata antes de declarar compatibilidad.

## M1 · Demostración local

Conectar el mando, desconectar la red y usar el [ejemplo de Japón](examples/japon.json) para el recorrido principal. Preparar por separado los casos límite. Comprobar la marca de demostración en cada salto.

| Caso | Requisitos | Acción y resultado esperado |
|---|---|---|
| Q01 | X01, X03 | Recorrer todas las acciones con cruceta, mantener OK y alternar con puntero. Debe quedar un solo foco y una sola activación. Repetir a 2,5 y 3,5 m con texto al 125 %, movimiento reducido y silencio. Medir contraste mínimo de 4,5:1 en texto y 3:1 en foco. |
| Q02 | A01, A02 | Cruzar el antimeridiano y buscar «Tokyo», «Tokio» y «Cartagena». Los dos primeros resuelven al mismo lugar. El último permite elegir país. Repetir con mapa plano y con catálogo sin mapa. |
| Q03 | X02, A03, P02, T02 | Abrir el comunicado desde Japón y saltar a EUR/JPY. Atrás dos veces restaura el botón original si se accedió directamente. Pasando por la lista son tres pulsaciones. Inyectar una actualización entre saltos y comprobar que la cifra se renueva sin mover la cámara. |
| Q04 | P01, P02, T02 | Filtrar hasta vaciar la lista y quitar filtros. Un sismo sin vínculo financiero solo proporciona contexto geográfico. Un evento global sin geometría carece de marcador. Descartar vínculos vencidos y noticias sin fuente. |
| Q05 | T01 | Recorrer tres instrumentos de prueba. Al enfocar la franja, la rotación se detiene. Retirar primero la referencia y después el valor. Desaparece la variación y luego se muestra «Sin datos», nunca un cero inventado. |

## M2 · Primeros datos reales

Probar los adaptadores con entradas controladas y reloj fijo antes de contrastar observaciones con los originales de [USGS y BCE](data.md). Registrar identidades y fechas de consulta. Si falta acceso autorizado a una fuente, indicar «Bloqueado» para esa comprobación.

| Caso | Requisitos | Acción y resultado esperado |
|---|---|---|
| Q06 | A04, P03 | Inyectar 200 puntos, 20 coincidentes, y un caso con coordenadas `[140, 35, 12]`. Verificar 35° N, 140° E y 12 km. Comparar los identificadores visibles con la lista tras agrupar, cambiar de hemisferio y filtrar fechas. |
| Q07 | A05 | Adelantar doce horas la iluminación en el ecuador. El lado iluminado se invierte aproximadamente. Una textura ausente deja visibles las costas y la selección. |
| Q08 | P04, P05 | Reordenar tres veces el mismo lote de sucesos. Conservar orden final y foco. Enviar magnitud 5,2, duplicado, revisión a 5,0 con alias y dato antiguo. Debe quedar una ficha corregida. Retirarla y verificar que el dato antiguo no la repone. |
| Q09 | T03, T04 | Contrastar dos fechas oficiales y probar aparte 1,1000 → 1,1110 con resultado +1,00 %. Revisar 7, 30 y 90 días con festivo, omisión y rectificación. El cursor visita solo datos presentes y los extremos coinciden con el resumen. |
| Q10 | X04 | Cambiar zona horaria cerca de medianoche sin desplazar la fecha diaria del BCE. Reiniciar como invitado, luego con consentimiento, simular escritura fallida y borrar preferencias. Solo persiste lo autorizado hasta el borrado. |
| Q11 | X05, P03, T03 | Alternar respuesta vacía, parcialmente inválida, ilegible y fallo de red para una fuente cada vez. La otra conserva su estado. Adelantar el reloj hasta caducidad y volver a conectar. Verificar una sola revalidación por fuente y separación total de demostración y datos reales. |

## M3 · Ampliaciones independientes

Evaluar cada incorporación con sus permisos y dependencias, manteniendo M1 y M2 como regresión. Una fuente sin permiso debe permanecer desactivada.

| Caso | Requisitos | Acción y resultado esperado |
|---|---|---|
| Q12 | A06, A07 | Reordenar una ruta y retirar una parada intermedia. Llegar a la siguiente y preguntar por una región sin noticias. La respuesta se limita a hechos disponibles. Salir detiene el sonido. |
| Q13 | P06, P08 | Usar una misión aplazada y una declaración con fecha efectiva posterior. Contrastar texto, subtítulos y relato de hasta 30 s. Una rectificación durante la locución cancela la versión anterior. |
| Q14 | P07, T07 | Aplicar dos reglas al mismo hecho. Solo se muestra un aviso. Con umbral 100 y serie 99, 100, 101, 101, 102, 99, 101 deben producirse dos cruces al alza. Al regresar de Inicio no se reproducen avisos acumulados. |
| Q15 | T05, T06 | Añadir dos cotizaciones de símbolo idéntico y plazas distintas. Cambiar orden, reiniciar y revocar permisos de una. Mantener la otra y su estado de sesión. El favorito retirado nunca apunta al emisor equivocado. |
| Q16 | X06, X07 | Durante LG04 verificar que el recorrido regresa pausado y no expone datos privados. En un resumen de tres piezas medir hasta 90 s de reproducción. Saltar dos veces y retirar una pieza sin solapar audio ni reproducir material retirado. |

## M4 · Experimentos opcionales

Mantener cada opción desactivada hasta resolver sus propios riesgos. Repetir el caso al cambiar de proveedor, conjunto histórico o modelo generativo.

| Caso | Requisitos | Acción y resultado esperado |
|---|---|---|
| Q17 | A08 | Comparar dos cortes fechados de una región y otro sin cobertura. Ninguna observación actual entra en una escena histórica. Volver a hoy revalida el contexto original. |
| Q18 | P09 | Alterar fecha, unidad, fuente, negación y relación causal en guiones separados. Cada guion inválido debe bloquearse antes del audio, registrar el motivo y ofrecer una plantilla verificable. |
| Q19 | T08 | Usar dos monedas y una posición sin precio. Verificar dos subtotales y una exclusión. Salir, ocultar y activar modo ambiental en ensayos independientes. Buscar importes ficticios en primer fotograma de retorno, almacenamiento, tráfico y registros. Cualquier exposición impide activar la función. |

## Registro y decisión

Cada ejecución deberá identificar **caso, revisión de Git, paquete, entorno, perfil gráfico, conjunto de entrada, instante de prueba, resultado esperado, resultado observado y evidencia**. Marcar cada fila como pendiente, superada, fallida o bloqueada. Para repetir un defecto, conservar la secuencia exacta de teclas y datos sintéticos. Excluir credenciales, identificadores privados e importes personales.

Un fallo de navegación, una cifra simulada marcada como real, una retirada ignorada o una filtración de datos impiden publicar el alcance afectado. Desactivar la función problemática y repetir las pruebas de las rutas restantes antes de reducir el alcance de una entrega. Registrar por separado la evidencia de simulador y la de cada equipo físico.
