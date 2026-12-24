// Service worker de La Calle (app instalable y modo sin conexión). Vive en la raíz de la app (no en js/) para que su
// alcance sea toda la app, también en una subcarpeta como /La-Calle/. Escrito a mano, sin dependencias.
//
// Las marcas __…__ las sustituye el plugin «la-calle-pwa» de vite.config.js al construir (versión del juego, huella del
// build y listas de archivos). En desarrollo no se registra y, si se abriera tal cual, las listas salen vacías.
//
// Estrategia:
//  · Página (HTML) y todo lo que no tenga huella: RED PRIMERO con caída a caché → las actualizaciones llegan en cuanto hay red.
//  · Assets de Vite con huella en el nombre (assets/xxx-1a2b3c4d.js|css|woff2) y modelos 3D, texturas y miniaturas:
//    CACHÉ PRIMERO (no cambian sin cambiar de nombre o de huella → carga instantánea y sin red).
//  · NUNCA se tocan: peticiones que no son GET, otros orígenes (Supabase, servidor de la partida en línea, fuentes
//    externas) ni nada de inicio de sesión (/auth/, access_token, code=, error=…): pasan directas a la red.
//  · La caché de código lleva la versión del juego y la huella del build, y se purga al activar la nueva; la de
//    modelos/texturas solo cambia cuando cambia alguno de esos archivos.
//  · Una versión nueva NO se activa sola: la página avisa («Hay una versión nueva») y, al pulsar «Recargar», le manda
//    {tipo: 'activar'}. La primera instalación sí se activa enseguida para que el juego funcione sin conexión ya.

const VERSION = '__VERSION__';
const BUILD = '__BUILD__';
const ESTATICOS = '__ESTATICOS__';
const lista = (texto) => { try { return JSON.parse(texto); } catch { return []; } };
const PRECACHE_APP = lista('__PRECACHE_APP__');
const PRECACHE_ESTATICOS = lista('__PRECACHE_ESTATICOS__');

const CACHE_APP = `la-calle-app-${VERSION}-${BUILD}`;
const CACHE_ESTATICOS = `la-calle-estaticos-${ESTATICOS}`;
const ALCANCE = self.registration.scope; // p. ej. https://lowlie4.github.io/La-Calle/
const aUrl = (ruta) => new URL(ruta, ALCANCE).href;
// `ignoreVary`: el servidor responde «Vary: Origin» y las peticiones de módulos llevan Origin; sin esto no encontraría nada guardado.
const ESPERA_RED_MS = 5000; // con red lenta se tira de la caché pasado este tiempo (si hay algo guardado)

