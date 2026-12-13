# Operaciones · versión 3 (servidor propio)

> **¿Cómo se usa día a día?** Está en `MANUAL.md`, pensado para todo el equipo. Este archivo es para instalar y actualizar.

Sistema de operaciones del equipo: seguimiento de envíos, reclamos con fotos, pases de turno, tareas, notificaciones, particulares (Excel de clientes), devoluciones y una auditoría que nadie puede tocar. Corre **fuera de Claude** y es gratis (Supabase + GitHub Pages). La app de Claude sigue siendo la oficial hasta que migren.

## Qué trae

| Sección | Para qué sirve |
|---|---|
| **Mi turno** | La "tira del día" con cuánto se gestionó, qué hay para reclamar hoy, tus tareas, los reclamos nuevos y el último pase de turno que te dejaron. |
| **Envíos** | Seguimiento de cada envío con "¿Qué pasó?", historial y **quién lo tiene**: lo confirmado por el equipo, el chofer de Cardinal o, si no hay, el **jefe de zona sugerido** por la localidad (con su Nodo y los cambios de los sábados). |
| **Confirmar** | Lo que estaba abierto y **no vino en el export de abiertos** de Cardinal (allá ya se entregó o se devolvió). Se confirma uno por uno o en lote, con un porqué y, si hay, una foto. Te lo recuerda todos los días y avisa al admin a los 3 días. |
| **Recordatorios** | Un solo WhatsApp por repartidor con lo que no entregó, o por jefe de zona con todo lo de su zona. Queda anotado en cada envío. |
| **Fotos de etiquetas** | Se suben varias juntas: lee el QR de cada una (trae el ID de Cardinal) y pega la foto en su envío. También se puede importar el **Excel de ruta**. |
| **Cierre del día** | Lo que falta antes de irte y el pase de turno armado solo. |
| **Reclamos** | Tickets con fotos. Los cargan ustedes (lo que llega por WhatsApp) y los **clientes externos** desde su usuario. Estados: Nuevo, En curso, Esperando respuesta, Resuelto, Cerrado. Notas internas que el cliente no ve. |
| **Equipo** | **Pase de turno** ("Adri, me faltó esto; yo hice esto") que guarda una foto de los números del momento, y **tareas** con responsable y fecha. Cada línea de "qué falta" puede quedar como tarea. |
| **Devoluciones** | Cancelados, inversas, retiros y cambios por etapa: sin pedir, pedidos, en el depósito, listas para devolver, devueltas. Cada paso pide un porqué o una foto. |
| **Particulares** | Cargás el Excel de cada cliente (plantilla fija o cualquier formato con mapeo que se recuerda por cliente). Reconoce lo que ya está en Cardinal y te deja marcar qué ya cerraste en Cardinal. |
| **Movimientos** | Auditoría: qué cambió, de qué a qué, quién y cuándo. **No se puede editar ni borrar**, tampoco siendo admin. |
| **Notificaciones** | Campanita con todo lo que te toca (reclamo nuevo, te asignaron, te dejaron tarea o pase, respuesta de un cliente) + resumen del día al entrar. Avisos del sistema en el celular/compu si los activás. |

**Lo que no se puede cambiar una vez hecho:** lo que se escribió al abrir un reclamo, los mensajes, los pases de turno, las tareas (solo se marcan hechas o se reabren), las **justificaciones** y la auditoría. Para corregir, se agrega algo nuevo.

**Nada se cierra sin un porqué:** marcar un envío como Entregado, Devuelto a la tienda, En el depósito, Cerrado OK o Perdido pide una nota o una foto. La base lo exige, no solo la pantalla.

**Roles:** Admin (todo), Operador (todo menos usuarios, zonas y reglas) y **Cliente externo** (solo ve los envíos de su empresa y sus reclamos).

## Qué es cada pieza

| Pieza | Qué es | Dónde vive | Costo |
|---|---|---|---|
| **Supabase** | Base de datos (Postgres) + login de usuarios + funciones de servidor | supabase.com | Plan gratis |
| **La web** (carpeta `docs/`) | Las pantallas. Se instala en el celular como app | GitHub Pages | Gratis |
| `supabase/schema.sql` | Tablas, permisos, reglas de estados, auditoría e importación | Se pega una vez en Supabase | — |
| `supabase/functions/admin-usuarios` | Función de servidor para que el admin cree usuarios y cambie contraseñas | Supabase → Edge Functions | — |
| `supabase/responsables.sql` | Los 25 responsables de zona con sus teléfonos y localidades | Se pega una vez | — |

**La diferencia con la app de Claude:** acá la lógica está **en el servidor**. Las reglas de estados, quién cambió qué y la importación no dependen del celular de nadie, y los registros de Movimientos **no se pueden borrar** ni editar.

---

## Paso 1: Crear el proyecto en Supabase

1. Entrá a **supabase.com** y tocá **Start your project**. Podés entrar con tu GitHub (JG22Dev).
2. Tocá **New project**:
   - **Name:** `operaciones`
   - **Database password:** inventá una y **guardala**. No la vas a usar todos los días, pero es la llave maestra de la base.
   - **Region:** *South America (São Paulo)*, que es la más cercana.
