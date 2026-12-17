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

## 2. Cuentas: enlace mágico y Discord

1. **Authentication → URL Configuration**:
   - *Site URL*: `https://lowlie4.github.io/La-Calle/`
   - *Redirect URLs*: añade `https://lowlie4.github.io/La-Calle/` y, para probar en local, `http://localhost:5173/`.
2. **Authentication → Providers → Email**: déjalo activado (el enlace mágico viene de serie). El correo gratuito de
   Supabase manda pocos correos por hora; para más, configura un SMTP propio en **Authentication → Emails**.
3. **Discord** (opcional):
   1. En <https://discord.com/developers/applications> crea una aplicación → **OAuth2**.
   2. Añade como *Redirect* `https://<ref>.supabase.co/auth/v1/callback`.
   3. Copia el *Client ID* y el *Client Secret* en **Authentication → Providers → Discord** de Supabase y actívalo.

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
   (`servidor/`, `js/sim/`, `supabase/`), para que el servidor simule igual que el navegador.
2. **Actions → Publicar en GitHub Pages → Run workflow** (o cualquier push a `main`): el juego publicado ya lleva
   la URL y la clave, y aparece la pestaña **Amigos**.
3. El workflow **Latido de Supabase** llama a la base de datos cada lunes para que el proyecto gratuito no se
   pause por inactividad. GitHub desactiva los workflows programados tras 60 días sin actividad en el repositorio:
   si pasa, reactívalo en **Actions**.

## Probar en local

- Sin Supabase: `npm run dev` y abre `http://localhost:5173/?red-prueba`. El servidor corre dentro de la página
  (con `servidor/sync.js`) y se entra sin correo. Es lo que usa `npm run navegador:amigos`.
- Con un Supabase de verdad: crea `.env.local` con `VITE_SUPABASE_URL=…` y `VITE_SUPABASE_ANON_KEY=…`
  (no se sube al repositorio) y `npm run dev`.
- La base de datos en un Postgres de Docker: `npm run probar-bd` (migraciones, permisos y el servidor contra Postgres).
