# Meridian TV

Last updated: 2026-12-26

**Explora la Tierra, sigue lo que ocurre y consulta los mercados desde el sofá.** Meridian TV es una aplicación para televisores LG con webOS. Atlas, Pulse y Ticker comparten un globo, un mando y una ruta de vuelta al lugar que estabas explorando.

[Plan de entregas](docs/roadmap.md) · [32 funcionalidades](docs/roadmap.md#índice-de-funcionalidades-y-dependencias) · [Guía de webOS](docs/platform/webos.md) · [Pruebas](docs/qa.md)

![Maqueta de Meridian TV. Desde Japón se puede abrir una noticia de Pulse y saltar a la referencia del yen en Ticker.](docs/design/pantalla.svg)

*Maqueta de la interfaz con [datos ficticios](docs/examples/japon.json) y [cartografía de Natural Earth](docs/features/atlas.md#procedencia-cartográfica).*

**Versión de desarrollo 0.4.0 · M0–M3 y experimentos M4.** La demostración se puede recorrer sin conexión. Para recibir datos en la TV se necesita un servicio HTTPS de Meridian. Las pruebas en una LG física siguen pendientes. Consulta los [resultados y límites de la versión](docs/verification.md).

## Probar la aplicación

Si tienes el ZIP de desarrollo, descomprímelo y abre `dist/webos/index.html` en el navegador. Para compilar desde el código fuente, usa Node.js 22.14 o superior y Python 3.9 o superior desde la raíz.

```sh
npm install
npm run build
open dist/webos/index.html
```

Al abrir el archivo local se muestra **Atlas** con el foco en **Lugares**. Las flechas mueven el foco, Intro confirma y Esc vuelve un nivel. El mando de LG usa la cruceta, OK y Atrás. En **Vista y capas** se elige globo, mapa plano o lista. La prueba de rendimiento en demostración añade 200 marcadores sintéticos. **Ajustes** permite aumentar el texto, cambiar el contraste y reducir el movimiento. En **Ajustes → Idioma** puedes cambiar los controles a inglés. Los textos de origen y la narración mantienen su idioma. Las preferencias solo se guardan al activar **Recordar en esta TV**.

Para probar datos reales en el Mac, ejecutar `npm run feeds` y `npm run dev` en terminales separadas. Abrir la dirección de Vite. El servidor escucha en `127.0.0.1:8787`. Cada canal tiene una fecha y un estado propios. Desde **Fuentes** se puede volver al escenario ficticio. Una interrupción de red nunca cambia de modo. En una ficha vigente del USGS o la referencia del BCE, abre **Fuente → Mostrar código QR** para consultar el enlace original desde otro dispositivo. El código se genera localmente y se oculta si el enlace deja de estar autorizado. Véase la [guía del servicio y de Cloudflare D1](services/feeds/README.md).

## Una vuelta por Japón

Elige Japón en **Atlas**. Al abrir «La referencia del yen», **Pulse** conserva el globo a la izquierda y explica el anuncio a la derecha. Pulsa **Ver en Ticker** para consultar el valor, la unidad y la fecha. Con Atrás vuelves a la noticia y luego al mapa, en el punto de partida.

Si abres el sismo del mismo ejemplo, verás su ubicación y magnitud. La ficha omite el enlace al yen porque compartir país y fecha no demuestra una relación financiera.

## Novedades de 0.4.0

| Dónde empezar | Qué probar |
|---|---|
| Atlas → Japón | Guarda el lugar, consulta **Preguntas** y crea una ruta de dos a ocho paradas. En **Lugares y rutas** también puedes recorrer Tokio, Sídney y Auckland. |
| Atlas → Recorrido automático | Pulsa una flecha para parar. El regreso desde Inicio deja el recorrido en pausa. Ajusta el intervalo y las categorías en Ajustes. |
| Atlas → Fecha · Archivo | Compara las posiciones de Katrina del 27 y 28 de agosto de 2005. El día 30 sirve para probar una fecha sin datos en este archivo. |
| Pulse → Filtros | Explora los cinco canales temáticos de prueba. Abre una noticia y pulsa **Entender en 30 s**. La voz es opcional y requiere una voz española local compatible. |
| Atlas o Pulse → Mi resumen | Revisa la cobertura y duración antes de iniciar. Con OK puedes pausar la pieza. Consulta la transcripción o la fuente y vuelve con Atrás. |
| Ticker → Mercados | Añade las dos cotizaciones de Nube a **Mi lista**. Prueba a cambiar su orden con las flechas y confirma con OK. |
| Ajustes → Cartera ficticia | Activa el experimento y pulsa **Mostrar**. Usa cantidades inventadas. La aplicación las elimina de memoria al salir u ocultarse. |

En modo conectado, los avisos de temas, lugares y umbrales son voluntarios y requieren datos vigentes en primer plano. Al volver se espera a cada fuente por separado. Los umbrales duran una sesión. Los canales temáticos, las acciones y los índices reales requieren una importación autorizada. El [ensayo de narración asistida](services/feeds/README.md#ensayo-editorial-p09) requiere un programa local elegido por el operador y revisión editorial. Viene desactivado.

## Construir e instalar el IPK

```sh
npx ares-config --profile tv
npm run build
python3 tools/ipk.py --require-ares
python3 tools/ipk.py --verify dist/com.alvarovillalbaa.meridian_0.4.0_all.ipk
```

El paquete incluye cartografía de Natural Earth, catálogo local, escenario de Japón, estilos, scripts y webOSTV.js. Para iniciar en modo conectado, definir `MERIDIAN_API` con el origen HTTPS sin barra final antes de compilar. También se puede introducir el dominio de un servicio Meridian de confianza en **Ajustes → Servidor HTTPS** para la sesión. El paquete de demostración no requiere una dirección.

Tras configurar Developer Mode y verificar el equipo según la [guía de LG](docs/platform/webos.md), sustituir `salon` por el alias local del televisor.

```sh
ares-install -d salon dist/com.alvarovillalbaa.meridian_0.4.0_all.ipk
ares-launch -d salon com.alvarovillalbaa.meridian
```

Para repetir la compilación local sin npm en un Mac con JavaScriptCore, usar `python3 -B tools/mac_build.py`. Este método usa [TypeScript 5.6.3](https://github.com/microsoft/TypeScript/blob/v5.6.3/lib/typescript.js) en `.cache/typescript-5.6.3.js`, comprueba su SHA-256 y empaqueta con Python. Si está instalado [webostvjs 1.2.13](https://github.com/hcodes/webostvjs), incluye también la biblioteca y su licencia. Sin ella usa el puente de desarrollo para Atrás. Verificar el paquete con el televisor antes de distribuirlo.

## Comprobar cambios

```sh
npm run typecheck
npm test
python3 -B -m unittest discover -s tools
npm run build
npx playwright install chromium
npm run e2e
```

El flujo de GitHub Actions prepara pruebas en macOS, capturas de Playwright en `test-results/screens` y un IPK con la CLI de LG. El [plan de entregas](docs/roadmap.md) conserva los criterios de aceptación. Las [especificaciones de producto](docs/features/experience.md) y el [contrato de datos](docs/data.md) describen el comportamiento esperado.
