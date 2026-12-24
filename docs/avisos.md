# Avisos (notificaciones)

Que el juego pueda avisarte aunque no lo estés mirando: te han gastado una broma, te proponen una alianza, un vecino te ha
arreglado el local, hay mensajes en el chat o ya puedes subir de categoría. Versión 0.40.6.

Hay dos capas. La primera funciona sola; la segunda necesita unas claves que solo puede poner el dueño del proyecto.

| | Capa 1: con el juego abierto | Capa 2: con el juego cerrado (Web Push) |
|---|---|---|
| Cuándo | La pestaña (o la app) sigue abierta, pero oculta | También con el navegador cerrado (en el móvil) |
| Quién avisa | El propio navegador, al ver novedades | La función `sync`, cuando procesa la acción de otra persona |
| Qué avisa | Todos los tipos | Bromas, ayudas, vecinos y chat |
| Necesita | Permiso del navegador | Permiso, cuenta, y claves VAPID en la web y en el servidor |
| Sin configurar | Funciona | Se apaga sola; Ajustes lo explica y la capa 1 sigue |

## 1. Tipos de aviso

Cada uno se puede apagar. La lista está en `TIPOS_AVISO` (`servidor/textoAviso.js`), compartida por la web y el servidor.

| Tipo | Qué cuenta | Al pulsar abre | Capa 2 | Como mucho, uno cada |
|---|---|---|---|---|
| `broma` | Te han gastado una broma; tu alarma ha frustrado una | El arreglo (o Calle, si ya no está) | Sí | 5 min |
| `libre` | Un vecino te ha arreglado la broma; la broma se ha terminado | Local | Solo la ayuda | 5 min |
| `alianza` | Te proponen, aceptan, rechazan o rompen una alianza; te han recomendado | Calle | Sí | 5 min |
| `chat` | Mensajes nuevos en el chat | Chat | Sí | 10 min |
| `misiones` | Misión cumplida, misión diaria por cobrar, ya puedes subir de categoría o abrir otro negocio | Misiones | No | 60 min |
| `local` | Tu local ha cerrado por llevar demasiado tiempo sin ti | Local | No | 60 min |

**Privacidad.** Un aviso se ve en la pantalla bloqueada: nunca dice **quién** ha hecho nada (ni en una broma grabada por la cámara) ni
el texto de un mensaje. Quién ha sido, si se puede saber, se ve dentro del juego.

**Agrupar.** Dentro de la espera de su tipo, la capa 1 junta lo que llega y lo enseña en un solo aviso al cumplirse («3 mensajes
nuevos»), con el título de lo más importante; la capa 2 no manda más. Las misiones esperan una hora porque hay diarias nuevas cada media hora
(un día de juego). Cada tipo usa siempre la misma etiqueta (`la-calle-broma`…): un aviso nuevo sustituye al anterior del
mismo tipo, y si llegan los dos (el local y el del servidor) solo se ve uno.

**Horario de silencio.** De 23:00 a 08:00 por defecto, en la hora de tu aparato. Lo que pase entonces no se avisa ni se guarda para
luego: se ve al abrir el juego.

## 2. Capa 1: con el juego abierto

- `js/avisos/logica.js` (sin DOM): ajustes, qué sucesos hay en un estado (`sucesosDeEstado`, cada uno con una clave fija) y el agrupador.
- `js/ui/panelAvisos.js`: el bloque de Ajustes, el permiso y la vigilancia mientras la pestaña está oculta.

Al ocultarse la pestaña se apuntan las claves de lo que ya hay. Con cada estado nuevo, lo que no estuviera apuntado es una novedad. Al
volver se olvida lo pendiente, porque ya lo estás viendo.

- **En una calle con amigos**, el estado llega al sincronizar: cada minuto con la pestaña oculta y, con los avisos activados, también al
  recibir el aviso de Realtime de un vecino (como mucho una vez cada 20 segundos: un estado pesa unos 60 KB). Sincronizar oculto sigue sin contar como estar.
- **En solitario**, la partida no avanza con la pestaña oculta: se simula una **copia** cada minuto solo para saber qué avisar. La
  partida de verdad no se toca, y al volver sale el resumen de siempre.
