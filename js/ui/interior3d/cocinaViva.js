// Cocina viva (0.40.5): vapor y humo sobre los fogones, la paellera y la freidora MIENTRAS se cocina (la misma señal que las
// llamas), una llama sutil en el horno, chispas breves cuando un plato queda listo, vapor del café en la barra con gente, y,
// en el comercio, destellos al reponer un estante y el «bip» de la caja al escanear. Todo sale de los sistemas de partículas
// compartidos (particulas.js), con el tope de la calidad gráfica; sin tope no hace nada.
//
// Los muebles llevan su propio acumulador (`o.fx`, un objeto suelto que se crea una vez) para no repartir partículas a ritmo de
// fotograma: cada emisor lleva la cuenta de lo que le toca emitir en el tiempo que ha pasado.

/** Punto local (lx, lz) del mueble girado `rot` radianes alrededor de y, en el mundo (`c` es el centro del mueble). */
export function localAMundo(c, rot, lx, lz, salida = { x: 0, z: 0 }) {
  const cos = Math.cos(rot), sen = Math.sin(rot);
  salida.x = c.x + lx * cos + lz * sen;
  salida.z = c.z - lx * sen + lz * cos;
  return salida;
}

// Cada tipo de fuego: dónde sale (local), cada cuánto y de qué color. rate: partículas por segundo.
const EMISORES = {
  fogon: { vapor: { lx: 0, ly: 0.78, lz: 0.02, rate: 5, dispersion: 0.07, color: [0.96, 0.96, 0.96], alfa: 0.34, subida: 0.5 }, chispa: { lx: 0, ly: 0.58, lz: 0.02, rate: 0.9 } },
  paellera: { vapor: { lx: 0, ly: 0.66, lz: 0, rate: 7, dispersion: 0.22, color: [0.98, 0.95, 0.88], alfa: 0.3, subida: 0.45 }, chispa: { lx: 0, ly: 0.58, lz: 0, rate: 1.1 } },
  freidora: { vapor: { lx: 0, ly: 0.62, lz: 0, rate: 4.5, dispersion: 0.18, color: [0.96, 0.92, 0.78], alfa: 0.3, subida: 0.42 }, chispa: null },
  horno: { llama: { lx: 0, ly: 0.3, lz: 0.5, rate: 7, dispersion: 0.1 }, vapor: null, chispa: null },
  barra: { vapor: { lx: 0.3, ly: 0.62, lz: -0.2, rate: 3, dispersion: 0.03, color: [1, 1, 1], alfa: 0.26, subida: 0.32 }, chispa: null },
};

const aleatorio = (a, b) => a + Math.random() * (b - a);

/**
 * particulas: { humo, chispas, destellos } de particulas.js. Devuelve { fuego, chispasDePlato, reponer, bip, info }.
 * fuego(o, tipo, activo, dt): `o` es el mueble (de objetos3d de vista3d.js: { grupo, fx? }); `tipo` una clave de EMISORES.
 */
