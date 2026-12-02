# Web de horarios · Voleibol Santa María del Pilar

Web con los horarios, resultados y clasificaciones de los equipos de voleibol del colegio
en los Juegos Deportivos de EC Madrid y en las competiciones federadas (categoría
«Federadas»). Se actualiza sola: cada 30 minutos un proceso automático de GitHub consulta
juegosdeportivos.ecmadrid.org y fmvoley.com y, si ha cambiado algún horario o resultado,
actualiza la web.

Los equipos federados se buscan solos una vez al día: se incluye cualquier grupo federado en
el que juegue un equipo cuyo nombre contenga «SANTA MARIA DEL PILAR».

## Qué hay aquí

| Archivo | Para qué |
|---|---|
| `docs/index.html` | La web (horarios con PDF, categorías, mis equipos, ayuda). |
| `docs/datos.json` | Los datos que lee la web. Lo crea el actualizador; no se toca a mano. |
| `scripts/actualizar-datos.mjs` | El actualizador: descarga los datos de EC Madrid y de la Federación. |
| `.github/workflows/actualizar-datos.yml` | Lo ejecuta cada 30 minutos. |

Sin `datos.json` la web funciona igual con los datos del 2-dic-2026 que lleva incluidos.
Si una de las dos fuentes falla un rato, se mantienen sus últimos datos buenos.

## Ponerla en marcha (una sola vez, unos 20 minutos)

Se usa GitHub (privado) para guardar la web y actualizar los datos, Cloudflare Pages para
publicarla y Cloudflare Access para que solo entren las personas autorizadas. Todo gratis.

### 1. Subir los archivos a GitHub
1. Entra en el repositorio privado `alejandrohernandezbarrasa-max/voleibol-smp`.
2. Sube el contenido de esta carpeta: `docs/`, `scripts/`, `.github/workflows/` y este
   `LEEME.md` (Add file → Upload files; la carpeta oculta `.github` también).
3. **Settings → Actions → General → Workflow permissions**: marca **Read and write
   permissions** y guarda.
4. **Actions → Actualizar horarios → Run workflow**. Si termina en verde, ya existe
   `docs/datos.json` con los datos en directo. Si sale en rojo, abre el paso «Descargar
   datos» y copia el error.

### 2. Publicar la web con Cloudflare Pages
1. Crea una cuenta gratuita en https://dash.cloudflare.com.
2. **Workers y Pages → Crear → Pages → Conectar a Git** y autoriza a Cloudflare a ver el
   repositorio `voleibol-smp`.
3. Configuración: *Framework preset* **None**, *Build command* vacío, *Build output
   directory* **docs**. Guarda y despliega.
4. Te dará una dirección como `https://voleibol-smp.pages.dev`. Cada vez que el
   actualizador guarde datos nuevos en GitHub, Cloudflare publica la web sola en 1-2 minutos.

### 3. Que solo entréis vosotros dos (Cloudflare Access)
1. En el panel de Cloudflare entra en **Zero Trust** (elige el plan **Free**, hasta 50
   usuarios; puede pedir una tarjeta pero no cobra).
2. **Access → Applications → Add an application → Self-hosted**.
   - *Application domain*: `voleibol-smp.pages.dev` (la dirección del paso 2).
   - Añade otra entrada con `*.voleibol-smp.pages.dev` para cubrir también las versiones
     de prueba.
3. **Policy**: acción **Allow**, regla **Emails** con los dos correos (el de Alex y el de
   María).
4. Método de acceso: **One-time PIN** (llega un código al correo; no hace falta contraseña).

A partir de ahí, al abrir la web Cloudflare pide el correo y manda un código. Después sale
el inicio de sesión de la propia web (usuario y contraseña), que sirve para saber quién es
administrador. Sin pasar por Cloudflare no se puede ver ni la página ni los datos.

El actualizador se ejecuta cada 30 minutos de 6:00 a 0:00 (unas 1.100 ejecuciones al mes,
dentro de los 2.000 minutos gratuitos de GitHub para repositorios privados). Si alguna vez
se acercara al límite, cambia la línea `cron` de `.github/workflows/actualizar-datos.yml`
a `'0 5-22 * * *'` (cada hora).

## Probarla en tu ordenador

Abrir `docs/index.html` con doble clic funciona, pero usa los datos incluidos. Para ver los
datos en directo hay que servir la carpeta, por ejemplo con `npx serve docs`.

## Cambiar cosas

- **Correo de ayuda:** en `docs/index.html`, la línea `const CORREO = 'correo@pendiente.es'`.
- **Frecuencia:** en `.github/workflows/actualizar-datos.yml`, la línea `cron`.

## Inicio de sesión

Al entrar en la web hay que iniciar sesión. Los usuarios están en `docs/index.html`, en la
constante `USUARIOS`, que guarda una huella cifrada (SHA-256) de cada contraseña y no la
contraseña en sí. Para añadir o cambiar un usuario hay que calcular la huella de
`voleibol-smp:USUARIO:CONTRASEÑA` (el usuario en minúsculas).

Importante: es un inicio de sesión hecho en la propia página y por sí solo no es una
protección fuerte. La protección de verdad la pone Cloudflare Access (paso 3 de arriba).

## Administradores

Los usuarios de la lista `ADMINISTRADORES` (ahora, `alex`) ven arriba un botón «</> Editar»
que abre el panel de administración, con enlaces para editar la web en GitHub, lanzar la
actualización de horarios y cambiar usuarios. Si subes la web a otro repositorio, cambia la
constante `REPO` en `docs/index.html`. Guardar cambios exige iniciar sesión en GitHub con una
cuenta con permiso en el repositorio.
