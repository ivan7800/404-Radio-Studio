// Suite E2E de 404 Radio Studio.
//
// Cómo ejecutar (requiere Node, solo para desarrollo — la app publicada
// en GitHub Pages no necesita nada de esto):
//   npm install
//   npx playwright install chromium   (solo la primera vez)
//   npm test
//
// Estos tests nacen de la auditoría del 2026-07-07 (ver
// INFORME_AUDITORIA_V2_1.md). El objetivo principal del primer test es
// que el bug de `crossorigin="anonymous"` que rompía la reproducción en
// streams sin CORS no pueda volver a colarse sin que falle el CI.

const { test, expect } = require('@playwright/test');
const http = require('http');
const fs = require('fs');
const path = require('path');

test.describe('Carga básica', () => {
  test('la app carga sin errores de consola ni de página', async ({ page }) => {
    const errors = [];
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    page.on('pageerror', err => errors.push(err.message));

    await page.goto('/index.html');
    await page.waitForTimeout(500);

    expect(errors, `Errores encontrados: ${JSON.stringify(errors, null, 2)}`).toEqual([]);
  });

  test('el service worker se registra sin lanzar', async ({ page }) => {
    const pageErrors = [];
    page.on('pageerror', err => pageErrors.push(err.message));
    await page.goto('/index.html');
    await page.waitForTimeout(500);
    expect(pageErrors).toEqual([]);
  });
});

test.describe('Regresión crítica: CORS / crossorigin', () => {
  test('el visualizador no conecta streams externos a Web Audio', async ({ page }) => {
    // Conectar radios públicas sin CORS a MediaElementAudioSourceNode puede
    // silenciar la salida en navegadores modernos. El canvas debe ser una
    // animación segura y no interceptar el audio real.
    await page.goto('/index.html');
    const result = await page.evaluate(() => ({
      source: Boolean(state.source),
      audioCtx: Boolean(state.audioCtx),
      visualizerReady: state.visualizerReady
    }));
    expect(result).toEqual({ source: false, audioCtx: false, visualizerReady: false });
  });

  test('el elemento <audio> NO debe tener el atributo crossorigin', async ({ page }) => {
    // crossorigin="anonymous" obliga al navegador a exigir cabeceras CORS
    // a cada stream. La mayoría de streams Icecast/Shoutcast públicos no
    // las envían, así que ese atributo rompía la reproducción para gran
    // parte de las emisoras reales. Ver INFORME_AUDITORIA_V2_1.md, sección 2.
    await page.goto('/index.html');
    const hasCrossOrigin = await page.locator('#audio').evaluate(el => el.hasAttribute('crossorigin'));
    expect(hasCrossOrigin).toBe(false);
  });

  test('playStation() reproduce un stream sin cabeceras CORS', async ({ page }, testInfo) => {
    // Montamos un servidor local que imita un Icecast real: SIN
    // Access-Control-Allow-Origin. Si alguien reintroduce
    // crossorigin="anonymous" (o equivalente en JS), este test falla.
    const silence = fs.readFileSync(path.join(__dirname, 'fixtures', 'silence.mp3'));
    const streamServer = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'audio/mpeg' });
      let i = 0;
      const send = () => {
        if (i++ > 20) { res.end(); return; }
        res.write(silence);
        setTimeout(send, 50);
      };
      send();
    });
    const port = 8900 + (testInfo.workerIndex % 50);
    await new Promise(resolve => streamServer.listen(port, '127.0.0.1', resolve));

    try {
      await page.goto('/index.html');
      const result = await page.evaluate(async (streamPort) => {
        const fakeStation = {
          stationuuid: 'e2e-test-station',
          name: 'E2E Test Station',
          country: 'Testland',
          tags: 'test',
          favicon: '',
          url_resolved: `http://127.0.0.1:${streamPort}/stream.mp3`,
          homepage: '',
          codec: 'MP3',
          bitrate: 128,
          votes: 1
        };
        // playStation vive en el scope global de app.js
        await playStation(fakeStation);
        await new Promise(r => setTimeout(r, 700));
        const audio = document.getElementById('audio');
        return {
          playerState: document.getElementById('playerState').textContent,
          paused: audio.paused,
          readyState: audio.readyState
        };
      }, port);

      expect(result.paused).toBe(false);
      expect(result.readyState).toBeGreaterThanOrEqual(2); // HAVE_CURRENT_DATA o superior
      expect(result.playerState).toBe('En directo');
    } finally {
      streamServer.close();
    }
  });
});

test.describe('Filtros y valores por defecto', () => {
  test('el país por defecto es "todos los países", coherente con el fallback local', async ({ page }) => {
    await page.goto('/index.html');
    const value = await page.locator('#countrySelect').inputValue();
    expect(value).toBe('');
  });

  test('reset ("Reset / empezar de cero") deja el país en "todos los países"', async ({ page }) => {
    await page.goto('/index.html');
    await page.selectOption('#countrySelect', 'Spain');
    await page.click('#resetBtn');
    const value = await page.locator('#countrySelect').inputValue();
    expect(value).toBe('');
  });
});

test.describe('Skins', () => {
  const themes = ['gold', 'obsidian', 'oled', 'terminal', 'matrix', 'synthwave', 'nord', 'midnight', 'carbon', 'carpenter', 'crimson', 'universo'];

  for (const theme of themes) {
    test(`el tema "${theme}" es seleccionable desde el <select>`, async ({ page }) => {
      await page.goto('/index.html');
      await page.selectOption('#themeSelect', theme);
      const applied = await page.evaluate(() => document.documentElement.dataset.theme);
      expect(applied).toBe(theme);
    });
  }

  test('los 12 botones de skin rápida (Studio) existen y aplican tema', async ({ page }) => {
    await page.goto('/index.html');
    const buttons = page.locator('[data-theme-pick]');
    await expect(buttons).toHaveCount(12);
    await page.click('[data-theme-pick="crimson"]');
    const applied = await page.evaluate(() => document.documentElement.dataset.theme);
    expect(applied).toBe('crimson');
  });
});

