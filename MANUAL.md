# Manual de uso · Operaciones Garano

Para todo el equipo de operaciones: Javier, Ana, Adri y Nicole. Explica qué hay en cada pantalla y cómo se trabaja en el turno.

**Dirección:** https://jg22dev.github.io/operaciones/
**Usuario:** te lo da el administrador. Podés entrar con el usuario o con el mail.

---

## 1. Entrar y tenerla en el celular

1. Abrí la dirección en Chrome y entrá con tu usuario y contraseña.
2. Para tenerla como app: menú **⋮** → **Agregar a pantalla de inicio**.
3. La primera vez, cambiá la contraseña: **Más → Mi cuenta**.
4. En **Mi cuenta** también podés **activar los avisos** del celular o la compu.

**Si te olvidaste la contraseña:** tocá "Me olvidé la contraseña" en el login. Si tu usuario tiene mail, te llega un link. Si no tiene, el administrador ve el pedido y te pone una nueva.

## 2. Las palabras que usa la app

| Palabra | Qué quiere decir |
|---|---|
| **Abierto** | Hay que seguirlo: todavía no se entregó, o no volvió a la tienda. |
| **Chofer en Cardinal** | El nombre que figura en la columna "chofer" del export. |
| **Jefe sugerido** | El jefe de zona que **probablemente** lo tiene, según la localidad. Es una pista, no un dato: hay que confirmarlo. Se muestra con un recuadro naranja punteado. |
| **Lo tiene** | Alguien del equipo confirmó quién tiene el paquete. Se muestra en verde. |
| **Nodo** | El grupo de jefes de zona: Nodo 1 es el de siempre y Nodo 2 el otro. |
| **Sábados** | Algunos jefes cambian de zona los sábados. Si el envío es de un sábado, la app sugiere el jefe de ese día. |
| **Confirmar** | Envíos que estaban abiertos y **no vinieron en el último export de abiertos**: en Cardinal ya se entregaron o se devolvieron. |
| **Consulta** | Cuando le preguntás a un chofer o jefe de zona por un paquete. No es lo mismo que un reclamo de cliente. |
| **Justificación** | El porqué de un cambio: una nota, una foto o las dos. No se puede borrar. |

## 3. La rutina del turno

### Al empezar

1. Mirá **Mi turno**: el pase que te dejaron, tus tareas, los reclamos nuevos y cuántos hay para confirmar.
2. La campanita 🔔 tiene todo lo que te toca a vos.

### Importar Cardinal (una vez por turno, o cuando haga falta)

1. En Cardinal, filtrá **todos los estados menos Entregado** y exportá. Son pocas páginas.
   - Los **Devueltos** podés sumarlos: son pocos y se cierran solos.
   - **No exportes los Entregados:** no hace falta. Lo que desaparece del export, la app lo detecta.
2. En la app: **Más → Importar Cardinal**.
3. Dejá tildado **"Este export trae todos los abiertos"**. Destildalo solo si bajaste algunos estados sueltos.
4. Elegí los archivos CSV (podés elegir varios juntos) y esperá el "Listo".

> Si el archivo no trae buena parte de lo abierto, el sistema te pregunta antes de mandarlos a Confirmar.

> Podés importar las veces que quieras: no duplica, y lo que cargó el equipo no se pisa.

### Excel de ruta

Además del CSV, en **Importar Cardinal** podés subir el **Excel de ruta** (route_….xlsx). Asigna el chofer, guarda el nombre del destinatario y cierra solos los Entregados de esa ruta. Como trae una sola ruta, no se usa para ver qué faltó. El **PDF de ruta** no hace falta: trae lo mismo que el Excel.

### Fotos de etiquetas

1. **Envíos → Subir fotos de etiquetas** (o Más → Fotos de etiquetas).
2. Elegí varias fotos juntas. La app lee el **código QR** de cada etiqueta, que trae el ID de Cardinal.
3. Si alguna no se lee (por ejemplo, una hoja impresa sin QR), escribí el número que figura como **"Orden"** o el número externo.
4. Si tienen la **firma del depósito** (GE, Garano, Iván…), escribila arriba para todas, o en cada foto.
5. Tildá **"Están en el depósito ahora"** solo si los paquetes están ahí: los marca "Ingresó a depo" con la foto como prueba.
6. Tocá **Guardar**. La foto queda en la ficha de cada envío, en **Justificaciones**.

Si un ID todavía no está en el sistema, se crea la ficha y se completa sola cuando venga en un export de Cardinal.

### Confirmar lo que se cerró en Cardinal

Todo lo que estaba abierto y no vino en el export aparece en **Confirmar**. Cada uno trae una pista:

- estaba **En Reparto** o **Reprogramado** → *probablemente entregado*
- estaba **Cancelado** → *¿volvió al depósito o se devolvió a la tienda?*
- es **Inversa, Retiro o Cambio** → *confirmar que esté en el depósito*

