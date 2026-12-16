-- =====================================================================
--  Operaciones logísticas — base de datos (Supabase / Postgres)
--  Pegá este archivo completo en Supabase → SQL Editor → Run.
--  Se puede volver a correr: no borra datos.
-- =====================================================================

-- ---------- utilidades ----------
create or replace function public.norm(t text) returns text
language sql immutable as $$
  select lower(trim(translate(coalesce(t,''),'ÁÉÍÓÚÜÑáéíóúüñ','AEIOUUNaeiouun')))
$$;

-- clave de destino: calle + altura (lo que está antes de la primera coma)
create or replace function public.clave_destino(dir text) returns text
language sql immutable as $$
  select case when k ~ '\d' and length(k) > 4 then k end from (
    select regexp_replace(regexp_replace(regexp_replace(public.norm(split_part(coalesce(dir,''),',',1)),
           '^calle ',''),'^avenida ','av '),'\s+',' ','g') as k) s
$$;

create or replace function public.digitos(t text) returns text
language sql immutable as $$ select regexp_replace(coalesce(t,''),'\D','','g') $$;

-- ---------- perfiles (uno por usuario de Supabase Auth) ----------
create table if not exists public.perfiles(
  id uuid primary key references auth.users(id) on delete cascade,
  usuario text unique not null,
  nombre text not null default '',
  email text,
  rol text not null default 'operador',
  tel text default '',
  activo boolean not null default true,
  pidio_reset timestamptz,
  creado timestamptz not null default now()
);

create or replace function public.es_activo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from perfiles where id = auth.uid() and activo)
$$;
create or replace function public.es_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from perfiles where id = auth.uid() and activo and rol in ('admin','operador'))
$$;
create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from perfiles where id = auth.uid() and activo and rol = 'admin')
$$;
create or replace function public.mi_nombre() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(nullif(nombre,''),usuario) from perfiles where id = auth.uid()),'sistema')
$$;

-- al crear un usuario en Auth se crea su perfil; el PRIMERO de todos queda como admin
create or replace function public.nuevo_perfil() returns trigger
language plpgsql security definer set search_path = public as $$
declare m jsonb := coalesce(new.raw_user_meta_data,'{}'::jsonb);
begin
  insert into perfiles(id, usuario, nombre, email, rol, tel)
  values (new.id,
          lower(coalesce(nullif(m->>'usuario',''), split_part(new.email,'@',1))),
          coalesce(m->>'nombre',''),
          new.email,
          case when not exists(select 1 from perfiles) then 'admin'
               when m->>'rol' in ('admin','cliente') then m->>'rol' else 'operador' end,
          coalesce(m->>'tel',''))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists t_nuevo_perfil on auth.users;
create trigger t_nuevo_perfil after insert on auth.users for each row execute function public.nuevo_perfil();

-- login con usuario (además de mail): devuelve el mail de un usuario activo
create or replace function public.email_de_usuario(u text) returns text
language sql stable security definer set search_path = public as $$
  select email from perfiles where usuario = lower(trim(u)) and activo
$$;
-- "olvidé mi contraseña": avisa al admin (no revela si el usuario existe)
create or replace function public.pedir_reset(u text) returns void
language sql security definer set search_path = public as $$
  update perfiles set pidio_reset = now() where (usuario = lower(trim(u)) or lower(email) = lower(trim(u))) and activo
$$;

-- ---------- responsables de zona ----------
create table if not exists public.responsables(
  id bigint generated always as identity primary key,
  nombre text unique not null,
  tel text default '',
  zonas text[] not null default '{}',   -- localidades / barrios en minúscula y sin acentos
  activo boolean not null default true
);

-- ---------- reglas: qué significa cada estado de Cardinal según el tipo de envío ----------
create table if not exists public.reglas(
  id bigint generated always as identity primary key,
  estado text not null,
  tipo text not null default '*',       -- '*' = cualquier tipo; si hay una regla para el tipo exacto, gana esa
  categoria text not null,
  abierto boolean not null,             -- true = hay que seguirlo; false = cerrado
  accion text not null default '',
  unique(estado, tipo)
);

-- resultados de gestión que cierran un envío aunque el estado de Cardinal siga abierto
create or replace function public.resultado_cierra(r text) returns boolean
language sql immutable as $$
  select coalesce(r,'') in ('Entregado','Rendido al vendedor','Cerrado OK','Perdido o siniestro')
$$;

-- ---------- envíos ----------
create table if not exists public.envios(
  id text primary key,                  -- internalID de Cardinal, o ET-... si vino solo por etiqueta
  ext text default '',
  fecha date,
  cliente text default '',
  tipo text default '',
  chofer text default '',
  dir text default '',
  loc text default '',
  cp text default '',
  estado text default '',
  comprador text default '',
  origen text[] not null default '{}',
  asignado text default '',
  asignado_en timestamptz,
  resultado text default '',
  nota text default '',
  fotos text[] not null default '{}',
  visto_cardinal timestamptz,
  salio_de_cardinal timestamptz,
  unificado_de text,
  gestion_ts timestamptz,               -- última vez que una PERSONA lo gestionó (reclamo, nota, asignación, cierre)
  gestion_por text,
  gestion_tipo text,
  -- calculados por el trigger
  categoria text,
  abierto boolean not null default true,
  accion text default '',
  grupo_key text,
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  actualizado_por text default ''
);
create index if not exists envios_abierto on public.envios(abierto);
create index if not exists envios_grupo on public.envios(grupo_key);
create index if not exists envios_ext on public.envios(ext);
create index if not exists envios_actualizado on public.envios(actualizado);
alter table public.envios add column if not exists gestion_ts timestamptz;
alter table public.envios add column if not exists gestion_por text;
alter table public.envios add column if not exists gestion_tipo text;

create or replace function public.envios_calcular() returns trigger
language plpgsql set search_path = public as $$
declare r record;
begin
  select categoria, abierto, accion into r from reglas
   where estado = new.estado and (tipo = new.tipo or tipo = '*')
   order by (tipo = '*') limit 1;
  if not found then
    new.categoria := 'Estado nuevo: revisar'; new.abierto := true;
    new.accion := 'Este estado no está en Reglas: clasificalo en Más → Reglas';
  else
    new.categoria := r.categoria; new.abierto := r.abierto; new.accion := r.accion;
  end if;
  -- estaba abierto y no vino en el último export de abiertos: en Cardinal ya se cerró (entregado o devuelto)
  if new.salio_de_cardinal is not null and (new.visto_cardinal is null or new.salio_de_cardinal > new.visto_cardinal)
     and new.abierto then
    new.categoria := 'Se cerró en Cardinal: confirmar';
    new.accion := 'No vino en el último export de abiertos: en Cardinal ya se entregó o se devolvió. Confirmalo con una nota o una foto';
  end if;
  -- lo que el equipo confirmó que está en el depósito sigue abierto hasta que se reasigna o vuelve a la tienda
  if new.abierto and new.resultado in ('En depo','Ingresó a depo','Recuperado en depo') then
    new.categoria := 'En el depósito';
    new.accion := case when new.tipo in ('Inversa','Retiro','Cambio') or new.estado in ('Pedido Cancelado','Devolución')
                       then 'Separarlo y devolverlo a la tienda' else 'Volver a asignarle un chofer' end;
  elsif new.abierto and new.resultado = 'Lista para devolver' then
    new.categoria := 'Lista para devolver';
    new.accion := 'Espera que la tienda la retire o que se la lleven';
  elsif new.abierto and new.resultado = 'Sigue en la tienda' then
    -- el equipo confirmó que el paquete no salió de la tienda: en espera hasta que Cardinal cambie de estado
    new.abierto := false; new.categoria := 'En espera: no nos llegó';
    new.accion := 'Sigue en la tienda: vuelve solo cuando Cardinal lo pase a otro estado';
  end if;
  if public.resultado_cierra(new.resultado) and new.abierto then
    new.abierto := false; new.categoria := 'Cerrado'; new.accion := '';
  end if;
  new.grupo_key := public.clave_destino(new.dir);
  new.actualizado := now();
  new.actualizado_por := public.mi_nombre();
  return new;
end $$;
drop trigger if exists t_envios_calcular on public.envios;
create trigger t_envios_calcular before insert or update on public.envios
  for each row execute function public.envios_calcular();

-- ---------- auditoría: cada cambio queda registrado ----------
create table if not exists public.eventos(
  id bigint generated always as identity primary key,
  envio_id text,
  ts timestamptz not null default now(),
  usuario text not null default '',
  origen text not null default 'manual',  -- cardinal, manual, salida, etiqueta, reclamo, unificado, sistema, usuarios
  campo text,
  de text,
  a text,
  texto text
);
create index if not exists eventos_envio on public.eventos(envio_id, ts desc);
create index if not exists eventos_ts on public.eventos(ts desc);

create or replace function public.envios_auditar() returns trigger
language plpgsql security definer set search_path = public as $$
declare o text := coalesce(nullif(current_setting('app.origen', true),''),'manual');
        quien text := public.mi_nombre();
        campos text[] := array['estado','chofer','asignado','resultado','dir','loc','cp','cliente','ext','fecha','tipo'];
        nombres text[] := array['Estado','Chofer Cardinal','Lo tiene','Resultado','Dirección','Localidad','CP','Cliente','ID externo','Fecha','Tipo'];
        i int; va text; vn text;
begin
  if tg_op = 'INSERT' then
    insert into eventos(envio_id, usuario, origen, texto)
    values (new.id, quien, o, case o when 'cardinal' then 'Alta desde Cardinal ('||coalesce(new.estado,'')||')'
                                     when 'etiqueta' then 'Alta desde foto de etiqueta' else 'Alta' end);
    return new;
  end if;
  for i in 1..array_length(campos,1) loop
    execute format('select ($1).%I::text, ($2).%I::text', campos[i], campos[i]) into va, vn using old, new;
    if coalesce(va,'') is distinct from coalesce(vn,'') then
      insert into eventos(envio_id, usuario, origen, campo, de, a) values (new.id, quien, o, nombres[i], va, vn);
    end if;
  end loop;
  if old.categoria is distinct from new.categoria and new.categoria = 'Se cerró en Cardinal: confirmar' then
    insert into eventos(envio_id, usuario, origen, texto) values (new.id, quien, 'cardinal', 'No vino en el export de abiertos (último estado: '||coalesce(new.estado,'')||'): hay que confirmar qué pasó');
  end if;
  if coalesce(array_length(new.fotos,1),0) > coalesce(array_length(old.fotos,1),0) then
    insert into eventos(envio_id, usuario, origen, texto) values (new.id, quien, o, 'Se agregó foto de etiqueta');
  end if;
  return new;
