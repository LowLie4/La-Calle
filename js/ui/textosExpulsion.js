// Quitar a alguien de la calle y salir de ella: a quién se le puede ofrecer, por qué no se puede ahora y qué dice el diálogo.
// Sin DOM (el diálogo está en js/ui/panelExpulsion.js). Quién puede de verdad lo decide el servidor (docs/sabotaje.md, sección 18).
import { T } from '../textos.js';
import { esAnfitrion } from '../sim/expulsion.js';

const tx = T.expulsion;

/** ¿Se le ofrece al jugador quitar al local k? Solo al anfitrión y solo con el local de otra persona. */
export function puedeQuitar(estado, k) {
  const local = estado.locales[k];
  return Boolean(local) && !local.bot && k !== estado.jugador && esAnfitrion(estado, estado.jugador);
}

/** Por qué no se puede ahora mismo quitar a nadie ni salir (null: se puede). info: el de js/red/enLinea.js. */
export function motivoSinExpulsar(info) {
  if (info?.servidorAntiguo || info?.sinExpulsar) return tx.motivos.servidorAntiguo;
  if (!info || info.ultimoError || info.ultimaSync === null) return tx.motivos.sinRed;
  return null;
}

/** Lo que dice el diálogo: { titulo, texto, confirmar, haciendo }. objetivo: índice del local, o null si quien se va eres tú. */
export function textosDialogo(estado, objetivo) {
  if (objetivo === null) return tx.salir.dialogo;
  return { ...tx.quitar.dialogo, titulo: tx.quitar.dialogo.titulo(estado.locales[objetivo].nombre) };
}

/** Aviso al volver a tu partida: motivo 'expulsado' | 'salida'. */
export function avisoFuera(motivo, nombreCalle) {
  return motivo === 'salida' ? tx.avisos.salida(nombreCalle) : tx.avisos.expulsado(nombreCalle);
}
