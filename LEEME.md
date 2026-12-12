# Operaciones · versión 2 (servidor propio)

Sistema de operaciones del equipo: seguimiento de envíos, reclamos con fotos, pases de turno, tareas, notificaciones, particulares (Excel de clientes), devoluciones y una auditoría que nadie puede tocar. Corre **fuera de Claude** y es gratis (Supabase + GitHub Pages). La app de Claude sigue siendo la oficial hasta que migren.

## Qué trae la versión 2

| Sección | Para qué sirve |
|---|---|
| **Mi turno** | La "tira del día" con cuánto se gestionó, qué hay para reclamar hoy, tus tareas, los reclamos nuevos y el último pase de turno que te dejaron. |
| **Envíos** | Seguimiento de cada envío con "¿Qué pasó?", historial y quién lo tiene. |
| **Reclamos** | Tickets con fotos. Los cargan ustedes (lo que llega por WhatsApp) y los **clientes externos** desde su usuario. Estados: Nuevo, En curso, Esperando respuesta, Resuelto, Cerrado. Notas internas que el cliente no ve. |
| **Equipo** | **Pase de turno** ("Adri, me faltó esto; yo hice esto") que guarda una foto de los números del momento, y **tareas** con responsable y fecha. Cada línea de "qué falta" puede quedar como tarea. |
| **Devoluciones** | Cancelados, inversas, retiros y cambios por etapa: en la calle, en el depósito, listas para devolver, devueltas. Se mueven de a muchas. |
| **Particulares** | Cargás el Excel de cada cliente (plantilla fija o cualquier formato con mapeo que se recuerda por cliente). Reconoce lo que ya está en Cardinal y te deja marcar qué ya cerraste en Cardinal. |
| **Movimientos** | Auditoría: qué cambió, de qué a qué, quién y cuándo. **No se puede editar ni borrar**, tampoco siendo admin. |
| **Notificaciones** | Campanita con todo lo que te toca (reclamo nuevo, te asignaron, te dejaron tarea o pase, respuesta de un cliente) + resumen del día al entrar. Avisos del sistema en el celular/compu si los activás. |

**Lo que no se puede cambiar una vez hecho:** lo que se escribió al abrir un reclamo, los mensajes, los pases de turno, las tareas (solo se marcan hechas o se reabren) y la auditoría. Para corregir, se agrega algo nuevo.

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

## Uso diario

1. **Exportá de Cardinal los envíos del día**, con todos los estados, **incluido Entregado del día** (filtrá por fecha para no bajar el histórico).
2. En la app, andá a **Más → Importar**, marcá **"Estos CSV traen TODOS los estados del día"** y subí los archivos (podés elegir varios juntos).
3. La base hace todo sola:
   - **Entregado normal** que ya seguíamos → se cierra. Si no lo seguíamos, no se carga.
   - **Entregado de una Inversa, Retiro o Cambio** → **queda abierto** ("Inversa retirada: falta ingresar"). Se cierra cuando alguien marca **"Ingresó a depo"** o **"Rendido al vendedor"**.
   - **Reprogramado, En Reparto, API, Primera Visita, Cancelado, Devolución**, etc. → quedan abiertos, cada uno en su situación y con qué hacer.
   - Lo que estaba abierto y **no vino** en el export → **"Salió de Cardinal: verificar"**.
   - **Un estado nuevo** que no conocemos → "Estado nuevo: revisar", y el Panel le avisa al admin para que le agregue una regla.
   - Un campo vacío en el CSV **no borra** lo que ya había. Las fichas cargadas por foto de etiqueta se **unen** con la de Cardinal.
4. Si dos personas intentan importar a la vez, la segunda tiene que esperar.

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

## Probado

Todo se probó de punta a punta en un servidor de prueba con los CSV reales del 02/12 y tres usuarios (admin, operador y un cliente externo):

- importación completa
- alta de un cliente externo
- pase de turno con tareas
- reclamo del cliente con foto
- asignación, nota interna y respuesta
- tarea hecha
- Excel de un cliente con mapeo automático
- cerrado en Cardinal
- devoluciones
- auditoría

También se probaron los permisos: el cliente ve solo los envíos de su empresa y no ve las notas internas; nadie puede editar ni borrar mensajes, pases ni auditoría.

La función `admin-usuarios` se revisó, pero solo se puede probar de verdad una vez subida a Supabase.
