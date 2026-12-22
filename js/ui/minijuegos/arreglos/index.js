// Minijuegos de ARREGLO de los sabotajes (docs/sabotaje.md, 6.4). Son un registro aparte del de las bolitas de ayuda
// (../index.js): estos no pagan dinero (dos amigos podrían sabotearse para cobrar), no salen solos, no tienen cupo ni
// recompensa, no se pueden fallar y el avance se guarda al cerrar. Se abren con `controlador.abrirArreglo(...)`.
// `tests/minijuegos.test.js` exige que MINIJUEGOS_UI coincida con los que pagan: por eso no están ahí.
//
// Contrato de cada uno (como el de ../ayudas.js, con lo que cambia):
//   export default {
//     id,                    // el mismo que `arreglo` en js/sim/datos/sabotajes.js ('limpieza', luego 'espantar', 'desmentir'…)
//     nombre, icono, titulo, instrucciones, instruccionesTactil?, variantes?  // variantes: { id: { icono, titulo, instrucciones, instruccionesTactil } }
//     iniciar(contenedor, { terminar, tactil, variante, semilla, antigrafiti, progreso, sonido, pared, toldo, nombre })
//       → { destruir(), guardar() → avance (JSON simple) | null }
//   }
// `terminar('perfecto' | 'bien')` se llama una sola vez, al acabar (nunca hay «fallo»). `guardar()` devuelve lo que hay que
// pasar como `progreso` para retomarlo; `null` si todavía no se ha empezado.
import limpieza from './limpieza.js';

export const ARREGLOS_UI = { limpieza };
export const IDS_ARREGLOS = Object.keys(ARREGLOS_UI);