end $$;
drop trigger if exists t_envios_auditar on public.envios;
create trigger t_envios_auditar after insert or update on public.envios
  for each row execute function public.envios_auditar();

-- ---------- reclamos / gestiones ----------
create table if not exists public.reclamos(
  id bigint generated always as identity primary key,
  envio_id text not null references public.envios(id) on update cascade on delete cascade,
  ts timestamptz not null default now(),
  usuario text not null default '',
  quien text default '',
  canal text default '',
  texto text default '',
  resultado text default ''
);
create index if not exists reclamos_envio on public.reclamos(envio_id, ts desc);

-- guarda una gestión completa en una sola llamada (reclamo + resultado + quién lo tiene + nota + fotos)
-- Cerrar un envío a mano (Entregado, Devuelto a la tienda, Cerrado OK, Perdido) exige un motivo escrito o una foto.
drop function if exists public.registrar_gestion(text,text,text,text,text,text);
create or replace function public.registrar_gestion(p_envio text, p_resultado text, p_canal text, p_quien text, p_texto text, p_asignado text, p_fotos text[] default '{}')
returns void language plpgsql security definer set search_path = public as $$
declare e envios; contacto boolean := p_canal is not null and p_canal <> '' and p_canal not like 'Sin contacto%';
        nf int := coalesce(cardinality(p_fotos),0);
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  select * into e from envios where id = p_envio for update;
  if not found then raise exception 'No existe el envío %', p_envio; end if;
  if (public.resultado_cierra(p_resultado) or p_resultado in ('Ingresó a depo','Recuperado en depo','Lista para devolver','Sigue en la tienda'))
     and coalesce(p_resultado,'') is distinct from coalesce(e.resultado,'')
     and coalesce(trim(p_texto),'') = '' and nf = 0 then
    raise exception 'Para marcarlo como "%" escribí por qué o subí una foto. Queda en la auditoría.', p_resultado;
  end if;
  perform set_config('app.origen', case when contacto then 'reclamo' else 'manual' end, true);
  if contacto then
    insert into reclamos(envio_id, usuario, quien, canal, texto, resultado)
    values (p_envio, public.mi_nombre(), coalesce(p_quien,''), p_canal, coalesce(p_texto,''), coalesce(p_resultado,''));
    insert into eventos(envio_id, usuario, origen, texto)
    values (p_envio, public.mi_nombre(), 'reclamo', 'Consulta a '||coalesce(nullif(p_quien,''),'—')||' por '||p_canal||coalesce(': '||nullif(p_texto,''),''));
  elsif coalesce(p_texto,'') <> '' then
    insert into eventos(envio_id, usuario, origen, texto) values (p_envio, public.mi_nombre(), 'manual', 'Nota: '||p_texto);
  end if;
  if nf > 0 or (coalesce(p_resultado,'') <> '' and coalesce(p_resultado,'') is distinct from coalesce(e.resultado,'') and coalesce(trim(p_texto),'') <> '') then
    insert into evidencias(envio_id, usuario, motivo, nota, fotos)
    values (p_envio, public.mi_nombre(), coalesce(nullif(p_resultado,''),'Nota'), coalesce(p_texto,''), coalesce(p_fotos,'{}'));
    if nf > 0 then
      insert into eventos(envio_id, usuario, origen, texto) values (p_envio, public.mi_nombre(), 'manual', format('Adjuntó %s foto(s) como justificación', nf));
    end if;
  end if;
  update envios set
    resultado = coalesce(p_resultado, resultado),
    nota = coalesce(nullif(p_texto,''), nota),
    asignado = coalesce(p_asignado, asignado),
    asignado_en = case when p_asignado is not null and p_asignado is distinct from e.asignado then
                       case when p_asignado = '' then null else now() end else asignado_en end,
    con_foto = con_foto or nf > 0,
    gestion_ts = now(), gestion_por = public.mi_nombre(), gestion_tipo = case when contacto then 'reclamo' else 'manual' end
  where id = p_envio;
end $$;

