// Bot codicioso: compra siempre lo más barato que pueda, para ver el ritmo de progreso de un local solo.
// Para la calle entera con vecinos, usa herramientas/equilibrio.mjs.
// Uso: node herramientas/codicioso.mjs [días]
const R = '../js/sim/';
const { crearEstado, avanzar } = await import(R + 'estado.js');
const { codicioso } = await import('./politicas.mjs');
const { EPOCA_MS } = await import(R + 'tiempo.js');
const { estadisticasLocal } = await import(R + 'local.js');
const { formatearMonedas } = await import('../js/formato.js');
let e = crearEstado({ semilla: 3, nombre: 'Bot', ahoraMs: EPOCA_MS });
const dias = Number(process.argv[2] || 30);
for (let d = 1; d <= dias; d++) {
  for (let t = 0; t < 288; t += 12) {
    e = avanzar(e, e.intervalo + 12).estado;
    e = codicioso(e);
  }
  const l = e.locales[0], s = estadisticasLocal(l), ay = l.stats.hoy;
  if (d % Math.max(1, Math.floor(dias / 15)) === 0 || d <= 3)
    console.log(`día ${d} (${(d / 2).toFixed(1)} h): dinero ${formatearMonedas(l.dinero)}, ayer ${ay.clientes.toFixed(0)} cli, ingr ${formatearMonedas(ay.ingresos)}, gastos ${formatearMonedas(ay.gastos)}, perdidos ${ay.perdidos.toFixed(0)}, fama ${l.fama.toFixed(2)}, asientos ${s.asientos}, dist ${s.analisis.distanciaMedia.toFixed(1)}, agobio ${s.analisis.agobio.toFixed(2)}, cap ${s.capacidad.toFixed(2)}, barrio ${e.barrio.fama.toFixed(2)}`);
}
