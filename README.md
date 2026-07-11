# 404 Radio Studio v2.0.10

Radio web premium, estática y preparada para GitHub Pages. No necesita backend, Node ni base de datos.

## Qué incluye

- Buscador online con Radio Browser, con filtro de compatibilidad real por códec (`canPlayType`).
- 13 emisoras locales de respaldo HTTPS/MP3, repartidas entre varios proveedores (ningún proveedor supera el 60% de la lista) para no depender de un único servidor si Radio Browser falla.
- Favoritos, cola, historial y estadísticas de escucha, todo en `localStorage` del navegador (sin backend, sin telemetría).
- 12 skins premium vía variables CSS (Gold, Obsidian, OLED Black, Terminal, Matrix, Synthwave, Nord, Midnight Blue, Carbon Fiber, Carpenter 1987, Crimson 404, Universo 404).
- Sleep timer con bajada de volumen opcional.
- Modo focus.
- Backup y restauración en JSON.
- Atajos de teclado: `Espacio` reproducir/pausar, `F` favorito, `N` aleatoria, `/` buscar, `M` silenciar.
- PWA instalable en GitHub Pages (manifest + service worker), con detección de modo `file://` para no romper la consola al abrir el HTML directamente.
- Reintento automático de emisora alternativa compatible si un stream falla al reproducir.

## Cómo probar en local

Abrir el HTML con doble clic sirve para revisar la interfaz, pero no es la prueba real de PWA (el manifest y el service worker no se registran en modo `file://` a propósito, para evitar errores CORS). Para probar como en GitHub Pages, usa un servidor local:

```bash
python3 -m http.server 8080
```

Después abre:

```text
http://localhost:8080
```

## Tests automatizados (opcional, solo desarrollo)

El proyecto incluye una suite Playwright en `tests/` que no es necesaria para publicar en GitHub Pages, solo para verificar regresiones antes de subir cambios:

```bash
npm install
npx playwright install chromium   # solo la primera vez
npm test
```

## Cómo subir a GitHub Pages

1. Sube el contenido de esta carpeta a la raíz del repositorio.
2. La raíz debe contener `index.html`, `styles.css`, `app.js`, `manifest.webmanifest`, `sw.js` y `assets/`.
3. No subas `node_modules`, `test-results`, `playwright-report` ni carpetas temporales (ya cubierto por el `.gitignore` incluido).
4. En GitHub: `Settings > Pages > Deploy from a branch`.
5. Rama `main`, carpeta `/root`.
6. Guarda y espera a que GitHub Pages publique la URL pública.

## Nota sobre redes corporativas

La app no usa backend ni proxy. Si una empresa bloquea streaming externo por firewall, proxy o política de seguridad, la app no puede saltarse ese bloqueo desde GitHub Pages. En ese caso la interfaz funciona con normalidad, pero ciertas emisoras no sonarán en esa red.

## Licencia

Ver [`LICENSE`](./LICENSE).
