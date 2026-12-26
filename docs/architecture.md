# Arquitectura propuesta

Última actualización · 26 de diciembre de 2026

[Índice](../README.md) · [Plan de entregas](roadmap.md) · [Datos](data.md) · [Plataforma LG](platform/webos.md)

**Implementación 0.4.0.** El cliente utiliza TypeScript, Vite, WebGL y Canvas. El servicio incluye SQLite en local y una configuración para Workers y D1. Consulta la [verificación](verification.md).

## Flujo de datos

```mermaid
flowchart TD
    U["USGS"] --> AU["Adaptador sísmico"]
    B["BCE"] --> AB["Adaptador de divisas"]
    AU --> V["Validación y revisiones"]
    AB --> V
    I["Importación autorizada"] --> R["Permisos, vigencia y revisión editorial"]
    R --> API
    V --> C["Caché por fuente y permisos"]
    C --> API["Servicio HTTPS"]
    API --> L["Origen conectado"]
    D["Escenario local"] --> M{"Modo elegido"}
    L --> M
    M --> S["Estado de la TV"]
    K["Mando y ciclo de vida"] --> S
    G["Catálogo geográfico local"] --> S
    S --> A["Atlas y cámara"]
    S --> P["Pulse y relatos"]
    S --> T["Ticker y gráficos"]
```

El selector de modo acepta un único origen de hechos y precios por sesión. La geografía base es común. Las preferencias solo afectan al cliente.

## Unidades de implementación

El cliente, los módulos compartidos y el servicio se organizan por responsabilidad.

| Pieza | Responsabilidad | Primera comprobación |
|---|---|---|
| `apps/tv` | Inicio local, estructura HTML, paneles, estilos, etiquetas y foco visible | Completar el recorrido con teclado y mando sin servidor |
| `packages/domain` | Identidades, tiempo, valores decimales, vínculos y selección de datos vigentes | Con un reloj fijo, dos órdenes de llegada producen la misma vista |
| `packages/navigation` | Acciones semánticas, historial limitado a 20 entradas y selección por identidad | Atrás vuelve al control de origen tras una actualización |
| `packages/atlas` | Proyectar, agrupar, dibujar y seleccionar con WebGL o Canvas 2D | La misma selección sobrevive a una pérdida de contexto |
| `packages/webos` | Entrada del mando, visibilidad, preferencias y salida al sistema | Alternar diez veces entre Inicio y la aplicación sin duplicar recursos |
| `services/feeds` | Adaptadores, validación, permisos, revisión y distribución de copias por HTTPS | Un fallo del BCE no cambia el estado de USGS |
| `tests/scenarios` | Escenarios sintéticos, secuencias de acciones y resultados esperados | Reproducir la [ruta de Japón](examples/japon.json) y el caso sin relación financiera |

## Cliente y rendimiento

1. **Arranque.** Mostrar controles HTML y catálogo antes de pedir la red. Preparar JS compatible con el motor mínimo, incluidas bibliotecas. Empaquetar recursos locales con rutas relativas. Probar imágenes, tipografías y módulos en el origen real de webOS. Evitar depender de descargas de código en el primer uso.
2. **Eventos.** Convertir el mando en acciones como mover foco, escoger lugar, abrir ficha y volver. Un único reductor actualiza la selección. Los efectos de red y animación reciben un identificador de solicitud. Descartar respuestas de rutas anteriores. Restaurar controles por clave estable, nunca por índice de fila.
3. **Globo.** Comenzar por una esfera con una textura local de hasta 2048 × 1024 si el dispositivo la admite. Una textura RGBA8 de ese tamaño ocupa 8 MiB sin niveles de detalle. El presupuesto real incluye otras superficies y copias. Medir antes de añadir la capa nocturna. Dibujar solo ante cambios, agrupar marcadores después del gesto y separar el texto del lienzo. Comparar un renderizador mínimo con cualquier biblioteca candidata en el mismo aparato.
4. **Degradación.** Quitar efectos, reducir texturas y resolución interna, cambiar a 2D y conservar siempre una lista. Aplicar los [umbrales LG03](qa.md). Tras un descenso de calidad, evitar oscilar de perfil durante la sesión. La vuelta de 2D a 3D tras recuperar el contexto se intenta una sola vez.
5. **Actividad.** Solo hay un planificador de refresco por fuente y un propietario del audio. Al ocultarse, cancelar solicitudes, animaciones y reproducción. Al volver, revalidar datos antes de habilitar avisos. Si el sistema cerró el proceso, iniciar una sesión nueva.

