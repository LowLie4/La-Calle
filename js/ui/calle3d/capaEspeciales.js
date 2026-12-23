// Capa 3D de los clientes especiales en la acera (docs/clientes-especiales.md): el personaje llega andando hasta la puerta del
// local que ha elegido, entra y, al acabar la visita, sale con la cara que se le ha quedado. No guarda nada: quién sale y por
// dónde va lo da especialesEnLaCalle (../especialesVista.js) a partir del estado y la hora, así que la calle puede reconstruirse
// o recargarse a mitad del paseo.
import * as THREE from 'three';
import { crearEspecial } from '../interior3d/personajesEspeciales.js';
import { animarAndar } from '../interior3d/personajes.js';
import { texturaBurbujaIcono } from '../interior3d/texturas.js';
import { ESPECIALES } from '../../sim/datos/especiales.js';
import { caraDe } from '../especialesVista.js';

const LEJOS = 7; // casillas desde la puerta donde aparece (o desaparece)
const Z_ACERA = 1.9; // por dónde anda (cerca del bordillo, lejos de las terrazas), y Z_PUERTA, donde entra
const Z_PUERTA = 0.25;
const GIRO = 0.8; // parte del paseo que hace por la acera; el resto, hacia la puerta
const SEPARACION = 0.075; // retraso de cada miembro del grupo, en fracción del paseo

/** Dónde está quien lleva recorrida la fracción q (0: lejos, 1: en la puerta) y hacia dónde mira: { dx (desde la puerta), z, mira }. */
export function puntoDelPaseo(q, lado, sale) {
  if (q < GIRO) return { dx: lado * LEJOS * (1 - q / GIRO), z: Z_ACERA, mira: (lado > 0) === sale ? Math.PI / 2 : -Math.PI / 2 };
  const r = (q - GIRO) / (1 - GIRO);
  return { dx: 0, z: Z_ACERA + (Z_PUERTA - Z_ACERA) * r, mira: sale ? 0 : Math.PI };
}

/** escena: la de la calle. Devuelve { actualizar(edificios, lista, conModelo, sombras, t), info(), dispose() }. */
export function crearCapaEspeciales(escena) {
  const raiz = new THREE.Group();
  raiz.name = 'capa-especiales';
  escena.add(raiz);
  const grupos = new Map(); // clave de la visita → { raiz, gente, icono, conModelo }

  function quitar(clave) {
    const g = grupos.get(clave);
    raiz.remove(g.raiz);
    g.icono.material.dispose(); // la textura del icono la comparten todos
    grupos.delete(clave);
  }

  function crear(v, conModelo, sombras) {
    const g = { raiz: new THREE.Group(), gente: [], conModelo };
    for (let n = 0; n < v.grupo; n++) {
      const p = crearEspecial(v.id, n, conModelo);
      p.traverse((o) => { if (o.isMesh) o.castShadow = sombras && o !== p.userData.aro; });
      g.gente.push(p);
      g.raiz.add(p);
    }
    const icono = v.fase === 'sale' && v.estrellas ? caraDe(v.estrellas) : ESPECIALES[v.id].icono;
    g.icono = new THREE.Sprite(new THREE.SpriteMaterial({ map: texturaBurbujaIcono(icono), transparent: true, depthTest: false }));
    g.icono.renderOrder = 12;
    g.icono.scale.set(0.75, 0.75, 1);
    g.raiz.add(g.icono);
    raiz.add(g.raiz);
    return g;
  }

  function actualizar(edificios, lista, conModelo, sombras, t) {
    const vistos = new Set();
    for (const v of lista ?? []) {
      const ed = edificios.find((x) => x.indice === v.local);
      if (!ed) continue;
      vistos.add(v.clave);
      let g = grupos.get(v.clave);
      if (g && g.conModelo !== conModelo) { quitar(v.clave); g = null; }
      if (!g) { g = crear(v, conModelo, sombras); grupos.set(v.clave, g); }
      const sale = v.fase === 'sale';
      const margen = 1 - SEPARACION * (v.grupo - 1);
      g.gente.forEach((p, n) => {
        const paso = (v.p - n * SEPARACION) / margen; // cada uno, un poco detrás del anterior
        p.visible = paso >= 0 && paso < 1;
        if (!p.visible) return;
        const { dx, z, mira } = puntoDelPaseo(sale ? 1 - paso : paso, v.lado, sale);
        p.position.set(ed.puerta + dx, 0, z);
        p.rotation.y = mira;
        animarAndar(p, t);
      });
      const primero = g.gente.find((p) => p.visible);
      g.icono.visible = Boolean(primero);
      if (primero) g.icono.position.set(primero.position.x, 1.35 + Math.abs(Math.sin(t * (sale ? 5 : 2))) * 0.08, primero.position.z);
    }
    for (const clave of [...grupos.keys()]) if (!vistos.has(clave)) quitar(clave);
  }

  return {
    actualizar,
    info: () => ({ grupos: grupos.size, gente: [...grupos.values()].reduce((a, g) => a + g.gente.filter((p) => p.visible).length, 0) }),
    dispose() { for (const clave of [...grupos.keys()]) quitar(clave); escena.remove(raiz); },
  };
}