3. Esperá un par de minutos a que diga que el proyecto está listo.

## Paso 2: Crear la base de datos

1. En el menú de la izquierda, abrí **SQL Editor** → **New query**.
2. Abrí el archivo `supabase/schema.sql`, copiá **todo**, pegalo y tocá **Run**. Tiene que decir *Success*.
   - Crea también el lugar donde se guardan las fotos (Storage, carpeta privada `adjuntos`).
   - Si ya habías corrido la versión 1, pegá este igual: se actualiza sin borrar nada.
   - **Recordatorio automático (opcional):** en **Database → Extensions** activá **pg_cron** y volvé a correr `schema.sql`. Así todos los días a las 17:45 cada uno recibe su resumen. Sin pg_cron, el resumen igual aparece cuando cada uno entra.
3. Hacé lo mismo con `supabase/responsables.sql` (carga los encargados de zona).

> Si algún día hay una versión nueva de `schema.sql`, se vuelve a pegar igual: **no borra datos**.

## Paso 3: Cerrar el registro público

Así solo entran los usuarios que crea el admin.

1. **Authentication** → **Sign In / Providers**.
2. Desactivá **Allow new users to sign up** y guardá.
3. En **Authentication** → **URL Configuration**, poné en **Site URL** la dirección donde vas a publicar la web (Paso 6), por ejemplo `https://jg22dev.github.io/operaciones/`. Sirve para que el link de "olvidé mi contraseña" vuelva a tu app.

## Paso 4: Crear tu usuario de administrador

1. **Authentication** → **Users** → **Add user** → **Create new user**.
2. Poné tu mail y una contraseña, y dejá marcado **Auto Confirm User**.
3. **El primer usuario que se crea queda como admin automáticamente.** Tu nombre de usuario es lo que está antes del @ del mail. Podés entrar con el usuario o con el mail.

Los demás usuarios los creás después **desde la app**: Más → Usuarios. Para un **cliente externo** elegís el rol "Cliente externo" y escribís la empresa **tal como figura en Cardinal** (por ejemplo `Hogarshops`): así ve solo sus envíos.

## Paso 5: Subir la función de usuarios

1. En el menú, **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Nombre: **`admin-usuarios`**. Tiene que ser exactamente así.
3. Borrá el ejemplo, pegá todo el contenido de `supabase/functions/admin-usuarios/index.ts` y tocá **Deploy**.
4. No hace falta configurar claves: Supabase le pasa sola la clave secreta del servidor.
5. Si al crear un usuario desde la app aparece un error **"Invalid JWT"**: entrá a la función → **Settings** → desactivá **Verify JWT** y guardá. La función ya verifica por su cuenta que quien la llama sea admin.

## Paso 6: Configurar y publicar la web

1. En Supabase, abrí **Project Settings**:
   - En **Data API**, copiá la **Project URL**.
   - En **API Keys**, copiá la **Publishable key** (empieza con `sb_publishable_`). Si solo ves claves "legacy", usá la **anon**.
   - **Nunca** uses la *secret key* ni la *service_role* en la web.
2. Abrí `docs/config.js` y pegá los dos datos donde dice `TU-PROYECTO` y `PEGAR-ACA`.
3. Subí **toda la carpeta `operaciones-v2`** a un repositorio nuevo de GitHub llamado `operaciones` (los comandos están más abajo, en "Subir a GitHub").
4. En el repositorio: **Settings** → **Pages** → **Source: Deploy from a branch** → rama `main`, carpeta **`/docs`** → **Save**.
5. En un minuto queda en `https://jg22dev.github.io/operaciones/`.

### Subir a GitHub

Abrí **PowerShell** y pegá, de a una línea:

```
cd "$HOME\Documents\operaciones-v2"
git init
git add .
git commit -m "Operaciones v2"
git branch -M main
git remote add origin https://github.com/JG22Dev/operaciones.git
git push -u origin main
```

Antes de `git push`, creá el repositorio vacío en github.com: **New repository** → nombre `operaciones` → **Public** → sin README → **Create repository**.

Para subir cambios después (por ejemplo, cuando completes `docs/config.js`):

```
cd "$HOME\Documents\operaciones-v2"
git add .
git commit -m "Configuración de Supabase"
git push
```

> ¿Es seguro que el repositorio sea público? Sí. En la web solo va la clave pública. Los datos están protegidos por los permisos de la base: sin usuario y contraseña no se ve nada.

**Para instalarla en el celular:** abrí el link en Chrome → menú ⋮ → **Agregar a pantalla de inicio**.

---

## Actualizar a la versión 3

Si ya tenías la versión 2 andando, son tres pasos:

1. **Base de datos:** SQL Editor → New query → pegá **todo** `supabase/schema.sql` → **Run**. Tiene que decir *Success*. No borra nada.
2. **Jefes de zona:** pegá `supabase/responsables.sql` → **Run**. Agrega las zonas de los sábados que estaban en la planilla.
3. **La web:** subí los cambios a GitHub (comandos en "Subir a GitHub"). En un par de minutos se actualiza sola. Si en el celular ves la versión vieja, cerrá la app y abrila de nuevo.

## Copia de seguridad

El plan gratis no guarda copias. **Más → Copia de seguridad** (solo admin) descarga un Excel con todas las tablas. Una vez por semana, guardalo en Drive; si pasan 7 días, llega un aviso.

## Empezar de cero

`supabase/borrar_datos.sql` borra todos los datos (envíos, movimientos, reclamos, tareas, pases, notificaciones) y deja los usuarios, los jefes de zona, las reglas y los repartidores. Se pega en SQL Editor → Run. Las fotos se borran a mano en Storage → adjuntos. **No se puede deshacer.**

## Uso diario (resumen)

1. En Cardinal, exportá **todos los estados menos Entregado** (los abiertos). Los Devueltos podés sumarlos: son pocos y se cierran solos.
2. En la app: **Más → Importar Cardinal**, dejá tildado **"Este export trae todos los abiertos"** y subí los archivos.
3. Andá a **Confirmar** y trabajá lo que no vino.
4. **Recordatorios** para los repartidores y los jefes de zona, **Devoluciones** para los cancelados.
5. **Cierre del día** y dejá el pase.

Lo que hace la base sola al importar:

- **Entregado normal** que no seguíamos → no se carga.
- **Entregado de una Inversa, Retiro o Cambio** → queda abierto hasta que vuelve al depósito y a la tienda.
- Lo que estaba abierto acá y **no vino** → pasa a **Confirmar** ("Se cerró en Cardinal: confirmar"). Si en otro export vuelve a aparecer, sale solo de Confirmar.
- **Un estado nuevo** → "Estado nuevo: revisar", para agregarle una regla.
- Un campo vacío en el CSV **no borra** lo que ya había.
- Si dos personas importan a la vez, la segunda espera.

### Reglas de estados (Más → Reglas, solo admin)

Para cada **estado de Cardinal + tipo de envío** definís la situación, si sigue **abierto** o queda **cerrado**, y qué hay que hacer. La regla del tipo exacto gana sobre la general (`*`). Vienen cargadas para Normal/Flex, **Inversa**, **Retiro** y **Cambio**. Si Cardinal usa otro nombre de tipo (por ejemplo "Devolución al vendedor"), le agregás la regla y tocás **Recalcular envíos**.

### Contraseñas

- **Cambiar la tuya:** Más → Mi cuenta.
- **Cambiarle la contraseña a otro:** Más → Usuarios → **Cambiar contraseña** (la escribís vos o tocás "Inventar una"). Sale un cuadro con botón de WhatsApp y Copiar.
- **"¿Olvidaste tu contraseña?" en el login:** si el usuario tiene **mail real**, le llega un link automático para elegir una nueva. Si no tiene mail, el admin ve el aviso en el Panel y le pone una.

---

## Pasar los datos de la app de Claude

- **Envíos:** se vuelven a importar del CSV de Cardinal del día, así que no hace falta pasarlos.
- **Gestiones hechas en la app de Claude** (resultados, quién lo tiene, notas, reclamos): cuando tengas Supabase andando, pedímelas y te armo un archivo SQL para pegar en el SQL Editor.

## Qué queda para la próxima etapa

- **Avisos con la app cerrada (push) y mail diario:** hoy las notificaciones llegan a la campanita, y como aviso del sistema mientras la app está abierta o en segundo plano. Para que lleguen con la app cerrada y por mail hace falta sumar dos servicios gratuitos (claves de push y una cuenta de mail como Resend). Lo armamos cuando la base esté andando.
- **Lectura automática de fotos de etiquetas** fuera de Claude.
- **Nodo 2 y sábados completos:** cargar los jefes del Nodo 2 y el resto de las zonas de los sábados (Más → Responsables y zonas), cuando estén los datos.

## Probado

La versión 3 se probó de punta a punta en un servidor de prueba con los CSV reales de diciembre:

- dos importaciones seguidas: 15 envíos que no vinieron en la segunda pasaron a Confirmar
- confirmar en lote con nota y con foto
- el error cuando no hay ni nota ni foto, en Confirmar y en la ficha del envío
- la foto de la justificación en la ficha
- jefe sugerido en la lista y en la ficha, filtro por jefe con el WhatsApp a todo junto
- devoluciones por etapa
- recordatorios a repartidores con su WhatsApp
- cierre del día con el pase armado
- cambio de Nodo de un jefe de zona
- vista de celular

También se probaron los permisos:

- nadie puede tocar la tabla de envíos directo: todo pasa por las funciones que registran quién y por qué
- las justificaciones no se editan ni se borran
- un cliente externo no ve las justificaciones ni puede subir fotos a esa carpeta

La función `admin-usuarios` se revisó, pero solo se puede probar de verdad una vez subida a Supabase.
