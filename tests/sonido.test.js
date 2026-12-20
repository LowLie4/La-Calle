import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearSonido, EFECTOS, CLAVE_SONIDO } from '../js/ui/sonido.js';

/** AudioContext simulado: apunta qué se crea y no hace nada más. */
function contextoFalso() {
  const registro = { osciladores: 0, ruidos: 0, creados: 0, resume: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const nodo = () => ({ connect() {}, disconnect() {}, start() {}, stop() {} });
  class Falso {
    constructor() { registro.creados++; this.currentTime = 1; this.sampleRate = 8000; this.state = 'suspended'; this.destination = nodo(); }
    resume() { registro.resume++; this.state = 'running'; return Promise.resolve(); }
    close() { this.state = 'closed'; }
    createGain() { return { ...nodo(), gain: param() }; }
    createOscillator() { registro.osciladores++; return { ...nodo(), frequency: param(), type: 'sine' }; }
    createBiquadFilter() { return { ...nodo(), frequency: param(), Q: param(), type: 'lowpass' }; }
    createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; }
    createBufferSource() { registro.ruidos++; return { ...nodo(), buffer: null, loop: false }; }
  }
  return { Falso, registro };
}

function memoriaFalsa(inicial = {}) {
  const d = { ...inicial };
  return { getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = String(v); }, datos: d };
}

test('sin AudioContext no falla (Node o navegador sin audio)', () => {
  const s = crearSonido({ contexto: null, almacen: memoriaFalsa() });
  // con contexto: null se busca el global; en Node no existe
  assert.equal(globalThis.AudioContext, undefined);
  assert.equal(s.activar(), false);
  for (const e of EFECTOS) assert.equal(s.efecto(e), false);
  s.ambiente(0.7);
  s.silenciar(true);
  assert.equal(s.estado().disponible, false);
  s.cerrar();
});

test('no suena hasta activar() y luego crea el contexto una sola vez', () => {
  const { Falso, registro } = contextoFalso();
  const s = crearSonido({ contexto: Falso, almacen: memoriaFalsa() });
  assert.equal(registro.creados, 0, 'perezoso: nada hasta el primer gesto');
  assert.equal(s.efecto('cobro'), false);
  assert.equal(s.activar(), true);
  assert.equal(s.activar(), true);
  assert.equal(registro.creados, 1);
  assert.ok(registro.resume >= 1);
  assert.ok(registro.ruidos >= 1, 'murmullo en marcha');
  assert.ok(registro.osciladores > 0, 'música programada');
  s.cerrar();
});

test('todos los efectos suenan y desconocidos no', () => {
  const { Falso, registro } = contextoFalso();
  const s = crearSonido({ contexto: Falso, almacen: memoriaFalsa() });
  s.activar();
  let t = 1;
  for (const e of EFECTOS) {
    const antes = registro.osciladores + registro.ruidos;
    assert.equal(s.efecto(e), true, e);
    assert.ok(registro.osciladores + registro.ruidos > antes, `${e} genera sonido`);
  }
  assert.equal(s.efecto('no_existe'), false);
  s.cerrar();
  void t;
});

test('silenciar bloquea los efectos y se guarda en la clave la-calle:sonido', () => {
  const { Falso } = contextoFalso();
  const m = memoriaFalsa();
  const s = crearSonido({ contexto: Falso, almacen: m });
  s.activar();
  s.silenciar(true);
  assert.equal(s.efecto('clic'), false);
  assert.equal(JSON.parse(m.datos[CLAVE_SONIDO]).silencio, true);
  s.volumenMusica(0.2);
  s.volumenEfectos(1.7); // se limita a 1
  s.volumenAmbiente(0);
  const g = JSON.parse(m.datos[CLAVE_SONIDO]);
  assert.equal(g.musica, 0.2);
  assert.equal(g.efectos, 1);
  assert.equal(g.ambiente, 0);
  s.cerrar();
  // una sesión nueva recupera los ajustes
  const otro = crearSonido({ contexto: Falso, almacen: m });
  assert.deepEqual(otro.estado(), { silencio: true, musica: 0.2, efectos: 1, ambiente: 0, activo: false, disponible: true });
});

test('por defecto está activado y un guardado roto no rompe nada', () => {
  const { Falso } = contextoFalso();
  assert.equal(crearSonido({ contexto: Falso, almacen: memoriaFalsa() }).estado().silencio, false);
  const roto = crearSonido({ contexto: Falso, almacen: memoriaFalsa({ [CLAVE_SONIDO]: '{no es json' }) });
  assert.equal(roto.estado().silencio, false);
});

test('avisa a los oyentes al cambiar los ajustes', () => {
  const { Falso } = contextoFalso();
  const s = crearSonido({ contexto: Falso, almacen: memoriaFalsa() });
  const vistos = [];
  const baja = s.alCambiar((e) => vistos.push(e.silencio));
  s.alternar(); s.alternar();
  baja(); s.alternar();
  assert.deepEqual(vistos, [true, false]);
});
