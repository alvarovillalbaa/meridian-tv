# Meridian TV en LG webOS

Last updated: 2026-12-18

[Índice](../../README.md) · [Pruebas y criterios de aceptación](../qa.md)

**Estado • Plan de ingeniería.** El primer entregable técnico será una aplicación web empaquetada que arranque desde el menú de LG y permita recorrer Atlas, Pulse y Ticker con el mando. Quedan pendientes la construcción del paquete, su instalación y todas las mediciones en hardware.

## 1. Identificar el televisor antes de elegir el perfil gráfico

| Referencia de LG | Diagonal | Plataforma anunciada | Validación física |
|---|---:|---|---|
| [50UQ80006LB](https://www.lg.com/uk/tvs-soundbars/4k-uhd-tvs/50uq80006lb/) | 50″ | UHD, webOS 22 | Pendiente |
| [65UQ80006LB](https://www.lg.com/uk/tvs-soundbars/4k-uhd-tvs/65uq80006lb/) | 65″ | UHD, webOS 22 | Pendiente |

Son dos referencias distintas de la familia UQ80. Si la diagonal y el código discrepan, consultar **Ajustes → Todos los ajustes → General → Dispositivos → Gestión del televisor → Información del televisor** en webOS 22. En versiones más recientes, consultar **Todos los ajustes → Asistencia técnica → Información del televisor**. [Guía de LG España](https://www.lg.com/es/soporte/soporte-producto/resolucion-problemas/help-library/cs-CT52002100-20155518888847/).

Registrar por separado modelo, versión webOS, SDK y firmware. La [tabla de LG](https://webostv.developer.lge.com/develop/tools/sdk-introduction) asocia webOS TV 22 con SDK 7.x. Su [motor de aplicaciones](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine) es Chromium 87. Compilar JS y CSS para esa base, incluidas las dependencias, y comprobar en ejecución las API opcionales. Leer `sdkVersion` mediante [webOS.deviceInfo](https://webostv.developer.lge.com/develop/references/webostvjs-webos) cuando esté disponible. La ficha de fábrica no acredita la versión instalada.

## 2. Pantalla, memoria y renderizado

LG distingue la [resolución gráfica de la de vídeo](https://webostv.developer.lge.com/develop/specifications/app-resolution). En estos paneles UHD, la interfaz se diseña a **1920 × 1080**. Los 3840 × 2160 corresponden a reproducción de vídeo. Verificar el espacio gráfico con `window.innerWidth` y `window.innerHeight`. Evitar multiplicar el lienzo por la densidad física del panel.

| Prueba al iniciar | Decisión de diseño | Si falla |
|---|---|---|
| Crear un contexto WebGL, consultar `MAX_TEXTURE_SIZE`, compilar los sombreadores y dibujar un fotograma de prueba | Un solo lienzo para el globo, con texturas acotadas al límite medido. Medir antes de habilitar efectos adicionales | Cargar mapa 2D local y lista accesible con los mismos lugares, eventos e instrumentos |
| Girar el globo con marcadores, cotizaciones y panel de detalle visibles | Mantener texto y foco en HTML. Comparar el tiempo de fotograma con el [presupuesto de QA](../qa.md) | Reducir detalle, efectos y resolución interna del globo, por ejemplo a 1280 × 720, conservando el texto a 1080p. Pasar a 2D si persiste |
| Forzar pérdida del contexto en pruebas | Conservar selección, cámara y foco fuera de la GPU. Detener dibujos al recibir `webglcontextlost` | Mostrar 2D de inmediato. Si llega `webglcontextrestored`, intentar reconstruir recursos una sola vez por sesión |

Limitar la caché de texturas, liberar las retiradas y evitar un segundo contexto al cambiar de sección. Comparar memoria antes y después de repetir el mismo recorrido. Probar legibilidad a distancia de sofá en la diagonal disponible y anotar qué diagonal queda sin ensayar.

## 3. Mando y ciclo de vida

- **Cruceta y OK.** Seguir la [tabla de teclas de LG](https://webostv.developer.lge.com/develop/guides/magic-remote). Izquierda, arriba, derecha y abajo corresponden a 37–40. OK corresponde a 13. Toda acción debe poder completarse sin puntero. La repetición de una dirección puede mover la cámara, pero mantener OK nunca debe abrir dos fichas.
- **Magic Remote.** Apuntar resalta y hacer clic selecciona. Al alternar puntero y cruceta, mantener un único foco visible. Usar identificadores estables para que una actualización de Pulse o Ticker respete la selección. Los controles de volumen e inicio pertenecen al sistema.
- **Atrás.** Elegir una sola estrategia. Con `disableBackHistoryAPI: true`, gestionar el código 461 en el enrutador. Cada pulsación deshace una sola acción de navegación y devuelve el foco al origen. En la raíz llamar a `webOS.platformBack()` de webOSTV.js para delegar la salida en LG. Evitar gestionar también esa pulsación con el historial web. [Guía de Atrás](https://webostv.developer.lge.com/develop/guides/back-button).
- **Ocultación y retorno.** Con `visibilitychange`, detener animaciones, audio y consultas al ocultar. Guardar únicamente las preferencias permitidas. Al volver, comprobar antigüedad de datos antes de mostrarlos como vigentes, revalidar y reanudar una sola vez. Un `webOSRelaunch` repetido no debe crear otro temporizador ni reinstalar manejadores. Admitir un arranque en frío si el sistema cerró el proceso. Respetar el salvapantallas de LG. [Ciclo de vida](https://webostv.developer.lge.com/develop/guides/app-lifecycle-management).

## 4. Distribución y conectividad

Elegir la [aplicación empaquetada](https://webostv.developer.lge.com/develop/getting-started/web-app-types) para la primera prueba. Incluir HTML, scripts, estilos, fuentes, mapa básico y un escenario de demostración identificado. Usar rutas relativas y probar los recursos desde el paquete instalado. Una aplicación alojada descargaría la interfaz desde un servidor y añadiría una dependencia de red al arranque.

El esquema local `file:` [carece de cookies en webOS](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine). Obtener datos por HTTPS a través del servicio de Meridian, sin credenciales de proveedores en el paquete. Comprobar certificados, origen efectivo, CORS y carga de imágenes en el televisor. El origen por sí solo no autentica a un cliente. Si se interrumpe la red, conservar la navegación local, fechar el último dato válido cuando esté permitido y mostrar disponibilidad por fuente. Nunca sustituir datos reales por datos de ejemplo sin indicarlo.

## 5. Ensayo futuro de instalación

Estos pasos requieren una compilación que aún no existe. Los ejemplos usan `./dist/webos`, el alias local `salon` y el identificador de prueba `com.example.meridian`. Sustituirlos por los valores de la compilación.

1. Preparar la carpeta con `index.html`, recursos y [appinfo.json](https://webostv.developer.lge.com/develop/references/appinfo-json) en la raíz. Definir los campos `id`, `version` (por ejemplo `0.1.0`), `title`, `vendor`, `type` (`web`), `main` e `icon` (PNG de 80 × 80). Fijar `resolution` a `1920x1080`, `disableBackHistoryAPI` a `true` y `handlesRelaunch` a `false`.
2. Instalar la [CLI unificada de webOS](https://webostv.developer.lge.com/develop/tools/cli-installation) y anotar la versión. Con [Simulator](https://webostv.developer.lge.com/develop/tools/simulator-introduction) 22 instalado, probar el mando virtual antes de llevar el paquete al dispositivo.

   ```sh
   npm install -g @webos-tools/cli
   ares -V
   ares-config --profile tv
   ares-launch -s 22 ./dist/webos
   ```

3. En el televisor, instalar **Developer Mode** desde LG Apps, iniciar sesión con una cuenta LG Developer, activar **Dev Mode Status** y esperar al reinicio. Usar la misma red de confianza en ambos equipos. Ejecutar `ares-setup-device`, elegir **add**, indicar alias, dirección local, puerto 9922 y usuario `prisoner`. Activar **Key Server** en el televisor e introducir el código únicamente cuando lo solicite la CLI. [Instrucciones de LG](https://webostv.developer.lge.com/develop/getting-started/developer-mode-app).
4. Confirmar destino, empaquetar, instalar y arrancar. Ajustar el nombre del archivo al que genere `ares-package`. [Flujo de prueba en dispositivo](https://webostv.developer.lge.com/develop/getting-started/build-your-first-web-app).

   ```sh
   ares-novacom --device salon --getkey
   ares-device --system-info --device salon
   ares-package ./dist/webos
   ares-install -d salon com.example.meridian_0.1.0_all.ipk
   ares-launch -d salon com.example.meridian
   ```

5. Medir CPU y memoria con `ares-device -d salon -r -id com.example.meridian -t 3` si la versión lo admite. Para cerrar la prueba usar `ares-launch --device salon --close com.example.meridian`. Si se quiere retirar la instalación de prueba, usar `ares-install --device salon --remove com.example.meridian` tras comprobar el ID y el destino. [Referencia de comandos](https://webostv.developer.lge.com/develop/tools/cli-dev-guide). Registrar versión del paquete, perfil gráfico, modelo, SDK, firmware y resultados. Excluir de las evidencias públicas número de serie, MAC, IP, códigos de emparejamiento y credenciales.

**Developer Mode es temporal.** Revisar *Remain Session* y usar *Extend* con conexión antes de que caduque. Al desactivarse el modo, LG elimina las aplicaciones instaladas por esa vía. Una futura distribución por LG Apps requiere un proceso de publicación independiente.

## 6. Cuándo declarar compatibilidad

Completar el [plan de QA](../qa.md) en el equipo identificado. Como prueba específica de plataforma, alternar diez veces entre inicio de LG y la aplicación. Tras cada retorno debe quedar un único ciclo de refresco por fuente activa, sin audio duplicado ni pérdida de foco. Repetir el recorrido Atlas → Pulse → Ticker → Atrás con cruceta, con puntero si está disponible y con WebGL desactivado. Anotar por separado resultados de simulador y de televisor. Acreditar solo las combinaciones realmente ensayadas.