-- asignar varios paquetes a quien se los lleva (salidas)
create or replace function public.asignar(p_ids text[], p_quien text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  perform set_config('app.origen','salida', true);
  update envios set asignado = coalesce(p_quien,''), asignado_en = case when coalesce(p_quien,'')='' then null else now() end,
         gestion_ts = now(), gestion_por = public.mi_nombre(), gestion_tipo = 'salida'
   where id = any(p_ids) and asignado is distinct from coalesce(p_quien,'');
  get diagnostics n = row_count; return n;
end $$;

-- cerrar en bloque sin motivo ya no se puede: ahora se usa confirmar_envios (pide nota o foto)
drop function if exists public.cerrar_envios(text[], text);

-- ---------- importación de Cardinal (en 3 pasos para soportar archivos grandes) ----------
create table if not exists public.importaciones(
  id bigint generated always as identity primary key,
  ts timestamptz not null default now(),
  usuario text not null default '',
  archivos text[] default '{}',
  completo boolean not null default false,
  terminado boolean not null default false,
  filas int default 0, nuevos int default 0, actualizados int default 0, cambios_estado int default 0,
  ignorados int default 0, unificados int default 0, salieron int default 0
);

create or replace function public.iniciar_importacion(p_archivos text[], p_completo boolean) returns bigint
language plpgsql security definer set search_path = public as $$
declare otra importaciones; nid bigint;
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  perform pg_advisory_xact_lock(424242);
  select * into otra from importaciones where not terminado and ts > now() - interval '10 minutes' order by ts desc limit 1;
  if found and otra.usuario <> public.mi_nombre() then raise exception 'Otra persona (%) está importando ahora mismo. Esperá un par de minutos.', otra.usuario; end if;
  if found then update importaciones set terminado = true where id = otra.id; end if; -- tu importación anterior quedó cortada: se da por terminada
  insert into importaciones(usuario, archivos, completo) values (public.mi_nombre(), p_archivos, p_completo) returning id into nid;
  return nid;
end $$;

-- p_filas: arreglo JSON con las columnas del CSV de Cardinal tal cual
-- (entrega, internalID, externalID, client, tipo, chofer, address, town, CP, status)
create or replace function public.importar_lote(p_imp bigint, p_filas jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare imp importaciones; f jsonb; cur envios; et envios; vid text; vest text; vtipo text; vf date;
        regla_abierto boolean; n_new int := 0; n_up int := 0; n_chg int := 0; n_ign int := 0; n_un int := 0;
        v text;
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  select * into imp from importaciones where id = p_imp and not terminado;
  if not found then raise exception 'Importación % no existe o ya terminó', p_imp; end if;
  perform set_config('app.origen','cardinal', true);
  for f in select * from jsonb_array_elements(p_filas) loop
    vid := regexp_replace(coalesce(f->>'internalID',''),'[^A-Za-z0-9_.~:@+-]','','g');
    continue when vid = '';
    vest := trim(coalesce(f->>'status',''));
    vtipo := trim(coalesce(f->>'tipo',''));
    -- acepta 12/12/26 (CSV de selección) y 12/12/2026 10:00:41 (Excel de ruta)
    v := split_part(trim(coalesce(f->>'entrega','')),' ',1);
    begin vf := to_date(v, case when length(v) = 10 then 'DD/MM/YYYY' else 'DD/MM/YY' end); exception when others then vf := null; end;
    select * into cur from envios where id = vid;
    if not found then
      -- un envío cerrado (ej. Entregado normal) que no estábamos siguiendo: no se carga
      select r.abierto into regla_abierto from reglas r where r.estado = vest and (r.tipo = vtipo or r.tipo = '*') order by (r.tipo='*') limit 1;
      if found and not regla_abierto then n_ign := n_ign + 1; continue; end if;
      -- ¿lo cargamos antes por foto de etiqueta? entonces se unifica
      select * into et from envios e where e.id like 'ET-%' and (
              (length(public.digitos(e.ext)) > 5 and public.digitos(e.ext) = public.digitos(f->>'externalID'))
           or (e.grupo_key is not null and e.grupo_key = public.clave_destino(f->>'address')))
        order by e.creado limit 1;
      insert into envios(id, ext, fecha, cliente, tipo, chofer, dir, loc, cp, estado, origen, visto_cardinal,
                         asignado, asignado_en, comprador, fotos, nota, resultado, unificado_de, destinatario)
      values (vid, coalesce(f->>'externalID',''), vf, trim(coalesce(f->>'client','')), vtipo, trim(coalesce(f->>'chofer','')),
              coalesce(f->>'address',''), coalesce(f->>'town',''), coalesce(f->>'CP',''), vest,
              case when et.id is null then array['cardinal'] else array['cardinal','etiqueta'] end, imp.ts,
              coalesce(et.asignado,''), et.asignado_en, coalesce(et.comprador,''), coalesce(et.fotos,'{}'), coalesce(et.nota,''),
              coalesce(et.resultado,''), et.id, coalesce(f->>'destinatario',''));
      n_new := n_new + 1;
      if et.id is not null then
        update reclamos set envio_id = vid where envio_id = et.id;
        update eventos set envio_id = vid where envio_id = et.id;
        delete from envios where id = et.id;
        insert into eventos(envio_id, usuario, origen, texto) values (vid, public.mi_nombre(), 'unificado', 'Se unió con '||et.id||' (cargado antes por foto de etiqueta)');
        n_un := n_un + 1;
      end if;
    else
      if cur.estado is distinct from vest and vest <> '' then n_chg := n_chg + 1; end if;
      -- un campo vacío en el CSV no borra lo que ya había
      update envios set
        ext     = coalesce(nullif(f->>'externalID',''), ext),
        fecha   = coalesce(vf, fecha),
        cliente = coalesce(nullif(trim(f->>'client'),''), cliente),
        tipo    = coalesce(nullif(vtipo,''), tipo),
        chofer  = coalesce(nullif(trim(f->>'chofer'),''), chofer),
        dir     = coalesce(nullif(f->>'address',''), dir),
        loc     = coalesce(nullif(f->>'town',''), loc),
        cp      = coalesce(nullif(f->>'CP',''), cp),
        destinatario = coalesce(nullif(f->>'destinatario',''), destinatario),
        estado  = coalesce(nullif(vest,''), estado),
        origen  = case when 'cardinal' = any(origen) then origen else origen || 'cardinal'::text end,
        visto_cardinal = imp.ts
      where id = vid;
      n_up := n_up + 1;
    end if;
  end loop;
  update importaciones set filas = filas + jsonb_array_length(p_filas), nuevos = nuevos + n_new, actualizados = actualizados + n_up,
         cambios_estado = cambios_estado + n_chg, ignorados = ignorados + n_ign, unificados = unificados + n_un
   where id = p_imp;
  return jsonb_build_object('nuevos',n_new,'actualizados',n_up,'cambios_estado',n_chg,'ignorados',n_ign,'unificados',n_un);
end $$;

create or replace function public.finalizar_importacion(p_imp bigint) returns importaciones
language plpgsql security definer set search_path = public as $$
declare imp importaciones; n int := 0;
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  select * into imp from importaciones where id = p_imp;
  if not found then raise exception 'Importación % no existe', p_imp; end if;
  if imp.completo and not imp.terminado then
    perform set_config('app.origen','cardinal', true);
    update envios set salio_de_cardinal = imp.ts
     where abierto and 'cardinal' = any(origen)
       and (visto_cardinal is null or visto_cardinal < imp.ts)
       and (salio_de_cardinal is null or salio_de_cardinal < coalesce(visto_cardinal, salio_de_cardinal));
    get diagnostics n = row_count;
  end if;
  update importaciones set terminado = true, salieron = n where id = p_imp returning * into imp;
  insert into eventos(envio_id, usuario, origen, texto)
  values (null, public.mi_nombre(), 'cardinal', format('Importación%s: %s nuevos, %s actualizados (%s cambiaron de estado), %s cerrados no cargados, %s unificados, %s para confirmar (no vinieron)',
          case when imp.completo then ' de todos los abiertos' else '' end, imp.nuevos, imp.actualizados, imp.cambios_estado, imp.ignorados, imp.unificados, imp.salieron));
  return imp;
end $$;

-- vuelve a aplicar las reglas a los envíos abiertos (usar después de cambiar Reglas)
create or replace function public.recalcular_categorias() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.es_admin() then raise exception 'Solo administradores'; end if;
  perform set_config('app.origen','sistema', true);
  update envios set estado = estado where abierto or categoria = 'Estado nuevo: revisar' or actualizado > now() - interval '30 days'
     or (not abierto and not public.resultado_cierra(resultado) and estado not in ('Entregado','Devuelto'));
  get diagnostics n = row_count; return n;
end $$;

-- ---------- permisos (Row Level Security) ----------
alter table public.perfiles      enable row level security;
alter table public.responsables  enable row level security;
alter table public.reglas        enable row level security;
alter table public.envios        enable row level security;
alter table public.eventos       enable row level security;
alter table public.reclamos      enable row level security;
alter table public.importaciones enable row level security;

-- cliente externo: solo ve los envíos de su empresa (perfiles.cliente_nombre = envios.cliente)
alter table public.perfiles add column if not exists cliente_nombre text default '';
alter table public.perfiles add column if not exists ultimo_ingreso timestamptz;
create or replace function public.mi_cliente() returns text
language sql stable security definer set search_path = public as $$
  select public.norm(cliente_nombre) from perfiles where id = auth.uid() and activo and rol = 'cliente' and coalesce(cliente_nombre,'') <> ''
$$;

do $$ declare t text; begin
  foreach t in array array['responsables','reglas','eventos','reclamos','importaciones'] loop
    execute format('drop policy if exists leer on public.%I', t);
    execute format('create policy leer on public.%I for select to authenticated using (public.es_staff())', t);
  end loop;
end $$;
drop policy if exists leer on public.perfiles;
create policy leer on public.perfiles for select to authenticated using (public.es_staff() or id = auth.uid());
drop policy if exists leer on public.envios;
create policy leer on public.envios for select to authenticated using (public.es_staff() or (public.mi_cliente() is not null and public.norm(cliente) = public.mi_cliente()));
-- el equipo carga y edita envíos (nadie los borra a mano)
drop policy if exists escribir on public.envios;
drop policy if exists escribir_ins on public.envios;
drop policy if exists escribir_upd on public.envios;
create policy escribir_ins on public.envios for insert to authenticated with check (public.es_staff());
create policy escribir_upd on public.envios for update to authenticated using (public.es_staff()) with check (public.es_staff());
drop policy if exists escribir on public.reclamos;
create policy escribir on public.reclamos for insert to authenticated with check (public.es_staff());
drop policy if exists escribir on public.importaciones;
create policy escribir on public.importaciones for all to authenticated using (public.es_staff()) with check (public.es_staff());
-- solo admins: responsables, reglas y perfiles
drop policy if exists admin on public.responsables;
create policy admin on public.responsables for all to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists admin on public.reglas;
create policy admin on public.reglas for all to authenticated using (public.es_admin()) with check (public.es_admin());
drop policy if exists admin on public.perfiles;
create policy admin on public.perfiles for update to authenticated using (public.es_admin()) with check (public.es_admin());
-- cada uno puede tocar su propio perfil, sin cambiarse el rol ni activarse
drop policy if exists propio on public.perfiles;
create policy propio on public.perfiles for update to authenticated using (id = auth.uid())
  with check (id = auth.uid() and rol = (select p.rol from public.perfiles p where p.id = auth.uid()) and activo
              and coalesce(cliente_nombre,'') = coalesce((select p.cliente_nombre from public.perfiles p where p.id = auth.uid()),''));
-- los eventos los escriben los triggers y funciones; nadie los edita ni borra
revoke insert, update, delete on public.eventos from authenticated, anon;

grant select, insert, update on public.envios to authenticated;
revoke delete on public.envios from authenticated;
grant select, insert, update, delete on public.reclamos, public.importaciones, public.responsables, public.reglas to authenticated;
grant select, update on public.perfiles to authenticated;
grant select on public.eventos to authenticated;
grant execute on function public.email_de_usuario(text), public.pedir_reset(text) to anon, authenticated;

-- ---------- tiempo real (la pantalla se actualiza sola cuando otro cambia algo) ----------
do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['envios','eventos','reclamos','perfiles','importaciones','responsables'] loop
      if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- ---------- reglas iniciales (se pueden cambiar después desde la app: Más → Reglas) ----------
insert into public.reglas(estado, tipo, categoria, abierto, accion) values
 ('En Reparto','*','Pendiente de entrega',true,'Confirmar con el chofer o la zona: ¿lo tiene? ¿sale hoy?'),
 ('Asignado','*','Pendiente de entrega',true,'Tiene chofer pero no figura en reparto: confirmar si lo retiró'),
 ('Reprogramado','*','Pendiente de entrega',true,'Confirmar la nueva fecha con el chofer o el cliente'),
 ('Entrega diferida','*','Pendiente de entrega',true,'Verificar la fecha acordada con el cliente'),
 ('Primera Visita','*','Pendiente de entrega',true,'Falló la 1ª visita: coordinar la 2ª'),
 ('Programado','*','Pendiente de entrega',true,'Confirmar que salga en la fecha programada'),
 ('API','*','No salió del depósito',true,'Ingresó por API y no se procesó: buscarlo en el depo o ver si se colectó'),
 ('En Proceso','*','No salió del depósito',true,'Ubicar el paquete en el depo y asignar chofer'),
 ('En Depósito','*','No salió del depósito',true,'Asignar chofer'),
 ('Pedido Cancelado','*','Cancelado: recuperar',true,'Pedir al encargado de zona que lo devuelva al depo'),
 ('Devolución','*','En devolución',true,'Confirmar que llegó al depo o que se devolvió al vendedor'),
 ('Devuelto','*','Cerrado',false,''),
 ('Entregado','*','Cerrado',false,''),
 ('Sin Cardinal','*','Solo etiqueta (sin Cardinal)',true,'Buscarlo en Cardinal o confirmar con el cliente'),
 -- inversas y retiros: "Entregado" significa que el chofer RETIRÓ el paquete; falta que llegue al depo / al vendedor
 ('Entregado','Inversa','Inversa retirada: falta ingresar',true,'El chofer lo retiró: confirmar que ingresó al depo y rendirlo al vendedor'),
 ('Entregado','Retiro','Retiro hecho: falta ingresar',true,'El chofer lo retiró: confirmar que ingresó al depo'),
 ('Entregado','Cambio','Cambio entregado: falta el retirado',true,'Se entregó el nuevo: confirmar que el producto retirado ingresó al depo'),
 ('En Reparto','Inversa','Pendiente de retiro',true,'Confirmar con el chofer cuándo pasa a retirar'),
 ('Asignado','Inversa','Pendiente de retiro',true,'Confirmar con el chofer cuándo pasa a retirar'),
 ('Reprogramado','Inversa','Pendiente de retiro',true,'Confirmar la nueva fecha de retiro'),
 ('Primera Visita','Inversa','Pendiente de retiro',true,'Falló el retiro: coordinar otra visita'),
 ('API','Inversa','Pendiente de retiro',true,'Retiro cargado por API sin procesar: asignar chofer'),
 ('En Proceso','Inversa','Pendiente de retiro',true,'Asignar chofer para el retiro'),
 ('En Reparto','Retiro','Pendiente de retiro',true,'Confirmar con el chofer cuándo pasa a retirar'),
 ('API','Retiro','Pendiente de retiro',true,'Retiro sin procesar: asignar chofer'),
 ('En Reparto','Cambio','Cambio pendiente',true,'Llevar el nuevo y retirar el viejo en la misma visita')
on conflict (estado, tipo) do nothing;

grant execute on function public.asignar(text[],text),
  public.iniciar_importacion(text[],boolean), public.importar_lote(bigint,jsonb), public.finalizar_importacion(bigint), public.recalcular_categorias() to authenticated;
revoke execute on function public.asignar(text[],text),
  public.iniciar_importacion(text[],boolean), public.importar_lote(bigint,jsonb), public.finalizar_importacion(bigint) from anon, public;

-- =====================================================================
--  VERSIÓN 2: reclamos con fotos (tickets), pases de turno, tareas,
--  notificaciones, Excel de clientes (particulares) y devoluciones.
-- =====================================================================

alter table public.envios add column if not exists tipo_cliente text default '';       -- Particular, Flex, etc. según el Excel del cliente
alter table public.envios add column if not exists destinatario text default '';
alter table public.envios add column if not exists cerrado_cardinal timestamptz;       -- cuándo se cerró en Cardinal (para particulares)
alter table public.envios add column if not exists cerrado_cardinal_por text;
alter table public.envios add column if not exists id_cliente text default '';         -- ID que usa el cliente en su Excel

create or replace function public.nombre_de(u uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(nullif(nombre,''),usuario) from perfiles where id = u),'—')
$$;

-- ---------- notificaciones ----------
create table if not exists public.notificaciones(
  id bigint generated always as identity primary key,
  para uuid not null references public.perfiles(id) on delete cascade,
  ts timestamptz not null default now(),
  tipo text not null default 'info',     -- ticket, mensaje, tarea, pase, recordatorio, info
  titulo text not null,
  texto text default '',
  link text default '',                  -- ej: #ticket/12, #tareas, #envio/ABC
  leida boolean not null default false
);
create index if not exists notif_para on public.notificaciones(para, leida, ts desc);

create or replace function public.notificar(destinos uuid[], p_tipo text, p_titulo text, p_texto text, p_link text) returns void
language sql security definer set search_path = public as $$
  insert into notificaciones(para, tipo, titulo, texto, link)
  select distinct d, p_tipo, p_titulo, coalesce(p_texto,''), coalesce(p_link,'')
    from unnest(destinos) d join perfiles p on p.id = d and p.activo
   where d is not null and d is distinct from auth.uid()
$$;
create or replace function public.staff_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id),'{}') from perfiles where activo and rol in ('admin','operador')
$$;