**Cómo se confirma:**

1. Marcá uno o varios. Podés filtrar por jefe, chofer, cliente, días o "sin foto", y usar "Seleccionar los que se ven".
2. Elegí **qué pasó**: Entregado, En el depósito, Devuelto a la tienda, Sigue en la calle, Consulté sin novedad o Perdido.
3. Escribí **por qué**. Por ejemplo: "Vi en Cardinal que figura Entregado el 11/12". Para Entregado ya te lo dejo escrito; corregilo si hace falta.
4. Si tenés una **foto o captura** (la de Cardinal, la del paquete, la del remito), subila. Es opcional, pero mejor si hay.
5. Tocá **Confirmar**.

**Sin nota y sin foto no te deja.** Queda en la ficha del envío y en Movimientos, con tu nombre y la hora.

**Lo que no confirmes no se pierde:** te aparece todos los días en el resumen. A los 3 días se pone en rojo y le avisa al administrador.

### Recordar y consultar por WhatsApp

En **Recordatorios** hay dos pestañas:

- **A los repartidores:** lo que cada chofer tiene en Cardinal y todavía no entregó. Un toque y le mandás un solo WhatsApp con su lista.
- **A los jefes de zona:** todo lo abierto agrupado por el jefe sugerido. Un mensaje por jefe con todas las direcciones.

Al tocar **WhatsApp** o **Copiar mensaje**, en cada envío queda anotado que se le avisó.

**Si un repartidor no tiene WhatsApp cargado:** tocá **Cargarlo**, escribí el número y guardá. El nombre tiene que ser como figura en Cardinal. Si aparece de varias formas ("Emanuel molina", "Emanuel  molina "), ponelas en "otros nombres".

También podés consultarle a un jefe desde **Envíos**: en "Quién lo tiene" elegí el jefe y aparece el botón para mandarle todo junto.

### Cancelados, inversas y devoluciones

En **Devoluciones** cada paquete está en una columna:

**Sin pedir → Pedidos → En el depósito → Listas para devolver → Devueltas**

1. **Pedirlos:** abajo de todo están agrupados por chofer o jefe, con el botón de WhatsApp. Al mandarlo pasan a "Pedidos".
2. **Cuando llega al depósito:** marcalo, elegí **En el depósito** y escribí quién lo trajo, o sacale una foto.
3. **Cuando está separado para la tienda:** **Lista para devolver**.
4. **Cuando se lo lleva la tienda:** **Devuelto a la tienda**, con la foto del remito firmado si hay.

Cada paso pide un porqué o una foto.

### Buscar y ordenar envíos

En **Envíos** podés:
- **Buscar** por ID, dirección, cliente o chofer.
- **Ordenar** por prioridad, más antiguo primero, más nuevo primero, hace más tiempo sin gestionar, cliente o localidad.
- **Filtrar** por fecha de entrega (desde y hasta), cliente, estado en Cardinal, quién lo tiene, situación, tipo, gestión y fotos.
- **Limpiar filtros** con un botón, que te dice cuántos tenés puestos.

### Ver o cambiar un envío

Tocá cualquier envío y se abre su **ficha**:

- **¿Quién lo tiene?:** el chofer de Cardinal, quién lo tiene confirmado y el jefe sugerido para comparar. Si confirmaste con el jefe, tocá **"Confirmé que lo tiene…"**, escribí cómo lo confirmaste y guardá.
- **¿Qué pasó?:** elegí el resultado, cómo consultaste, a quién y la nota. Para cerrar a mano (Entregado, Devuelto a la tienda, Cerrado OK, Perdido) o pasarlo al depósito **te pide por qué o una foto**.
- **Justificaciones:** cada confirmación con su foto.
- **Historial:** todo lo que pasó, de Cardinal y del equipo.
- Botones: WhatsApp al jefe, ver en el mapa y abrir un reclamo.

### Reclamos de clientes

En **Reclamos de clientes** van los problemas con un pedido: no llegó, llegó dañado, faltante, cancelación, cambio.

- Los carga el equipo (lo que llega por el grupo de WhatsApp) o el **cliente** desde su usuario.
- Se pueden sumar fotos.
- Las **notas internas** no las ve el cliente.
- Lo escrito no se borra: se agrega un mensaje nuevo.

### Particulares (Excel de clientes)

1. **Particulares → Cargar Excel de un cliente.**
2. Escribí el cliente **como figura en Cardinal** y elegí el archivo.
3. La primera vez decí qué columna es cada dato. Para las siguientes veces se recuerda.
4. Lo que ya está en Cardinal se reconoce solo. Cuando lo cerrás en Cardinal, marcalo con **"Marcar como cerrados en Cardinal"**.

### Al terminar: Cierre del día

**Cierre del día** te muestra qué falta antes de irte:

1. importar
2. confirmar
3. recordar a los repartidores
4. pedir los cancelados
5. gestionar lo abierto
6. responder reclamos

Al costado está el **pase de turno ya armado** con lo que hiciste y lo que falta. Revisalo, elegí para quién es y tocá **Dejar el pase**. Cada línea de "qué falta" queda como tarea.

### Si el archivo de Cardinal es viejo, no pisa nada

La app usa la **hora en que bajaste el archivo de Cardinal** (la que tiene la compu al descargarlo). Con eso:

- **Si un compañero ya importó un archivo más nuevo**, las filas de tu archivo que sean más viejas se saltean. No vuelve atrás ningún estado.
- **Si alguien gestionó un envío después de que bajaste el archivo** y el archivo dice otra cosa, se respeta la gestión y el envío queda en **Para revisar** con la explicación (quién, a qué hora y qué decía Cardinal).
- **Si alguien lo cerró** (por ejemplo, Entregado) y después Cardinal lo muestra en otro estado abierto, también queda en **Para revisar**: puede haber vuelto a salir.
- Un envío que **no vino** en el export, pero que alguien gestionó después de bajarlo, no pasa a Confirmar: queda en Para revisar.

Antes de importar, si el archivo tiene más de una hora o hay uno más nuevo, la app avisa y te deja corregir la hora. Los envíos para revisar aparecen en **Mi turno** y en Envíos → Mostrar → "Para revisar". El aviso se borra cuando alguien guarda una gestión en ese envío.

### Estados en espera (por ejemplo API)

Algunos estados de Cardinal son pedidos que la tienda cargó pero cuyo paquete **todavía no nos llegó**, como **API**. Esos quedan **en espera**: no se cargan, no cuentan como pendientes y no pasan a Confirmar. Cuando Cardinal los pasa a otro estado (En Proceso, En Reparto…), entran solos en la próxima importación.

- API ya viene en espera. Los retiros e inversas en API se siguen igual, porque hay que ir a buscarlos.
- Si un archivo trae un estado que la app no conoce, al terminar de importar te pregunta qué hacer: **Seguirlo**, **No nos llega: en espera** o **Después**.
- **En Proceso** puede estar en el depo o no haber salido de la tienda. Buscalo en el depo; si no está y la tienda confirma que no lo despachó, marcalo **Sigue en la tienda** (en "Más opciones", con una nota o foto). Queda en espera y vuelve solo cuando Cardinal cambie de estado.
- Se puede cambiar cuando quieras en Más → Reglas, en "¿Qué hacemos con este estado?". Al guardar se aplica a lo que ya estaba cargado. No se borra nada: lo que estaba en espera vuelve si cambiás la regla.

## 4. Equipo, tareas y pases

- **Equipo:** tus tareas, las que dejaste a otros y los pases anteriores.
- Las tareas no se borran: se marcan **Hecha** (y se pueden reabrir).
- Para pedirle algo puntual a un compañero: **Nueva tarea**, con fecha y envío si hace falta.

## 5. Movimientos (auditoría)

Todo lo que cambia queda en **Movimientos**: qué, de qué valor a cuál, quién y cuándo, y si vino de Cardinal o de una persona. **Nadie puede editarlo ni borrarlo**, ni siquiera el administrador. Se puede filtrar por día, persona y tipo, y buscar un ID.

## 6. Solo para el administrador

- **Más → Usuarios:** crear usuarios (Operador, Admin o Cliente externo), cambiar contraseñas y desactivar. Al crear o cambiar una contraseña sale un cuadro para mandarla por WhatsApp.
- **Más → Responsables y zonas:** los jefes de zona con su teléfono, su **Nodo**, sus localidades de lunes a viernes y las de los **sábados**. De acá sale el jefe sugerido.
- **Más → Copia de seguridad:** una vez por semana, descargá el Excel con todos los datos y guardalo en Drive. Si pasan 7 días, te llega un aviso.
- **Más → Reglas de estados:** qué significa cada estado de Cardinal según el tipo de envío.

## 7. Preguntas frecuentes

**¿Por qué me sugiere un jefe si el envío no tiene chofer?**
Es una pista por la localidad, para que sepas a quién preguntar. Hasta que alguien confirme, se ve en naranja punteado.

**Importé y me aparecieron muchos en Confirmar. ¿Hice algo mal?**
Si el export no traía todos los abiertos (por ejemplo, bajaste solo "En Reparto"), destildá la casilla al importar. Los que ya pasaron a Confirmar vuelven solos a su lugar cuando importes un export completo donde aparezcan.

**Me equivoqué al confirmar.**
No se borra, pero se corrige: abrí la ficha, elegí lo correcto y escribí por qué cambiaste. Las dos cosas quedan en la historia.

**No me aparece un cambio que hizo un compañero.**
La app se actualiza sola. Si dice "Sin conexión en vivo" abajo a la izquierda, recargá la página.