export function crearCocinaViva(particulas) {
  const { humo, chispas, destellos } = particulas;
  const punto = { x: 0, z: 0 };
  let emitidas = 0;

  /** Cuántas partículas le tocan a un emisor de `rate` por segundo en `dt`, con el resto guardado en o.fx[clave]. */
  function cuenta(o, clave, rate, dt) {
    o.fx ??= { vapor: 0, chispa: 0, llama: 0 };
    o.fx[clave] += rate * dt;
    const n = Math.floor(o.fx[clave]);
    o.fx[clave] -= n;
    return Math.min(n, 3); // tras un fotograma muy largo no sale un chorro de golpe
  }

  function fuego(o, tipo, activo, dt) {
    const def = EMISORES[tipo];
    if (!def || !activo || dt <= 0) return;
    const c = o.grupo.position;
    const rot = o.grupo.rotation.y;
    if (def.vapor) {
      const v = def.vapor;
      for (let i = cuenta(o, 'vapor', v.rate, dt); i > 0; i--) {
        localAMundo(c, rot, v.lx + aleatorio(-v.dispersion, v.dispersion), v.lz + aleatorio(-v.dispersion, v.dispersion), punto);
        if (humo.emitir({
          x: punto.x, y: v.ly, z: punto.z, vx: aleatorio(-0.04, 0.04), vy: v.subida * aleatorio(0.8, 1.2), vz: aleatorio(-0.04, 0.04),
          vida: aleatorio(1.1, 1.7), r: v.color[0], g: v.color[1], b: v.color[2], a: v.alfa,
        })) emitidas += 1;
      }
    }
    if (def.llama) { // la llama del horno: puntitos naranjas que parpadean delante de la puerta
      const l = def.llama;
      for (let i = cuenta(o, 'llama', l.rate, dt); i > 0; i--) {
        localAMundo(c, rot, l.lx + aleatorio(-0.2, 0.2), l.lz + aleatorio(-0.02, 0.05), punto);
        if (chispas.emitir({
          x: punto.x, y: l.ly + aleatorio(-0.05, 0.1), z: punto.z, vx: 0, vy: aleatorio(0.15, 0.45), vz: 0, vida: aleatorio(0.25, 0.5),
          r: 1, g: aleatorio(0.4, 0.62), b: 0.1, a: 0.85,
        })) emitidas += 1;
      }
    }
    if (def.chispa) { // alguna chispa suelta de la sartén
      const s = def.chispa;
      for (let i = cuenta(o, 'chispa', s.rate, dt); i > 0; i--) {
        localAMundo(c, rot, s.lx + aleatorio(-0.1, 0.1), s.lz + aleatorio(-0.1, 0.1), punto);
        chispas.emitir({
          x: punto.x, y: s.ly, z: punto.z, vx: aleatorio(-0.35, 0.35), vy: aleatorio(0.9, 1.5), vz: aleatorio(-0.35, 0.35),
          vida: aleatorio(0.35, 0.6), r: 1, g: 0.78, b: 0.3, a: 0.9,
        });
      }
    }
  }

  /** Un plato recién hecho: una ráfaga corta de chispas sobre el fuego. */
  function chispasDePlato(x, y, z) {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = aleatorio(0.4, 1.1);
      chispas.emitir({ x, y, z, vx: Math.cos(a) * v, vy: aleatorio(1.2, 2.2), vz: Math.sin(a) * v, vida: aleatorio(0.4, 0.75), r: 1, g: aleatorio(0.65, 0.95), b: 0.25, a: 1 });
    }
    destellos.emitir({ x, y: y + 0.1, z, vx: 0, vy: 0.3, vz: 0, vida: 0.35, r: 1, g: 0.85, b: 0.4, a: 0.8 });
  }

  /** Destellos dorados al reponer un estante (en el comercio). */
  function reponer(x, y, z) {
    for (let i = 0; i < 6; i++) {
      destellos.emitir({
        x: x + aleatorio(-0.35, 0.35), y: y + aleatorio(-0.1, 0.35), z: z + aleatorio(-0.2, 0.2), vx: 0, vy: aleatorio(0.2, 0.5), vz: 0,
        vida: aleatorio(0.5, 0.9), r: 1, g: 0.88, b: 0.4, a: 0.95,
      });
    }
    for (let i = 0; i < 6; i++) chispas.emitir({ x: x + aleatorio(-0.3, 0.3), y, z: z + aleatorio(-0.2, 0.2), vx: 0, vy: aleatorio(0.6, 1.2), vz: 0, vida: aleatorio(0.4, 0.7), r: 1, g: 0.9, b: 0.5, a: 1 });
  }

  /** El «bip» de la caja: un destello verde breve sobre el lector. */
  function bip(x, y, z) {
    destellos.emitir({ x, y, z, vx: 0, vy: 0.05, vz: 0, vida: 0.22, r: 0.45, g: 1, b: 0.65, a: 0.95 });
  }

  return { fuego, chispasDePlato, reponer, bip, info: () => ({ emitidas }) };
}
