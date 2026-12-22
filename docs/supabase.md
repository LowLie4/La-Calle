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

## Avisos al momento (Realtime)

Cuando un jugador cambia algo, avisa a los demás de su calle por **Supabase Realtime** (un mensaje *broadcast*
sin datos en el canal `calle:<id>`) y ellos sincronizan enseguida. Viene activado de serie y no hay que
configurar nada. El aviso no lleva nada de la partida: el estado siempre llega por la función `sync`, que
comprueba quién eres. Si Realtime no funciona (o en **Project Settings → Realtime** se desactiva el acceso a
canales públicos), el juego sigue igual: sincroniza cada 8 segundos con la pestaña a la vista y cada minuto si
está oculta.

## Probar en local

- Sin Supabase: `npm run dev` y abre `http://localhost:5173/?red-prueba`. El servidor corre dentro de la página
  (con `servidor/sync.js`) y se entra sin correo. Es lo que usa `npm run navegador:amigos`.
  Un enlace de invitación de prueba es `http://localhost:5173/?red-prueba&unirse=CODIGO`.
- Con un Supabase de verdad: crea `.env.local` con `VITE_SUPABASE_URL=…` y `VITE_SUPABASE_ANON_KEY=…`
  (no se sube al repositorio) y `npm run dev`.
- La base de datos en un Postgres de Docker: `npm run probar-bd` (migraciones, permisos y el servidor contra Postgres).
