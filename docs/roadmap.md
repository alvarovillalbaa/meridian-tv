# Plan de entregas

Última actualización · 26 de diciembre de 2026

[Índice](../README.md) · [Arquitectura](architecture.md) · [Guía de webOS](platform/webos.md) · [Matriz de pruebas](qa.md)

**Estado 0.4.0.** La versión local incorpora los diez bloques funcionales de M3 y los tres experimentos de M4. La [verificación de la versión](verification.md) recoge las pruebas parciales y los límites de cada bloque. Quedan pendientes la aceptación en la LG, el servicio HTTPS desplegado y las fuentes con licencia. La narración asistida requiere un clasificador local y aprobación editorial. La cartera solo admite pruebas ficticias en la demostración.

## M0 · Resolver el riesgo de hardware

| Orden | Trabajo concreto | Evidencia para continuar |
|---|---|---|
| 01 | Identificar modelo, versión, SDK y firmware. Preparar CLI, simulador e instalación de desarrollo | Ficha del equipo anonimizada y primer IPK de prueba que arranca sin red |
| 02 | Construir una escena de prueba con mapa de costas, panel HTML, franja, mando, 200 marcadores sintéticos y alternativa plana | Medidas LG01–LG03 por perfil, vídeo breve del mando y decisión de calidad |
| 03 | Ensayar pérdida de WebGL, retorno desde Inicio, sesiones largas, almacenamiento y acceso HTTPS desde el paquete | LG04–LG05, estado del soporte local y prueba de conectividad sin claves |
| 04 | Seleccionar perfil inicial y documentar límites | Con 3D estable, usar globo. Si solo pasa 2D, continuar en plano y registrar el globo como pendiente. Si tampoco funciona el mando o el arranque, corregir antes de avanzar |

**Primera tarea de desarrollo.** Preparar la escena de prueba y empaquetarla conforme a [webOS](platform/webos.md). Debe poder alternar entre el globo y el mapa plano con el mismo lugar seleccionado. Medir antes de invertir en texturas de alta resolución, datos de pago o locución.

## M1 · Una historia de principio a fin

1. Crear la estructura local con navegación, estilos y catálogos de demostración. Implementar fichas mínimas antes de conectar los saltos entre módulos.
2. Probar la selección de Japón, el acceso directo a la noticia del yen y la consulta de EUR/JPY. Añadir la ruta inversa y el caso del sismo sin enlace a Ticker.
3. Ampliar el catálogo al mínimo de doce lugares. Completar la prueba sin red, con movimiento reducido y en el perfil gráfico elegido.

**Salida.** Paquete local reproducible, versión identificada, captura de la ruta completa y Q01–Q05 aprobadas en el televisor identificado. El modo de demostración es visible en todo momento.

## M2 · Primera edición conectada

1. Implementar el contrato común, los estados de fuente y la separación de modos. Validar permisos de cada fuente antes de activarla.
2. Integrar de forma independiente los sismos del último día y EUR/USD de referencia. Probar el histórico y las correcciones con reloj fijo. Cada origen debe poder fallar sin inutilizar el otro.
3. Incorporar capas, luz solar y preferencias. Si una textura o recurso no supera evaluación de derechos y rendimiento, conservar la cartografía básica y anotar el alcance pendiente.
4. Probar interrupción de red, vuelta desde Inicio y recuperación de copias. Revisar visualmente con el mando en la LG.

**Salida.** Q06–Q11 y regresión de M1 superadas para el alcance activado. Contrastar dos fechas reales con el BCE y eventos con el boletín USGS. Si solo se dispone de una fuente autorizada, identificar la prueba como parcial. No se exige que existan relaciones financieras con un sismo.

## M3 · Ampliaciones por bloques

| Bloque | Depende de | Decisión de entrega |
|---|---|---|
| Rutas, lugares guardados y modo ambiental | Preferencias, cámara estable y ciclo de vida | Verificar privacidad en pantalla compartida, retorno pausado y una hora sin cierres |
| Noticias temáticas, relatos y resumen | Fuentes autorizadas, atribución, revisiones y derechos de audio | Publicar canal por canal. Empezar con texto y plantillas. Permitir consulta sin sonido y retirada de versiones obsoletas |
| Acciones, índices y listas | Identidad de mercado, licencia y calendario | Mantener solo referencias autorizadas mientras se negocia cada uso |
| Avisos | Fuente vigente y regla local explícita | Activar en primer plano tras probar deduplicación, cruce y reconexión |

**Salida.** Q12–Q16 según los bloques habilitados. Repetir las pruebas de las fases anteriores. Una disponibilidad limitada de mercados no bloquea la exploración geográfica.

## M4 · Experimentos separados

- **Historia.** Comparar dos cortes documentados de una región. Abandonar si no es posible distinguir fechas, derechos y cambios de frontera.
- **IA.** Comparar resúmenes asistidos con plantillas. Una cifra inventada, una referencia inexistente o una inferencia causal sin evidencia bloquea la activación del experimento.
- **Cartera.** Probar únicamente con cantidades inventadas y cálculo local. No activar si el televisor no puede garantizar que los importes desaparezcan al ocultar la app.

**Salida.** Q17, Q18 y Q19 se aprueban por separado. Ningún experimento es requisito para publicar una versión anterior.

## Índice de funcionalidades y dependencias

Cada enlace lleva al alcance de la ficha. Las dependencias indican qué debe existir al **cerrar** la funcionalidad. En M1, las fichas y la navegación comparten un contrato mínimo de identificadores antes de implementar los saltos recíprocos.

