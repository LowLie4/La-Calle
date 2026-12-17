// Copia el núcleo del servidor y la simulación junto a la función Edge (supabase/functions/_shared/),
// conservando las rutas relativas (servidor/ importa ../js/sim/). La carpeta copiada no se versiona.
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const destino = join(raiz, 'supabase/functions/_shared');
rmSync(destino, { recursive: true, force: true });
mkdirSync(join(destino, 'js'), { recursive: true });
cpSync(join(raiz, 'js/sim'), join(destino, 'js/sim'), { recursive: true });
cpSync(join(raiz, 'servidor'), join(destino, 'servidor'), { recursive: true });
console.log('Núcleo copiado en supabase/functions/_shared/');
