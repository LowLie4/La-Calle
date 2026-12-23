// Pestaña «Amigos»: cuenta, calles con amigos, crear una calle o unirse con un código. Devuelve HTML;
// app.js atiende los clics y los formularios (data-amigos).
import { botonSalir, escapar } from '../ui/paneles.js';
import { BOTS_POR_CALLE } from '../sim/datos/bots.js';
import { T } from '../textos.js';

const MAX_LOCALES = BOTS_POR_CALLE + 1; // igual que servidor/sync.js

/**
 * Petición al servidor para abrir una calle a partir de los campos del formulario. La casilla «Permitir sabotajes» sale
 * marcada y manda siempre un booleano (una casilla sin marcar no aparece en el formulario: sería «no indicado» y el
 * servidor lo tomaría como apagado de todos modos, pero así queda explícito).
 */
export function peticionCrearCalle(datos) {
  return {
    op: 'crear',
    nombreCalle: datos.nombreCalle,
    nombreLocal: datos.nombreLocal,
    bots: Number(datos.bots ?? BOTS_POR_CALLE),
    sabotajes: datos.sabotajes === 'si',
  };
}

function hace(ms) {
  if (ms === null) return 'todavía no';
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  return s < 60 ? `hace ${s} s` : `hace ${Math.floor(s / 60)} min`;
}

/**
 * info: { cargando, prueba, sesion: { nombre, email } | null, calles: [...] | null, actual: { id, nombre, codigo } | null,
 *         estadoRed: { pendientes, ultimaSync, ultimoError } | null, mensaje, error, ocupado, nombreLocal,
 *         salirCalle: { sinExpulsar (motivo por el que ahora no se puede, o null) } | null (null: eres el anfitrión),
 *         invitacion: código de una calle a la que te han invitado (enlace ?unirse=) | null }
 */