- La notificación la muestra el service worker (`registration.showNotification`, lo único que vale en Android); sin él (en desarrollo),
  `new Notification`.
- El permiso se pide **solo al pulsar «Activar los avisos»**. Si se deniega, Ajustes explica cómo volver a permitirlos.
- Al pulsar un aviso, el service worker enfoca la ventana del juego y le dice qué abrir o, si no hay ninguna, abre
  `?aviso=<pestaña>&calle=<id>`; la página limpia esa dirección al arrancar. Si el aviso es de otra calle, abre Amigos y lo dice.

Los navegadores duermen las pestañas ocultas: los temporizadores pueden ir a uno por minuto y, en el móvil, pararse a los pocos minutos.
Para eso está la capa 2.

Ajustes guardados en `la-calle:avisos` (clave nueva):
`{ activo, push, apagados: [tipos], silencio: { activo, desde, hasta } (minutos del día), ultimos: { tipo: ms }, firma }`.

## 3. Capa 2: Web Push

### 3.1. Camino

1. En Ajustes, «Avisarme también con el juego cerrado» pide al navegador una suscripción (`PushManager.subscribe` con la clave pública VAPID).
2. La web la manda a la función `sync` (`guardarSuscripcion`) con los tipos apagados, el silencio y la zona horaria.
3. Cuando `sync` guarda una acción que afecta a otra persona, `servidor/avisos.js` busca las suscripciones del destinatario, filtra y envía.
4. El servicio de push del navegador (Google, Mozilla, Apple o Microsoft) lo entrega y `public/sw.js` lo muestra.

### 3.2. Servidor

- `servidor/webPush.js`: VAPID (RFC 8292) y cifrado `aes128gcm` (RFC 8291) **con WebCrypto, sin dependencias**. Se ha preferido a
  `npm:web-push` porque esa librería usa el módulo `crypto` y `https` de Node (ECDH, `https.request`), que en Deno van por una capa de compatibilidad; WebCrypto
  es nativo en Deno y en Node, y así los tests comprueban el mismo código con el ejemplo del RFC 8291.
- `servidor/avisos.js`: de las acciones aceptadas saca los sucesos (`sucesosDeAcciones`), decide a quién y envía. El enviador se inyecta.
- **Nunca rompe ni retrasa `sincronizar`:** `lanzar()` no devuelve promesa, atrapa cualquier error y, en Supabase, sigue por detrás con
  `EdgeRuntime.waitUntil`. No toca la simulación ni el estado: se llama después de guardar.
- No se envía a quien está mirando: si sincronizó hace menos de 15 segundos (a la vista se sincroniza cada 8), lo ve en el juego. Si aun así
  llega con el juego a la vista, el service worker no lo enseña (en Safari sí: Apple retira el permiso a las webs que reciben avisos y no los muestran).
- Una suscripción que responde 404 o 410 se borra. Cualquier otro fallo se ignora.
- El contenido va cifrado de extremo a extremo y solo lleva `{ tipo, titulo, texto, abrir, calle }`.
- Cada suscripción tiene su límite por tipo, reservado en una sola sentencia SQL: dos acciones a la vez no mandan dos avisos.

Operaciones nuevas de `sync` (una función sin actualizar contesta «Operación desconocida» y la web lo cuenta como «sin activar»):

| Operación | Qué hace |
|---|---|
| `avisosPush` | `{ ok, activo, publica }`: ¿tiene claves el servidor?, y cuál es la pública |
| `guardarSuscripcion` | Crea o actualiza la de este navegador (10 por persona como mucho; se quedan las últimas) |
| `borrarSuscripcion` | Borra la de este navegador |
| `probarPush` | Manda un aviso de prueba a este navegador y dice si ha salido (uno cada 10 segundos) |

### 3.3. Base de datos

Migración `supabase/migrations/20261223200000_suscripciones_push.sql`, tabla `suscripciones_push`: una fila por navegador
(`endpoint` único), con sus claves `p256dh` y `auth`, `apagados`, `silencio_desde`, `silencio_hasta`, `zona` y `ultimos`.

