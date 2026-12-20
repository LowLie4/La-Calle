// App instalable (PWA): botón «Instalar la app» de Ajustes, registro del service worker (public/sw.js) y el aviso
// «Hay una versión nueva» que deja al jugador elegir cuándo recargar (nunca se recarga sola a mitad de partida).

/** ¿Es un iPhone o un iPad? (Safari no tiene `beforeinstallprompt`: se instala desde «Compartir».) */
export function esDispositivoApple(nav) {
  const ua = nav?.userAgent ?? '';
  return /iPhone|iPad|iPod/.test(ua) || (nav?.platform === 'MacIntel' && (nav?.maxTouchPoints ?? 0) > 1); // iPadOS se hace pasar por Mac
}

export const AYUDA_IOS = 'En iPhone y iPad: abre el juego en Safari, pulsa Compartir (el cuadrado con la flecha hacia arriba) y elige «Añadir a pantalla de inicio».';
export const AYUDA_SIN_AVISO = 'Abre el menú del navegador (⋮ o ⋯) y elige «Instalar app» o «Añadir a pantalla de inicio».';

const instaladaYa = (ventana) => Boolean(ventana.matchMedia?.('(display-mode: standalone)').matches || ventana.navigator?.standalone === true);

/**
 * Botón de instalar en Ajustes. `bloque` contiene `boton` y el párrafo `ayuda`. Con `beforeinstallprompt` (Chrome, Edge,
 * Android) abre el diálogo del sistema; en iPhone/iPad enseña los pasos de Safari; si ya está instalada, se oculta.
 */
export function crearInstalacion({ ventana = window, bloque, boton, ayuda, avisar = () => {} }) {
  let evento = null;
  const apple = esDispositivoApple(ventana.navigator);

  function pintar() {
    if (instaladaYa(ventana)) { bloque.hidden = true; return; }
    // Sin el evento (Safari, Firefox o aún no listo) igualmente se enseña cómo instalarla a mano.
    bloque.hidden = false;
    ayuda.hidden = !(ayuda.dataset.visible === 'si' || (apple && !evento));
  }

  ventana.addEventListener('beforeinstallprompt', (ev) => {
    ev.preventDefault();
    evento = ev;
    delete ayuda.dataset.visible;
    pintar();
  });
  ventana.addEventListener('appinstalled', () => { evento = null; bloque.hidden = true; avisar('¡App instalada! Ya puedes abrirla desde tu pantalla de inicio.'); });

  boton.addEventListener('click', async () => {
    if (evento) {
      const e = evento;
      evento = null; // solo se puede usar una vez
      try { await e.prompt(); await e.userChoice; } catch { /* el jugador cerró el diálogo */ }
      pintar();
      return;
    }
    ayuda.textContent = apple ? AYUDA_IOS : AYUDA_SIN_AVISO;
    ayuda.dataset.visible = 'si';
    ayuda.hidden = false;
  });
  if (apple) ayuda.textContent = AYUDA_IOS;
  pintar();
  return { actualizar: pintar, hayEvento: () => evento !== null };
}

/**
 * Registra el service worker (solo en producción, con https o localhost y sin `?sin-sw`) y avisa cuando hay versión nueva.
 * Con `?sin-sw` además da de baja el que hubiera y borra sus cachés, por si un jugador se quedara atascado.
 */
export async function registrarServiceWorker({ ventana = window, documento = document, produccion = import.meta.env?.PROD, avisar = () => {} } = {}) {
  const nav = ventana.navigator;
  if (!nav || !('serviceWorker' in nav)) return null;
  const sinSw = new URLSearchParams(ventana.location.search).has('sin-sw');
  if (sinSw) {
    try {
      for (const r of await nav.serviceWorker.getRegistrations()) await r.unregister();
      for (const k of await ventana.caches?.keys?.() ?? []) if (k.startsWith('la-calle-')) await ventana.caches.delete(k);
    } catch { /* nada que dar de baja */ }
    return null;
  }
  const seguro = ventana.isSecureContext || ['localhost', '127.0.0.1'].includes(ventana.location.hostname);
  if (!produccion || !seguro) return null;

  let recargaPedida = false;
  nav.serviceWorker.addEventListener('controllerchange', () => { if (recargaPedida) ventana.location.reload(); });

  function mostrarAviso(esperando) {
    if (documento.getElementById('aviso-nueva-version')) return;
    const caja = documento.createElement('div');
    caja.id = 'aviso-nueva-version';
    caja.className = 'aviso-nueva-version';
    caja.setAttribute('role', 'status');
    caja.innerHTML = '<span>Hay una versión nueva: recarga para actualizar</span><button class="boton principal" data-recargar>Recargar</button><button class="cerrar-aviso" data-cerrar aria-label="Más tarde" title="Más tarde">✕</button>';
    caja.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-cerrar]')) caja.remove();
      else if (ev.target.closest('[data-recargar]')) {
        recargaPedida = true;
        caja.querySelector('[data-recargar]').disabled = true;
        esperando.postMessage({ tipo: 'activar' }); // al activarse, `controllerchange` recarga la página
        setTimeout(() => ventana.location.reload(), 3000); // por si el navegador no avisara
      }
    });
    documento.body.append(caja);
  }

  try {
    const registro = await nav.serviceWorker.register(new URL('sw.js', documento.baseURI).href);
    const vigilar = (trabajador) => {
      trabajador.addEventListener('statechange', () => {
        // «installed» con un controlador ya activo = actualización (en la primera instalación no hay aviso).
        if (trabajador.state === 'installed' && nav.serviceWorker.controller) mostrarAviso(trabajador);
      });
    };
    if (registro.waiting && nav.serviceWorker.controller) mostrarAviso(registro.waiting);
    if (registro.installing) vigilar(registro.installing);
    registro.addEventListener('updatefound', () => registro.installing && vigilar(registro.installing));
    // Mirar si hay versión nueva al volver a la pestaña, para quien deja el juego abierto días.
    documento.addEventListener('visibilitychange', () => { if (!documento.hidden) registro.update().catch(() => {}); });
    return registro;
  } catch (e) {
    console.info('No se pudo registrar el modo sin conexión:', e?.message ?? e);
    return null;
  }
}
