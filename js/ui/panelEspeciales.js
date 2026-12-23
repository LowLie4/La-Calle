// Clientes especiales (docs/clientes-especiales.md): los estrena en la calle, avisa de quién viene y de quién se va, enseña la
// ficha fija mientras hay uno en tu local (qué ve y cuánto le queda) y abre el álbum «Clientes que has conocido».
// Lo que pasa de verdad lo decide js/sim/especiales.js; aquí solo se mira el estado y se cuenta.
import { T } from '../textos.js';
import { DURA_VISITA, ESTRELLAS_BUENA } from '../sim/datos/especiales.js';
import { conocido, rachaParaFiel } from '../sim/especiales.js';
import { LINEA_COMERCIO, LINEA_RESTAURANTE } from '../sim/datos/prestigio.js';
import { idNegocio } from '../sim/datos/negocios.js';
import { diaDeIntervalo, EPOCA_MS, MS_POR_INTERVALO } from '../sim/tiempo.js';
import { formatearMonedas } from '../formato.js';
import { escapar, listaPrueba } from './paneles.js';
import { cuentaAtras } from './textosSabotajes.js';
import {
  cuentaAlbum, fichasAlbum, personajeDe, pruebaEnLocal, textoDespedida, textoEfecto, textoFiel, textoInicioEspeciales, textoLlegada, tituloFicha,
} from './textosEspeciales.js';

const tx = T.especiales;
export const ACCION_ESTRENAR = 'estrenarEspeciales';

/**
 * ctx: { $, leerEstado, ejecutar, red() → { sinEspeciales }, clave() (qué partida es), avisar, registrar, sonido, ahora() (ms de la calle),
 *        visitando() (¿se está mirando el local de otro?), celebrar() }.
 */