| Fase | Funcionalidad | Depende de | Pruebas |
|---|---|---|---|
| M1 | [X01 Inicio y navegación compartida](features/experience.md#x01-inicio-y-navegación-compartida) | M0 | Q01 |
| M1 | [X03 Lectura, movimiento y accesibilidad](features/experience.md#x03-lectura-movimiento-y-accesibilidad) | X01 | Q01 |
| M1 | [A01 Tierra interactiva y vista alternativa](features/atlas.md#a01-tierra-interactiva-y-vista-alternativa) | M0, X01 | Q02 |
| M1 | [A02 Catálogo, búsqueda y desambiguación](features/atlas.md#a02-catálogo-búsqueda-y-desambiguación) | X01, catálogo | Q02 |
| M1 | [P01 Lista, filtros y ficha](features/pulse.md#p01-lista-filtros-y-ficha) | X01, eventos de prueba | Q04 |
| M1 | [T01 Franja de mercados y ficha](features/ticker.md#t01-franja-de-mercados-y-ficha) | X01, series de prueba | Q05 |
| M1 | [A03 Vuelo, ficha y contexto regional](features/atlas.md#a03-vuelo-ficha-y-contexto-regional) | A01, A02, P01, T01 | Q03 |
| M1 | [X02 Conservar el contexto al saltar entre secciones](features/experience.md#x02-conservar-el-contexto-al-saltar-entre-secciones) | X01, A03, historial | Q03 |
| M1 | [P02 Saltar al lugar o al mercado y volver](features/pulse.md#p02-saltar-al-lugar-o-al-mercado-y-volver) | X02, P01, T01 | Q03, Q04 |
| M1 | [T02 Relaciones entre mercados, lugares y acontecimientos](features/ticker.md#t02-relaciones-entre-mercados-lugares-y-acontecimientos) | X02, P01, T01 | Q03, Q04 |
| M2 | [X04 Preferencias en una pantalla compartida](features/experience.md#x04-preferencias-en-una-pantalla-compartida) | X01, almacenamiento | Q10 |
| M2 | [X05 Fuentes, antigüedad y desconexión](features/experience.md#x05-fuentes-antigüedad-y-desconexión) | X01, contrato de fuentes | Q11 |
| M2 | [P03 Sismos de USGS](features/pulse.md#p03-sismos-de-usgs) | P01, X05, USGS | Q06, Q11 |
| M2 | [P04 Duplicados, rectificaciones y retiradas](features/pulse.md#p04-duplicados-rectificaciones-y-retiradas) | P03, alias y revisiones | Q08 |
| M2 | [P05 Orden estable y explicable](features/pulse.md#p05-orden-estable-y-explicable) | P04, X04 | Q08 |
| M2 | [T03 Primera referencia verificable de divisas](features/ticker.md#t03-primera-referencia-verificable-de-divisas) | T01, X05, BCE | Q09, Q11 |
| M2 | [T04 Gráfico histórico legible desde el sofá](features/ticker.md#t04-gráfico-histórico-legible-desde-el-sofá) | T03, histórico | Q09 |
| M2 | [A04 Capas, agrupación y tiempo](features/atlas.md#a04-capas-agrupación-y-tiempo) | A03, P03–P05, T03 | Q06 |
| M2 | [A05 Día, noche y relieve](features/atlas.md#a05-día-noche-y-relieve) | A01, derechos de imagen | Q07 |
| M3 | [A06 Lugares guardados y rutas guiadas](features/atlas.md#a06-lugares-guardados-y-rutas-guiadas) | A02–A04, X04 | Q12 |
| M3 | [P06 Canales temáticos con fuentes identificables](features/pulse.md#p06-canales-temáticos-con-fuentes-identificables) | P02, P04, X05 | Q13 |
| M3 | [P07 Avisos personales dentro de la aplicación](features/pulse.md#p07-avisos-personales-dentro-de-la-aplicación) | P05, X04–X05 | Q14 |
| M3 | [P08 Explicación audiovisual de 30 segundos](features/pulse.md#p08-explicación-audiovisual-de-30-segundos) | P04, P06, X03 | Q13 |
| M3 | [A07 Preguntas sobre un lugar](features/atlas.md#a07-preguntas-sobre-un-lugar) | A03, P06, P08 | Q12 |
| M3 | [T05 Acciones, índices y estado de sesión](features/ticker.md#t05-acciones-índices-y-estado-de-sesión) | T01, T04, permisos | Q15 |
| M3 | [T06 Seguimiento personal](features/ticker.md#t06-seguimiento-personal) | T03, X04 | Q15 |
| M3 | [T07 Avisos de umbral durante la sesión](features/ticker.md#t07-avisos-de-umbral-durante-la-sesión) | T03 o T05, X05 | Q14 |
| M3 | [X06 Modo ambiental](features/experience.md#x06-modo-ambiental) | A05, X03–X05 | Q16 |
| M3 | [X07 Resumen del día](features/experience.md#x07-resumen-del-día) | P05, P08, T04 | Q16 |
| M4 | [A08 Explorar otra fecha](features/atlas.md#a08-explorar-otra-fecha) | A04, datos históricos | Q17 |
| M4 | [P09 Narración asistida por IA](features/pulse.md#p09-narración-asistida-por-ia) | P08, revisión editorial | Q18 |
| M4 | [T08 Cartera privada opcional](features/ticker.md#t08-cartera-privada-opcional) | T05, revisión de privacidad | Q19 |

## Cierre de una entrega

Registrar versión, revisión de Git, IPK utilizado, modelo, perfil gráfico, pruebas ejecutadas, limitaciones, cobertura de datos y decisión de reversión. Diferenciar resultados de escritorio, simulador y televisor. El piloto se instala mediante Developer Mode. Si se decide publicar en LG Apps habrá que preparar por separado la ficha de tienda, política de privacidad, permisos territoriales y revisión de LG.
