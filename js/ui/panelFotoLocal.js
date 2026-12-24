// Diálogo de la foto del local (0.40.5): enseña la foto recién hecha (con marco de postal) y deja descargarla o compartirla. El
// diálogo se crea la primera vez que se usa; la captura la hace js/ui/fotoLocal.js con el lienzo 3D que le pasa app.js.
import { T } from '../textos.js';
import { descargarFoto, compartirFoto, puedeCompartirArchivos, nombreArchivoFoto } from './fotoLocal.js';

/**
 * ctx: { avisar(texto, ms), sonido?: { efecto(nombre) } }. Devuelve { abrir(vista, nombreLocal), abierto() }.
 * `vista` es la vista 3D del interior: vista.foto({ nombre, fecha }) → Promise<Blob>.
 */
export function crearPanelFotoLocal({ avisar, sonido = null }) {
  let dlg = null;
  let img = null;
  let botonCompartir = null;
  let actual = null; // { blob, url, nombreArchivo, nombreLocal }
  let ocupado = false;
  const textos = T.graficosLocal.foto;

  function soltar() {
    if (actual?.url) URL.revokeObjectURL(actual.url);
    actual = null;
    if (img) img.removeAttribute('src');
  }

  function crear() {
    dlg = document.createElement('dialog');
    dlg.className = 'dialogo dialogo-foto';
    dlg.setAttribute('aria-labelledby', 'foto-local-titulo');
    dlg.innerHTML = `
      <h2 id="foto-local-titulo"></h2>
      <img class="foto-previa" alt="">
      <div class="botones-dialogo">
        <button type="button" class="boton secundario" data-foto="cerrar"></button>
        <button type="button" class="boton secundario" data-foto="compartir"></button>
        <button type="button" class="boton principal" data-foto="descargar"></button>
      </div>`;
    dlg.querySelector('h2').textContent = textos.dialogo;
    img = dlg.querySelector('img');
    dlg.querySelector('[data-foto="cerrar"]').textContent = textos.cerrar;
    botonCompartir = dlg.querySelector('[data-foto="compartir"]');
    botonCompartir.textContent = textos.compartir;
    dlg.querySelector('[data-foto="descargar"]').textContent = textos.descargar;
    dlg.addEventListener('click', async (ev) => {
      const b = ev.target.closest('[data-foto]');
      if (!b || !actual) return;
      if (b.dataset.foto === 'cerrar') dlg.close();
      else if (b.dataset.foto === 'descargar') { descargarFoto(actual.blob, actual.nombreArchivo); avisar(textos.descargada, 2200); }
      else if (b.dataset.foto === 'compartir') {
        const r = await compartirFoto(actual.blob, {
          nombreArchivo: actual.nombreArchivo, titulo: textos.compartirTitulo(actual.nombreLocal), texto: textos.compartirTexto(actual.nombreLocal),
        });
        if (r === 'compartida') avisar(textos.compartida, 2200);
        else if (r === 'no-disponible') avisar(textos.sinCompartir, 3200);
      }
    });
    dlg.addEventListener('close', soltar);
    document.body.append(dlg);
  }

  /** Hace la foto de la vista y abre el diálogo. Si ya hay una en marcha, no hace nada. */
  async function abrir(vista, nombreLocal) {
    if (ocupado || !vista?.foto || document.querySelector('dialog[open]')) return false;
    ocupado = true;
    try {
      const fecha = new Date();
      const blob = await vista.foto({ nombre: nombreLocal, fecha });
      if (!dlg) crear();
      soltar();
      actual = { blob, url: URL.createObjectURL(blob), nombreArchivo: nombreArchivoFoto(nombreLocal, fecha), nombreLocal };
      img.src = actual.url;
      img.alt = textos.alt(nombreLocal);
      botonCompartir.hidden = !puedeCompartirArchivos();
      sonido?.efecto?.('colocar');
      dlg.showModal();
      return true;
    } catch (e) {
      console.info('No se pudo hacer la foto.', e?.message ?? e);
      avisar(textos.error, 3000);
      return false;
    } finally {
      ocupado = false;
    }
  }

  return { abrir, abierto: () => Boolean(dlg?.open) };
}