export function crearPanelEspeciales({ $, leerEstado, ejecutar, red, clave, avisar, registrar, sonido, ahora, visitando, celebrar }) {
  const dlg = $('especiales');
  const cuerpo = $('especiales-cuerpo');
  const ficha = $('aviso-especial');
  let pedidoEn = null; // partida en la que ya se ha pedido estrenarlos en esta sesión (si el servidor no los conoce, no se insiste)
  let estadoVisto = null;
  let dentro = null; // Set «id:desde» de los que ya se sabe que están en tu local; null: aún sin mirar
  let ultimoVisto = -1; // intervalo de la última despedida contada
  let diaAnunciado = null;
  let ultimoRefresco = 0;
  let htmlFicha = '';
  let htmlAlbum = '';

  const enMiLocal = (e) => (e.barrio.especiales?.enCurso ?? []).filter((v) => v.local === e.jugador && personajeDe(v.id));
  const despedidas = (e) => e.registro.filter((r) => r.tipo === 'especial' && r.local === e.jugador && personajeDe(r.id));

  /** La primera vez que se abre una partida sin ellos: a partir de ahora vienen. */
  function estrenar(e) {
    if (e.barrio.especiales || pedidoEn === clave() || visitando() || red().sinEspeciales) return;
    pedidoEn = clave();
    ejecutar({ tipo: ACCION_ESTRENAR });
  }

  function anunciarDia(e) {
    const dia = diaDeIntervalo(e.intervalo);
    if (!e.barrio.especiales || dia === diaAnunciado) return;
    diaAnunciado = dia;
    const texto = textoInicioEspeciales(e);
    if (texto) registrar(texto);
  }

  /** Quién ha llegado y quién se ha ido de tu local desde la última vez que se miró. */
  function revisar(e) {
    const ahoraDentro = new Set(enMiLocal(e).map((v) => `${v.id}:${v.desde}`));
    const idas = despedidas(e).filter((r) => r.intervalo > ultimoVisto);
    if (dentro === null) { // al abrir el juego o cambiar de partida: lo de antes no es noticia
      dentro = ahoraDentro;
      ultimoVisto = idas.reduce((m, r) => Math.max(m, r.intervalo), ultimoVisto);
      return;
    }
    for (const r of idas) {
      ultimoVisto = Math.max(ultimoVisto, r.intervalo);
      if (r.intervalo < e.intervalo - DURA_VISITA) continue; // ya lo ha contado «Mientras no estabas»
      const p = personajeDe(r.id);
      const buena = r.estrellas >= ESTRELLAS_BUENA;
      registrar(textoDespedida(p, r));
      avisar(textoDespedida(p, r), 4000);
      const efecto = textoEfecto(p, r.estrellas);
      if (efecto) registrar(efecto);
      const c = conocido(e.locales[e.jugador], p.id);
      if (buena && c?.ultima === r.intervalo && c.racha === rachaParaFiel(p)) registrar(textoFiel(p));
      sonido.efecto(buena ? 'especial_contento' : 'especial_enfadado');
      if (r.estrellas >= 5) celebrar();
    }
    for (const v of enMiLocal(e)) {
      if (dentro.has(`${v.id}:${v.desde}`)) continue;
      registrar(textoLlegada(personajeDe(v.id)));
      avisar(textoLlegada(personajeDe(v.id)), 4000);
      sonido.efecto('campanilla');
    }
    dentro = ahoraDentro;
  }

  // ---------- Ficha fija ----------
  function pintarFicha(e) {
    const lista = enMiLocal(e);
    const v = lista.reduce((a, b) => (!a || b.fin < a.fin ? b : a), null); // si hay más de uno, el que antes se va
    if (!v) {
      if (!ficha.hidden) { ficha.hidden = true; htmlFicha = ''; }
      return;
    }
    const p = personajeDe(v.id);
    const pruebas = pruebaEnLocal(e.locales[e.jugador], p, v.desde);
    const queda = Math.max(0, EPOCA_MS + (v.fin + 1) * MS_POR_INTERVALO - ahora());
    // El detalle va para el lector de pantalla y el ratón; tocando se abre el álbum por su página, con todo escrito.
    const html = `<span class="aviso-icono" aria-hidden="true">${p.icono}</span>
      <span class="aviso-textos"><b>${escapar(p.nombre)}${lista.length > 1 ? ` +${lista.length - 1}` : ''}</b>
        <span class="aviso-pruebas">${pruebas.map((r) => `<span role="img" aria-label="${escapar(r.texto)}: ${r.ok ? tx.cumple : tx.noCumple}" title="${escapar(r.texto)}">${r.ok ? '✅' : '❌'}</span>`).join('')}</span></span>
      <span class="aviso-cuenta">${cuentaAtras(queda)}</span>`;
    if (html === htmlFicha) return;
    htmlFicha = html;
    ficha.innerHTML = html;
    ficha.title = tituloFicha(p);
    ficha.dataset.especial = p.id;
    ficha.hidden = false;
  }

  // ---------- Álbum ----------
  function htmlPersonaje(f, visita, e) {
    if (!f.conocido) {
      return `<li class="ficha-especial sin-conocer" data-personaje="${f.id}"><span class="sab-icono" aria-hidden="true">❔</span>
        <div class="sab-texto"><h3>${f.nombre}</h3><p>${escapar(f.texto)}</p><small>${f.hora}</small></div></li>`;
    }
    const corazones = `<span class="corazones" aria-hidden="true">${'💛'.repeat(f.corazones)}${'🤍'.repeat(f.metaFiel - f.corazones)}</span>`;
    return `<li class="ficha-especial${f.fiel ? ' fiel' : ''}${visita ? ' aqui' : ''}" data-personaje="${f.id}">
      <span class="sab-icono" aria-hidden="true">${f.icono}</span>
      <div class="sab-texto"><h3>${escapar(f.nombre)} <small>${escapar(f.quien)}</small></h3>
        <p>${escapar(f.texto)}</p>
        ${visita ? `<p class="visita-donde">${tx.enTuLocal}</p>${listaPrueba(e.locales[e.jugador], personajeDe(f.id), visita.desde)}`
          : `<p><b>${tx.album.busca}</b> ${escapar(f.busca.join(' · '))}</p>`}
        <small>${f.cuenta}</small><small>${corazones} ${f.estadoFiel}</small><small>${f.hora}</small></div></li>`;
  }

  function pintarAlbum() {
    const e = leerEstado();
    const local = e.locales[e.jugador];
    const { n, total } = cuentaAlbum(local);
    const mia = idNegocio(local);
    const lineas = mia === LINEA_COMERCIO ? [LINEA_COMERCIO, LINEA_RESTAURANTE] : [LINEA_RESTAURANTE, LINEA_COMERCIO];
    const visitas = new Map(enMiLocal(e).map((v) => [v.id, v]));
    const propinas = local.especiales?.propinas ?? 0;
    const html = `<p>${tx.album.intro(n, total)}${propinas > 0 ? ` ${tx.album.propinas(formatearMonedas(propinas))}` : ''}</p>
      ${lineas.map((l) => `<h3 class="sab-grupo-titulo">${tx.album[l]}</h3>
        <ul class="album-especiales">${fichasAlbum(local, l).map((f) => {
          // Quien está ahora en tu local por primera vez aún no consta (se apunta al irse), pero ya se le ve la cara.
          const visita = visitas.get(f.id) ?? null;
          return visita && !f.conocido ? htmlNuevo(visita, e) : htmlPersonaje(f, visita, e);
        }).join('')}</ul>`).join('')}
      <div class="botones-dialogo"><button type="button" class="boton principal" data-album="cerrar">${tx.album.cerrar} <kbd>Esc</kbd></button></div>`;
    if (html === htmlAlbum) return;
    htmlAlbum = html;
    const scroll = cuerpo.scrollTop;
    const conFoco = document.activeElement?.dataset?.album === 'cerrar';
    cuerpo.innerHTML = html;
    cuerpo.scrollTop = scroll;
    if (conFoco) cuerpo.querySelector('[data-album="cerrar"]')?.focus({ preventScroll: true });
  }

  function htmlNuevo(visita, e) {
    const p = personajeDe(visita.id);
    return `<li class="ficha-especial aqui" data-personaje="${p.id}"><span class="sab-icono" aria-hidden="true">${p.icono}</span>
      <div class="sab-texto"><h3>${escapar(p.nombre)} <small>${escapar(tx.personajes[p.id].quien)}</small></h3>
        <p>${escapar(tx.personajes[p.id].historia)}</p><p class="visita-donde">${tx.enTuLocal}</p>
        ${listaPrueba(e.locales[e.jugador], p, visita.desde)}</div></li>`;
  }

  /** Abre el álbum; con `id`, por la página de ese personaje. */
  function abrir(id = null) {
    if (dlg.open) return;
    $('especiales-titulo').textContent = tx.album.titulo;
    htmlAlbum = '';
    pintarAlbum();
    dlg.showModal();
    cuerpo.scrollTop = 0;
    const suya = id ? cuerpo.querySelector(`[data-personaje="${id}"]`) : null;
    if (suya) suya.scrollIntoView({ block: 'center' });
    cuerpo.focus({ preventScroll: true }); // con las flechas se recorre el álbum
  }

  ficha.addEventListener('click', () => abrir(ficha.dataset.especial));
  cuerpo.addEventListener('click', (ev) => { if (ev.target.closest('[data-album="cerrar"]')) dlg.close(); });
  $('especiales-cerrar').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => { cuerpo.textContent = ''; htmlAlbum = ''; });

  return {
    abrir,
    /** Al cambiar de partida: lo que ya había en ella no es noticia. */
    reiniciar() {
      dentro = null;
      ultimoVisto = -1;
      diaAnunciado = null;
      estadoVisto = null;
      pedidoEn = null;
      if (dlg.open) dlg.close();
    },
    /** Se llama en cada fotograma. */
    actualizar() {
      const e = leerEstado();
      if (e !== estadoVisto) {
        estrenar(e);
        const nuevo = leerEstado(); // estrenar puede haberlo cambiado
        estadoVisto = nuevo;
        anunciarDia(nuevo);
        revisar(nuevo);
      }
      if (performance.now() - ultimoRefresco <= 250) return;
      ultimoRefresco = performance.now();
      pintarFicha(leerEstado());
      if (dlg.open) pintarAlbum();
    },
  };
}
