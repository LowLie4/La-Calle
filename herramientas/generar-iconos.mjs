// Genera los iconos de la app instalable (PWA) a partir de un dibujo original en SVG: un toldo a rayas sobre un
// escaparate con una «C» y una moneda, con los colores del juego. Los PNG se renderizan con Chromium (Playwright).
// Volver a ejecutarlo si cambia el diseño: node herramientas/generar-iconos.mjs
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SALIDA = 'public/iconos';
mkdirSync(SALIDA, { recursive: true });

const C = { terracota: '#c0583a', oscuro: '#9b4029', crema: '#fbf4e6', madera: '#4a3426', fondo1: '#4a3426', fondo2: '#241b16', oro: '#f2b632', oliva: '#6b7a3a' };

/** El dibujo (en una caja de 512×512). Se centra y se escala para dejar margen en las versiones «maskable» y de Apple. */
function dibujo() {
  const franjas = 7, ancho = 400 / franjas, x0 = 56, y0 = 96, alto = 78;
  let toldo = '';
  for (let i = 0; i < franjas; i++) {
    const color = i % 2 === 0 ? C.terracota : C.crema;
    const x = x0 + i * ancho;
    toldo += `<path d="M${x} ${y0} h${ancho} v${alto} a${ancho / 2} ${ancho / 2} 0 0 1 -${ancho} 0 z" fill="${color}"/>`;
  }
  return `
    <rect x="48" y="78" width="416" height="30" rx="12" fill="${C.madera}" stroke="#1a110b" stroke-width="6"/>
    ${toldo}
    <path d="M${x0} ${y0 + alto} h400" stroke="#1a110b" stroke-width="0"/>
    <rect x="76" y="270" width="360" height="170" rx="22" fill="${C.crema}" stroke="#1a110b" stroke-width="8"/>
    <rect x="94" y="288" width="324" height="134" rx="14" fill="#f3e3c3"/>
    <path d="M222 322 a52 52 0 1 0 0 70" fill="none" stroke="${C.terracota}" stroke-width="34" stroke-linecap="round"/>
    <circle cx="322" cy="357" r="34" fill="${C.oro}" stroke="#8a6a1c" stroke-width="8"/>
    <circle cx="322" cy="357" r="18" fill="none" stroke="#8a6a1c" stroke-width="5" opacity="0.6"/>
    <rect x="60" y="440" width="392" height="14" rx="7" fill="${C.oliva}"/>`;
}

function svg({ lado = 512, esquinas = 0, escala = 1 }) {
  const t = (1 - escala) * 256;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 512 512">
  <defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.fondo1}"/><stop offset="1" stop-color="${C.fondo2}"/></linearGradient></defs>
  <rect width="512" height="512" rx="${esquinas}" fill="url(#f)"/>
  <g transform="translate(${t} ${t + 8 * escala}) scale(${escala})">${dibujo()}</g>
</svg>`;
}

const piezas = [
  // [archivo, lado, opciones del SVG]
  ['icon-512.png', 512, { esquinas: 112, escala: 0.94 }],
  ['icon-192.png', 192, { esquinas: 112, escala: 0.94 }],
  ['icon-maskable-512.png', 512, { esquinas: 0, escala: 0.72 }], // zona segura: todo dentro del 80 % central (margen del 10 %)
  ['apple-touch-icon.png', 180, { esquinas: 0, escala: 0.92 }], // iOS pone sus propias esquinas y no admite transparencia
  ['favicon-32.png', 32, { esquinas: 7, escala: 0.98 }],
];

writeFileSync(`${SALIDA}/favicon.svg`, svg({ esquinas: 112, escala: 0.98 }));
const navegador = await chromium.launch();
try {
  const pagina = await navegador.newPage({ deviceScaleFactor: 1 });
  for (const [archivo, lado, opciones] of piezas) {
    await pagina.setViewportSize({ width: lado, height: lado });
    await pagina.setContent(`<style>html,body{margin:0;background:transparent}</style>${svg({ ...opciones, lado })}`);
    await pagina.screenshot({ path: `${SALIDA}/${archivo}`, omitBackground: true, clip: { x: 0, y: 0, width: lado, height: lado } });
    console.log('·', archivo);
  }
} finally {
  await navegador.close();
}