export function renderAmigos(info) {
  const avisos = `${info.mensaje ? `<p class="aviso-red ok">${escapar(info.mensaje)}</p>` : ''}${info.error ? `<p class="aviso-red error">${escapar(info.error)}</p>` : ''}`;
  const prueba = info.prueba ? '<p class="nota"><b>Modo de prueba:</b> el servidor corre dentro de esta página.</p>' : '';
  const invitacion = info.invitacion ? escapar(info.invitacion) : '';
  const avisoInvitacion = invitacion
    ? `<p class="aviso-red ok invitacion">📨 Te han invitado a una calle (código <b>${invitacion}</b>).
        ${info.sesion ? 'Elige el nombre de tu restaurante y pulsa «Unirme».' : 'Entra con tu cuenta y te llevamos allí.'}</p>` : '';
  if (info.cargando) return `${prueba}${avisoInvitacion}<p class="nota">Conectando…</p>`;
  if (!info.sesion) {
    return `${prueba}
      <p class="nota">Juega en la misma calle que tus amigos: cada uno lleva su restaurante y os repartís los clientes de verdad.
        Los huecos libres los ocupan vecinos automáticos.</p>
      ${avisoInvitacion}${avisos}
      <form class="formulario" data-amigos="enlace">
        <label>Tu correo <input type="email" name="email" required autocomplete="email" placeholder="tu@correo.es"></label>
        <button class="boton" type="submit" ${info.ocupado ? 'disabled' : ''}>Enviarme un enlace para entrar</button>
      </form>
      <p class="nota separador">o bien</p>
      <button class="boton secundario" data-amigos="google" ${info.ocupado ? 'disabled' : ''}>Entrar con Google</button>
      <p class="nota">Sin contraseñas: te llega un enlace al correo y con abrirlo ya estás dentro.</p>`;
  }
  const actual = info.actual;
  const red = info.estadoRed;
  const enCalle = actual ? `
    <h4 class="seccion">Estás jugando en «${escapar(actual.nombre)}»</h4>
    <p class="codigo-calle">Código para invitar: <b id="codigo-calle">${escapar(actual.codigo)}</b>
      <button class="boton secundario" data-amigos="copiar">Copiar</button>
      <button class="boton secundario" data-amigos="copiar-enlace">Copiar enlace de invitación</button></p>
    <p class="nota">Última sincronización: ${hace(red?.ultimaSync ?? null)}${red?.pendientes ? ` · ${red.pendientes} cambios por enviar` : ''}
      ${red?.ultimoError ? ` · <span class="error">${escapar(red.ultimoError)}</span>` : ''}
      <button class="boton secundario" data-amigos="sincronizar">Sincronizar ya</button></p>
    ${info.salirCalle ? botonSalir(info.salirCalle.sinExpulsar) : ''}` : `
    <p class="nota">Ahora juegas <b>en solitario</b>. Tu partida en solitario se queda como está aunque juegues en calles con amigos.</p>`;
  const calles = info.calles === null ? '<li>Cargando…</li>' : info.calles.length === 0 ? '<li>Aún no estás en ninguna calle.</li>'
    : info.calles.map((c) => `<li class="fila-calle">
        <div><b>${escapar(c.nombre)}</b> <small>código ${escapar(c.codigo)}</small></div>
        ${actual?.id === c.id ? '<span class="etiqueta tuya">Jugando</span>'
          : `<button class="boton" data-amigos="jugar" data-calle="${escapar(c.id)}">Jugar aquí</button>`}
      </li>`).join('');
  const nombreLocal = escapar(info.nombreLocal ?? '');
  const opcionesBots = Array.from({ length: BOTS_POR_CALLE + 1 }, (_, n) =>
    `<option value="${n}"${n === BOTS_POR_CALLE ? ' selected' : ''}>${n}${n === BOTS_POR_CALLE ? ' (calle llena)' : n === 0 ? ' (solo amigos)' : ''}</option>`).join('');
  return `${prueba}${avisoInvitacion}${avisos}
    <dl class="datos"><dt>Cuenta</dt><dd>${escapar(info.sesion.nombre)}</dd></dl>
    ${enCalle}
    <h4 class="seccion">Tus calles</h4>
    <ul class="lista-calles">${calles}</ul>
    ${actual ? '<button class="boton secundario" data-amigos="solo">Volver a la partida en solitario</button>' : ''}
    <h4 class="seccion">Abrir una calle nueva</h4>
    <form class="formulario" data-amigos="crear">
      <label>Nombre de la calle <input name="nombreCalle" required maxlength="40" placeholder="Calle del Olmo"></label>
      <label>Tu restaurante <input name="nombreLocal" required maxlength="32" value="${nombreLocal}"></label>
      <label>Vecinos automáticos <select name="bots">${opcionesBots}</select></label>
      <label class="casilla-regla"><span><input type="checkbox" name="sabotajes" value="si" checked> ${T.sabotaje.regla.casilla}</span>
        <small>${T.sabotaje.regla.casillaAyuda}</small></label>
      <button class="boton" type="submit" ${info.ocupado ? 'disabled' : ''}>Crear la calle</button>
    </form>
    <p class="nota">Una calle tiene sitio para ${MAX_LOCALES} locales. Con menos vecinos automáticos quedan sitios libres:
      la calle crece con cada amigo que llega. Con la calle llena, el amigo nuevo se queda el local de un vecino automático.</p>
    <h4 class="seccion">Unirte con un código</h4>
    <form class="formulario" data-amigos="unirse">
      <label>Código <input name="codigo" required maxlength="6" autocapitalize="characters" placeholder="ABC234" value="${invitacion}"></label>
      <label>Tu restaurante <input name="nombreLocal" required maxlength="32" value="${nombreLocal}"></label>
      <button class="boton" type="submit" ${info.ocupado ? 'disabled' : ''}>Unirme</button>
    </form>
    <p class="nota">En cada calle empiezas un restaurante nuevo, con lo mismo para todos. El servidor comprueba cada compra.</p>
    <button class="boton secundario" data-amigos="salir">Cerrar sesión</button>`;
}