-- ---------- tickets: reclamos, cancelaciones, devoluciones, cambios ----------
create table if not exists public.tickets(
  id bigint generated always as identity primary key,
  tipo text not null default 'reclamo',  -- reclamo, cancelacion, devolucion, cambio, faltante, danado, otro
  titulo text not null,
  descripcion text default '',
  envio_id text references public.envios(id) on update cascade on delete set null,
  referencia text default '',            -- lo que escribió quien reclama: ID, tracking, dirección
  cliente text default '',
  canal text default 'app',              -- app, whatsapp, telefono, mail
  estado text not null default 'nuevo',  -- nuevo, en_curso, esperando, resuelto, cerrado
  prioridad text not null default 'normal', -- baja, normal, alta, urgente
  asignado uuid references public.perfiles(id),
  creado_por uuid references public.perfiles(id) default auth.uid(),
  creado_por_nombre text default '',
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now(),
  cerrado timestamptz
);
create index if not exists tickets_estado on public.tickets(estado, actualizado desc);
create index if not exists tickets_envio on public.tickets(envio_id);

create table if not exists public.ticket_mensajes(
  id bigint generated always as identity primary key,
  ticket_id bigint not null references public.tickets(id) on delete cascade,
  ts timestamptz not null default now(),
  autor uuid default auth.uid(),
  autor_nombre text default '',
  texto text default '',
  fotos text[] not null default '{}',    -- rutas en Storage (bucket adjuntos)
  interno boolean not null default false,-- nota interna: el cliente no la ve
  sistema boolean not null default false -- cambio de estado / asignación (lo escribe la base)
);
create index if not exists tmsg_ticket on public.ticket_mensajes(ticket_id, ts);

