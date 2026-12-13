-- =====================================================================
--  BORRAR TODOS LOS DATOS PARA EMPEZAR DE CERO
--  Pegalo en Supabase → SQL Editor → New query → Run.
--
--  BORRA (no se puede deshacer):
--    envíos, historial de movimientos (auditoría), justificaciones,
--    consultas y reclamos a choferes, importaciones de Cardinal,
--    reclamos (tickets) y sus mensajes, tareas, pases de turno
--    y notificaciones.
--
--  NO TOCA:
--    los usuarios y sus contraseñas, los jefes de zona (responsables),
--    las reglas de estados, los repartidores con sus WhatsApp
--    y los mapeos de columnas de los Excel de clientes.
--
--  Las FOTOS no se pueden borrar desde acá (Supabase no lo permite por SQL):
--    Storage → adjuntos → marcá las carpetas "envios" y "tickets" → Delete.
-- =====================================================================

begin;

-- 1) Cómo estaba antes de borrar (por si querés anotarlo)
select 'ANTES' as momento,
  (select count(*) from public.envios)          as envios,
  (select count(*) from public.eventos)         as movimientos,
  (select count(*) from public.evidencias)      as justificaciones,
  (select count(*) from public.reclamos)        as consultas,
  (select count(*) from public.importaciones)   as importaciones,
  (select count(*) from public.tickets)         as reclamos_tickets,
  (select count(*) from public.tareas)          as tareas,
  (select count(*) from public.pases)           as pases,
  (select count(*) from public.notificaciones)  as notificaciones;

-- 2) Borrar todo junto y reiniciar los números (IDs) desde 1
truncate table
  public.ticket_mensajes,
  public.tareas,
  public.tickets,
  public.pases,
  public.notificaciones,
  public.evidencias,
  public.reclamos,
  public.eventos,
  public.importaciones,
  public.envios
restart identity;

-- 3) Limpiar en los usuarios los avisos viejos de "pidió cambio de contraseña"
update public.perfiles set pidio_reset = null where pidio_reset is not null;

commit;

-- 4) Cómo quedó (todo tiene que dar 0)
select 'DESPUES' as momento,
  (select count(*) from public.envios)          as envios,
  (select count(*) from public.eventos)         as movimientos,
  (select count(*) from public.evidencias)      as justificaciones,
  (select count(*) from public.reclamos)        as consultas,
  (select count(*) from public.importaciones)   as importaciones,
  (select count(*) from public.tickets)         as reclamos_tickets,
  (select count(*) from public.tareas)          as tareas,
  (select count(*) from public.pases)           as pases,
  (select count(*) from public.notificaciones)  as notificaciones,
  (select count(*) from public.perfiles)        as usuarios_que_quedan,
  (select count(*) from public.responsables)    as jefes_de_zona_que_quedan;
