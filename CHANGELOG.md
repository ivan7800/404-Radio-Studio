# Changelog

## v2.0.10 — Auditoría multidisciplinar, README desincronizado y archivos de higiene de repositorio

- **Corregido (medio):** `README.md` seguía anclado en la versión 2.0.8 (título, encabezado y sección "Corrección v2.0.8") mientras que `index.html`, `app.js`, `sw.js` y `package.json` ya estaban en 2.0.9. Es exactamente el tipo de inconsistencia de versión que puede sembrar dudas sobre qué build es la real al mirar el repositorio en GitHub. README reescrito y sincronizado con el estado real de la app v2.0.10, incluyendo instrucciones de tests E2E opcionales que antes no estaban documentadas.
- **Añadido (bajo):** archivo `LICENSE` explícito ("todos los derechos reservados", marca Universo 404), pendiente señalado en la auditoría v2.0.9 y nunca resuelto.
- **Añadido (bajo):** archivo `.gitignore` (`node_modules/`, `test-results/`, `playwright-report/`, `.DS_Store`, `*.log`) para evitar que una instalación local de dependencias de test contamine el repositorio de GitHub Pages.
- Auditoría completa (CTO, UX/UI, QA, seguridad, accesibilidad, usuario final, inversor) repasando estructura de archivos, correspondencia de 51 referencias `$('id')` entre `app.js` e `index.html` (todas resueltas, incluidas las indirectas vía `renderList()`), escapado HTML (`escapeHtml`) en las cuatro rutas de `innerHTML`, saneado de URLs (`safeUrl`/`safeStreamUrl`) en stream, favicon y homepage, atajos de teclado (Espacio/F/N/M//) verificados contra el texto de ayuda, los 12 skins con variables CSS completas, y la lista de respaldo (13 emisoras, máximo proveedor al 53.8%, por debajo del límite del 60%). No se han encontrado bugs críticos ni altos nuevos.
- Versión unificada a **2.0.10** en interfaz, `app.js` (backup JSON), `package.json` y caché del service worker (`404-radio-studio-v2-0-10`, invalida cachés antiguas de clientes ya instalados).

## v2.0.9 — Auditoría multidisciplinar y precisión de compatibilidad HLS/WMA

- Corregido `browserClaimsCodec()`: los códecs `HLS`/`M3U8` y `WMA` no tenían ningún test de `canPlayType` asociado, así que la función devolvía `true` por defecto (lista de pruebas vacía) y la emisora se marcaba como "compatible" aunque la inmensa mayoría de navegadores no puedan reproducir HLS ni WMA de forma nativa en `<audio>`. Ahora se prueban `application/vnd.apple.mpegurl` / `application/x-mpegurl` para HLS y `audio/x-ms-wma` para WMA, así que el badge "compatible" y el filtro de compatibilidad reflejan el soporte real del navegador (HLS nativo prácticamente solo en Safari/iOS; WMA sin soporte nativo en la práctica).
- Auditoría completa (CTO, UX/UI, QA, seguridad, accesibilidad, usuario final, inversor) sin encontrar bugs críticos ni altos nuevos: IDs de HTML/JS verificados uno a uno, JSON de `package.json`/`manifest.webmanifest` validado, `node --check app.js` correcto, sin archivos basura ni rutas absolutas en el ZIP.
- Versión unificada a 2.0.9 en interfaz, `package.json`, backup JSON y caché del service worker.

## v2.0.8 — Corrección file://, Android y streams directos

- Eliminado el `link rel="manifest"` estático para evitar errores CORS cuando se abre el proyecto con `file://`.
- El manifest PWA ahora se inserta desde `app.js` solo cuando la app se sirve por `http://` o `https://`.
- Emisoras de respaldo actualizadas a URLs HTTPS/MP3 más directas y compatibles.
- Sustituidas varias URLs sin extensión clara por variantes explícitas tipo `-128-mp3`.
- Añadido control de errores asíncronos del elemento `<audio>`: si un stream falla después de iniciar, la app intenta otra emisora automáticamente.
- Añadido temporizador de salud del stream para detectar emisoras que conectan pero no entregan audio.
- Mensaje específico para modo local y para posibles bloqueos de red corporativa.
- Caché PWA actualizada a `404-radio-studio-v2-0-8`.


## v2.0.7 — Modo compatibilidad Android / empresa

- Corregido el caso reportado donde Samsung Galaxy y un PC corporativo mostraban error de navegador/formato no soportado aunque en iPhone funcionara.
- La búsqueda ahora filtra streams problemáticos: listas `.m3u`, `.m3u8`, `.pls`, `.asx`, `.xspf`, enlaces Shoutcast indirectos y HTTP cuando la app se publica por HTTPS.
- Se priorizan emisoras HTTPS con MP3/AAC/M4A, más compatibles con Android, iOS, Edge/Chrome y redes de empresa.
- Si una emisora falla por `NotSupportedError` o bloqueo parecido, la app intenta automáticamente una alternativa HTTPS/MP3 de respaldo en vez de quedarse en error duro.
- Los mensajes de error ya no culpan genéricamente al navegador: explican que puede ser formato, redirección, HTTP, red corporativa o stream caído.
- Añadida etiqueta “compatible” en las tarjetas de emisora y documentación actualizada.

## v2.0.6 — Auditoría final GitHub Pages y seguridad de audio

### Corregido

- Unificada la versión visible del producto en interfaz, `package.json`, backup JSON, README y caché del service worker.
- El visualizador ya no conecta el `<audio>` a Web Audio. Esto evita un riesgo real: algunos navegadores pueden silenciar streams externos sin CORS cuando se pasan por `MediaElementAudioSourceNode`. Ahora el canvas mantiene una animación segura sin tocar el stream.
- Añadido estado activo accesible (`aria-pressed`) a filtros de favoritos y botones rápidos de skins.
- Añadidas etiquetas accesibles a botones de vaciado de favoritos, cola e historial.
- Añadido estilo visible para botones activos de skins/filtros.
- Añadido soporte opcional en Playwright para usar un Chromium del sistema mediante `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` o `CHROME_BIN`.
- Actualizada documentación final de subida a GitHub Pages y retirada de contradicciones de versión.

## v2.0.5 — Diversificación de proveedores en el fallback

### Corregido

- **El fallback local dependía demasiado de un solo proveedor**: 10 de 16 emisoras eran de SomaFM (62,5%). Un caso real de soporte mostró que cuando SomaFM falla para un usuario concreto (problema de CDN/DNS/región — confirmado en dos redes distintas: corporativa y datos móviles, con una emisora ajena como BBC funcionando bien en ambas), se cae de golpe la mayoría del fallback. Sustituidas 2 emisoras de SomaFM por KEXP (Seattle, rock/indie, URL oficial verificada en kexp.org/streaming-urls/) y Deutschlandfunk (radio pública alemana, noticias/cultura). El fallback pasa a repartirse entre 7 organizaciones distintas, con SomaFM en el 56% en vez del 69% original.
- Añadido un test que vigila que ningún proveedor supere el 60% del fallback, para que esta regresión no pueda volver a colarse sin que falle el CI.

## v2.0.4 — Documentación de diagnóstico (sin cambios de código)

### Diagnosticado

- Caso reportado: "no se oye ninguna emisora, el navegador la bloquea". Diagnóstico confirmado paso a paso: la URL de stream fallaba incluso pegada directamente en una pestaña nueva del navegador (sin pasar por la app), en una red corporativa. Eso descarta cualquier bug de código — es la red bloqueando tráfico de streaming (firewall/proxy/filtro de contenido), algo habitual en redes de empresa. No requiere ningún cambio en la app; documentado en `README.md` para que se pueda diagnosticar rápido si se repite.

## v2.0.3 — Diagnóstico y aviso de streams HTTP (contenido mixto)

### Corregido / diagnosticado

- **Causa real de "no se oye ninguna emisora, el navegador la bloquea"**: cuando la app se sirve por HTTPS (GitHub Pages fuerza HTTPS siempre), el navegador bloquea por defecto cualquier stream que use HTTP sin cifrar ("contenido mixto"). Muchas emisoras de la base de datos de Radio Browser todavía usan HTTP plano — no es un fallo de esta app, pero antes el mensaje de error era genérico y no lo dejaba claro. Comprobado de forma empírica montando una página HTTPS real (certificado de prueba) intentando reproducir un stream HTTP: el navegador lo bloquea silenciosamente; el mismo stream por HTTPS se reproduce sin problema.
- El mensaje de error al fallar la reproducción ahora distingue la causa real (contenido mixto / bloqueo de autoplay / formato no soportado / fallo genérico) en vez de un único texto ambiguo, y siempre indica que hay más detalle en la consola del navegador (F12).
- Los resultados de búsqueda ahora se ordenan para mostrar primero las emisoras con stream HTTPS (que sí van a sonar de forma fiable una vez publicado en GitHub Pages).
- Las emisoras con stream HTTP muestran un badge de aviso (⚠ HTTP) en su tarjeta, antes de que el usuario intente reproducirlas y se lleve una sorpresa.

## v2.0.2 — Tests E2E y ampliación de emisoras

### Añadido

- Suite de tests E2E con Playwright (`tests/app.spec.js`, `playwright.config.js`, `package.json`), opcional y solo para desarrollo. 24 tests: carga sin errores de consola, regresión del bug de `crossorigin`, valores por defecto, los 12 skins, resiliencia sin red, favoritos/historial, integridad de la lista de respaldo y menú móvil.
- 8 emisoras nuevas en el fallback local (SomaFM PopTron, Underground 80s, The Trip, Beat Blender, Left Coast 70s, DEF CON Radio, Folk Forward, Suburbs of Goa), para cubrir synthwave, 80s, house, lofi, rock, folk, world y un canal temático de hacking/electrónica.

### Corregido

- **"Linn Jazz" apuntaba a un `.pls`** (lista de reproducción de texto), que `<audio>` no puede reproducir directamente aunque la URL sea válida. Sustituida por SomaFM Sonic Universe (URL directa de stream, verificada contra la documentación oficial de SomaFM).
- Actualizadas las URLs de SomaFM Groove Salad y Drone Zone al endpoint directo actual (`ice.somafm.com/<canal>`); las anteriores (`ice1.somafm.com/<canal>-128-mp3`) eran una convención de servidor específico más antigua.
- "SomaFM Deep Space One" (sin URL directa verificable en la documentación oficial actual) sustituida por "SomaFM Synphaera", con el mismo perfil ambient/espacial y URL confirmada.

## v2.0.1 — Corrección crítica de reproducción

### Corregido

- **Crítico:** eliminado `crossorigin="anonymous"` del elemento `<audio>`. Ese atributo obligaba al navegador a exigir cabeceras CORS a cada stream, y la inmensa mayoría de streams Icecast/Shoutcast públicos no las envían. Antes de esta corrección, el audio fallaba con "Failed to load because no supported source was found" en cualquier emisora sin CORS, aunque la emisora funcionase perfectamente. El visualizador ya tenía una animación de respaldo para cuando no hay datos de frecuencia reales, así que la corrección no rompe nada.
- Country selector: el país por defecto era "España" pero la lista mostrada al cargar (emisoras de respaldo) es internacional. Ahora el filtro por defecto es "Todos los países" para que lo que se ve coincida con lo que dice el selector, y el botón de reset usa el mismo criterio.
- Studio: el selector rápido de skins solo tenía 9 de los 12 temas anunciados. Añadidos Midnight, Carbon y Crimson al grid de acceso rápido.

## v2.0.0 — Premium Control Center

### Añadido

- Dashboard avanzado con métricas reales.
- Control Center técnico del stream.
- 12 skins premium.
- Smart Discover por modos de escucha.
- Explorador rápido por país.
- Cola de reproducción.
- Historial con fecha y hora.
- Minirreproductor flotante.
- Exportar/importar backup JSON.
- Reset total y reset suave.
- Sleep timer con fade out opcional.
- Atajos de teclado.
- Iconos PNG 192/512 para PWA.
- Shortcuts en manifest.

### Corregido

- Service worker actualizado y limitado a recursos locales.
- Validación de URLs y streams.
- Estados vacíos más claros.
- Mejoras responsive para móvil.
- Textos de ayuda más profesionales.

### Verificado

- Sintaxis JavaScript validada con `node --check`.
- Referencias de IDs HTML/JS comprobadas.
- Assets enlazados existentes.
- ZIP limpio, sin dependencias ni archivos peligrosos.