create or replace function public.puede_ver_ticket(t bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select public.es_staff() or exists(select 1 from tickets k where k.id = t and public.es_activo()
         and (k.creado_por = auth.uid() or (public.mi_cliente() is not null and public.norm(k.cliente) = public.mi_cliente())))
$$;

create or replace function public.tickets_antes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.creado_por := coalesce(auth.uid(), new.creado_por);
    new.creado_por_nombre := public.nombre_de(new.creado_por);
    if not public.es_staff() then          -- un cliente: no elige estado, asignado ni prioridad; queda su empresa
      new.estado := 'nuevo'; new.asignado := null; new.canal := 'app';
      new.cliente := coalesce((select cliente_nombre from perfiles where id = auth.uid()), new.cliente);
      if new.prioridad not in ('normal','alta') then new.prioridad := 'normal'; end if;
    end if;
    if new.envio_id is not null and coalesce(new.cliente,'') = '' then
      new.cliente := coalesce((select cliente from envios where id = new.envio_id),'');
    end if;
    return new;
  end if;
  -- lo que se escribió al crear no se cambia
  if new.titulo is distinct from old.titulo or new.descripcion is distinct from old.descripcion or new.tipo is distinct from old.tipo
     or new.creado_por is distinct from old.creado_por or new.creado is distinct from old.creado or new.referencia is distinct from old.referencia then
    raise exception 'Lo que se escribió al crear el reclamo no se puede cambiar. Agregá un mensaje.';
  end if;
  new.actualizado := now();
  if new.estado in ('resuelto','cerrado') and old.estado not in ('resuelto','cerrado') then new.cerrado := now(); end if;
  if new.estado not in ('resuelto','cerrado') then new.cerrado := null; end if;
  return new;
end $$;
drop trigger if exists t_tickets_antes on public.tickets;
create trigger t_tickets_antes before insert or update on public.tickets for each row execute function public.tickets_antes();

create or replace function public.estado_txt(e text) returns text language sql immutable as $$
  select case e when 'nuevo' then 'Nuevo' when 'en_curso' then 'En curso' when 'esperando' then 'Esperando respuesta'
                when 'resuelto' then 'Resuelto' when 'cerrado' then 'Cerrado' else e end $$;

create or replace function public.tickets_despues() returns trigger
language plpgsql security definer set search_path = public as $$
declare quien text := public.mi_nombre(); lnk text := '#ticket/'||new.id; txt text;
begin
  if tg_op = 'INSERT' then
    insert into ticket_mensajes(ticket_id, autor, autor_nombre, texto, sistema) values (new.id, auth.uid(), quien, 'Creó el reclamo', true);
    insert into eventos(envio_id, usuario, origen, texto) values (new.envio_id, quien, 'reclamo', 'Abrió el reclamo #'||new.id||': '||new.titulo);
    perform notificar(case when new.asignado is not null then array[new.asignado] else staff_ids() end, 'ticket',
                      'Reclamo nuevo #'||new.id||' · '||new.titulo, coalesce(nullif(new.cliente,''),new.creado_por_nombre), lnk);
    return new;
  end if;
  if new.estado is distinct from old.estado then
    txt := 'Cambió el estado: '||estado_txt(old.estado)||' → '||estado_txt(new.estado);
    insert into ticket_mensajes(ticket_id, autor, autor_nombre, texto, sistema) values (new.id, auth.uid(), quien, txt, true);
    insert into eventos(envio_id, usuario, origen, campo, de, a) values (new.envio_id, quien, 'reclamo', 'Reclamo #'||new.id, estado_txt(old.estado), estado_txt(new.estado));
    perform notificar(array[new.creado_por, new.asignado], 'ticket', 'Reclamo #'||new.id||': '||estado_txt(new.estado), new.titulo, lnk);
  end if;
  if new.asignado is distinct from old.asignado then
    txt := case when new.asignado is null then 'Lo dejó sin asignar' else 'Lo asignó a '||nombre_de(new.asignado) end;
    insert into ticket_mensajes(ticket_id, autor, autor_nombre, texto, sistema, interno) values (new.id, auth.uid(), quien, txt, true, true);
    perform notificar(array[new.asignado], 'ticket', 'Te asignaron el reclamo #'||new.id, new.titulo, lnk);
  end if;
  if new.prioridad is distinct from old.prioridad then
    insert into ticket_mensajes(ticket_id, autor, autor_nombre, texto, sistema, interno) values (new.id, auth.uid(), quien, 'Prioridad: '||old.prioridad||' → '||new.prioridad, true, true);
  end if;
  if new.envio_id is distinct from old.envio_id then
    insert into ticket_mensajes(ticket_id, autor, autor_nombre, texto, sistema, interno) values (new.id, auth.uid(), quien, 'Lo vinculó al envío '||coalesce(new.envio_id,'(ninguno)'), true, true);
  end if;
  return new;
end $$;
drop trigger if exists t_tickets_despues on public.tickets;
create trigger t_tickets_despues after insert or update on public.tickets for each row execute function public.tickets_despues();

create or replace function public.tmsg_antes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.sistema then
    if not public.puede_ver_ticket(new.ticket_id) then raise exception 'No podés escribir en este reclamo'; end if;
    new.autor := auth.uid(); new.autor_nombre := public.mi_nombre(); new.ts := now();
    if not public.es_staff() then new.interno := false; end if;
  end if;
  return new;
end $$;
drop trigger if exists t_tmsg_antes on public.ticket_mensajes;
create trigger t_tmsg_antes before insert on public.ticket_mensajes for each row execute function public.tmsg_antes();

create or replace function public.tmsg_despues() returns trigger
language plpgsql security definer set search_path = public as $$
declare k tickets; dest uuid[];
begin
  if new.sistema then return new; end if;
  select * into k from tickets where id = new.ticket_id;
  update tickets set actualizado = now() where id = k.id;
  -- avisar a quien creó, a quien lo tiene asignado y a quienes ya escribieron (las notas internas, solo al equipo)
  select array_agg(distinct u) into dest from (
    select k.creado_por u union select k.asignado union select autor from ticket_mensajes where ticket_id = k.id and not sistema) x
   where u is not null and (not new.interno or u = any(staff_ids()));
  if k.asignado is null and not public.es_staff() then dest := dest || staff_ids(); end if;
  perform notificar(dest, 'mensaje', new.autor_nombre||' en el reclamo #'||k.id, left(coalesce(nullif(new.texto,''),'Adjuntó fotos'),140), '#ticket/'||k.id);
  return new;
end $$;
drop trigger if exists t_tmsg_despues on public.ticket_mensajes;
create trigger t_tmsg_despues after insert on public.ticket_mensajes for each row execute function public.tmsg_despues();

-- ---------- tareas (lo que hay que hacer, para alguien o para todo el equipo) ----------
create table if not exists public.tareas(
  id bigint generated always as identity primary key,
  titulo text not null,
  detalle text default '',
  para uuid references public.perfiles(id),   -- null = para todo el equipo
  de uuid default auth.uid(),
  de_nombre text default '',
  envio_id text references public.envios(id) on update cascade on delete set null,
  ticket_id bigint references public.tickets(id) on delete set null,
  pase_id bigint,
  vence date,
  hecha timestamptz,
  hecha_por text,
  creado timestamptz not null default now()
);
create index if not exists tareas_para on public.tareas(para, hecha);

create or replace function public.tareas_antes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.de := auth.uid(); new.de_nombre := public.mi_nombre(); new.creado := now(); new.hecha := null; return new; end if;
  if new.titulo is distinct from old.titulo or new.detalle is distinct from old.detalle or new.de is distinct from old.de or new.creado is distinct from old.creado then
    raise exception 'Una tarea no se edita: marcala como hecha o creá otra.';
  end if;
  if new.hecha is not null and old.hecha is null then new.hecha := now(); new.hecha_por := public.mi_nombre(); end if;
  if new.hecha is null then new.hecha_por := null; end if;
  return new;
end $$;
drop trigger if exists t_tareas_antes on public.tareas;
create trigger t_tareas_antes before insert or update on public.tareas for each row execute function public.tareas_antes();

create or replace function public.tareas_despues() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    perform notificar(case when new.para is null then staff_ids() else array[new.para] end, 'tarea', new.de_nombre||' te dejó una tarea', new.titulo, '#equipo');
    insert into eventos(envio_id, usuario, origen, texto) values (new.envio_id, new.de_nombre, 'manual', 'Tarea para '||coalesce(nombre_de(new.para),'el equipo')||': '||new.titulo);
  elsif new.hecha is not null and old.hecha is null then
    perform notificar(array[new.de], 'tarea', new.hecha_por||' hizo tu tarea', new.titulo, '#equipo');
    insert into eventos(envio_id, usuario, origen, texto) values (new.envio_id, new.hecha_por, 'manual', 'Hizo la tarea: '||new.titulo);
  elsif new.hecha is null and old.hecha is not null then
    insert into eventos(envio_id, usuario, origen, texto) values (new.envio_id, public.mi_nombre(), 'manual', 'Reabrió la tarea: '||new.titulo);
  end if;
  return new;
end $$;
drop trigger if exists t_tareas_despues on public.tareas;
create trigger t_tareas_despues after insert or update on public.tareas for each row execute function public.tareas_despues();

-- ---------- pases de turno ("Adri, me faltó esto; yo hice esto") ----------
create table if not exists public.pases(
  id bigint generated always as identity primary key,
  autor uuid default auth.uid(),
  autor_nombre text default '',
  para uuid references public.perfiles(id),   -- null = para todo el equipo
  ts timestamptz not null default now(),
  hice text default '',
  pendiente text default '',
  resumen jsonb not null default '{}'          -- foto de los números del turno al momento de dejar el pase
);
create or replace function public.pases_antes() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.autor := auth.uid(); new.autor_nombre := public.mi_nombre(); new.ts := now();
  new.resumen := jsonb_build_object(
    'gestionados_hoy', (select count(*) from envios where gestion_ts >= date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires') at time zone 'America/Argentina/Buenos_Aires'),
    'mis_gestiones',   (select count(*) from eventos where usuario = new.autor_nombre and origen in ('reclamo','manual','salida') and ts > now() - interval '8 hours'),
    'abiertos',        (select count(*) from envios where abierto),
    'sin_gestion',     (select count(*) from envios where abierto and gestion_ts is null),
    'tickets_abiertos',(select count(*) from tickets where estado not in ('resuelto','cerrado')));
  return new;
end $$;
drop trigger if exists t_pases_antes on public.pases;
create trigger t_pases_antes before insert on public.pases for each row execute function public.pases_antes();
create or replace function public.pases_despues() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform notificar(case when new.para is null then staff_ids() else array[new.para] end, 'pase', new.autor_nombre||' te dejó el pase de turno',
                    left(coalesce(nullif(new.pendiente,''),new.hice),140), '#equipo');
  insert into eventos(envio_id, usuario, origen, texto) values (null, new.autor_nombre, 'manual', 'Dejó el pase de turno'||coalesce(' para '||nombre_de(new.para),''));
  return new;
end $$;
drop trigger if exists t_pases_despues on public.pases;
create trigger t_pases_despues after insert on public.pases for each row execute function public.pases_despues();

-- ---------- recordatorio diario (lo puede disparar pg_cron o la app al abrir el turno) ----------
drop function if exists public.generar_recordatorios();
create or replace function public.generar_recordatorios(p_todos boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare p record; sin int; alta int; tar int; tk int; n int := 0;
begin
  select count(*) into sin from envios where abierto and (gestion_ts is null or gestion_ts < now() - interval '20 hours');
  select count(*) into alta from envios where abierto and (categoria like 'Cancel%' or fecha <= current_date - 7);
  select count(*) into tk from tickets where estado in ('nuevo','en_curso','esperando');
  if p_todos and auth.uid() is not null and not public.es_admin() then p_todos := false; end if;
  if not p_todos and not public.es_staff() then return 0; end if;
  for p in select id from perfiles where activo and rol in ('admin','operador') and (p_todos or id = auth.uid()) loop
    select count(*) into tar from tareas where hecha is null and (para = p.id or para is null);
    if not exists (select 1 from notificaciones where para = p.id and tipo = 'recordatorio' and ts > now() - interval '12 hours') then
      insert into notificaciones(para, tipo, titulo, texto, link)
      values (p.id, 'recordatorio', 'Tu resumen del día',
              format('%s envíos para reclamar hoy (%s urgentes), %s tareas pendientes y %s reclamos abiertos.', sin, alta, tar, tk), '#inicio');
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

-- ---------- Excel de clientes (particulares) ----------
create table if not exists public.mapeos(
  cliente text primary key,
  columnas jsonb not null default '{}',   -- {"id_cliente":"N° pedido","dir":"Dirección",...}
  actualizado timestamptz default now()
);

-- p_filas: [{id_cliente, fecha (YYYY-MM-DD), destinatario, dir, loc, cp, tipo, tracking, obs}]
create or replace function public.importar_excel_cliente(p_cliente text, p_filas jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f jsonb; e envios; vid text; n_new int := 0; n_match int := 0; n_up int := 0; vf date; ccli text := trim(p_cliente);
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  if ccli = '' then raise exception 'Falta el cliente'; end if;
  perform set_config('app.origen','manual', true);
  for f in select * from jsonb_array_elements(p_filas) loop
    continue when coalesce(f->>'id_cliente','') = '' and coalesce(f->>'dir','') = '';
    begin vf := (f->>'fecha')::date; exception when others then vf := current_date; end;
    -- ¿ya está en Cardinal? por tracking / ID externo, o misma dirección y mismo cliente
    select * into e from envios x where not x.id like 'X-%' and (
        (length(digitos(f->>'tracking')) > 5 and digitos(x.ext) = digitos(f->>'tracking'))
     or (clave_destino(f->>'dir') is not null and x.grupo_key = clave_destino(f->>'dir') and norm(x.cliente) = norm(ccli) and abs(coalesce(x.fecha, vf) - vf) <= 2))
     order by x.creado desc limit 1;
    if found then
      update envios set tipo_cliente = coalesce(nullif(f->>'tipo',''), tipo_cliente), id_cliente = coalesce(nullif(f->>'id_cliente',''), id_cliente),
             destinatario = coalesce(nullif(f->>'destinatario',''), destinatario),
             origen = case when 'excel' = any(origen) then origen else origen || 'excel'::text end
       where id = e.id;
      n_match := n_match + 1; continue;
    end if;
    vid := 'X-' || left(regexp_replace(norm(ccli),'[^a-z0-9]+','','g'),12) || '-' || left(regexp_replace(coalesce(nullif(f->>'id_cliente',''), md5(coalesce(f->>'dir','')||vf::text)),'[^A-Za-z0-9_.~:@+-]','','g'),40);
    if exists(select 1 from envios where id = vid) then
      update envios set fecha = vf, destinatario = coalesce(nullif(f->>'destinatario',''), destinatario), dir = coalesce(nullif(f->>'dir',''), dir),
             loc = coalesce(nullif(f->>'loc',''), loc), cp = coalesce(nullif(f->>'cp',''), cp), tipo_cliente = coalesce(nullif(f->>'tipo',''), tipo_cliente),
             nota = coalesce(nullif(f->>'obs',''), nota)
       where id = vid;
      n_up := n_up + 1;
    else
      insert into envios(id, ext, fecha, cliente, tipo, tipo_cliente, destinatario, dir, loc, cp, estado, origen, id_cliente, nota)
      values (vid, coalesce(f->>'tracking',''), vf, ccli, coalesce(nullif(f->>'tipo',''),'Particular'), coalesce(nullif(f->>'tipo',''),'Particular'),
              coalesce(f->>'destinatario',''), coalesce(f->>'dir',''), coalesce(f->>'loc',''), coalesce(f->>'cp',''), 'Cargado por cliente', array['excel'],
              coalesce(f->>'id_cliente',''), coalesce(f->>'obs',''));
      n_new := n_new + 1;
    end if;
  end loop;
  insert into eventos(envio_id, usuario, origen, texto) values (null, public.mi_nombre(), 'manual',
    format('Cargó el Excel de %s: %s nuevos, %s ya estaban en Cardinal, %s actualizados', ccli, n_new, n_match, n_up));
  return jsonb_build_object('nuevos', n_new, 'en_cardinal', n_match, 'actualizados', n_up);
end $$;

create or replace function public.marcar_cerrado_cardinal(p_ids text[], p_cerrado boolean) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  update envios set cerrado_cardinal = case when p_cerrado then now() end, cerrado_cardinal_por = case when p_cerrado then mi_nombre() end
   where id = any(p_ids) and (cerrado_cardinal is null) = p_cerrado;
  get diagnostics n = row_count;
  insert into eventos(envio_id, usuario, origen, texto) select unnest(p_ids), mi_nombre(), 'manual', case when p_cerrado then 'Lo cerró en Cardinal' else 'Desmarcó "cerrado en Cardinal"' end;
  return n;
end $$;

-- reglas extra
insert into public.reglas(estado, tipo, categoria, abierto, accion) values
 ('Cargado por cliente','*','Particular: confirmar salida',true,'Vino en el Excel del cliente: confirmar que salió y cargarlo/cerrarlo en Cardinal')
on conflict (estado, tipo) do nothing;
create or replace function public.resultado_cierra(r text) returns boolean
language sql immutable as $$
  select coalesce(r,'') in ('Entregado','Rendido al vendedor','Cerrado OK','Perdido o siniestro')
$$;

-- ---------- permisos v2 ----------
alter table public.notificaciones enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_mensajes enable row level security;
alter table public.tareas enable row level security;
alter table public.pases enable row level security;
alter table public.mapeos enable row level security;

drop policy if exists propias on public.notificaciones;
create policy propias on public.notificaciones for select to authenticated using (para = auth.uid());
drop policy if exists leer_marca on public.notificaciones;
create policy leer_marca on public.notificaciones for update to authenticated using (para = auth.uid()) with check (para = auth.uid());
create or replace function public.notif_solo_leida() returns trigger language plpgsql as $$
begin
  if new.titulo is distinct from old.titulo or new.texto is distinct from old.texto or new.para is distinct from old.para or new.ts is distinct from old.ts then
    raise exception 'Solo se puede marcar como leída'; end if;
  return new;
end $$;
drop trigger if exists t_notif on public.notificaciones;
create trigger t_notif before update on public.notificaciones for each row execute function public.notif_solo_leida();

drop policy if exists ver on public.tickets;
create policy ver on public.tickets for select to authenticated using (public.es_staff() or (public.es_activo() and (creado_por = auth.uid() or (public.mi_cliente() is not null and public.norm(cliente) = public.mi_cliente()))));
drop policy if exists crear on public.tickets;
create policy crear on public.tickets for insert to authenticated with check (public.es_activo());
drop policy if exists gestionar on public.tickets;
create policy gestionar on public.tickets for update to authenticated using (public.es_staff()) with check (public.es_staff());

drop policy if exists ver on public.ticket_mensajes;
create policy ver on public.ticket_mensajes for select to authenticated using (public.puede_ver_ticket(ticket_id) and (not interno or public.es_staff()));
drop policy if exists escribir on public.ticket_mensajes;
create policy escribir on public.ticket_mensajes for insert to authenticated with check (public.puede_ver_ticket(ticket_id) and not sistema);

drop policy if exists equipo on public.tareas;
create policy equipo on public.tareas for select to authenticated using (public.es_staff());
drop policy if exists crear on public.tareas;
create policy crear on public.tareas for insert to authenticated with check (public.es_staff());
drop policy if exists marcar on public.tareas;
create policy marcar on public.tareas for update to authenticated using (public.es_staff()) with check (public.es_staff());

drop policy if exists equipo on public.pases;
create policy equipo on public.pases for select to authenticated using (public.es_staff());
drop policy if exists crear on public.pases;
create policy crear on public.pases for insert to authenticated with check (public.es_staff());

drop policy if exists equipo on public.mapeos;
create policy equipo on public.mapeos for all to authenticated using (public.es_staff()) with check (public.es_staff());

-- nada de esto se borra: ni mensajes, ni pases, ni tareas, ni tickets
grant select, insert, update on public.tickets, public.tareas to authenticated;
grant select, insert on public.ticket_mensajes, public.pases to authenticated;
grant select, update on public.notificaciones to authenticated;
grant select, insert, update on public.mapeos to authenticated;
revoke delete on public.tickets, public.ticket_mensajes, public.tareas, public.pases, public.notificaciones from authenticated, anon;
revoke update on public.ticket_mensajes, public.pases from authenticated, anon;
grant execute on function public.importar_excel_cliente(text,jsonb), public.marcar_cerrado_cardinal(text[],boolean), public.generar_recordatorios(boolean) to authenticated;
revoke execute on function public.importar_excel_cliente(text,jsonb), public.marcar_cerrado_cardinal(text[],boolean), public.generar_recordatorios(boolean), public.notificar(uuid[],text,text,text,text) from anon, public;

do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['notificaciones','tickets','ticket_mensajes','tareas','pases'] loop
      if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- ---------- fotos (Supabase Storage, bucket privado "adjuntos") ----------
-- rutas: tickets/<id del reclamo>/<archivo>.jpg
do $$ begin
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'storage' and c.relname = 'buckets') then
    execute $q$insert into storage.buckets(id, name, public) values ('adjuntos','adjuntos', false) on conflict (id) do nothing$q$;
    execute 'drop policy if exists adj_ver on storage.objects';
    execute $p$create policy adj_ver on storage.objects for select to authenticated using (bucket_id = 'adjuntos' and (storage.foldername(name))[1] = 'tickets' and public.puede_ver_ticket(((storage.foldername(name))[2])::bigint))$p$;
    execute 'drop policy if exists adj_subir on storage.objects';
    execute $p$create policy adj_subir on storage.objects for insert to authenticated with check (bucket_id = 'adjuntos' and (storage.foldername(name))[1] = 'tickets' and public.puede_ver_ticket(((storage.foldername(name))[2])::bigint))$p$;
  end if;
end $$;

-- ---------- recordatorio automático todos los días a las 17:45 (hora Argentina = 20:45 UTC), si pg_cron está activo ----------
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'recordatorio-diario';
    perform cron.schedule('recordatorio-diario', '45 20 * * *', 'select public.generar_recordatorios(true)');
  end if;
end $$;

-- =====================================================================
--  v3: justificaciones, "Se cerró en Cardinal: confirmar", repartidores,
--      nodos y sábados de los jefes de zona, avisos en lote
-- =====================================================================

-- ---------- jefes de zona: nodo y zonas de los sábados ----------
alter table public.responsables add column if not exists nodo text not null default 'Nodo 1';
alter table public.responsables add column if not exists zonas_sabado text[] not null default '{}';

-- ---------- envíos: marcas de justificación ----------
alter table public.envios add column if not exists con_foto boolean not null default false;
alter table public.envios add column if not exists confirmado timestamptz;        -- última vez que alguien lo confirmó con motivo
alter table public.envios add column if not exists confirmado_por text;

-- ---------- evidencias: el porqué de cada cierre o cambio de etapa (no se edita ni se borra) ----------
create table if not exists public.evidencias(
  id bigint generated always as identity primary key,
  envio_id text not null,
  ts timestamptz not null default now(),
  usuario text not null default '',
  motivo text not null default '',
  nota text not null default '',
  fotos text[] not null default '{}',      -- rutas en el bucket "adjuntos": envios/<lote>/<archivo>.jpg
  lote text                                -- los confirmados juntos comparten lote
);
create index if not exists evidencias_envio on public.evidencias(envio_id, ts desc);
alter table public.evidencias enable row level security;
drop policy if exists equipo on public.evidencias;
create policy equipo on public.evidencias for select to authenticated using (public.es_staff());
grant select on public.evidencias to authenticated;
revoke insert, update, delete on public.evidencias from authenticated, anon;

-- confirma uno o varios envíos con un motivo. Exige una nota o al menos una foto.
--  p_resultado: Entregado, Ingresó a depo, Lista para devolver, Rendido al vendedor, Perdido o siniestro,
--               Lo tiene el chofer, Sin respuesta… o '' para dejar solo la nota (sigue abierto)
create or replace function public.confirmar_envios(p_ids text[], p_motivo text, p_resultado text, p_nota text, p_fotos text[] default '{}')
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; v_lote text := md5(random()::text || clock_timestamp()::text); nf int := coalesce(cardinality(p_fotos),0); i text;
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  if coalesce(trim(p_nota),'') = '' and nf = 0 then
    raise exception 'Escribí por qué o subí una foto. Queda en la auditoría.';
  end if;
  if coalesce(cardinality(p_ids),0) = 0 then return 0; end if;
  perform set_config('app.origen','manual', true);
  foreach i in array p_ids loop
    continue when not exists (select 1 from envios where id = i);
    insert into evidencias(envio_id, usuario, motivo, nota, fotos, lote)
    values (i, public.mi_nombre(), coalesce(nullif(p_motivo,''), p_resultado, ''), coalesce(p_nota,''), coalesce(p_fotos,'{}'), v_lote);
    insert into eventos(envio_id, usuario, origen, texto)
    values (i, public.mi_nombre(), 'manual',
            format('%s. Por qué: %s%s%s', coalesce(nullif(p_motivo,''), p_resultado),
                   coalesce(nullif(trim(p_nota),''),'(ver foto)'),
                   case when nf > 0 then format(' (%s foto/s)', nf) else '' end,
                   case when cardinality(p_ids) > 1 then format(' [en lote de %s]', cardinality(p_ids)) else '' end));
    update envios set
      resultado = case when coalesce(p_resultado,'') = '' then resultado else p_resultado end,
      nota = coalesce(nullif(trim(p_nota),''), nota),
      con_foto = con_foto or nf > 0,
      confirmado = now(), confirmado_por = public.mi_nombre(),
      gestion_ts = now(), gestion_por = public.mi_nombre(), gestion_tipo = 'manual'
    where id = i;
    n := n + 1;
  end loop;
  return n;
end $$;

-- registra que se le consultó o recordó a alguien por varios paquetes a la vez (un solo WhatsApp con la lista)
create or replace function public.avisar_envios(p_ids text[], p_quien text, p_canal text, p_texto text)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  perform set_config('app.origen','reclamo', true);
  insert into reclamos(envio_id, usuario, quien, canal, texto)
  select e.id, public.mi_nombre(), coalesce(p_quien,''), coalesce(p_canal,'WhatsApp'), coalesce(p_texto,'') from envios e where e.id = any(p_ids);
  insert into eventos(envio_id, usuario, origen, texto)
  select e.id, public.mi_nombre(), 'reclamo', format('%s a %s por %s (lista de %s paquetes)', coalesce(nullif(p_texto,''),'Consulta'), coalesce(nullif(p_quien,''),'—'), coalesce(p_canal,'WhatsApp'), cardinality(p_ids))
    from envios e where e.id = any(p_ids);
  update envios set gestion_ts = now(), gestion_por = public.mi_nombre(), gestion_tipo = 'reclamo' where id = any(p_ids);
  get diagnostics n = row_count; return n;
end $$;

-- ---------- repartidores (cadetes): para mandarles el recordatorio por WhatsApp ----------
create table if not exists public.repartidores(
  id bigint generated always as identity primary key,
  nombre text unique not null,             -- como figura en la columna "chofer" de Cardinal
  tel text not null default '',
  alias text[] not null default '{}',      -- otras formas en que aparece el nombre
  activo boolean not null default true
);
alter table public.repartidores enable row level security;
drop policy if exists equipo on public.repartidores;
create policy equipo on public.repartidores for all to authenticated using (public.es_staff()) with check (public.es_staff());
grant select, insert, update, delete on public.repartidores to authenticated;

-- ---------- los envíos solo se cambian con las funciones (así siempre queda quién y por qué) ----------
revoke insert, update on public.envios from authenticated, anon;

-- ---------- copias de seguridad: quién y cuándo descargó la última ----------
create table if not exists public.copias(
  id bigint generated always as identity primary key,
  ts timestamptz not null default now(),
  usuario text not null default '',
  detalle jsonb not null default '{}'
);
alter table public.copias enable row level security;
drop policy if exists equipo on public.copias;
create policy equipo on public.copias for select to authenticated using (public.es_staff());
grant select on public.copias to authenticated;
revoke insert, update, delete on public.copias from authenticated, anon;
create or replace function public.registrar_copia(p_detalle jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.es_admin() then raise exception 'Solo el administrador hace la copia completa'; end if;
  insert into copias(usuario, detalle) values (public.mi_nombre(), coalesce(p_detalle,'{}'));
end $$;
grant execute on function public.registrar_copia(jsonb) to authenticated;
revoke execute on function public.registrar_copia(jsonb) from anon, public;

-- ---------- recordatorio diario: suma lo que falta confirmar y avisa al admin si algo pasa de 3 días ----------
create or replace function public.generar_recordatorios(p_todos boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare p record; sin int; alta int; tar int; tk int; conf int; conf3 int; n int := 0;
begin
  select count(*) into sin from envios where abierto and (gestion_ts is null or gestion_ts < now() - interval '20 hours');
  select count(*) into alta from envios where abierto and (categoria like 'Cancel%' or fecha <= current_date - 7);
  select count(*) into tk from tickets where estado in ('nuevo','en_curso','esperando');
  select count(*), count(*) filter (where salio_de_cardinal < now() - interval '3 days') into conf, conf3
    from envios where abierto and categoria = 'Se cerró en Cardinal: confirmar';
  if p_todos and auth.uid() is not null and not public.es_admin() then p_todos := false; end if;
  if not p_todos and not public.es_staff() then return 0; end if;
  for p in select id, rol from perfiles where activo and rol in ('admin','operador') and (p_todos or id = auth.uid()) loop
    select count(*) into tar from tareas where hecha is null and (para = p.id or para is null);
    if not exists (select 1 from notificaciones where para = p.id and tipo = 'recordatorio' and ts > now() - interval '12 hours') then
      insert into notificaciones(para, tipo, titulo, texto, link)
      values (p.id, 'recordatorio', 'Tu resumen del día',
              format('%s para confirmar (se cerraron en Cardinal), %s envíos para consultar hoy (%s urgentes), %s tareas pendientes y %s reclamos de clientes abiertos.', conf, sin, alta, tar, tk),
              case when conf > 0 then '#confirmar' else '#inicio' end);
      n := n + 1;
    end if;
    if p.rol = 'admin' and not exists (select 1 from copias where ts > now() - interval '7 days')
       and not exists (select 1 from notificaciones where para = p.id and tipo = 'copia' and ts > now() - interval '24 hours') then
      insert into notificaciones(para, tipo, titulo, texto, link)
      values (p.id, 'copia', 'Hacé la copia de seguridad semanal',
              'Hace más de 7 días que no se descarga una copia de los datos. El plan gratis no guarda copias solo.', '#copia');
      n := n + 1;
    end if;
    if p.rol = 'admin' and conf3 > 0 and not exists (select 1 from notificaciones where para = p.id and tipo = 'alerta' and ts > now() - interval '12 hours') then
      insert into notificaciones(para, tipo, titulo, texto, link)
      values (p.id, 'alerta', format('%s sin confirmar hace más de 3 días', conf3),
              'Se cerraron en Cardinal y nadie confirmó qué pasó. Revisalos en Confirmar.', '#confirmar');
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

grant execute on function public.confirmar_envios(text[],text,text,text,text[]), public.avisar_envios(text[],text,text,text),
  public.registrar_gestion(text,text,text,text,text,text,text[]) to authenticated;
revoke execute on function public.confirmar_envios(text[],text,text,text,text[]), public.avisar_envios(text[],text,text,text),
  public.registrar_gestion(text,text,text,text,text,text,text[]) from anon, public;

-- ---------- fotos de justificación: envios/<lote>/<archivo>.jpg, solo el equipo ----------
do $$ begin
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'storage' and c.relname = 'objects') then
    execute 'drop policy if exists adj_env_ver on storage.objects';
    execute $p$create policy adj_env_ver on storage.objects for select to authenticated using (bucket_id = 'adjuntos' and (storage.foldername(name))[1] = 'envios' and public.es_staff())$p$;
    execute 'drop policy if exists adj_env_subir on storage.objects';
    execute $p$create policy adj_env_subir on storage.objects for insert to authenticated with check (bucket_id = 'adjuntos' and (storage.foldername(name))[1] = 'envios' and public.es_staff())$p$;
  end if;
end $$;

do $$ declare t text; begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['evidencias','repartidores'] loop
      if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- recalcula las situaciones con la lógica nueva (lo que estaba en "Salió de Cardinal" pasa a "Se cerró en Cardinal: confirmar")
do $$ begin
  perform set_config('app.origen','sistema', true);
  update public.envios set estado = estado where abierto or categoria = 'Salió de Cardinal: verificar' or resultado in ('Ingresó a depo','Recuperado en depo','En depo');
end $$;

-- =====================================================================
--  v4: fotos de etiquetas en tanda (el QR trae el ID de Cardinal)
-- =====================================================================
-- Pega la foto al envío (por ID de Cardinal o por ID externo). Si no está en el sistema, crea la ficha con ese ID
-- y cuando llegue en un export de Cardinal se completa sola. La firma escrita a mano (GE, Garano, Iván…) es la
-- marca del depósito: queda anotada. Si se marca "está en el depósito", la foto es la justificación.
create or replace function public.agregar_etiqueta(p_id text, p_ext text, p_foto text, p_firma text default '', p_en_depo boolean default false, p_nota text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare vid text := regexp_replace(coalesce(p_id,''),'[^A-Za-z0-9_.~:@+-]','','g'); vext text := trim(coalesce(p_ext,''));
        e envios; nuevo boolean := false; n int; txt text;
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  if vid = '' and vext = '' then raise exception 'Falta el ID de Cardinal o el número externo'; end if;
  if coalesce(p_foto,'') = '' then raise exception 'Falta la foto'; end if;
  perform set_config('app.origen','etiqueta', true);
  if vid <> '' then select * into e from envios where id = vid; end if;
  if e.id is null and vext <> '' then
    select count(*) into n from envios where public.digitos(ext) = public.digitos(vext) and length(public.digitos(vext)) >= 4;
    if n = 1 then select * into e from envios where public.digitos(ext) = public.digitos(vext); end if;
    if n > 1 and vid = '' then raise exception 'Hay % envíos con el número externo %: escribí el ID de Cardinal', n, vext; end if;
  end if;
  if e.id is null then
    if vid = '' then vid := 'ET-' || to_char(now(),'YYMMDDHH24MISS') || '-' || substr(md5(random()::text),1,4); end if;
    insert into envios(id, ext, estado, origen) values (vid, vext, 'Sin Cardinal', array['etiqueta']) returning * into e;
    nuevo := true;
  end if;
  update envios set fotos = fotos || p_foto, con_foto = true,
         resultado = case when p_en_depo then 'Ingresó a depo' else resultado end,
         gestion_ts = case when p_en_depo then now() else gestion_ts end,
         gestion_por = case when p_en_depo then public.mi_nombre() else gestion_por end,
         gestion_tipo = case when p_en_depo then 'manual' else gestion_tipo end,
         confirmado = case when p_en_depo then now() else confirmado end,
         confirmado_por = case when p_en_depo then public.mi_nombre() else confirmado_por end
   where id = e.id;
  txt := concat_ws('. ', 'Foto de la etiqueta', case when coalesce(trim(p_firma),'') <> '' then 'Firma del depósito: ' || trim(p_firma) end, nullif(trim(coalesce(p_nota,'')),''));
  insert into evidencias(envio_id, usuario, motivo, nota, fotos)
  values (e.id, public.mi_nombre(), case when p_en_depo then 'En el depósito' else 'Foto de etiqueta' end, txt, array[p_foto]);
  if coalesce(trim(p_firma),'') <> '' then
    insert into eventos(envio_id, usuario, origen, texto) values (e.id, public.mi_nombre(), 'etiqueta', 'La etiqueta tiene la firma del depósito: ' || trim(p_firma));
  end if;
  return jsonb_build_object('id', e.id, 'nuevo', nuevo);
end $$;
grant execute on function public.agregar_etiqueta(text,text,text,text,boolean,text) to authenticated;
revoke execute on function public.agregar_etiqueta(text,text,text,text,boolean,text) from anon, public;

-- =====================================================================
-- v5: importar sin pisar lo más nuevo
-- Cada archivo de Cardinal tiene una hora de exportación. Un dato de Cardinal
-- solo reemplaza a otro más viejo, y nunca a una gestión del equipo hecha después.
-- Lo que choca queda "Para revisar" con la explicación.
-- =====================================================================
alter table public.importaciones add column if not exists exportado timestamptz;
alter table public.importaciones add column if not exists viejos int default 0;   -- filas que no se usaron porque ya había algo más nuevo
alter table public.importaciones add column if not exists choques int default 0;
-- v6: estados "en espera" (no se siguen hasta que cambian), por ejemplo API
alter table public.importaciones add column if not exists en_espera int default 0;
alter table public.reglas add column if not exists seguir boolean not null default true;  -- false = en espera: no se carga ni se sigue
-- API: la tienda cargó el pedido pero el paquete todavía no nos llegó. Se cambia una sola vez (si la regla sigue como venía).
update public.reglas set seguir = false, abierto = false, categoria = 'En espera: no nos llegó',
       accion = 'No se sigue hasta que Cardinal lo pase a otro estado'
 where estado = 'API' and tipo = '*' and categoria = 'No salió del depósito' and seguir;
-- En Proceso: puede estar en el depo o no haber salido de la tienda (una sola vez, si sigue como venía)
update public.reglas set categoria = 'No salió (del depo o de la tienda)',
       accion = 'Buscarlo en el depo. Si no está, puede que no haya salido de la tienda: confirmalo y marcá "Sigue en la tienda"'
 where estado = 'En Proceso' and tipo = '*' and accion = 'Ubicar el paquete en el depo y asignar chofer';  -- filas que quedaron para revisar
update public.importaciones set exportado = ts where exportado is null;
alter table public.envios add column if not exists cardinal_ts timestamptz;      -- hora de exportación del dato de Cardinal que tenemos
alter table public.envios add column if not exists revisar text not null default '';
update public.envios set cardinal_ts = visto_cardinal where cardinal_ts is null and visto_cardinal is not null;

-- cuando alguien gestiona o confirma el envío, el aviso de choque ya se atendió
create or replace function public.envios_limpiar_revisar() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.revisar <> '' and new.revisar = old.revisar
     and (new.gestion_ts is distinct from old.gestion_ts or new.confirmado is distinct from old.confirmado) then
    new.revisar := '';
  end if;
  return new;
end $$;
drop trigger if exists t_envios_limpiar_revisar on public.envios;
create trigger t_envios_limpiar_revisar before update on public.envios
  for each row execute function public.envios_limpiar_revisar();

create or replace function public.hora_ar(t timestamptz) returns text
language sql immutable as $$ select to_char(t at time zone 'America/Argentina/Buenos_Aires', 'DD/MM HH24:MI') $$;

drop function if exists public.iniciar_importacion(text[], boolean);
create or replace function public.iniciar_importacion(p_archivos text[], p_completo boolean, p_exportado timestamptz default null) returns bigint
language plpgsql security definer set search_path = public as $$
declare otra importaciones; nid bigint; ex timestamptz := least(coalesce(p_exportado, now()), now());
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  perform pg_advisory_xact_lock(424242);
  select * into otra from importaciones where not terminado and ts > now() - interval '10 minutes' order by ts desc limit 1;
  if found and otra.usuario <> public.mi_nombre() then raise exception 'Otra persona (%) está importando ahora mismo. Esperá un par de minutos.', otra.usuario; end if;
  if found then update importaciones set terminado = true where id = otra.id; end if;
  insert into importaciones(usuario, archivos, completo, exportado) values (public.mi_nombre(), p_archivos, p_completo, ex) returning id into nid;
  return nid;
end $$;

-- antes de importar: ¿hay algo más nuevo que este archivo?
create or replace function public.antes_de_importar(p_exportado timestamptz) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare u importaciones; g int; quien text[];
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  select * into u from importaciones where terminado order by exportado desc nulls last limit 1;
  select count(*), array_agg(distinct p) into g, quien from (
    select id, coalesce(case when confirmado > coalesce(gestion_ts, '-infinity') then confirmado_por else gestion_por end, '') p
      from envios where greatest(gestion_ts, confirmado) > p_exportado) x;
  return jsonb_build_object('ult_exportado', u.exportado, 'ult_usuario', u.usuario, 'ult_ts', u.ts,
                            'gestiones', g, 'quienes', coalesce(array_remove(quien, ''), '{}'));
end $$;

create or replace function public.importar_lote(p_imp bigint, p_filas jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare imp importaciones; f jsonb; cur envios; et envios; vid text; vest text; vtipo text; vf date; ex timestamptz;
        regla_abierto boolean; regla_seguir boolean; n_esp int := 0; n_new int := 0; n_up int := 0; n_chg int := 0; n_ign int := 0; n_un int := 0; n_old int := 0; n_rev int := 0;
        v text; vg timestamptz; vquien text; vrev text; vnuevo_est text;
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  select * into imp from importaciones where id = p_imp and not terminado;
  if not found then raise exception 'Importación % no existe o ya terminó', p_imp; end if;
  ex := coalesce(imp.exportado, imp.ts);
  perform set_config('app.origen','cardinal', true);
  for f in select * from jsonb_array_elements(p_filas) loop
    vid := regexp_replace(coalesce(f->>'internalID',''),'[^A-Za-z0-9_.~:@+-]','','g');
    continue when vid = '';
    vest := trim(coalesce(f->>'status',''));
    vtipo := trim(coalesce(f->>'tipo',''));
    v := split_part(trim(coalesce(f->>'entrega','')),' ',1);
    begin vf := to_date(v, case when length(v) = 10 then 'DD/MM/YYYY' else 'DD/MM/YY' end); exception when others then vf := null; end;
    select * into cur from envios where id = vid;
    if not found then
      select r.abierto, r.seguir into regla_abierto, regla_seguir from reglas r where r.estado = vest and (r.tipo = vtipo or r.tipo = '*') order by (r.tipo='*') limit 1;
      -- cerrado que no seguíamos, o en espera (ej. API: la tienda lo cargó pero no nos llegó): no se carga
      if found and not regla_abierto then if regla_seguir then n_ign := n_ign + 1; else n_esp := n_esp + 1; end if; continue; end if;
      select * into et from envios e where e.id like 'ET-%' and (
              (length(public.digitos(e.ext)) > 5 and public.digitos(e.ext) = public.digitos(f->>'externalID'))
           or (e.grupo_key is not null and e.grupo_key = public.clave_destino(f->>'address')))
        order by e.creado limit 1;
      insert into envios(id, ext, fecha, cliente, tipo, chofer, dir, loc, cp, estado, origen, visto_cardinal, cardinal_ts,
                         asignado, asignado_en, comprador, fotos, nota, resultado, unificado_de, destinatario)
      values (vid, coalesce(f->>'externalID',''), vf, trim(coalesce(f->>'client','')), vtipo, trim(coalesce(f->>'chofer','')),
              coalesce(f->>'address',''), coalesce(f->>'town',''), coalesce(f->>'CP',''), vest,
              case when et.id is null then array['cardinal'] else array['cardinal','etiqueta'] end, ex, ex,
              coalesce(et.asignado,''), et.asignado_en, coalesce(et.comprador,''), coalesce(et.fotos,'{}'), coalesce(et.nota,''),
              coalesce(et.resultado,''), et.id, coalesce(f->>'destinatario',''));
      n_new := n_new + 1;
      if et.id is not null then
        update reclamos set envio_id = vid where envio_id = et.id;
        update eventos set envio_id = vid where envio_id = et.id;
        delete from envios where id = et.id;
        insert into eventos(envio_id, usuario, origen, texto) values (vid, public.mi_nombre(), 'unificado', 'Se unió con '||et.id||' (cargado antes por foto de etiqueta)');
        n_un := n_un + 1;
      end if;
    else
      -- 1) ya tenemos un dato de Cardinal más nuevo (otro importó un archivo posterior): esta fila no se usa
      if cur.cardinal_ts is not null and ex < cur.cardinal_ts then n_old := n_old + 1; continue; end if;
      vrev := cur.revisar; vnuevo_est := coalesce(nullif(vest,''), cur.estado);
      vg := greatest(cur.gestion_ts, cur.confirmado);
      vquien := coalesce(nullif(case when cur.confirmado > coalesce(cur.gestion_ts, '-infinity') then cur.confirmado_por else cur.gestion_por end, ''), 'alguien del equipo');
      if vest <> '' and cur.estado is distinct from vest then
        if vg is not null and vg > ex then
          -- 2) el equipo lo gestionó después de que se exportó el archivo: se respeta la gestión
          vnuevo_est := cur.estado;
          vrev := format('El archivo de Cardinal (exportado %s) dice "%s", pero %s lo gestionó después (%s). No se cambió nada: fijate cuál está bien.',
                         public.hora_ar(ex), vest, vquien, public.hora_ar(vg));
        else
          n_chg := n_chg + 1;
          select r.abierto into regla_abierto from reglas r where r.estado = vest and (r.tipo = coalesce(nullif(vtipo,''), cur.tipo) or r.tipo = '*') order by (r.tipo='*') limit 1;
          if public.resultado_cierra(cur.resultado) and coalesce(regla_abierto, true) then
            -- 3) el equipo lo había cerrado y Cardinal, después, lo muestra en otro estado abierto
            vrev := format('%s lo cerró como "%s" (%s), pero después Cardinal lo pasó a "%s" (archivo de %s). Fijate si volvió a salir.',
                           vquien, cur.resultado, public.hora_ar(vg), vest, public.hora_ar(ex));
          end if;
        end if;
      end if;
      if vrev <> cur.revisar then
        n_rev := n_rev + 1;
        insert into eventos(envio_id, usuario, origen, texto) values (vid, public.mi_nombre(), 'cardinal', 'Para revisar: ' || vrev);
      end if;
      update envios set
        ext     = coalesce(nullif(f->>'externalID',''), ext),
        fecha   = coalesce(vf, fecha),
        cliente = coalesce(nullif(trim(f->>'client'),''), cliente),
        tipo    = coalesce(nullif(vtipo,''), tipo),
        chofer  = coalesce(nullif(trim(f->>'chofer'),''), chofer),
        dir     = coalesce(nullif(f->>'address',''), dir),
        loc     = coalesce(nullif(f->>'town',''), loc),
        cp      = coalesce(nullif(f->>'CP',''), cp),
        destinatario = coalesce(nullif(f->>'destinatario',''), destinatario),
        estado  = vnuevo_est,
        revisar = vrev,
        -- si estaba "Sigue en la tienda" y Cardinal cambió de estado, ya salió: vuelve a seguirse
        resultado = case when cur.resultado = 'Sigue en la tienda' and vnuevo_est is distinct from cur.estado then '' else resultado end,
        origen  = case when 'cardinal' = any(origen) then origen else origen || 'cardinal'::text end,
        visto_cardinal = greatest(visto_cardinal, ex),
        cardinal_ts = case when vnuevo_est is distinct from cur.estado or cur.estado is not distinct from vest then ex else cardinal_ts end
      where id = vid;
      n_up := n_up + 1;
    end if;
  end loop;
  update importaciones set filas = filas + jsonb_array_length(p_filas), nuevos = nuevos + n_new, actualizados = actualizados + n_up,
         cambios_estado = cambios_estado + n_chg, ignorados = ignorados + n_ign, unificados = unificados + n_un,
         viejos = viejos + n_old, choques = choques + n_rev, en_espera = en_espera + n_esp
   where id = p_imp;
  return jsonb_build_object('nuevos',n_new,'actualizados',n_up,'cambios_estado',n_chg,'ignorados',n_ign,'unificados',n_un,'viejos',n_old,'choques',n_rev,'en_espera',n_esp);
end $$;

create or replace function public.finalizar_importacion(p_imp bigint) returns importaciones
language plpgsql security definer set search_path = public as $$
declare imp importaciones; n int := 0; nr int := 0; ex timestamptz;
begin
  if not public.es_staff() then raise exception 'Solo el equipo de operaciones puede hacer esto'; end if;
  select * into imp from importaciones where id = p_imp;
  if not found then raise exception 'Importación % no existe', p_imp; end if;
  ex := coalesce(imp.exportado, imp.ts);
  if imp.completo and not imp.terminado then
    perform set_config('app.origen','cardinal', true);
    -- no vino y nadie lo tocó después de la exportación: pasa a Confirmar
    update envios set salio_de_cardinal = ex
     where abierto and 'cardinal' = any(origen)
       and creado < ex
       and (visto_cardinal is null or visto_cardinal < ex)
       and (salio_de_cardinal is null or salio_de_cardinal < coalesce(visto_cardinal, salio_de_cardinal))
       and not (greatest(gestion_ts, confirmado) > ex);
    get diagnostics n = row_count;
    -- no vino, pero alguien lo gestionó después de la exportación: no se marca, queda para revisar
    update envios set revisar = format('No vino en el export de abiertos (%s), pero %s lo gestionó después (%s). No se pasó a Confirmar: fijate en Cardinal.',
                         public.hora_ar(ex), coalesce(nullif(gestion_por,''), nullif(confirmado_por,''), 'alguien del equipo'), public.hora_ar(greatest(gestion_ts, confirmado)))
     where abierto and 'cardinal' = any(origen) and creado < ex
       and (visto_cardinal is null or visto_cardinal < ex)
       and greatest(gestion_ts, confirmado) > ex and revisar = '';
    get diagnostics nr = row_count;
  end if;
  update importaciones set terminado = true, salieron = n, choques = choques + nr where id = p_imp returning * into imp;
  insert into eventos(envio_id, usuario, origen, texto)
  values (null, public.mi_nombre(), 'cardinal', format('Importación%s (archivo exportado %s): %s nuevos, %s actualizados (%s cambiaron de estado), %s cerrados no cargados, %s unificados, %s para confirmar (no vinieron), %s sin usar por haber datos más nuevos, %s para revisar, %s en espera no cargados',
          case when imp.completo then ' de todos los abiertos' else '' end, public.hora_ar(ex), imp.nuevos, imp.actualizados, imp.cambios_estado, imp.ignorados, imp.unificados, imp.salieron, imp.viejos, imp.choques, imp.en_espera));
  return imp;
end $$;

grant execute on function public.iniciar_importacion(text[],boolean,timestamptz), public.antes_de_importar(timestamptz),
  public.importar_lote(bigint,jsonb), public.finalizar_importacion(bigint) to authenticated;
revoke execute on function public.iniciar_importacion(text[],boolean,timestamptz), public.antes_de_importar(timestamptz),
  public.importar_lote(bigint,jsonb), public.finalizar_importacion(bigint), public.hora_ar(timestamptz) from anon, public;