- **RLS:** cada persona solo puede ver, crear y borrar las suyas. No puede cambiarlas ni tocar las de otra; anónimos, nada. El juego usa la función `sync`.
- El `endpoint` es una dirección a la que escribe nuestro servidor: la tabla y la función solo admiten `https` y los servicios de push conocidos, para
  que nadie pueda usarlo para llamar a otros sitios.
- Si se borra la cuenta, se borran sus suscripciones.

## 4. Activar el push real

Lo hace el dueño del proyecto, una sola vez. **La clave privada no se guarda en el repositorio, ni en GitHub, ni en ninguna nota o chat.**

1. En tu ordenador, genera el par de claves (escribe una *Public Key* y una *Private Key*):

   ```bash
   npx web-push generate-vapid-keys
   ```

2. **Supabase** → tu proyecto → **Edge Functions → Secrets**, añade:

   | Nombre | Valor |
   |---|---|
   | `VAPID_PUBLICA` | la *Public Key* |
   | `VAPID_PRIVADA` | la *Private Key* |
   | `VAPID_CONTACTO` (opcional) | `mailto:` y un correo, o una dirección `https://`. Lo ven los servicios de push si hay un problema. Sin él, se usa la dirección del juego |

   La función lee los secretos sin volver a desplegarla.
3. **GitHub** → **Settings → Secrets and variables → Actions → Variables**: `VAPID_PUBLICA`, con la **misma** *Public Key*. El
   workflow de Pages la pasa al build como `VITE_VAPID_PUBLICA`. (En local, `VITE_VAPID_PUBLICA=…` en `.env.local`.)
4. **Actions → Desplegar Supabase → Run workflow**: aplica la migración (`supabase db push`) y sube la función `sync`.
5. **Actions → Publicar en GitHub Pages → Run workflow** (o cualquier push a `main`), para que la web lleve la clave pública.
6. En el juego, con tu cuenta: **Ajustes → Avisos → Activar los avisos → «Avisarme también con el juego cerrado» → Probar**.

Cambiar las claves más adelante invalida las suscripciones que haya: cada jugador se vuelve a suscribir solo al abrir el juego.

## 5. Dónde funciona

| | Capa 1 | Capa 2 |
|---|---|---|
| Chrome, Edge y Firefox de escritorio | Sí | Sí, con el navegador en marcha (aunque sea sin ventanas, si el sistema lo permite) |
| Android (Chrome, Edge, Firefox) | Unos minutos tras ocultarlo | Sí, instalada o no |
| Safari en Mac (16 o posterior) | Sí | Sí |
| iPhone y iPad (iOS 16.4 o posterior) | Solo con la web **instalada** | Solo con la web **instalada**: Compartir → «Añadir a pantalla de inicio», y activar los avisos **desde ese icono** |

## 6. Decisiones tomadas

- **Los avisos vienen apagados.** Los navegadores castigan a las webs que piden permiso sin que se lo pidan.
- **No se avisa de «un plato terminado»**: en el juego nada tarda un tiempo en hacerse (platos y mejoras son inmediatos). Lo más parecido y
  útil es saber que tu local ha cerrado sin ti: es el tipo `local`, solo en la capa 1.
- **«Tu local ha llegado a la categoría X»** se cuenta como «ya puedes subir a X»: subir es siempre una decisión tuya, así que nunca pasa mientras no miras.
- **Una broma solo se puede gastar a quien está o acaba de irse** (menos de 5 minutos, regla de los sabotajes): su aviso con el juego cerrado llega en ese
  rato. Los de alianzas, ayudas y chat no tienen ese límite.
- **La función necesita también la clave pública** (`VAPID_PUBLICA`): va en cada envío y WebCrypto no la saca de la privada. De paso, la web
  comprueba que las dos coinciden y, si no, Ajustes lo dice.
- **Que te quiten de la calle no se avisa**: ya se cuenta al abrir el juego.
- **Al cerrar la sesión se borra la suscripción** de ese navegador, para que no reciba avisos de una cuenta que ya no está.
- **La web guarda las suscripciones por la función `sync`** y no escribiendo en la tabla, aunque la RLS lo permitiría: así se validan en un
  solo sitio y, si dos cuentas usan el mismo navegador, la suscripción pasa a la última.
