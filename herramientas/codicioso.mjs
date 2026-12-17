// Bot codicioso: compra siempre lo más barato que pueda, para ver el ritmo de progreso.
// Uso: node herramientas/codicioso.mjs [días]
const R = '../js/sim/';
const { crearEstado, avanzar } = await import(R + 'estado.js');
const { aplicarAccion, costeMejora, costeObjeto } = await import(R + 'acciones.js');
const { IDS_OBJETOS } = await import(R + 'datos/objetos.js');
const { autocolocar } = await import(R + 'plano.js');
const { cumpleRequisito } = await import(R + 'local.js');
const { MEJORAS, IDS_MEJORAS } = await import(R + 'datos/mejoras.js');
const { PLATOS, IDS_PLATOS } = await import(R + 'datos/platos.js');
const { EPOCA_MS } = await import(R + 'tiempo.js');
const { estadisticasLocal } = await import(R + 'local.js');
const { formatearMonedas } = await import('../js/formato.js');
let e = crearEstado({ semilla: 3, nombre: 'Bot', ahoraMs: EPOCA_MS });
const dias = Number(process.argv[2] || 30);
for (let d = 1; d <= dias; d++) {
  for (let t = 0; t < 288; t += 12) {
    e = avanzar(e, e.intervalo + 12).estado;
    for (let k = 0; k < 20; k++) {
      const l = e.locales[0];
      const ops = [];
      for (const id of IDS_MEJORAS) if (l.niveles[id] < MEJORAS[id].max) ops.push({ c: costeMejora(id, l.niveles[id]), a: { tipo: 'comprarMejora', id } });
      for (const id of IDS_PLATOS) { const p = PLATOS[id]; if (!l.platos[id].desbloqueado && cumpleRequisito(l, p.requiere)) ops.push({ c: p.investigacion, a: { tipo: 'investigarPlato', id } }); }
      for (const tipo of IDS_OBJETOS) {
        const c = costeObjeto(tipo, l.poseidos[tipo] ?? 0);
        if (c > l.dinero) continue;
        const posicion = autocolocar(l, tipo);
        if (posicion) ops.push({ c, a: { tipo: 'comprarObjeto', objeto: tipo, posicion } });
      }
      ops.sort((a, b) => a.c - b.c);
      if (!ops.length || ops[0].c > l.dinero) break;
      e = aplicarAccion(e, ops[0].a).estado;
    }
  }
  const l = e.locales[0], s = estadisticasLocal(l), ay = l.stats.hoy;
  if (d % Math.max(1, Math.floor(dias / 15)) === 0 || d <= 3)
    console.log(`día ${d} (${(d / 2).toFixed(1)} h): dinero ${formatearMonedas(l.dinero)}, ayer ${ay.clientes.toFixed(0)} cli, ingr ${formatearMonedas(ay.ingresos)}, gastos ${formatearMonedas(ay.gastos)}, perdidos ${ay.perdidos.toFixed(0)}, fama ${l.fama.toFixed(2)}, asientos ${s.asientos}, dist ${s.analisis.distanciaMedia.toFixed(1)}, agobio ${s.analisis.agobio.toFixed(2)}, cap ${s.capacidad.toFixed(2)}, barrio ${e.barrio.fama.toFixed(2)}`);
}
