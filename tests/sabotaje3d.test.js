// Efectos 3D de los sabotajes (S4 de docs/sabotaje.md, 6.5): el contrato de los constructores, la capa de la calle (incluida la luz
// del apagón, que solo afecta a su local) y la del interior. Sin navegador: un `document` falso da lienzos que aceptan todo, así
// que no se comprueba cómo se ve, solo que se construye, se anima, se desvanece y se libera sin errores ni números raros.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

const contexto2d = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => contexto2d }) };

const { crearKit } = await import('../js/ui/calle3d/constructoresSabotaje.js');
const { CONSTRUCTORES_CATALOGO, IDS_CON_INTERIOR, luzDeApagon } = await import('../js/ui/calle3d/constructoresSabotajeCatalogo.js');
const { crearCapaSabotajes, CONSTRUCTORES_DE_SABOTAJE } = await import('../js/ui/calle3d/capaSabotajes.js');
const { crearCapaSabotajeInterior } = await import('../js/ui/interior3d/capaSabotajeInterior.js');
const { IDS_SABOTAJES } = await import('../js/sim/datos/sabotajes.js');

const FACHADA = {
  x0: 10, ancho: 6, xVentana0: 11, xVentana1: 13.6, xPuerta: 14.6, yVentana0: 0.5, yVentana1: 1.3, acera: 2.6, techo: 4,
  mesas: [{ x: 11.5, y: 0.42, z: -0.9 }, { x: 12.8, y: 0.42, z: -0.9 }],
  terraza: [{ x: 11.9, y: 0.76, z: 1.45 }],
};
const CONTEXTOS = [
  { interior: false, mesas: FACHADA.mesas, terraza: FACHADA.terraza, techo: 4, zBase: 0 }, // la calle
  { interior: false, mesas: [], terraza: [], techo: 4, zBase: 0 }, // sin mesas ni terraza (modo desarrollador)
  { interior: true, mesas: FACHADA.mesas, terraza: [], zBase: 3 }, // el interior
  {}, // sin contexto
];

/** ¿Hay algún número que no sea finito en las posiciones y en las matrices de las instancias? */
function hayNumerosRaros(obj) {
  let raro = false;
  obj.traverse((o) => {
    if (![o.position.x, o.position.y, o.position.z, o.scale.x, o.scale.y, o.scale.z].every(Number.isFinite)) raro = true;
    if (o.isInstancedMesh) {
      const m = new THREE.Matrix4();
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); if (m.elements.some((x) => !Number.isFinite(x))) raro = true; }
    }
  });
  return raro;
}

test('el registro de la capa tiene un efecto para cada uno de los diez sabotajes', () => {
  assert.deepEqual(Object.keys(CONSTRUCTORES_DE_SABOTAJE).sort(), [...IDS_SABOTAJES].sort());
  for (const id of IDS_CON_INTERIOR) assert.ok(Object.hasOwn(CONSTRUCTORES_DE_SABOTAJE, id), id);
  assert.ok(!IDS_CON_INTERIOR.includes('proveedor') && !IDS_CON_INTERIOR.includes('resena_falsa'), 'esos dos se ven solo desde la calle');
});

test('cada constructor devuelve { obj, fijarOpacidad, actualizar, dispose } y aguanta cualquier contexto, opacidad y calidad', () => {
  for (const calidad of ['baja', 'media', 'alta']) {
    const kit = crearKit(calidad);
    for (const [id, construir] of Object.entries(CONSTRUCTORES_CATALOGO)) {
      for (const ctx of CONTEXTOS) {
        const item = construir(kit, FACHADA, 12345, ctx);
        assert.ok(item.obj instanceof THREE.Object3D, id);
        for (const metodo of ['fijarOpacidad', 'actualizar', 'dispose']) assert.equal(typeof item[metodo], 'function', `${id}.${metodo}`);
        assert.equal(item.obj.name, id, 'el nombre del grupo es el id: la capa lo usa en info()');
        for (const o of [1, 0.5, 0, 1]) {
          item.fijarOpacidad(o);
          for (const t of [0, 1.7, 33.3]) item.actualizar(t);
        }
        assert.equal(hayNumerosRaros(item.obj), false, `${id} (${calidad})`);
        item.dispose();
      }
    }
    kit.dispose();
  }
});

