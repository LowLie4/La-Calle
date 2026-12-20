// Conexión de prueba: el núcleo del servidor (servidor/sync.js) corriendo dentro de la página, con las calles
// guardadas en localStorage (así dos pestañas del mismo navegador comparten calle) y el usuario en
// sessionStorage (cada pestaña es un jugador distinto). Solo se usa con `npm run dev` y ?red-prueba.
import { atender, crearAlmacenMemoria, ErrorServidor } from '../../servidor/sync.js';

const CLAVE_SERVIDOR = 'la-calle:prueba-servidor';
const CLAVE_USUARIO = 'la-calle:prueba-usuario';

function cargarAlmacen() {
  const almacen = crearAlmacenMemoria();
  let datos = [];
  try { datos = JSON.parse(localStorage.getItem(CLAVE_SERVIDOR) ?? '[]'); } catch { /* vacío */ }
  for (const c of datos) almacen.calles.set(c.id, { ...c, miembros: new Map(c.miembros) });
  return almacen;
}

function guardarAlmacen(almacen) {
  const datos = [...almacen.calles.values()].map((c) => ({ ...c, miembros: [...c.miembros], acciones: [] }));
  localStorage.setItem(CLAVE_SERVIDOR, JSON.stringify(datos));
}

function entrar(id, email, nombre) {
  sessionStorage.setItem(CLAVE_USUARIO, JSON.stringify({ id, email, nombre }));
}

export function crearConexionPrueba() {
  let canal = null;
  return {
    prueba: true,
    async sesion() {
      try { return JSON.parse(sessionStorage.getItem(CLAVE_USUARIO)); } catch { return null; }
    },
    async entrarConEnlace(email) {
      entrar(`prueba-${email}`, email, email.split('@')[0]);
      return { ok: true, entrado: true, mensaje: 'Modo de prueba: has entrado sin enlace.' };
    },
    async entrarConGoogle() {
      entrar('prueba-google', null, 'Jugador de Google');
      return { ok: true, entrado: true };
    },
    async salir() {
      sessionStorage.removeItem(CLAVE_USUARIO);
    },
    // Avisos entre pestañas (lo que en Supabase hace Realtime): un BroadcastChannel por calle.
    escucharCalle(calleId, alAviso, alMensaje = () => {}) {
      canal?.close();
      canal = typeof BroadcastChannel === 'function' ? new BroadcastChannel(`la-calle:prueba-calle:${calleId}`) : null;
      if (canal) canal.onmessage = (ev) => (ev.data === 'mensajes' ? alMensaje() : alAviso());
    },
    avisarCalle() {
      canal?.postMessage('cambios');
    },
    avisarMensajes() {
      canal?.postMessage('mensajes');
    },
    async llamar(peticion) {
      const usuario = await this.sesion();
      const almacen = cargarAlmacen();
      try {
        const r = await atender(almacen, usuario?.id ?? null, structuredClone(peticion));
        if (peticion.op !== 'listarMensajes') guardarAlmacen(almacen); // consultar el chat no cambia nada
        return structuredClone(r);
      } catch (e) {
        if (e instanceof ErrorServidor) return { ok: false, error: e.message, estadoHttp: e.estadoHttp };
        throw e;
      }
    },
  };
}