test.describe('Resiliencia sin red', () => {
  test('una búsqueda con la API bloqueada cae al listado local sin romper la app', async ({ page }) => {
    await page.route('**://*.api.radio-browser.info/**', route => route.abort());
    await page.goto('/index.html');

    const errors = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.fill('#searchInput', 'jazz');
    await page.click('#searchForm button[type="submit"]');
    await page.waitForSelector('#sourceStat:has-text("Fallback local")', { timeout: 15000 });

    const stationCount = await page.locator('.station-card').count();
    expect(stationCount).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});

test.describe('Favoritos, cola e historial', () => {
  test('reproducir una emisora añade al historial y permite marcarla favorita', async ({ page }, testInfo) => {
    // Usamos un stream local simulado en vez de una emisora real de la
    // lista para que el test no dependa de tener salida a internet real
    // (ni de que esa emisora concreta siga viva el día que se ejecute CI).
    const silence = fs.readFileSync(path.join(__dirname, 'fixtures', 'silence.mp3'));
    const streamServer = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'audio/mpeg' });
      let i = 0;
      const send = () => {
        if (i++ > 20) { res.end(); return; }
        res.write(silence);
        setTimeout(send, 50);
      };
      send();
    });
    const port = 8800 + (testInfo.workerIndex % 50);
    await new Promise(resolve => streamServer.listen(port, '127.0.0.1', resolve));

    try {
      await page.goto('/index.html');
      await page.evaluate(async (streamPort) => {
        const fakeStation = {
          stationuuid: 'e2e-fav-station',
          name: 'E2E Fav Station',
          country: 'Testland',
          tags: 'test',
          favicon: '',
          url_resolved: `http://127.0.0.1:${streamPort}/stream.mp3`,
          homepage: '',
          codec: 'MP3',
          bitrate: 128,
          votes: 1
        };
        await playStation(fakeStation);
        await new Promise(r => setTimeout(r, 500));
      }, port);

      const historyCount = await page.locator('#historyCount').textContent();
      expect(Number(historyCount)).toBeGreaterThan(0);

      await page.click('#favBtn');
      const favCount = await page.locator('#favCount').textContent();
      expect(Number(favCount)).toBeGreaterThan(0);

      const favButtonPressed = await page.locator('#favBtn').getAttribute('aria-pressed');
      expect(favButtonPressed).toBe('true');
    } finally {
      streamServer.close();
    }
  });
});

test.describe('Lista de emisoras de respaldo', () => {
  test('ninguna emisora de respaldo usa un .pls/.m3u como url_resolved', async ({ page }) => {
    // <audio> no puede reproducir un archivo de playlist de texto
    // directamente (es el bug que tenía "Linn Jazz" en la versión
    // anterior). Este test evita que vuelva a colarse.
    await page.goto('/index.html');
    const badUrls = await page.evaluate(() =>
      sampleStations.filter(s => /\.(pls|m3u8?)(\?|$)/i.test(s.url_resolved))
    );
    expect(badUrls).toEqual([]);
  });

  test('el listado de respaldo tiene al menos 12 emisoras', async ({ page }) => {
    await page.goto('/index.html');
    const count = await page.locator('.station-card').count();
    expect(count).toBeGreaterThanOrEqual(12);
  });

  test('ninguna organización supera el 60% de las emisoras de respaldo', async ({ page }) => {
    // Lección de un caso real: si el fallback depende demasiado de un
    // solo proveedor (dominio) y ese proveedor falla para un usuario
    // (CDN/DNS/región), se cae la mayoría del fallback de golpe.
    await page.goto('/index.html');
    const hosts = await page.evaluate(() =>
      sampleStations.map(s => new URL(s.url_resolved).hostname.replace(/^ice\./, '').split('.').slice(-2).join('.'))
    );
    const counts = hosts.reduce((acc, h) => { acc[h] = (acc[h] || 0) + 1; return acc; }, {});
    const max = Math.max(...Object.values(counts));
    expect(max / hosts.length).toBeLessThanOrEqual(0.6);
  });
});

test.describe('Aviso de streams HTTP (mixed content)', () => {
  test('una emisora con url_resolved http:// muestra el badge de aviso', async ({ page }) => {
    await page.goto('/index.html');
    await page.evaluate(() => {
      state.stations = [{
        stationuuid: 'e2e-http', name: 'HTTP Station', country: 'Test',
        tags: '', favicon: '', url_resolved: 'http://example.com/stream.mp3',
        homepage: '', codec: 'MP3', bitrate: 128, votes: 1
      }];
      renderStations(state.stations);
    });
    await expect(page.locator('.badge-warn')).toHaveCount(1);
    await expect(page.locator('.badge-warn')).toContainText('HTTP');
  });

  test('las emisoras del fallback local (todas https) NO muestran el badge de aviso', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('.badge-warn')).toHaveCount(0);
  });
});

test.describe('Responsive', () => {
  test('el menú móvil abre y cierra en viewport de 390px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/index.html');

    await expect(page.locator('#mobileNav')).toBeHidden();
    await page.click('#menuBtn');
    await expect(page.locator('#mobileNav')).toBeVisible();
    await page.click('#menuBtn');
    await expect(page.locator('#mobileNav')).toBeHidden();
  });
});