## Interfaz del servicio

La versión local implementa fuentes, eventos, series e importaciones con permisos. El piloto remoto sigue sin desplegar.

| Petición | Respuesta prevista | Condiciones |
|---|---|---|
| `GET /v1/sources` | Alcance, atribución, capacidades autorizadas y estado por origen | No exponer claves ni términos privados |
| `GET /v1/events?channel=quakes` | Últimas 24 h, identificadores, revisiones y geometrías | Límite de registros y cursor si se supera. Distinguir cobertura parcial y ausencia de resultados |
| `GET /v1/events/{id}` | Ficha vigente con enlaces validados o retirada explícita | El cliente detiene la explicación de revisiones anteriores |
| `GET /v1/series/eur-usd?days=30` | Metadatos de instrumento y observaciones ordenadas | Admitir ventanas de 7, 30 o 90 días. Diferenciar fecha civil e instante |
| `GET /v1/extensions` | Fuentes opcionales, noticias temáticas, fragmentos aprobados, acciones e índices | Comprobar permisos y vencimiento en cada petición. Retirar los datos si falla la comprobación |

La TV compone las plantillas, subtítulos y transcripciones a partir de una revisión concreta. Una corrección interrumpe el segmento. La voz usa únicamente síntesis local en español cuando está disponible y autorizada. El servicio puede adjuntar a un evento una selección de fragmentos literales revisados. El [flujo editorial](../services/feeds/README.md#ensayo-editorial-p09) se ejecuta por separado. Los umbrales, reglas, listas y posiciones ficticias se procesan en la TV.

Empezar con consultas HTTPS condicionales y `ETag`. Una respuesta 304 evita transferir contenido repetido y conserva el reloj de origen. Respetar `Retry-After` ante 429. Un error 503 indica indisponibilidad, una colección vacía válida devuelve 200 y una retirada confirmada puede devolver 410. No equiparar 404 a una retirada confirmada. Mantener el contrato de [caducidad e identidad](data.md) aunque el televisor se quede sin red.

## Privacidad y operación

- Guardar claves de terceros solo en el servicio. Permitir únicamente canales configurados y limitar parámetros, volumen de respuesta y coste. Tratar textos de proveedores como contenido sin ejecutar marcado. Los enlaces de fuente deben usar destinos de confianza.
- La primera versión no necesita cuentas, geolocalización, publicidad ni analítica individual. Minimizar registros de acceso. Medir respuestas por proveedor, tiempo de ingestión, antigüedad, fallos de validación y caché compartida. Excluir perfiles, cartera, dirección de la TV y códigos de emparejamiento de cualquier evidencia pública.
- Desde M2 activar canales por configuración. Si una fuente pierde permisos, bloquear entrega, eliminar copias según contrato y mantener disponibles el resto de secciones. Ante una regresión de cliente, reinstalar el último paquete verificado en desarrollo y conservar la compatibilidad del contrato anterior durante la transición.
- Antes de ofrecer una edición pública, medir tráfico, tamaño de paquetes, coste de licencias y coste de narración por pieza. Definir un límite de gasto y desactivar generación opcional si se supera. Publicar el repositorio y distribuir la aplicación en la tienda de LG son pasos independientes.
