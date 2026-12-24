# Poner en marcha el juego en línea (Supabase)

Las calles con amigos necesitan un servidor. Usamos [Supabase](https://supabase.com) en su plan gratuito: cuentas,
base de datos Postgres y una función Edge (`sync`). Mientras no esté configurado, el juego publicado funciona igual
que siempre, solo en solitario, y la pestaña **Amigos** no aparece.

Esto lo tiene que hacer quien sea dueño del proyecto (lleva cuentas y claves). Son unos 15 minutos.

## 1. Crear el proyecto

1. Entra en <https://supabase.com/dashboard> y crea un proyecto nuevo (región: Europa, p. ej. *West EU (Ireland)*).
2. Guarda la **contraseña de la base de datos** que eliges: hace falta para desplegar.
3. En **Project Settings → General** copia el **Reference ID** (algo como `abcdefghijklmnopqrst`).
4. En **Project Settings → API** (o **API Keys**) copia la **Project URL** (`https://<ref>.supabase.co`) y la clave
   **anon / publishable**. Esta clave es pública: va dentro del juego y los datos los protege la RLS.
   **No** copies la `service_role` / `secret` en ningún sitio del repositorio.

## 2. Cuentas: enlace mágico y Google

1. **Authentication → URL Configuration**:
   - *Site URL*: `https://lowlie4.github.io/La-Calle/`
   - *Redirect URLs*: añade `https://lowlie4.github.io/La-Calle/` y, para probar en local, `http://localhost:5173/`.
2. **Authentication → Providers → Email**: déjalo activado (el enlace mágico viene de serie). El correo gratuito de
   Supabase manda pocos correos por hora; para más, configura un SMTP propio en **Authentication → Emails**.
3. **Google** (opcional, y lo más cómodo para los amigos: sin correos ni límites):
   1. En <https://console.cloud.google.com/> crea un proyecto (o usa uno que ya tengas).
   2. **APIs y servicios → Pantalla de consentimiento de OAuth**: tipo *Externo*, pon el nombre «La Calle» y tu
      correo. Deja los permisos por defecto (`email`, `profile` y `openid`).
      Mientras la app esté en modo *Prueba*, solo entran los correos que añadas como *Usuarios de prueba*:
      púlsala a **Producción** («Publicar la aplicación») para que entre cualquiera; con estos permisos básicos
      Google no pide revisión.
   3. **Credenciales → Crear credenciales → ID de cliente de OAuth** → tipo *Aplicación web*:
      - *Orígenes de JavaScript autorizados*: `https://lowlie4.github.io` (sin barra ni ruta) y, para probar en
        local, `http://localhost:5173`.
      - *URI de redireccionamiento autorizados*: `https://<ref>.supabase.co/auth/v1/callback`.
   4. Copia el *ID de cliente* y el *Secreto de cliente* en **Authentication → Providers → Google** de Supabase
      y actívalo.
   Si alguien ya había entrado con el enlace del correo y luego entra con Google usando el mismo correo, Supabase
   une las dos formas en la misma cuenta.

## 3. Claves en GitHub

En el repositorio, **Settings → Secrets and variables → Actions**:

| Tipo | Nombre | Valor |
| --- | --- | --- |
| Variable | `SUPABASE_URL` | la Project URL |
| Variable | `SUPABASE_ANON_KEY` | la clave anon / publishable |
| Variable | `SUPABASE_PROJECT_REF` | el Reference ID |
| Secreto | `SUPABASE_ACCESS_TOKEN` | un token de <https://supabase.com/dashboard/account/tokens> |
| Secreto | `SUPABASE_DB_PASSWORD` | la contraseña de la base de datos |

## 4. Desplegar

1. **Actions → Desplegar Supabase → Run workflow**. Pasa los tests, aplica las migraciones de
   `supabase/migrations/` y sube la función `sync`. Repítelo cada vez que cambie el servidor o la simulación
   (`servidor/`, `js/sim/`, `supabase/`), para que el servidor simule igual que el navegador. Las migraciones
   nuevas (por ejemplo `20261219120000_ultima_conexion.sql`, que apunta cuándo se conectó cada jugador) se
   aplican solas en ese paso (`supabase db push` aplica solo las que faltan): no hay que tocar nada a mano.
   **Despliega antes el servidor que el juego:** si se publica un juego nuevo con un servidor viejo, faltan
   datos (por ejemplo, quién está conectado) hasta que se despliegue.
   **Desde la 0.27.0 (sabotajes, estado v13) no se puede volver a una función anterior** una vez guardada una calle: no
   sabría leerla y toda sincronización daría error. Si algo falla, se despliega un arreglo. La migración
   `20261222120000_ocultar_estados.sql` quita a los jugadores la lectura directa de `estados` y `acciones`: el juego no la
   usa (la calle le llega por `sync`) y ahí consta quién ha saboteado a quién.
   **La 0.30.0 (comercio, estado v14) también exige desplegar antes la función**, por lo mismo; no trae migraciones de la base de datos.
   **La 0.39.2 (quitar gente de la calle) necesita la función nueva** para que funcionen sus botones. Con la anterior se puede jugar:
   al pulsarlos, el juego dice que el servidor no está actualizado y los apaga. No trae migraciones.
   **La 0.32.1 (ceder el anfitrión) exige desplegar la función antes de usar el botón**: una anterior rechaza la acción (el juego lo explica y no cambia
   nada). Tampoco trae migraciones.
   **La 0.40.0 (árbol de habilidades del prestigio) exige desplegar la función antes de comprar las mejoras nuevas en una calle con amigos**: una anterior las
   rechaza (la web lo sabe porque su respuesta no trae `arbol` y las enseña apagadas). No trae migraciones ni sube la versión del estado. Hay que desplegar ya la 0.42.0, que además conoce las cifras de las tiendas y las seis
   opciones de aspecto de «Colección».
   **La 0.39.3 (calles de 8 locales) exige desplegar la función para que quepan 8**: el sitio lo reparte el servidor, así que con una
   anterior la calle se queda en 6 y nada falla. Tampoco trae migraciones: `miembros.indice` ya admitía de 0 a 7.
   **La 0.40.9 (clientes especiales) exige desplegar la función para que vengan**: los estrena una acción que una anterior rechaza. Entonces no
   viene nadie, la pestaña Calle lo dice y lo demás funciona igual. Tampoco trae migraciones.
   **La 0.40.6 (avisos) trae una migración**, `20261223200000_suscripciones_push.sql` (tabla `suscripciones_push`), que este mismo workflow aplica antes de
   subir la función. Sin desplegar, o sin las claves de la sección siguiente, solo faltan los avisos con el juego cerrado.
2. **Actions → Publicar en GitHub Pages → Run workflow** (o cualquier push a `main`): el juego publicado ya lleva
   la URL y la clave, y aparece la pestaña **Amigos**.
3. Comprueba el despliegue (sección siguiente).
4. El workflow **Latido de Supabase** llama a la base de datos cada lunes para que el proyecto gratuito no se
   pause por inactividad. GitHub desactiva los workflows programados tras 60 días sin actividad en el repositorio:
   si pasa, reactívalo en **Actions**.

## 5. Comprobar el despliegue

`herramientas/comprobar-supabase.mjs` mira, solo con la clave anónima (pública), que el proyecto responde como
espera el juego:

- la base de datos contesta a `latido()` (las migraciones están aplicadas);
- las partidas **no** se pueden leer sin cuenta (los permisos están bien);
- la función Edge `sync` existe (sin sesión responde 401; si responde 404, no está desplegada);
- qué formas de entrar están activadas (enlace al correo y, opcional, Google).

```bash
SUPABASE_URL=https://<ref>.supabase.co SUPABASE_ANON_KEY=<clave anon> node herramientas/comprobar-supabase.mjs
```

Escribe una línea por comprobación (✔ bien, ✘ hay que arreglarlo, · opcional) y sale con código 1 si algo
falla. Si ya tienes `.env.local`, también vale `export $(cat .env.local | xargs)` y lanzarlo sin más (lee
`VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`).

## Avisos con el juego cerrado (Web Push)

Opcional. Sin estas claves todo funciona, menos los avisos con el juego cerrado. El diseño está en [`avisos.md`](avisos.md).

1. Genera el par de claves en tu ordenador. **La privada no se pone en el repositorio, en GitHub ni en ninguna nota:**

   ```bash
   npx web-push generate-vapid-keys
   ```

2. En **Supabase → Edge Functions → Secrets**, añade `VAPID_PUBLICA` (la *Public Key*), `VAPID_PRIVADA` (la *Private Key*) y, si quieres,
   `VAPID_CONTACTO` (`mailto:` y un correo: lo ven los servicios de push si hay un problema).
3. En **GitHub → Settings → Secrets and variables → Actions → Variables**, añade `VAPID_PUBLICA` con la **misma** clave pública.
4. Lanza **Desplegar Supabase** (migración y función) y después **Publicar en GitHub Pages** (la web lleva la clave pública dentro).
5. En el juego: **Ajustes → Avisos → Activar los avisos → «Avisarme también con el juego cerrado» → Probar**.

Si algo falla, Ajustes dice qué: el servidor no tiene las claves, son distintas de las de la web, o no has entrado con tu cuenta. Los envíos que
fallan salen en **Edge Functions → sync → Logs** como «Aviso sin enviar».

## Quién es el anfitrión de una calle

El anfitrión es quien puede cambiar las reglas de la calle (permitir o no los sabotajes y los retos de calle). **Se cambia desde el juego**: el anfitrión actual abre
la pestaña Calle → «Reglas de la calle» → «👑 Ceder el anfitrión». No hace falta tocar la base de datos.

Dónde está guardado, y dónde no:

- **`estados.estado -> 'barrio' -> 'anfitrion'`**: el índice del local del anfitrión. Si el campo no existe, es el **local 0**, el de quien creó la calle.
- **`calles.creada_por` no decide nada en el juego**: solo apunta quién creó la calle, y cambiarlo no cambia el anfitrión. Su único efecto es en la base de datos: si
  se borra la cuenta que figura ahí, se borra la calle entera (`on delete cascade`). Haberlo cambiado por otro jugador no estropea nada.
- **`miembros.indice` no se toca nunca**: es la posición del local de cada jugador dentro del estado de la calle. Si se cambia, los jugadores se
  intercambian los locales (o se quedan sin el suyo).

Para ver quién es quién en cada calle (**SQL Editor**):

```sql
select c.id, c.nombre as calle, c.codigo, m.indice, p.nombre as jugador,
       e.estado -> 'locales' -> m.indice::int ->> 'nombre' as local,
       m.indice = coalesce((e.estado -> 'barrio' ->> 'anfitrion')::int, 0) as es_anfitrion
from public.calles c
join public.estados e on e.calle_id = c.id
join public.miembros m on m.calle_id = c.id
left join public.perfiles p on p.id = m.usuario_id
order by c.nombre, m.indice;
```

**Solo en una emergencia** (por ejemplo, el anfitrión ya no juega y nadie más puede cederlo) se puede fijar a mano, **con la función `sync` de la 0.32.1 o posterior ya desplegada**
(una anterior no mira ese campo). Cambia el id de la calle y pon en los **tres** sitios el índice del nuevo anfitrión (aquí, el 2):

```sql
update public.estados
set estado = jsonb_set(estado, '{barrio,anfitrion}', '2'::jsonb),
    version = version + 1,
    actualizado = now()
where calle_id = '00000000-0000-0000-0000-000000000000'
  and exists (select 1 from public.miembros m where m.calle_id = estados.calle_id and m.indice = 2)
  and not (estado -> 'locales' -> 2 ? 'bot');
```

- Tiene que decir que ha cambiado **1 fila**. Si dice 0, el id no es ese o en ese sitio no hay un jugador.
- **`version = version + 1` es imprescindible**: así, si alguien estaba jugando en ese instante, el servidor nota que la calle ha cambiado, la vuelve a leer y repite su
  jugada encima. Sin eso, podría guardar su copia y borrar el cambio.
- No hay que reiniciar nada: cada jugador lo ve en la siguiente sincronización (unos segundos). A mano no salen ni el aviso ni la novedad.
- Si el índice no fuera válido, el juego no se rompe: vuelve a contar como anfitrión el local 0.

## Calles de 8 locales

Desde la 0.39.3 en una calle caben 8 locales (`MAX_LOCALES`, en `js/sim/datos/calle.js`). Se crea igual que antes (el tuyo y de 0 a 5
vecinos automáticos) y crece con cada amigo; con 8, el siguiente ocupa el del vecino automático que menos ha invertido y, si
no queda ninguno, recibe «La calle está llena». Las calles que ya existían crecen solas en cuanto se une alguien.

**Por qué 8 y no más:** es lo que ya admite la tabla (`miembros.indice between 0 and 7`). Con 9 o más harían falta otra migración y
volver a medir todo lo de abajo.

**Demanda** (4 semillas, todos personas con la política `razonable` de `herramientas/politicas.mjs`, días 6 a 15). Cada local trae sus
paseantes y su parte de «comer en otra parte», así que la demanda ya crecía con la calle y **la simulación no se ha tocado**:

| Locales | Clientes al día por local | Monedas al día por local |
|---|---|---|
| 1 | 505,2 | 4866 |
| 6 | 507,1 | 4895 |
| 7 | 506,9 | 4899 |
| 8 | 507,7 | 4899 |

A los seis que ya estaban, que lleguen uno o dos a mitad de partida les cambia menos de un 1 % en los cinco días siguientes (media de las
semillas entre −0,5 y +0,3 %). La fama media del barrio baja de momento (entre un 3 y un 13 %, porque quien llega empieza sin fama), pero
lo compensan los paseantes que trae.

**CPU y tamaño** (medidos con Node en una máquina de desarrollo, día 20; sirven para comparar, no son los tiempos de Supabase):

| | 6 personas | 8 personas | Diferencia |
|---|---|---|---|
| Simular 10 días | 132 ms | 175 ms | +33 % |
| Lo mismo, con 5 vecinos automáticos (1 y 3 personas) | 526 ms | 630 ms | +20 % |
| Sincronizar con 4 acciones | 2,2 ms | 2,8 ms | +27 % |
| Sincronizar con 60 acciones | 2,7 ms | 3,6 ms | +33 % |
| Estado guardado (JSON) | 46,8 KB | 62,5 KB | +34 % |
| Estado comprimido (gzip) | 5,5 KB | 6,6 KB | +20 % |
| Respuesta de `sync` (JSON) | 49,4 KB | 65,7 KB | +33 % |

- El registro de novedades no crece: sigue en 40 entradas (unos 3 KB). El estado crece con los días (historial): con 8 personas,
  142 KB el día 90.
- **Puesta al día larga:** 6000 intervalos (casi 21 días) por llamada costaban hasta 1,7 s de CPU con 6 locales, vecinos
  automáticos y la partida avanzada, y habrían sido 2,4 s con 8. Por eso con 7 u 8 locales cada llamada avanza menos (`presupuestoDe`, en
  `servidor/sync.js`: 5142 y 4500 intervalos) y cuesta lo mismo que antes; el navegador repite hasta ponerse al día. Con 6 o menos no
  cambia nada.
- **Tráfico:** con el juego a la vista, cada persona sincroniza cada 8 segundos. Con 8 en vez de 6 hay un tercio más de peticiones y
  cada respuesta pesa un tercio más: en total, alrededor de un 77 % más de datos si están todos a la vez.

**Calle en 3D:** con 7 y 8 locales la cámara se aleja hasta 39,4 y 44,8 unidades (34 con 6), la proporción justa para ver la misma parte
de la calle (el 96 % en una pantalla de 16:9). Con la cámara a 34 o menos se ve igual que antes, haya los locales que haya. Para probarla sin
amigos: modo desarrollador → «Ir a un local» → «Locales en la calle».

**Huellas del motor:** todos los escenarios de `herramientas/huella-motor.mjs` salen idénticos menos los que unen a gente a una calle que
ya tenía 6 locales, que ahora crece (`bots-comercio-servidor` y los `expulsion-servidor-*`). Con `MAX_LOCALES = 6` esos también salen idénticos. Escenarios nuevos:
`calle-ocho-motor` y `calle-ocho-servidor`.

## Avisos al momento (Realtime)

Cuando un jugador cambia algo, avisa a los demás de su calle por **Supabase Realtime** (un mensaje *broadcast*
sin datos en el canal `calle:<id>`) y ellos sincronizan enseguida. Viene activado de serie y no hay que
configurar nada. El aviso no lleva nada de la partida: el estado siempre llega por la función `sync`, que
comprueba quién eres. Si Realtime no funciona (o en **Project Settings → Realtime** se desactiva el acceso a
canales públicos), el juego sigue igual: sincroniza cada 8 segundos con la pestaña a la vista y cada minuto si
está oculta.

## Quitar a alguien de una calle

**Desde el juego (0.39.2 o posterior).** El anfitrión (quien creó la calle) tiene en la pestaña **Calle**, junto a cada persona, el botón
**«🚪 Quitar de la calle»**. Los demás tienen **«Salir de la calle»** (pestañas Calle y Amigos). Antes de usarlo hay que **desplegar la
función `sync`** (sección 4).

Qué hace, todo en la misma escritura (operación `expulsar` de `servidor/sync.js`):

- el local de esa persona pasa a ser un **vecino automático** nuevo, y su partida en esa calle se pierde;
- se borra su fila de `miembros`: deja de ver la calle y el chat, y su juego vuelve a la partida en solitario con un aviso;
- queda sitio para otra persona aunque la calle estuviera llena: la siguiente que se una con el código ocupa ese local. Si aún no hay 8
  locales, quien se une abre el suyo al final y el vecino automático se queda.

No es un veto: **quien tenga el código puede volver a unirse** si hay sitio. Sus mensajes del chat se quedan.

**A mano, solo en una emergencia** (por ejemplo, si el anfitrión no puede entrar). **No basta con borrar su fila de `miembros`:** el
local sigue dentro de `estados.estado` (un JSON) como local de una persona, sin nadie que lo lleve, y el servidor solo da a quien llega
los sitios de vecinos automáticos: la calle seguiría «llena». Tampoco conviene editar ese JSON a mano. Lo que hay que hacer:

1. En **Table Editor → `calles`**, busca la calle por su `codigo` y copia su `id`.
2. En **SQL Editor**, mira quién es quién (el `indice` 0 es el anfitrión: a ese no lo borres):

   ```sql
   select m.indice, p.nombre, m.usuario_id, m.ultima_conexion
   from public.miembros m left join public.perfiles p on p.id = m.usuario_id
   where m.calle_id = 'ID-DE-LA-CALLE' order by m.indice;
   ```

3. Borra solo esa fila. Esa persona ya no puede entrar:

   ```sql
   delete from public.miembros where calle_id = 'ID-DE-LA-CALLE' and usuario_id = 'ID-DEL-USUARIO';
   ```

4. Para que otra persona pueda ocupar el sitio, el anfitrión pulsa después «Quitar de la calle» en ese local, que sigue en la lista: el
   servidor ve que ya no es de nadie y lo convierte en un vecino automático.

## Probar en local

- Sin Supabase: `npm run dev` y abre `http://localhost:5173/?red-prueba`. El servidor corre dentro de la página
  (con `servidor/sync.js`) y se entra sin correo. Es lo que usa `npm run navegador:amigos`.
  Un enlace de invitación de prueba es `http://localhost:5173/?red-prueba&unirse=CODIGO`.
- Con un Supabase de verdad: crea `.env.local` con `VITE_SUPABASE_URL=…` y `VITE_SUPABASE_ANON_KEY=…`
  (no se sube al repositorio) y `npm run dev`.
- La base de datos en un Postgres de Docker: `npm run probar-bd` (migraciones, permisos y el servidor contra Postgres).
