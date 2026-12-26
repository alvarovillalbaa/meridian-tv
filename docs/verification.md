# Verificación de Meridian TV 0.4.0

26 de diciembre de 2026 · Desarrollo local sobre `b55a716` · macOS arm64

## Paquete de prueba

- `com.alvarovillalbaa.meridian_0.4.0_all.ipk` · 101 432 bytes
- SHA-256 `23db4d2ed4712643a8bf7a4c4d0afa699790df9e7e8a32be0d319fabd168e338`
- Dos compilaciones consecutivas con `python3 -B tools/mac_build.py` dieron el mismo resultado. Ambas incluyeron webostvjs 1.2.13 y su licencia.
- Se comprobaron estructura ar, archivos tar, identidad, versión, manifest, icono, rutas relativas y puente Atrás. Las cuatro pruebas de Python pasaron. El IPK se generó con el empaquetador local. Falta instalarlo en LG.

## Evidencia obtenida

TypeScript 5.6.3 transpiló 55 archivos sin diagnósticos. El cliente y el punto de entrada del Worker pasaron una comprobación estricta. Se comprobaron también los tipos de los archivos `*.test.ts` con declaraciones provisionales de Vitest. Las 61 pruebas pasaron en JavaScriptCore con un adaptador temporal de aserciones. Se usaron respuestas controladas y almacenamiento aislado.

Los once ensayos adicionales de interacción usaron el código compilado, webOSTV.js, Linkedom con geometría sintética, lienzo desactivado y reloj controlado. El ZIP de desarrollo incluye sus resultados en `dist/*.txt`. Los tiempos acelerados prueban el comportamiento del programa. La velocidad de renderizado y el consumo de memoria requieren medición en la LG.

| Casos | Resultado observado en el Mac | Pendiente |
|---|---|---|
| LG01–05 | Arranque del código empaquetado, lista sin gráficos, reducción por ventanas de fotogramas, diez retornos sin duplicar consultas | Arranque en frío, latencia, memoria, GPU, Magic Remote y sesión de una hora en LG |
| Q01–03 | Foco único, OK mantenido, Tokyo/Tokio, dos Cartagenas, cruce del antimeridiano y las dos rutas de regreso desde EUR/JPY | Contraste, recortes y lectura a distancia real |
| Q04–05 | Lista vacía, filtros, sismo sin enlace financiero, lanzamiento sin marcador, variación decimal y recuperación del instrumento con texto ampliado | Capturas en navegador y televisor |
| Q06–08 | 200 marcadores, puntos coincidentes, hemisferio, cambio de luz, coordenadas, alias, revisiones y retiradas explícitas | Verificación visual de las proyecciones y coste de renderizado |
| Q09–11 | Calendario TARGET, huecos, cursor, invitado, almacenamiento fallido, fuentes independientes, caducidad y cambio de modo | Acceso HTTPS desde el paquete instalado y almacenamiento del dispositivo |
| Q12 | Ruta, orden, parada retirada y preguntas sobre Japón | Probar reinicio, permisos y lectura con el mando |
| Q13 | Cinco canales sintéticos, posiciones del ciclón, anuncio con fecha efectiva posterior, pausa, transcripción y cancelación ante una corrección con voz simulada | Contrastar publicaciones autorizadas y probar una voz española local |
| Q14 | Dos reglas, cruces estrictos, silenciamiento, correcciones, foco estable y recuento al volver | Ensayar interrupciones de red en el dispositivo |
| Q15 | Dos plazas con igual símbolo, orden, cancelación, retirada de permiso y vencimiento en pantalla | Importar datos autorizados y revisar sesiones frente al proveedor |
| Q16 | Resumen con cinco piezas, saltos y vuelta desde la ficha. Recorrido de 120 intervalos simulados de 30 s, 33 títulos distintos y diez suspensiones con regreso pausado | Repetir durante una hora real en LG |
| Q17 | Dos cortes de Katrina en el golfo de México, comparación, ausencia de datos y retirada de la franja. Referencia del [NHC, tabla 1](https://www.nhc.noaa.gov/data/tcr/AL122005_Katrina.pdf#page=17) | Validar la legibilidad del mapa en pantalla |
| Q18 | Clasificador simulado, revisión manual obligatoria, rechazo de cifras, fechas, negaciones, causalidad y citas alteradas. La TV descarta guiones incompatibles | Ejecutar la CLI de Node con un clasificador local elegido por el operador. Mantener el ensayo desactivado hasta validarlo |
| Q19 | Cantidades ficticias, dos monedas y una exclusión. Al ocultar o salir se vacían la vista y las posiciones | Inspeccionar fotogramas, almacenamiento y tráfico en TV con importes ficticios |

En la fase M2 el analizador aceptó ocho registros de la [muestra diaria USGS](https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson) generada a las 13:40:42 UTC. El enlace se actualiza. La prueba conserva campos del suceso `us7000u8mq`. Se cotejaron los valores 1,0678 y 1,0695 USD por EUR del 23 y 24 de diciembre con el [calendario del BCE](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-usd.en.html). No se pudo comprobar la descarga CSV del BCE. La migración y el bloqueo de escrituras se probaron en SQLite.

## Límites y siguiente validación

El entorno carecía de Node y npm y la consola no resolvía los dominios externos. Chrome terminó al iniciarse con código 134. Quedan por ejecutar el flujo estándar de npm, Playwright, la CLI de LG y el servidor local de Node. No se han publicado servicios ni instalado la aplicación en una TV. El flujo de macOS en GitHub Actions incluye los pasos de compilación y las capturas pendientes.

El mapa utiliza costas y sombreado local. La iluminación solar es aproximada. No se incluyen texturas fotográficas de relieve ni luces urbanas. La búsqueda sísmica por lugar usa un radio de 500 km y muestra el alcance. Las divisas reales se limitan a EUR/USD. La referencia EUR/JPY de Japón pertenece a la demostración.

La interfaz se inicia en español y ofrece controles en inglés. Los nombres, los textos editoriales y la voz local conservan su idioma de origen. Se comprobaron los decimales y el borrado del idioma recordado. El lector independiente jsQR decodificó las 72 matrices de prueba. Solo se generan códigos para el enlace aprobado de la serie del BCE y las fichas públicas admitidas de USGS. Falta escanearlos en una LG desde la distancia de uso.

Los canales temáticos y los mercados adicionales reciben instantáneas de operadores con permiso. No se han contratado proveedores, instalado modelos ni conectado cuentas financieras. El archivo histórico incluye únicamente las dos jornadas indicadas.

Conservar la versión de desarrollo hasta completar [la matriz de aceptación](qa.md) en el equipo identificado. Si un perfil falla, repetir con la vista inferior y registrar por separado los resultados. Para retirar el piloto se puede desactivar cada canal y desinstalar el IPK mediante Developer Mode.