test('el apagón da luz(t) entre 0,05 y 0,2; los demás efectos no tocan la luz', () => {
  for (let t = 0; t < 60; t += 0.1) {
    const luz = luzDeApagon(t);
    assert.ok(luz >= 0.05 && luz <= 0.2, String(luz));
  }
  const kit = crearKit('media');
  for (const [id, construir] of Object.entries(CONSTRUCTORES_CATALOGO)) {
    const item = construir(kit, FACHADA, 1, CONTEXTOS[0]);
    assert.equal(typeof item.luz, id === 'apagon' ? 'function' : 'undefined', id);
    item.dispose();
  }
  kit.dispose();
});

test('capa de la calle: el apagón apaga la luz de su local y de ningún otro, y vuelve al arreglarlo', () => {
  const capa = crearCapaSabotajes(new THREE.Scene(), { calidad: 'media' });
  const edificios = [{ indice: 0, fachada: FACHADA }, { indice: 1, fachada: { ...FACHADA, x0: 20 } }];
  const locales = [
    { visual: { sabotaje: { uid: 5, id: 'apagon', semilla: 9 }, defensas: {} } },
    { visual: { sabotaje: { uid: 6, id: 'moscas', semilla: 3 }, defensas: {} } },
  ];
  for (let i = 0; i < 100; i++) capa.actualizar(edificios, locales, i * 0.016, 0.016);
  assert.ok(capa.luzDe(0) < 0.25, `luz del local 0: ${capa.luzDe(0)}`);
  assert.equal(capa.luzDe(1), 1, 'las moscas no apagan nada');
  assert.equal(capa.luzDe(99), 1, 'un local que no existe tiene luz');
  assert.deepEqual(capa.info().porSabotaje, { apagon: 1, moscas: 1 });
  locales[0] = { visual: { sabotaje: null, defensas: {} } };
  for (let i = 0; i < 200; i++) capa.actualizar(edificios, locales, 2 + i * 0.016, 0.016);
  assert.equal(capa.luzDe(0), 1, 'arreglado: vuelve la luz');
  assert.equal(capa.info().saliendo, 0, 'y el efecto ya se ha desvanecido del todo');
  capa.dispose();
});

test('capa de la calle: cualquier sabotaje, con defensas, se pone, se cambia y se quita sin errores (también al cambiar de calidad)', () => {
  const capa = crearCapaSabotajes(new THREE.Scene(), { calidad: 'alta' });
  const edificios = [{ indice: 0, fachada: FACHADA }];
  let uid = 1;
  for (const id of IDS_SABOTAJES) {
    const locales = [{ visual: { sabotaje: { uid: uid++, id, semilla: uid * 77 }, defensas: { camara: true, alarma: true, vigilante: true } } }];
    for (let i = 0; i < 90; i++) capa.actualizar(edificios, locales, i * 0.05, 0.05);
    assert.equal(capa.info().locales, 1);
  }
  capa.fijarCalidad('baja');
  capa.actualizar(edificios, [{ visual: { sabotaje: null, defensas: {} } }], 1, 0.016);
  capa.dispose();
});

test('capa del interior: los seis efectos que se ven dentro se construyen y el apagón baja la luz; los otros dos se ignoran', () => {
  const capa = crearCapaSabotajeInterior(new THREE.Scene());
  let uid = 1;
  const visto = (id) => {
    uid++;
    for (let i = 0; i < 40; i++) {
      capa.actualizar({
        visual: { sabotaje: { uid, id, semilla: 4 }, defensas: {} }, ancho: 8, finTerraza: 12,
        mesas: [{ x: 2, y: 0.4, z: 5 }], terraza: [{ x: 3, y: 0.5, z: 11 }], t: i * 0.1, dt: 0.1, calidad: 'media',
      });
    }
    return capa.info();
  };
  for (const id of IDS_CON_INTERIOR) assert.equal(visto(id).sabotaje, id, id);
  assert.ok(capa.luz() < 0.3 || visto('apagon').luz < 0.3, 'con el apagón puesto, la luz del local es baja');
  for (const id of ['proveedor', 'resena_falsa']) assert.equal(visto(id).sabotaje, null, `${id} no se dibuja dentro`);
  assert.equal(capa.luz(), 1, 'sin apagón, la luz es normal');
  capa.dispose();
});