self.addEventListener('install', (ev) => {
  ev.waitUntil((async () => {
    const app = await caches.open(CACHE_APP);
    await app.addAll(PRECACHE_APP.map(aUrl)); // todo o nada: o queda la versión completa o no se instala
    // Modelos y texturas: lo que se pueda; si falla alguno se guardará cuando el juego lo pida.
    const estaticos = await caches.open(CACHE_ESTATICOS);
    await Promise.all(PRECACHE_ESTATICOS.map(async (ruta) => {
      try { const url = aUrl(ruta); if (!(await estaticos.match(url))) await estaticos.add(url); } catch { /* se guardará al usarlo */ }
    }));
    // Primera instalación: se activa ya. Una actualización espera a que el jugador lo decida (mensaje «activar»).
    if (!self.registration.active) await self.skipWaiting();
  })());
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil((async () => {
    for (const nombre of await caches.keys()) {
      if (nombre.startsWith('la-calle-') && nombre !== CACHE_APP && nombre !== CACHE_ESTATICOS) await caches.delete(nombre);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (ev) => {
  if (ev.data?.tipo === 'activar') self.skipWaiting();
  else if (ev.data?.tipo === 'version') ev.source?.postMessage({ tipo: 'version', version: VERSION, build: BUILD });
});

// ---------- Avisos (docs/avisos.md) ----------
// Con el juego abierto los enseña la página (js/ui/panelAvisos.js); aquí llegan los que manda el servidor con el juego cerrado
// ({ tipo, titulo, texto, abrir, calle }, de servidor/avisos.js) y lo que pasa al pulsar cualquiera de los dos.
const ventanasDelJuego = async () => (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => c.url.startsWith(ALCANCE));
// Safari retira el permiso a la web que recibe un aviso y no lo enseña; los demás lo perdonan si el juego está a la vista.
const HAY_QUE_ENSENARLO = /AppleWebKit/.test(self.navigator.userAgent) && !/Chrome|Chromium/.test(self.navigator.userAgent);
const REPETIDO_MS = 60000; // la página acaba de enseñar el mismo: se sustituye sin volver a sonar

self.addEventListener('push', (ev) => {
  ev.waitUntil((async () => {
    let d = null;
    try { d = ev.data?.json(); } catch { /* no es nuestro formato */ }
    if (typeof d?.titulo !== 'string') d = { tipo: 'general', titulo: 'La Calle', texto: 'Hay novedades en tu calle.', abrir: 'calle' };
    const aLaVista = (await ventanasDelJuego()).some((c) => c.visibilityState === 'visible');
    if (aLaVista && d.tipo !== 'prueba' && !HAY_QUE_ENSENARLO) return; // ya lo está viendo en el juego
    const tag = `la-calle-${d.tipo}`;
    const iguales = await self.registration.getNotifications({ tag });
    await self.registration.showNotification(d.titulo, {
      body: d.texto, tag, lang: 'es', icon: aUrl('iconos/icon-192.png'),
      renotify: !iguales.some((n) => n.data?.ms > Date.now() - REPETIDO_MS),
      data: { abrir: d.abrir, calle: d.calle ?? null, ms: Date.now() },
    });
  })());
});

self.addEventListener('notificationclick', (ev) => {
  ev.notification.close();
  const { abrir = 'calle', calle = null } = ev.notification.data ?? {};
  ev.waitUntil((async () => {
    const abiertas = await ventanasDelJuego();
    const ventana = abiertas.find((c) => c.visibilityState === 'visible') ?? abiertas[0];
    if (ventana) {
      ventana.postMessage({ tipo: 'aviso', abrir, calle });
      await ventana.focus();
      return;
    }
    const url = new URL(ALCANCE);
    url.searchParams.set('aviso', abrir);
    if (calle) url.searchParams.set('calle', calle);
    await self.clients.openWindow(url.href);
  })());
});

const SESION = /\/auth\/|access_token|refresh_token|[?&](code|error|error_description|token_hash|type)=/;
const ESTATICO = /\/(modelos|texturas|miniaturas)\//;
const CON_HUELLA = /\/assets\/.+-[A-Za-z0-9_-]{8,}\.(js|css|woff2?|png|svg|jpg|webp|json)$/;

async function guardar(nombreCache, peticion, respuesta) {
  if (!respuesta || respuesta.status !== 200 || respuesta.type !== 'basic') return;
  try { await (await caches.open(nombreCache)).put(peticion, respuesta.clone()); } catch { /* sin espacio: da igual */ }
}

async function cachePrimero(peticion, nombreCache) {
  const guardada = await caches.match(peticion, { ignoreSearch: true, ignoreVary: true });
  if (guardada) return guardada;
  const respuesta = await fetch(peticion);
  await guardar(nombreCache, peticion, respuesta);
  return respuesta;
}

function conTiempo(promesa, ms) {
  return new Promise((resolver, rechazar) => {
    const t = setTimeout(() => rechazar(new Error('tiempo')), ms);
    promesa.then((v) => { clearTimeout(t); resolver(v); }, (e) => { clearTimeout(t); rechazar(e); });
  });
}

async function redPrimero(peticion, esPagina) {
  const sinBusqueda = peticion.url.split(/[?#]/)[0];
  const enRed = fetch(peticion);
  try {
    const hayCopia = await caches.match(sinBusqueda, { ignoreSearch: true, ignoreVary: true });
    const respuesta = await (hayCopia ? conTiempo(enRed, ESPERA_RED_MS) : enRed);
    if (respuesta.ok) {
      // La página se guarda sin la parte de ?busqueda para poder abrirla sin conexión desde cualquier enlace.
      await guardar(CACHE_APP, esPagina ? new Request(sinBusqueda) : peticion, respuesta);
    }
    return respuesta;
  } catch (error) {
    const copia = (await caches.match(peticion, { ignoreSearch: esPagina, ignoreVary: true }))
      ?? (esPagina ? (await caches.match(aUrl('index.html'), { ignoreVary: true })) ?? (await caches.match(ALCANCE, { ignoreVary: true })) : undefined);
    if (copia) { enRed.catch(() => {}); return copia; }
    throw error;
  }
}

self.addEventListener('fetch', (ev) => {
  const peticion = ev.request;
  if (peticion.method !== 'GET') return;
  const url = new URL(peticion.url);
  if (url.origin !== self.location.origin) return; // Supabase, servidor en línea, OAuth, fuentes externas…
  if (SESION.test(url.pathname + url.search)) return; // inicio de sesión y enlaces mágicos: directos a la red
  if (!url.href.startsWith(ALCANCE)) return;
  if (peticion.headers.has('range')) return; // sin respuestas parciales
  const esPagina = peticion.mode === 'navigate';
  if (!esPagina && (ESTATICO.test(url.pathname) || CON_HUELLA.test(url.pathname))) {
    ev.respondWith(cachePrimero(peticion, ESTATICO.test(url.pathname) ? CACHE_ESTATICOS : CACHE_APP));
  } else {
    ev.respondWith(redPrimero(peticion, esPagina));
  }
});
