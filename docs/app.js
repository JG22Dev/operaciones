/* Operaciones — versión 2 (Supabase).
   La lógica (estados, permisos, auditoría, notificaciones) vive en la base: ver supabase/schema.sql.
   Esta página muestra, filtra y llama a esas funciones. */
{
/* =============== utilidades =============== */
const $ = s => document.querySelector(s);
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const CFG = window.CONFIG || {};
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
const dd = s => s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '';
const days = s => s ? Math.round((new Date(today() + 'T12:00') - new Date(String(s).slice(0, 10) + 'T12:00')) / 864e5) : 0;
const hora = ts => { if (!ts) return ''; const d = new Date(ts); return isToday(ts) ? 'hoy ' + d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) };
const isToday = ts => { if (!ts) return false; const d = new Date(ts), n = new Date(); return d.toDateString() === n.toDateString() };
const hace = ts => { const m = Math.round((Date.now() - new Date(ts)) / 60000); if (m < 1) return 'recién'; if (m < 60) return `hace ${m} min`; const hs = Math.round(m / 60); if (hs < 24) return `hace ${hs} h`; return `hace ${Math.round(hs / 24)} d` };
const errMsg = e => (e && (e.message || e.error_description || e.error)) || String(e);
const toast = (m, mal) => { document.querySelectorAll('.toast').forEach(x => x.remove()); const d = document.createElement('div'); d.className = 'toast' + (mal ? ' mal' : ''); d.textContent = m; document.body.appendChild(d); setTimeout(() => d.remove(), mal ? 6000 : 3000) };
const phone = t => { let d = String(t || '').replace(/\D/g, ''); if (d.length === 10) d = '549' + d; else if (d.startsWith('54') && !d.startsWith('549')) d = '549' + d.slice(2); return d.length >= 12 ? d : '' };
const wa = (t, msg) => { const p = phone(t); return p ? 'https://wa.me/' + p + '?text=' + encodeURIComponent(msg) : '' };
const maps = e => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((e.dir || '') + ' ' + (e.loc || '') + ' ' + (e.cp || ''));

/* =============== estado =============== */
const ST = { envios: new Map(), resp: [], reglas: [], perfiles: [], eventos: [], ultImp: null, tickets: [], tareas: [], pases: [], notifs: [], online: false, urls: {} };
let SES = null, ME = null, VIEW = 'inicio', PARAM = '', DLG = null, DLGEV = [], DRES = '', RECOVERY = false, NOTIFS = false, LMODE = 'login';
let F = { q: '', resp: '', origen: '', cat: '__abiertos', alerta: false, gest: '' }, M = { per: 'hoy', por: '', tipo: '', q: '' }, MOVS = [];
let TK = { estado: 'abiertos', tipo: '', mio: false, q: '' }, TKDATA = null, FOTOS = [], SEL = new Set(), IMP = { pct: 0, msg: '' }, BOX = null, PWFORM = null;
let XL = null, PART = { cliente: '', ver: 'falta' }, DEV = { cliente: '' };
const staff = () => ME && ['admin', 'operador'].includes(ME.rol);
const admin = () => ME?.rol === 'admin';
const cliente = () => ME?.rol === 'cliente';
const yoNombre = () => ME?.nombre || ME?.usuario || '';

/* =============== vocabulario =============== */
const RES = ['Entregado','Se entrega hoy','Reprogramado','En depo','Recuperado en depo','Ingresó a depo','Lista para devolver','Rendido al vendedor','Lo tiene el chofer','No lo tiene','Sin respuesta','Escalar a encargada','Cerrado OK'];
const RESC = {'Entregado':'c-ok','Recuperado en depo':'c-ok','Ingresó a depo':'c-ok','Rendido al vendedor':'c-ok','Cerrado OK':'c-ok','Se entrega hoy':'c-ok','Lista para devolver':'c-vio','Lo tiene el chofer':'c-azul','En depo':'c-azul','Reprogramado':'c-nar','No lo tiene':'c-mal','Sin respuesta':'c-mal','Escalar a encargada':'c-mal'};
const PC = { ALTA: 'c-mal', MEDIA: 'c-nar', NORMAL: 'c-azul', OK: 'c-ok' };
const estC = s => ({'Entregado':'c-ok','Devuelto':'c-ok','Pedido Cancelado':'c-mal','Reprogramado':'c-nar','Primera Visita':'c-nar','Entrega diferida':'c-nar','Devolución':'c-nar','En Reparto':'c-azul','Asignado':'c-azul','API':'c-vio','En Proceso':'c-vio','Cargado por cliente':'c-vio'})[s] || 'c-gris';
const ORIG = { cardinal: 'Cardinal', manual: 'Cambio manual', salida: 'Salida', etiqueta: 'Etiqueta', reclamo: 'Reclamo', unificado: 'Unificación', sistema: 'Sistema', usuarios: 'Usuarios' };
const DCOL = { reclamo: 'var(--precintoF)', manual: 'var(--cobalto)', salida: 'var(--cobalto)', cardinal: 'var(--gris)', unificado: 'var(--violeta)', sistema: 'var(--gris)', usuarios: 'var(--violeta)' };
const TT = { reclamo: 'Reclamo', cancelacion: 'Cancelación', devolucion: 'Devolución', cambio: 'Cambio / inversa', faltante: 'Faltante', danado: 'Llegó dañado', otro: 'Otro' };
const TE = { nuevo: ['Nuevo', 'c-nar'], en_curso: ['En curso', 'c-azul'], esperando: ['Esperando respuesta', 'c-vio'], resuelto: ['Resuelto', 'c-ok'], cerrado: ['Cerrado', 'c-gris'] };
const TP = { baja: 'c-gris', normal: 'c-azul', alta: 'c-nar', urgente: 'c-mal' };
const SALIO = 'Salió de Cardinal: verificar';
const INV = t => ['Inversa', 'Retiro', 'Cambio'].includes(t);

/* =============== reglas de pantalla =============== */
const env = () => [...ST.envios.values()];
function zona(e) { const l = norm(e.loc) + ' '; let best = null, bl = 0; for (const r of ST.resp) for (const z of r.zonas || []) { const k = norm(z); if (k.length > 2 && l.includes(k) && k.length > bl) { best = r; bl = k.length } } return best }
const quien = e => e.asignado || zona(e)?.nombre || 'Sin zona';
const done = e => !e.abierto;
function prio(e) { if (done(e)) return 'OK'; const d = days(e.fecha); if (e.categoria?.startsWith('Cancel') || (e.tipo === 'Flex' && d >= 2) || d >= 7 || e._g?.alerta?.startsWith('GRUPO PARTIDO')) return 'ALTA'; return d >= 3 ? 'MEDIA' : 'NORMAL' }
function groups() {
  const by = {}; for (const e of env()) { e._g = null; if (e.grupo_key) (by[e.grupo_key] = by[e.grupo_key] || []).push(e) }
  for (const k in by) { const l = by[k]; if (l.length < 2) continue; for (const e of l) { const m = l.filter(o => Math.abs(days(o.fecha) - days(e.fecha)) <= 1); if (m.length < 2) continue;
    let a = 'Mismo destino: manejarlos juntos';
    if (e.ext && m.filter(o => o.ext === e.ext).length > 1) a = 'Mismo ID externo: posible carga doble';
    else if (e.abierto && m.some(o => o !== e && !o.abierto && o.estado === 'Entregado')) a = 'GRUPO PARTIDO: otro del grupo ya se entregó';
    else if (new Set(m.map(o => o.asignado || o.chofer).filter(Boolean)).size > 1) a = 'Choferes distintos: unificar';
    else if (new Set(m.map(o => o.estado)).size > 1) a = 'Estados distintos: que salgan juntos';
    e._g = { n: m.length, ids: m.map(o => o.id), alerta: a } } }
}
const sinGestionHoy = e => !done(e) && !isToday(e.gestion_ts);
const misTareas = () => ST.tareas.filter(t => !t.hecha && (t.para === ME.id || !t.para));
const ticketsAbiertos = () => ST.tickets.filter(t => !['resuelto', 'cerrado'].includes(t.estado));
const unread = () => ST.notifs.filter(n => !n.leida).length;
const nombre = id => { const p = ST.perfiles.find(x => x.id === id); return p ? (p.nombre || p.usuario) : '' };

/* =============== datos =============== */
async function pageAll(q) { const out = []; for (let f = 0; ; f += 1000) { const { data, error } = await q().range(f, f + 999); if (error) throw error; out.push(...data); if (data.length < 1000) break } return out }
async function loadAll() {
  const desde = new Date(Date.now() - 14 * 864e5).toISOString();
  const envs = await pageAll(() => staff() ? sb.from('envios').select('*').or(`abierto.eq.true,actualizado.gte.${desde}`).order('id') : sb.from('envios').select('*').order('fecha', { ascending: false }).limit(1000));
  ST.envios.clear(); for (const e of envs) ST.envios.set(e.id, e);
  const tk = sb.from('tickets').select('*').order('actualizado', { ascending: false }).limit(500);
  const nt = sb.from('notificaciones').select('*').order('ts', { ascending: false }).limit(60);
  if (staff()) {
    const [r, g, p, ev, imp, t, ta, pa, n] = await Promise.all([
      sb.from('responsables').select('*').order('nombre'), sb.from('reglas').select('*').order('estado'), sb.from('perfiles').select('*').order('creado'),
      sb.from('eventos').select('*').order('ts', { ascending: false }).limit(40),
      sb.from('importaciones').select('*').eq('terminado', true).order('ts', { ascending: false }).limit(1), tk,
      sb.from('tareas').select('*').or(`hecha.is.null,hecha.gte.${desde}`).order('creado', { ascending: false }).limit(300),
      sb.from('pases').select('*').order('ts', { ascending: false }).limit(30), nt]);
    ST.resp = r.data || []; ST.reglas = g.data || []; ST.perfiles = p.data || []; ST.eventos = ev.data || []; ST.ultImp = imp.data?.[0] || null;
    ST.tickets = t.data || []; ST.tareas = ta.data || []; ST.pases = pa.data || []; ST.notifs = n.data || [];
  } else {
    const [t, n] = await Promise.all([tk, nt]); ST.tickets = t.data || []; ST.notifs = n.data || [];
  }
}
const upsert = (arr, row) => { const i = arr.findIndex(x => x.id === row.id); if (i >= 0) arr[i] = row; else arr.unshift(row) };
let rtT = null; const soon = () => { clearTimeout(rtT); rtT = setTimeout(soft, 200) };
function realtime() {
  const ch = sb.channel('ops-' + ME.id);
  ch.on('postgres_changes', { event: '*', schema: 'public', table: 'envios' }, p => { if (p.eventType === 'DELETE') ST.envios.delete(p.old.id); else ST.envios.set(p.new.id, p.new); soon() })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, p => { if (p.new?.id) upsert(ST.tickets, p.new); soon() })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ticket_mensajes' }, p => { if (VIEW === 'ticket' && String(p.new.ticket_id) === PARAM) openTicket(PARAM, true) })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notificaciones' }, p => { if (p.new.para !== ME.id) return; ST.notifs.unshift(p.new); avisoSistema(p.new); soon() });
  if (staff()) ch
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'eventos' }, p => { ST.eventos.unshift(p.new); ST.eventos.length = Math.min(ST.eventos.length, 40); if (DLG && p.new.envio_id === DLG) openDetail(DLG, true); soon() })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'tareas' }, p => { if (p.new?.id) upsert(ST.tareas, p.new); soon() })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pases' }, p => { ST.pases.unshift(p.new); soon() })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'perfiles' }, async () => { const { data } = await sb.from('perfiles').select('*').order('creado'); ST.perfiles = data || []; const me = ST.perfiles.find(x => x.id === ME.id); if (me) { if (!me.activo) return sb.auth.signOut(); ME = me } soon() })
    .on('postgres_changes', { event: '*', schema: 'public', table: 'responsables' }, async () => { const { data } = await sb.from('responsables').select('*').order('nombre'); ST.resp = data || []; soon() })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'importaciones' }, p => { if (p.new.terminado) ST.ultImp = p.new; soon() });
  ch.subscribe(s => { ST.online = s === 'SUBSCRIBED'; soon() });
}
function avisoSistema(n) {
  try { if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') { const x = new Notification(n.titulo, { body: n.texto, icon: 'icon-192.png', tag: 'n' + n.id }); x.onclick = () => { window.focus(); irA(n.link) } } } catch (e) {}
}
async function fotosUrls(paths) {
  const falta = paths.filter(p => !ST.urls[p]); if (falta.length) { const { data } = await sb.storage.from('adjuntos').createSignedUrls(falta, 3600); for (const d of data || []) if (d.signedUrl) ST.urls[d.path] = d.signedUrl }
}
function shrink(file) { return new Promise((ok, ko) => { const img = new Image(); img.onload = () => { const m = 1600, s = Math.min(1, m / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = img.width * s; c.height = img.height * s; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); c.toBlob(b => b ? ok(b) : ko(new Error('imagen')), 'image/jpeg', .82); URL.revokeObjectURL(img.src) }; img.onerror = () => ko(new Error('No se pudo abrir la imagen')); img.src = URL.createObjectURL(file) }) }
async function subirFotos(ticketId, files) {
  const out = []; for (const f of files) { const b = await shrink(f); const path = `tickets/${ticketId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`; const { error } = await sb.storage.from('adjuntos').upload(path, b, { contentType: 'image/jpeg' }); if (error) throw error; out.push(path) } return out;
}

/* =============== íconos =============== */
const I = {
  inicio: '<path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z"/>',
  envios: '<path d="M3 7l9-4 9 4-9 4zm0 0v10l9 4V11m9-4v10l-9 4"/>',
  reclamos: '<path d="M4 5h16v11H9l-5 4z"/><path d="M12 8v3m0 2.5v.01"/>',
  equipo: '<path d="M8 11a3 3 0 100-6 3 3 0 000 6zm8 0a3 3 0 100-6 3 3 0 000 6zM2 20c0-3 3-5 6-5s6 2 6 5m0-5c1-.6 2-.9 2-.9 3 0 6 2 6 5"/>',
  devoluciones: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 010 10h-3"/>',
  particulares: '<path d="M5 3h10l4 4v14H5z"/><path d="M14 3v5h5M8 13h8M8 17h6"/>',
  movimientos: '<path d="M4 6h16M4 12h10M4 18h6"/>',
  mas: '<path d="M12 8a2 2 0 100-4 2 2 0 000 4zm0 6a2 2 0 100-4 2 2 0 000 4zm0 6a2 2 0 100-4 2 2 0 000 4z"/>',
  campana: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 20a2 2 0 004 0"/>'
};
const ico = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;

/* =============== armazón =============== */
function navItems() {
  if (cliente()) return [['inicio', 'Inicio'], ['envios', 'Mis envíos'], ['reclamos', 'Reclamos', ticketsAbiertos().filter(t => t.estado === 'esperando').length], ['mas', 'Cuenta']];
  return [['inicio', 'Mi turno'], ['envios', 'Envíos', env().filter(e => !done(e) && !e.gestion_ts).length], ['reclamos', 'Reclamos', ST.tickets.filter(t => t.estado === 'nuevo').length], ['equipo', 'Equipo', misTareas().length],
    ['devoluciones', 'Devoluciones'], ['particulares', 'Particulares'], ['movimientos', 'Movimientos'], ['mas', 'Más']];
}
const SUBV = { ticket: 'reclamos', 'nuevo-reclamo': 'reclamos', cuenta: 'mas', usuarios: 'mas', responsables: 'mas', reglas: 'mas', importar: 'mas', exportar: 'mas' };
function shell(body) {
  const items = navItems(), cur = SUBV[VIEW] || VIEW, n = unread();
  const movil = cliente() ? items : [items[0], items[1], items[2], items[3], ['mas', 'Más']];
  return `<div class="app"><nav class="rail" aria-label="Secciones"><div class="marca"><i></i>Operaciones</div>
  ${items.map(([k, t, b]) => `<a href="#${k}" class="${cur === k ? 'on' : ''}">${ico(k)}${t}${b ? `<b>${b}</b>` : ''}</a>`).join('')}
  <div class="pie"><span class="vivo ${ST.online ? '' : 'off'}"></span>${ST.online ? 'En vivo' : 'Sin conexión en vivo'}<br>${h(CFG.EMPRESA || '')}</div></nav>
  <div><header class="top">${staff() ? `<form class="busca" id="bf" role="search"><input id="bq" placeholder="Buscar envío por ID, dirección o cliente" value="${h(VIEW === 'envios' ? F.q : '')}" aria-label="Buscar envío"></form>` : '<div style="flex:1"></div>'}
   <button class="campana" id="bell" aria-label="Notificaciones">${ico('campana')}${n ? `<b>${n > 99 ? '99+' : n}</b>` : ''}</button>
   <span class="yo">${h(yoNombre())}</span><button class="sec mini" id="out">Salir</button></header>
  <main>${body}</main></div></div>
  <nav class="tabs" aria-label="Secciones">${movil.map(([k, t]) => { const b = items.find(x => x[0] === k)?.[2]; return `<a href="#${k}" class="${cur === k || (k === 'mas' && !movil.some(x => x[0] === cur)) ? 'on' : ''}">${ico(k)}${t}${b ? `<b>${b}</b>` : ''}</a>` }).join('')}</nav>
  ${NOTIFS ? notifPanel() : ''}`;
}
function notifPanel() {
  const l = ST.notifs.slice(0, 40); const perm = 'Notification' in window ? Notification.permission : 'na';
  return `<div class="notifs" role="dialog" aria-label="Notificaciones"><div class="cab" style="margin:10px 0 4px"><h3 style="margin:0">Notificaciones</h3>${unread() ? '<button class="sec mini" id="nall">Marcar todas como leídas</button>' : ''}</div>
  ${perm === 'default' ? '<p class="note">¿Querés que te avise el celular o la compu cuando llega algo? <a href="#" id="nperm">Activar avisos en este dispositivo</a></p>' : ''}
  ${l.length ? `<ul class="lista">${l.map(n => `<li class="${n.leida ? '' : 'nueva'}"><a class="fila-link" href="${h(n.link || '#inicio')}" data-notif="${n.id}"><span class="cuerpo"><span class="t">${h(n.titulo)}</span>${n.texto ? `<br><span class="note">${h(n.texto)}</span>` : ''}<br><span class="note">${hace(n.ts)}</span></span></a></li>`).join('')}</ul>` : '<p class="vacio">No tenés notificaciones.</p>'}</div>`;
}

/* =============== login =============== */
function loginView() {
  const lado = `<div class="lado"><div><div class="marca" style="padding:0 0 30px"><i></i>Operaciones</div><h1>Cada paquete, con nombre y apellido.</h1><p style="color:#A9B7CB;max-width:38ch">Seguimiento, reclamos y pases de turno del equipo de ${h(CFG.EMPRESA || 'logística')}, en un solo lugar.</p></div><div class="cinta"></div><p class="note" style="color:#8D9BB0;position:relative">¿No tenés usuario? Pedíselo a la administración.</p></div>`;
  let form;
  if (RECOVERY) form = `<h2>Elegí tu contraseña nueva</h2><form id="rcv"><label for="r1">Contraseña nueva (mínimo 6)</label><input id="r1" type="password" required minlength="6" autocomplete="new-password"><label for="r2">Repetila</label><input id="r2" type="password" required minlength="6" autocomplete="new-password"><p class="err" id="re"></p><button style="width:100%">Guardar y entrar</button></form>`;
  else if (LMODE === 'pedir') form = `<h2>Recuperar contraseña</h2><form id="pf2"><p class="note">Escribí tu usuario o tu mail. Si tu usuario tiene mail, te llega un link para elegir una nueva. Si no, la administración ve el pedido y te pasa una.</p><label for="pu">Usuario o mail</label><input id="pu" required autocapitalize="none" autocomplete="username"><p class="err" id="pe2"></p><button style="width:100%">Pedir contraseña nueva</button></form><p><a href="#" data-lmode="login">Volver a entrar</a></p>`;
  else form = `<h2>Entrar</h2><form id="lf"><label for="lu">Usuario o mail</label><input id="lu" required autocomplete="username" autocapitalize="none"><label for="lp">Contraseña</label><input id="lp" type="password" required autocomplete="current-password"><p class="err" id="le"></p><button style="width:100%">Entrar</button></form><p><a href="#" data-lmode="pedir">Me olvidé la contraseña</a></p>`;
  return `<div class="login">${lado}<div class="form">${form}</div></div>`;
}
async function emailDe(u) { u = u.trim(); if (u.includes('@')) return u; const { data } = await sb.rpc('email_de_usuario', { u }); return data || '' }

/* =============== INICIO (equipo) =============== */
function vInicio() {
  if (cliente()) return vInicioCliente();
  const open = env().filter(e => !done(e)); const hoyG = env().filter(e => isToday(e.gestion_ts)); const cerradosHoy = env().filter(e => done(e) && isToday(e.actualizado));
  const total = open.length + cerradosHoy.length || 1; const pct = Math.min(100, Math.round(100 * hoyG.length / total));
  const urg = open.filter(e => prio(e) === 'ALTA' && !isToday(e.gestion_ts)).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const tareas = misTareas(); const tkNuevos = ST.tickets.filter(t => t.estado === 'nuevo' || (t.asignado === ME.id && !['resuelto', 'cerrado'].includes(t.estado)));
  const pase = ST.pases.find(p => p.autor !== ME.id && (!p.para || p.para === ME.id));
  const hr = new Date().getHours(); const saludo = hr < 12 ? 'Buen día' : hr < 20 ? 'Buenas tardes' : 'Buenas noches';
  const paradas = [0, 25, 50, 75, 100];
  return `<section class="tira" aria-label="Avance del día">
   <h1>${saludo}, ${h(yoNombre())}.</h1>
   <p class="sub">Hoy el equipo gestionó ${hoyG.length} de ${total} envíos. ${urg.length ? `Quedan ${urg.length} urgentes sin tocar.` : 'No quedan urgentes sin tocar.'}</p>
   <div class="ruta" role="img" aria-label="${pct}% del día gestionado"><div class="via"></div><div class="hecho" style="width:${pct}%"></div>
    ${paradas.map(p => `<div class="parada ${pct >= p ? 'ya' : ''}" style="left:${p}%"><i></i><span>${p === 0 ? 'Inicio' : p === 100 ? 'Todo gestionado' : p + '%'}</span></div>`).join('')}
    <svg class="camion" style="left:${pct}%" width="30" height="22" viewBox="0 0 30 22" aria-hidden="true"><rect x="1" y="3" width="17" height="12" rx="2" fill="#fff"/><path d="M18 7h6l4 4v4H18z" fill="#FFB07A"/><circle cx="7" cy="17" r="3" fill="#1E2633" stroke="#fff" stroke-width="2"/><circle cx="23" cy="17" r="3" fill="#1E2633" stroke="#fff" stroke-width="2"/></svg></div>
   <div class="cifras"><a href="#envios" data-gest="sinhoy"><b>${open.filter(sinGestionHoy).length}</b><span>para reclamar hoy</span></a><a href="#reclamos"><b>${ticketsAbiertos().length}</b><span>reclamos abiertos</span></a><a href="#equipo"><b>${tareas.length}</b><span>tareas para vos</span></a><a href="#movimientos"><b>${cerradosHoy.length}</b><span>cerrados hoy</span></a></div>
  </section>
  <div class="dos"><div>
   <section class="panel"><div class="cab"><h2>Para hacer ahora</h2><a href="#envios" data-gest="sinhoy">Ver todo lo pendiente</a></div>
    ${tareas.length + tkNuevos.length + urg.length ? `<ul class="lista">
     ${tareas.slice(0, 6).map(t => `<li><span class="punto" style="background:var(--precintoF)"></span><div class="cuerpo"><span class="t">${h(t.titulo)}</span><br><span class="note">Tarea de ${h(t.de_nombre)}${t.para ? '' : ' para el equipo'}, ${hace(t.creado)}${t.envio_id ? ` · envío <a href="#" data-open="${h(t.envio_id)}">${h(t.envio_id)}</a>` : ''}</span></div><button class="sec mini" data-hecha="${t.id}">Hecha</button></li>`).join('')}
     ${tkNuevos.slice(0, 6).map(t => `<li><span class="punto" style="background:var(--alerta)"></span><a class="fila-link" href="#ticket/${t.id}"><span class="cuerpo"><span class="t">Reclamo #${t.id}: ${h(t.titulo)}</span><br><span class="note">${h(TT[t.tipo] || t.tipo)}${t.cliente ? ', ' + h(t.cliente) : ''}, ${hace(t.creado)}</span></span><span class="chip ${TE[t.estado][1]}">${TE[t.estado][0]}</span></a></li>`).join('')}
     ${urg.slice(0, 8).map(e => `<li><span class="punto" style="background:var(--cobalto)"></span><div class="cuerpo"><a href="#" data-open="${h(e.id)}" class="t" style="color:inherit">${h(e.dir || e.id)}</a><br><span class="note">${h(e.categoria)}, ${days(e.fecha)} días. Reclamar a ${h(quien(e))}</span></div></li>`).join('')}
    </ul>${urg.length > 8 ? `<p class="note" style="margin-top:8px"><a href="#envios" data-gest="sinhoy">Y ${urg.length - 8} urgentes más</a></p>` : ''}` : '<p class="vacio">Nada urgente. Revisá los reclamos o dejá el pase de turno.</p>'}</section>
   <section class="panel"><div class="cab"><h2>Últimos movimientos</h2><a href="#movimientos">Ver auditoría</a></div><ul class="lista">${ST.eventos.slice(0, 7).map(movLi).join('') || '<li class="vacio">Todavía no hay movimientos.</li>'}</ul></section>
  </div><div>
   ${pase ? paseCard(pase) : `<div class="pase"><div class="cinta"></div><div class="in"><h3>Sin pase de turno</h3><p class="note">Nadie te dejó notas todavía.</p></div></div>`}
   <section class="panel"><h2>Dejar el pase de turno</h2><p class="note">Contale al que sigue qué hiciste y qué falta. Cada línea de "qué falta" puede quedar como tarea.</p>${paseForm()}</section>
  </div></div>`;
}
const movLi = x => `<li><span class="punto" style="background:${DCOL[x.origen] || 'var(--gris)'}"></span><div class="cuerpo"><span>${h(evTxt(x))}</span><br><span class="note">${h(quienEv(x))}, ${hace(x.ts)}${x.envio_id ? ` · <a href="#" data-open="${h(x.envio_id)}">${h(x.envio_id)}</a>` : ''}</span></div></li>`;
function paseCard(p) {
  const r = p.resumen || {};
  return `<article class="pase"><div class="cinta"></div><div class="in"><h3>${h(p.autor_nombre)} te dejó el pase</h3><p class="note">${hora(p.ts)}${p.para ? ', para vos' : ', para todo el equipo'}</p>
   ${p.pendiente ? `<strong>Qué falta</strong><pre>${h(p.pendiente)}</pre>` : ''}${p.hice ? `<strong>Qué hizo</strong><pre>${h(p.hice)}</pre>` : ''}
   <p class="note">Al dejarlo había ${r.abiertos ?? '—'} envíos abiertos, ${r.sin_gestion ?? '—'} sin gestionar y ${r.tickets_abiertos ?? '—'} reclamos abiertos. Ese día se gestionaron ${r.gestionados_hoy ?? '—'}.</p></div></article>`;
}
function paseForm() {
  const otros = ST.perfiles.filter(p => p.activo && ['admin', 'operador'].includes(p.rol) && p.id !== ME.id);
  return `<form id="pasef"><label for="pp">Para</label><select id="pp"><option value="">Todo el equipo</option>${otros.map(p => `<option value="${p.id}">${h(p.nombre || p.usuario)}</option>`).join('')}</select>
  <label for="ph">Qué hice</label><textarea id="ph" rows="3" placeholder="Reclamé zona sur. Cerré 12 cancelados de Casa Jarse."></textarea>
  <label for="pf">Qué falta (una cosa por línea)</label><textarea id="pf" rows="3" placeholder="Cerrar en Cardinal los 3 de Juncal 2158&#10;Llamar a Sergio por Los Nogales 379"></textarea>
  <label class="chk" style="border:0;padding-left:0"><input type="checkbox" id="ptar" checked><span>Crear una tarea por cada línea de "qué falta"</span></label>
  <p class="err" id="pe"></p><button>Dejar el pase</button></form>`;
}

/* =============== INICIO (cliente externo) =============== */
function vInicioCliente() {
  const mios = env(); const abiertos = mios.filter(e => !done(e)); const tks = ST.tickets;
  return `<section class="tira"><h1>Hola, ${h(yoNombre())}.</h1><p class="sub">Desde acá seguís tus envíos y nos avisás cualquier problema. Te respondemos en el mismo reclamo.</p>
   <div class="cifras"><a href="#envios"><b>${abiertos.length}</b><span>envíos en curso</span></a><a href="#reclamos"><b>${ticketsAbiertos().length}</b><span>reclamos abiertos</span></a><a href="#reclamos"><b>${tks.filter(t => t.estado === 'esperando').length}</b><span>esperan tu respuesta</span></a><a href="#reclamos"><b>${tks.filter(t => t.estado === 'resuelto').length}</b><span>resueltos</span></a></div></section>
   <div class="cab"><h2>Tus reclamos</h2><a href="#nuevo-reclamo"><button>Hacer un reclamo</button></a></div>${ticketList(tks.slice(0, 20))}`;
}

/* =============== ENVÍOS =============== */
function envioRow(e) {
  const p = prio(e), g = e._g;
  return `<button class="envio p-${p}" data-open="${h(e.id)}"><span class="barra"></span><span class="cuerpo" style="flex:1">
   <span class="dir">${h(e.dir || 'Sin dirección')}</span>
   <span class="meta"><span>${h(e.loc)} ${h(e.cp)}</span><span class="id">${h(e.id)}</span><span>${h(e.cliente)}</span>${e.tipo ? `<span>${h(e.tipo)}</span>` : ''}</span>
   <span><span class="chip ${estC(e.estado)}">${h(e.estado)}</span>${e.categoria && !['Cerrado', 'Pendiente de entrega'].includes(e.categoria) ? `<span class="chip c-gris">${h(e.categoria)}</span>` : ''}${g ? `<span class="chip c-vio">Grupo de ${g.n}</span>` : ''}${e.resultado ? `<span class="chip ${RESC[e.resultado] || 'c-gris'}">${h(e.resultado)}</span>` : ''}</span>
   ${g && !g.alerta.startsWith('Mismo destino') ? `<span class="note c-nar" style="display:block;font-weight:600">${h(g.alerta)}</span>` : ''}
  </span><span class="der">${e.fecha ? `${dd(e.fecha)}<br>${days(e.fecha)} días` : ''}<br>${staff() ? (done(e) ? '' : e.gestion_ts ? `<span class="c-ok">${h(e.gestion_por)}</span>` : '<span class="c-mal">Sin gestionar</span>') : ''}</span></button>`;
}
const CATS = () => [...new Set([...env().map(e => e.categoria), ...ST.reglas.map(r => r.categoria), SALIO])].filter(Boolean).sort();
function filtered(soloAbiertos) {
  const q = norm(F.q);
  return env().filter(e => {
    if (soloAbiertos && done(e)) return false;
    if (q && !norm([e.id, e.ext, e.dir, e.loc, e.cliente, e.chofer, e.asignado, e.cp, e.comprador, e.destinatario, e.id_cliente].join(' ')).includes(q)) return false;
    if (F.resp && quien(e) !== F.resp) return false;
    if (F.origen === 'inversa' && !INV(e.tipo)) return false;
    if (F.origen === 'excel' && !(e.origen || []).includes('excel')) return false;
    if (F.cat === '__abiertos' && done(e)) return false;
    if (F.cat && F.cat !== '__abiertos' && e.categoria !== F.cat) return false;
    if (F.alerta && !e._g) return false;
    if (F.gest === 'sin' && (e.gestion_ts || done(e))) return false;
    if (F.gest === 'sinhoy' && !sinGestionHoy(e)) return false;
    if (F.gest === 'hoy' && !isToday(e.gestion_ts)) return false;
    return true;
  }).sort((a, b) => ({ ALTA: 0, MEDIA: 1, NORMAL: 2, OK: 3 }[prio(a)] - { ALTA: 0, MEDIA: 1, NORMAL: 2, OK: 3 }[prio(b)]) || String(a.fecha).localeCompare(String(b.fecha)));
}
function filtros() {
  const names = [...new Set(env().map(quien))].sort();
  return `<div class="panel fila" style="padding:14px 18px">
   ${cliente() ? `<div><label for="fq">Buscar</label><input id="fq" value="${h(F.q)}" placeholder="ID, dirección"></div>` : ''}
   ${staff() ? `<div><label for="fr">Responsable o repartidor</label><select id="fr"><option value="">Todos</option>${names.map(n => `<option ${F.resp === n ? 'selected' : ''}>${h(n)}</option>`).join('')}</select></div>` : ''}
   <div><label for="fc">Situación</label><select id="fc"><option value="__abiertos" ${F.cat === '__abiertos' ? 'selected' : ''}>Todos los abiertos</option><option value="" ${F.cat === '' ? 'selected' : ''}>Todos, también cerrados</option>${CATS().map(c => `<option ${F.cat === c ? 'selected' : ''}>${h(c)}</option>`).join('')}</select></div>
   ${staff() ? `<div><label for="fo">Tipo</label><select id="fo">${[['', 'Todos'], ['inversa', 'Inversas, retiros y cambios'], ['excel', 'Vinieron en Excel de cliente']].map(([v, t]) => `<option value="${v}" ${F.origen === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
   <div><label for="fg">Gestión</label><select id="fg">${[['', 'Todas'], ['sinhoy', 'Sin gestionar hoy'], ['sin', 'Nunca gestionados'], ['hoy', 'Gestionados hoy']].map(([v, t]) => `<option value="${v}" ${F.gest === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
   <label class="chk fijo" style="border:0;padding:0 0 10px"><input type="checkbox" id="fa" ${F.alerta ? 'checked' : ''}><span>Solo grupos</span></label>` : ''}</div>`;
}
function vEnvios() {
  const l = filtered();
  return `<div class="cab"><h1>${cliente() ? 'Mis envíos' : 'Envíos'}</h1><span class="note">${l.length} envío(s)${F.q ? ` con "${h(F.q)}" · <a href="#" id="fqx">Borrar búsqueda</a>` : ''}</span></div>${filtros()}
  ${F.cat === SALIO && l.length && staff() ? `<div class="aviso c-nar">Estaban abiertos y no vinieron en el último export completo: casi seguro se entregaron o cerraron en Cardinal. <button class="mini urg" id="cerrarSalio" style="margin-left:8px">Marcar los ${l.length} como Cerrado OK</button></div>` : ''}
  <div class="panel" style="padding:4px 14px">${l.length ? l.slice(0, 300).map(envioRow).join('') : '<p class="vacio">No hay envíos con estos filtros.</p>'}</div>${l.length > 300 ? '<p class="note">Mostrando 300. Afiná los filtros.</p>' : ''}`;
}
async function openDetail(id, keep) {
  const [ev, e] = await Promise.all([staff() ? sb.from('eventos').select('*').eq('envio_id', id).order('ts', { ascending: false }).limit(200) : { data: [] }, sb.from('envios').select('*').eq('id', id).maybeSingle()]);
  if (e.data) ST.envios.set(id, e.data); else if (!keep) { toast('No encontré ese envío.', 1); return }
  if (!keep) DRES = e.data?.resultado || '';
  DLG = id; DLGEV = ev.data || []; render(); if (!keep) document.querySelector('.cajon>div')?.scrollTo(0, 0);
}
function detail(id) {
  const e = ST.envios.get(id); if (!e) return ''; groups(); const r = zona(e), g = e._g, p = prio(e); const tks = ST.tickets.filter(t => t.envio_id === id);
  const msg = `Hola${r ? ' ' + r.nombre : ''}, soy ${yoNombre()} de seguimiento. Consulto por ${INV(e.tipo) ? 'el ' + e.tipo.toUpperCase() : 'el envío'} ${e.id}${e.ext ? ' (' + e.ext + ')' : ''}, ${e.dir}, ${e.loc}. ¿Cómo viene?`;
  const link = r && staff() ? wa(r.tel, msg) : '';
  const tl = []; for (const it of DLGEV) { const last = tl[tl.length - 1]; const who = quienEv(it); if (last && last.who === who && Math.abs(new Date(last.ts) - new Date(it.ts)) < 10000) last.txt.push(evTxt(it)); else tl.push({ ts: it.ts, who, tipo: it.origen, txt: [evTxt(it)] }) }
  return `<div class="cajon" id="cajon"><div role="dialog" aria-label="Detalle del envío"><div class="cab2"><button class="cerrar" id="dx" aria-label="Cerrar">✕</button>
   <div><span class="chip ${estC(e.estado)}">${h(e.estado || 'Sin estado')}</span>${INV(e.tipo) ? `<span class="chip c-vio">${h(e.tipo)}</span>` : ''}${staff() ? `<span class="chip ${PC[p]}">Prioridad ${p.toLowerCase()}</span>` : ''}${e.fecha ? `<span class="chip c-gris">${dd(e.fecha)}, ${days(e.fecha)} días</span>` : ''}</div>
   <h2>${h(e.dir || 'Sin dirección')}</h2><p class="note" style="margin:0">${h(e.loc)} ${h(e.cp)}. ${h(e.cliente)}${e.destinatario ? ', para ' + h(e.destinatario) : ''}. <span class="id">${h(e.id)}</span></p>
   <div class="acciones">${link ? `<a class="wa" href="${h(link)}" target="_blank" rel="noopener">WhatsApp a ${h(r.nombre)}</a>` : ''}<a href="${h(maps(e))}" target="_blank" rel="noopener">Ver en el mapa</a><a href="#nuevo-reclamo" data-reclamar="${h(e.id)}">Abrir un reclamo</a></div></div>
  <div class="cuerpo2">
   <div class="aviso ${done(e) ? 'c-ok' : 'c-nar'}"><strong>${h(e.categoria || '')}</strong>${e.accion && !done(e) && staff() ? `<br>${h(e.accion)}` : ''}</div>
   ${staff() ? (e.gestion_ts ? `<div class="aviso c-ok">Última gestión: ${h(e.gestion_por)}, ${hora(e.gestion_ts)}</div>` : done(e) ? '' : '<div class="aviso c-mal">Nadie lo gestionó todavía.</div>') : ''}
   ${g && staff() ? `<div class="aviso c-vio">${h(g.alerta)}. Va con: ${g.ids.filter(x => x !== id).map(x => `<a href="#" data-open="${h(x)}">${h(x)}</a>`).join(', ')}</div>` : ''}
   ${tks.length ? `<div class="aviso c-azul">Reclamos de este envío: ${tks.map(t => `<a href="#ticket/${t.id}">#${t.id} ${h(TE[t.estado][0].toLowerCase())}</a>`).join(', ')}</div>` : ''}
   ${staff() ? `<section class="panel"><h3>¿Qué pasó?</h3><div class="chips" id="chips">${RES.map(x => `<button type="button" class="${RESC[x] || 'c-gris'} ${DRES === x ? 'on' : ''}" data-res="${h(x)}"><i></i><span>${h(x)}</span></button>`).join('')}</div>
    <div class="fila"><div><label for="gc">Cómo lo consultaste</label><select id="gc">${['WhatsApp', 'Llamada', 'Grupo de reporte', 'En persona', 'Sin contacto (solo actualizo)'].map(x => `<option>${x}</option>`).join('')}</select></div><div><label for="gq">A quién</label><input id="gq" value="${h(r?.nombre || e.chofer || '')}"></div></div>
    <label for="ga">¿Quién tiene el paquete?</label><input id="ga" value="${h(e.asignado || '')}" list="gal" placeholder="Repartidor, depósito"><datalist id="gal"><option value="Depósito">${ST.resp.map(r => `<option value="${h(r.nombre)}">`).join('')}</datalist>
    <label for="gn">Qué respondió, o una nota</label><textarea id="gn" rows="2" placeholder="Lo tiene en la camioneta, sale mañana"></textarea>
    <p class="err" id="ge"></p><button id="gsave" style="width:100%">Guardar gestión</button></section>
   <h3>Historial</h3>${tl.length ? `<ul class="tl">${tl.map(x => `<li style="--dc:${DCOL[x.tipo] || 'var(--gris)'}"><div class="w">${hora(x.ts)}, ${h(x.who)}</div>${x.txt.map(t => `<div>${h(t)}</div>`).join('')}</li>`).join('')}</ul>` : '<p class="note">Cargando historial…</p>'}` : ''}
   <details class="datos"><summary>Datos del envío</summary><dl class="kv">${[['ID', e.id], ['ID externo', e.ext], ['ID del cliente', e.id_cliente], ['Chofer en Cardinal', e.chofer], ['Lo tiene', e.asignado], ['Comprador', e.comprador || e.destinatario], ['Tipo según el cliente', e.tipo_cliente], ['Cerrado en Cardinal', e.cerrado_cardinal ? hora(e.cerrado_cardinal) + ', ' + (e.cerrado_cardinal_por || '') : ''], ['Visto en Cardinal', e.visto_cardinal ? hora(e.visto_cardinal) : ''], ['Nota', e.nota], ['Última actualización', hora(e.actualizado) + (e.actualizado_por ? ', ' + e.actualizado_por : '')]].filter(x => x[1]).map(([a, b]) => `<dt>${a}</dt><dd>${h(b)}</dd>`).join('')}</dl></details>
  </div></div></div>`;
}

/* =============== RECLAMOS =============== */
function ticketList(l) {
  if (!l.length) return '<div class="panel"><p class="vacio">No hay reclamos acá.</p></div>';
  return `<div class="panel" style="padding:4px 16px"><ul class="lista">${l.map(t => `<li><a class="fila-link" href="#ticket/${t.id}"><span class="punto" style="background:${t.prioridad === 'urgente' ? 'var(--alerta)' : t.prioridad === 'alta' ? 'var(--precintoF)' : 'var(--linea)'}"></span><span class="cuerpo"><span class="t">#${t.id} ${h(t.titulo)}</span><br><span class="note">${h(TT[t.tipo] || t.tipo)}${t.cliente ? ', ' + h(t.cliente) : ''}${t.envio_id ? ', envío ' + h(t.envio_id) : t.referencia ? ', ' + h(t.referencia) : ''}. Lo abrió ${h(t.creado_por_nombre)} ${hace(t.creado)}${staff() && t.asignado ? `. Lo tiene ${h(nombre(t.asignado))}` : ''}</span></span><span style="text-align:right"><span class="chip ${TE[t.estado][1]}">${TE[t.estado][0]}</span><br><span class="note">${hace(t.actualizado)}</span></span></a></li>`).join('')}</ul></div>`;
}
function vReclamos() {
  const q = norm(TK.q); const base = ST.tickets.filter(t => (!TK.tipo || t.tipo === TK.tipo) && (!TK.mio || t.asignado === ME.id) && (!q || norm([t.id, t.titulo, t.cliente, t.envio_id, t.referencia, t.descripcion].join(' ')).includes(q)));
  const seg = [['abiertos', 'Abiertos', x => !['resuelto', 'cerrado'].includes(x.estado)], ['nuevo', 'Nuevos', x => x.estado === 'nuevo'], ['en_curso', 'En curso', x => x.estado === 'en_curso'], ['esperando', 'Esperando', x => x.estado === 'esperando'], ['resuelto', 'Resueltos', x => x.estado === 'resuelto'], ['cerrado', 'Cerrados', x => x.estado === 'cerrado']];
  const fn = seg.find(s => s[0] === TK.estado)[2]; const l = base.filter(fn);
  return `<div class="cab"><h1>Reclamos</h1><a href="#nuevo-reclamo"><button>Nuevo reclamo</button></a></div>
  <p class="note" style="max-width:70ch">${staff() ? 'Acá entra todo: lo que cargan los clientes y lo que pasan ustedes del grupo de WhatsApp. Lo escrito no se borra ni se edita: se agrega un mensaje.' : 'Cargá tu reclamo con fotos. Te avisamos acá cada vez que haya una novedad.'}</p>
  <div class="seg" role="tablist">${seg.map(([k, t, f]) => `<button role="tab" class="${TK.estado === k ? 'on' : ''}" data-tk="${k}">${t} ${base.filter(f).length ? `<b>${base.filter(f).length}</b>` : ''}</button>`).join('')}</div>
  <div class="fila" style="margin-bottom:14px"><div><label for="tq">Buscar</label><input id="tq" value="${h(TK.q)}" placeholder="Número, cliente, envío"></div><div><label for="tt">Tipo</label><select id="tt"><option value="">Todos</option>${Object.entries(TT).map(([k, v]) => `<option value="${k}" ${TK.tipo === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>${staff() ? `<label class="chk fijo" style="border:0;padding:0 0 10px"><input type="checkbox" id="tmio" ${TK.mio ? 'checked' : ''}><span>Solo los míos</span></label>` : ''}</div>
  ${ticketList(l)}`;
}
function vNuevoReclamo() {
  const e = PARAM ? ST.envios.get(PARAM) : null; const clientes = [...new Set(env().map(x => x.cliente).filter(Boolean))].sort();
  return `<div class="cab"><h1>Nuevo reclamo</h1><a href="#reclamos">Volver a reclamos</a></div>
  <form id="tkf" class="panel" style="max-width:720px">
   <label for="nt">Qué pasó</label><select id="nt">${Object.entries(TT).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
   <label for="nti">Título corto</label><input id="nti" required maxlength="120" placeholder="No llegó el pedido de Guatemala 4691">
   <label for="nenv">Envío (ID de Cardinal, tracking o dirección)</label><input id="nenv" value="${h(e ? e.id : '')}" list="nenvl" placeholder="21F261126100533655"><datalist id="nenvl">${env().slice(0, 400).map(x => `<option value="${h(x.id)}">${h(x.dir)}</option>`).join('')}</datalist>
   <label for="nde">Contanos qué pasó</label><textarea id="nde" rows="4" required placeholder="Qué dijo el comprador o el chofer, cuándo pasó, qué necesitás."></textarea>
   <div class="fila">${staff() ? `<div><label for="ncli">Cliente</label><input id="ncli" list="ncl" value="${h(e?.cliente || '')}"><datalist id="ncl">${clientes.map(c => `<option value="${h(c)}">`).join('')}</datalist></div><div><label for="ncan">Llegó por</label><select id="ncan"><option value="whatsapp">WhatsApp</option><option value="telefono">Teléfono</option><option value="mail">Mail</option><option value="app">La app</option></select></div><div><label for="nas">Asignar a</label><select id="nas"><option value="">Sin asignar</option>${ST.perfiles.filter(p => p.activo && p.rol !== 'cliente').map(p => `<option value="${p.id}" ${p.id === ME.id ? 'selected' : ''}>${h(p.nombre || p.usuario)}</option>`).join('')}</select></div>` : ''}
   <div><label for="npr">Prioridad</label><select id="npr"><option value="normal">Normal</option><option value="alta">Alta</option>${staff() ? '<option value="urgente">Urgente</option><option value="baja">Baja</option>' : ''}</select></div></div>
   <label for="nfo">Fotos (del paquete, la etiqueta, el remito)</label><input id="nfo" type="file" accept="image/*" multiple><div class="previas" id="nprev"></div>
   <p class="err" id="ne"></p><button>Crear reclamo</button></form>`;
}
async function openTicket(id, keep) {
  const [t, m] = await Promise.all([sb.from('tickets').select('*').eq('id', id).maybeSingle(), sb.from('ticket_mensajes').select('*').eq('ticket_id', id).order('ts')]);
  if (!t.data) { TKDATA = { nf: true }; render(); return }
  upsert(ST.tickets, t.data); TKDATA = { t: t.data, m: m.data || [] };
  await fotosUrls((m.data || []).flatMap(x => x.fotos || []));
  if (!keep) FOTOS = []; render();
  if (t.data && ST.notifs.some(n => !n.leida && n.link === '#ticket/' + id)) marcarLeidas(ST.notifs.filter(n => !n.leida && n.link === '#ticket/' + id).map(n => n.id));
}
function vTicket() {
  if (!TKDATA) return '<p class="note">Cargando reclamo…</p>'; if (TKDATA.nf) return '<div class="panel"><p class="vacio">No existe el reclamo o no tenés acceso.</p><a href="#reclamos">Volver</a></div>';
  const { t, m } = TKDATA; const e = t.envio_id ? ST.envios.get(t.envio_id) : null;
  return `<div class="cab"><div><a href="#reclamos" class="note">Reclamos</a><h1>#${t.id} ${h(t.titulo)}</h1></div><span class="chip ${TE[t.estado][1]}" style="font-size:14px">${TE[t.estado][0]}</span></div>
  <div class="dos"><div>
   <section class="panel"><p class="note" style="margin:0 0 8px">${h(TT[t.tipo] || t.tipo)}, abierto por ${h(t.creado_por_nombre)} ${hora(t.creado)}${t.canal !== 'app' ? ` (llegó por ${h(t.canal)})` : ''}</p><p style="white-space:pre-wrap;margin:0">${h(t.descripcion)}</p></section>
   <div class="hilo">${m.map(x => x.sistema ? `<div class="sis">${h(x.autor_nombre)} · ${h(x.texto)} · ${hora(x.ts)}</div>` : `<div class="msg ${x.autor === ME.id ? 'mio' : ''} ${x.interno ? 'int' : ''}"><div class="w">${h(x.autor_nombre)}, ${hora(x.ts)}${x.interno ? ', nota interna (el cliente no la ve)' : ''}</div>${x.texto ? `<div style="white-space:pre-wrap">${h(x.texto)}</div>` : ''}${(x.fotos || []).length ? `<div class="fotos">${x.fotos.map(f => ST.urls[f] ? `<img src="${h(ST.urls[f])}" alt="Foto adjunta" data-ver="${h(ST.urls[f])}">` : '').join('')}</div>` : ''}</div>`).join('')}</div>
   ${t.estado === 'cerrado' && !staff() ? '<p class="note">Este reclamo está cerrado. Si necesitás algo más, abrí uno nuevo.</p>' : `<form id="mf" class="panel"><label for="mt">Escribir un mensaje</label><textarea id="mt" rows="3" placeholder="${staff() ? 'Respuesta o novedad' : 'Agregá lo que haga falta'}"></textarea>
    <label for="mfo">Fotos</label><input id="mfo" type="file" accept="image/*" multiple><div class="previas" id="mprev"></div>
    <div class="fila" style="margin-top:10px">${staff() ? `<label class="chk fijo" style="border:0;padding:0"><input type="checkbox" id="mint"><span>Nota interna (el cliente no la ve)</span></label>` : ''}<div class="fijo" style="margin-left:auto"><button>Enviar</button></div></div><p class="err" id="me"></p></form>`}
  </div><div>
   ${staff() ? `<section class="panel"><h3>Gestión</h3>
    <label for="te">Estado</label><select id="te">${Object.entries(TE).map(([k, v]) => `<option value="${k}" ${t.estado === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select>
    <label for="ta">Lo tiene</label><select id="ta"><option value="">Sin asignar</option>${ST.perfiles.filter(p => p.activo && p.rol !== 'cliente').map(p => `<option value="${p.id}" ${t.asignado === p.id ? 'selected' : ''}>${h(p.nombre || p.usuario)}</option>`).join('')}</select>
    <label for="tp">Prioridad</label><select id="tp">${['baja', 'normal', 'alta', 'urgente'].map(x => `<option ${t.prioridad === x ? 'selected' : ''}>${x}</option>`).join('')}</select>
    <label for="tenv">Envío vinculado</label><input id="tenv" value="${h(t.envio_id || '')}" placeholder="ID de Cardinal">
    <p class="err" id="tge"></p><button id="tsave" style="width:100%;margin-top:12px">Guardar cambios</button><p class="note" style="margin-top:8px">Cada cambio queda escrito en la conversación.</p></section>` : ''}
   ${e ? `<section class="panel"><h3>Envío</h3><p style="margin:0"><a href="#" data-open="${h(e.id)}">${h(e.dir)}</a><br><span class="note">${h(e.loc)}, ${h(e.estado)}</span></p></section>` : t.referencia ? `<section class="panel"><h3>Referencia</h3><p>${h(t.referencia)}</p></section>` : ''}
  </div></div>`;
}

/* =============== EQUIPO: pases y tareas =============== */
function vEquipo() {
  const mias = ST.tareas.filter(t => !t.hecha && (t.para === ME.id || !t.para)); const deje = ST.tareas.filter(t => !t.hecha && t.de === ME.id && t.para !== ME.id); const hechas = ST.tareas.filter(t => t.hecha).slice(0, 15);
  const otros = ST.perfiles.filter(p => p.activo && p.rol !== 'cliente');
  const tarea = (t, yo) => `<li><span class="punto" style="background:${t.hecha ? 'var(--hecho)' : t.vence && t.vence < today() ? 'var(--alerta)' : 'var(--precintoF)'}"></span><div class="cuerpo"><span class="t">${h(t.titulo)}</span>${t.detalle ? `<br><span>${h(t.detalle)}</span>` : ''}<br><span class="note">${yo ? `De ${h(t.de_nombre)}` : `Para ${h(t.para ? nombre(t.para) : 'el equipo')}`}, ${hace(t.creado)}${t.vence ? `, vence ${dd(t.vence)}` : ''}${t.envio_id ? ` · <a href="#" data-open="${h(t.envio_id)}">${h(t.envio_id)}</a>` : ''}${t.hecha ? `. Hecha por ${h(t.hecha_por)} ${hace(t.hecha)}` : ''}</span></div>${t.hecha ? `<button class="sec mini" data-reabrir="${t.id}">Reabrir</button>` : `<button class="mini" data-hecha="${t.id}">Hecha</button>`}</li>`;
  return `<div class="cab"><h1>Equipo</h1></div><div class="dos"><div>
   <section class="panel"><div class="cab"><h2>Para vos</h2><span class="note">${mias.length} pendiente(s)</span></div>${mias.length ? `<ul class="lista">${mias.map(t => tarea(t, true)).join('')}</ul>` : '<p class="vacio">No tenés tareas pendientes.</p>'}</section>
   <section class="panel"><h2>Que dejaste a otros</h2>${deje.length ? `<ul class="lista">${deje.map(t => tarea(t, false)).join('')}</ul>` : '<p class="note">Ninguna pendiente.</p>'}</section>
   <section class="panel"><h2>Nueva tarea</h2><form id="taf"><label for="tat">Qué hay que hacer</label><input id="tat" required maxlength="200" placeholder="Cerrar en Cardinal los 3 de Juncal 2158"><div class="fila"><div><label for="tap">Para</label><select id="tap"><option value="">Todo el equipo</option>${otros.map(p => `<option value="${p.id}">${h(p.nombre || p.usuario)}</option>`).join('')}</select></div><div><label for="tav">Para cuándo</label><input id="tav" type="date"></div><div><label for="tae">Envío (opcional)</label><input id="tae" placeholder="ID de Cardinal"></div></div><label for="tad">Detalle (opcional)</label><textarea id="tad" rows="2"></textarea><p class="err" id="tae2"></p><button>Crear tarea</button></form><p class="note" style="margin-top:8px">Las tareas no se editan ni se borran: se marcan como hechas.</p></section>
   ${hechas.length ? `<section class="panel"><h2>Hechas hace poco</h2><ul class="lista">${hechas.map(t => tarea(t, true)).join('')}</ul></section>` : ''}
  </div><div>
   <section class="panel"><h2>Dejar el pase de turno</h2>${paseForm()}</section>
   <h2>Pases anteriores</h2>${ST.pases.slice(0, 10).map(paseCard).join('') || '<p class="note">Todavía no hay pases.</p>'}
  </div></div>`;
}

/* =============== DEVOLUCIONES =============== */
const etapa = e => ['Rendido al vendedor'].includes(e.resultado) ? 'devuelto' : e.resultado === 'Lista para devolver' ? 'lista' : ['En depo', 'Ingresó a depo', 'Recuperado en depo'].includes(e.resultado) ? 'depo' : 'calle';
function vDevoluciones() {
  const base = env().filter(e => (INV(e.tipo) || ['En devolución', 'Cancelado: recuperar'].includes(e.categoria) || ['Lista para devolver', 'Rendido al vendedor', 'Ingresó a depo', 'Recuperado en depo'].includes(e.resultado)) && (!done(e) || isToday(e.actualizado)));
  const clientes = [...new Set(base.map(e => e.cliente).filter(Boolean))].sort(); const l = base.filter(e => !DEV.cliente || e.cliente === DEV.cliente);
  const cols = [['calle', 'En la calle', 'Hay que traerlas al depósito'], ['depo', 'En el depósito', 'Separar y preparar por cliente'], ['lista', 'Listas para devolver', 'Esperan que las retire o se lleven al vendedor'], ['devuelto', 'Devueltas hoy', 'Rendidas al vendedor']];
  const tks = ST.tickets.filter(t => ['devolucion', 'cambio', 'cancelacion'].includes(t.tipo) && !['resuelto', 'cerrado'].includes(t.estado));
  return `<div class="cab"><h1>Devoluciones, inversas y cambios</h1><span class="note">${l.length} paquete(s)</span></div>
  <p class="note" style="max-width:72ch">Cancelados, inversas, retiros y cambios hasta que vuelven al vendedor. Elegí paquetes y movelos de etapa: cada paso queda en el historial del envío.</p>
  <div class="panel fila" style="padding:14px 18px"><div><label for="dvc">Cliente</label><select id="dvc"><option value="">Todos</option>${clientes.map(c => `<option ${DEV.cliente === c ? 'selected' : ''}>${h(c)}</option>`).join('')}</select></div>
   <div class="fijo"><button class="sec" data-etapa="Ingresó a depo" ${SEL.size ? '' : 'disabled'}>Llegó al depósito</button></div><div class="fijo"><button class="sec" data-etapa="Lista para devolver" ${SEL.size ? '' : 'disabled'}>Lista para devolver</button></div><div class="fijo"><button data-etapa="Rendido al vendedor" ${SEL.size ? '' : 'disabled'}>Devuelta al vendedor</button></div></div>
  <div class="dos" style="grid-template-columns:repeat(auto-fit,minmax(260px,1fr))">${cols.map(([k, t, d]) => { const x = l.filter(e => etapa(e) === k); return `<section class="panel"><div class="cab"><h3>${t}</h3><b class="id">${x.length}</b></div><p class="note">${d}</p>${x.length ? x.slice(0, 120).map(e => `<label class="chk"><input type="checkbox" data-sel="${h(e.id)}" ${SEL.has(e.id) ? 'checked' : ''}><span><b>${h(e.dir)}</b><br><span class="note">${h(e.cliente)}, ${h(e.tipo || '')} ${h(e.estado)}. <a href="#" data-open="${h(e.id)}">Ver</a></span></span></label>`).join('') : '<p class="vacio">Vacío.</p>'}</section>` }).join('')}</div>
  ${tks.length ? `<h2>Reclamos de devolución abiertos</h2>${ticketList(tks)}` : ''}`;
}

/* =============== PARTICULARES (Excel de clientes) =============== */
const CAMPOS = [['id_cliente', 'N° de pedido del cliente', ['pedido', 'orden', 'id', 'numero', 'nro', 'n°', 'venta']], ['fecha', 'Fecha', ['fecha', 'dia', 'despacho']], ['destinatario', 'Destinatario', ['destinatario', 'nombre', 'cliente final', 'comprador', 'recibe']], ['dir', 'Dirección', ['direccion', 'domicilio', 'calle', 'address']], ['loc', 'Localidad', ['localidad', 'barrio', 'ciudad', 'partido', 'town']], ['cp', 'Código postal', ['cp', 'postal', 'codigo postal', 'zip']], ['tipo', 'Tipo (Particular, Flex…)', ['tipo', 'servicio', 'modalidad']], ['tracking', 'Tracking / ID Mercado Libre', ['tracking', 'envio', 'seguimiento', 'mercado', 'ml', 'shipment']], ['obs', 'Observaciones', ['obs', 'nota', 'comentario', 'aclaracion']]];
const xlDate = v => { if (v == null || v === '') return ''; if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * 864e5)); return d.toISOString().slice(0, 10) } const m = String(v).match(/(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/); if (m) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); const iso = String(v).match(/\d{4}-\d{2}-\d{2}/); return iso ? iso[0] : '' };
function vParticulares() {
  const lista = env().filter(e => (e.origen || []).includes('excel')); const clientes = [...new Set(lista.map(e => e.cliente))].sort();
  const l = lista.filter(e => (!PART.cliente || e.cliente === PART.cliente) && (PART.ver === 'todos' || (PART.ver === 'falta' ? !e.cerrado_cardinal : !!e.cerrado_cardinal)));
  return `<div class="cab"><h1>Particulares</h1><button class="sec" id="xplant">Descargar plantilla de Excel</button></div>
  <p class="note" style="max-width:72ch">Cargá el Excel que manda cada cliente. Lo que ya está en Cardinal se reconoce solo; el resto queda como particular para confirmar la salida y cerrarlo en Cardinal.</p>
  <section class="panel"><h2>Cargar Excel de un cliente</h2>${xlForm()}</section>
  <section class="panel"><div class="cab"><h2>Pedidos de clientes</h2><span class="note">${l.length} de ${lista.length}</span></div>
   <div class="fila"><div><label for="pcli">Cliente</label><select id="pcli"><option value="">Todos</option>${clientes.map(c => `<option ${PART.cliente === c ? 'selected' : ''}>${h(c)}</option>`).join('')}</select></div><div><label for="pver">Mostrar</label><select id="pver">${[['falta', 'Falta cerrar en Cardinal'], ['cerrados', 'Ya cerrados en Cardinal'], ['todos', 'Todos']].map(([v, t]) => `<option value="${v}" ${PART.ver === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
   <div class="fijo"><button id="pcerrar" ${SEL.size ? '' : 'disabled'}>Marcar ${SEL.size || ''} como cerrados en Cardinal</button></div>${PART.ver !== 'falta' ? `<div class="fijo"><button class="sec" id="pabrir" ${SEL.size ? '' : 'disabled'}>Desmarcar</button></div>` : ''}</div>
   ${l.length ? `<label class="chk" style="font-weight:650"><input type="checkbox" id="psall"><span>Seleccionar los ${l.length}</span></label>${l.slice(0, 300).map(e => `<label class="chk"><input type="checkbox" data-sel="${h(e.id)}" ${SEL.has(e.id) ? 'checked' : ''}><span style="flex:1"><b>${h(e.dir)}</b>, ${h(e.loc)}<br><span class="note">${h(e.cliente)}${e.id_cliente ? ', pedido ' + h(e.id_cliente) : ''}${e.destinatario ? ', para ' + h(e.destinatario) : ''}. ${h(e.tipo_cliente || e.tipo)}. ${(e.origen || []).includes('cardinal') ? 'Está en Cardinal: ' + h(e.estado) : 'No está en Cardinal'}${e.cerrado_cardinal ? `. Cerrado en Cardinal por ${h(e.cerrado_cardinal_por)} ${hace(e.cerrado_cardinal)}` : ''}. <a href="#" data-open="${h(e.id)}">Ver</a></span></span></label>`).join('')}` : '<p class="vacio">No hay pedidos con estos filtros.</p>'}
  </section>`;
}
function xlForm() {
  if (!XL) return `<div class="fila"><div><label for="xcli">Cliente</label><input id="xcli" list="xcl" placeholder="Como figura en Cardinal, ej: PETCO S.R.L"><datalist id="xcl">${[...new Set(env().map(e => e.cliente).filter(Boolean))].sort().map(c => `<option value="${h(c)}">`).join('')}</datalist></div><div><label for="xfile">Archivo (.xlsx, .xls o .csv)</label><input id="xfile" type="file" accept=".xlsx,.xls,.csv"></div></div><p class="err" id="xe"></p>`;
  const prev = XL.rows.slice(0, 4);
  return `<p>Archivo <b>${h(XL.nombre)}</b> de <b>${h(XL.cliente)}</b>: ${XL.rows.length} filas. Decí qué columna es cada dato. ${XL.guardado ? 'Usé lo que ya habías elegido para este cliente.' : 'Lo voy a recordar para la próxima.'}</p>
  <div class="fila">${CAMPOS.map(([k, t]) => `<div><label for="xm-${k}">${t}</label><select id="xm-${k}" data-map="${k}"><option value="">(no viene)</option>${XL.head.map((c, i) => `<option value="${i}" ${String(XL.map[k]) === String(i) ? 'selected' : ''}>${h(c || 'Columna ' + (i + 1))}</option>`).join('')}</select></div>`).join('')}</div>
  <h3 style="margin-top:16px">Así se va a cargar</h3><div class="scroll"><table><thead><tr>${CAMPOS.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${prev.map(r => `<tr>${CAMPOS.map(([k]) => `<td>${h(mapRow(r)[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="prog" style="margin-top:14px"><i id="xp" style="width:${IMP.pct}%"></i></div><p class="note" id="xm">${h(IMP.msg)}</p>
  <div class="fila"><div class="fijo"><button id="xgo">Cargar ${XL.rows.length} pedidos</button></div><div class="fijo"><button class="sec" id="xcancel">Cancelar</button></div></div>`;
}
const mapRow = r => { const o = {}; for (const [k] of CAMPOS) { const i = XL.map[k]; let v = i === '' || i == null ? '' : r[i]; o[k] = k === 'fecha' ? xlDate(v) : String(v ?? '').trim() } return o };
async function leerExcel(file, cli) {
  if (!window.XLSX) { toast('Todavía se está cargando el lector de Excel. Probá de nuevo en unos segundos.', 1); return }
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }); const ws = wb.Sheets[wb.SheetNames[0]];
  const all = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true }).filter(r => r.some(c => String(c).trim() !== ''));
  if (all.length < 2) { $('#xe').textContent = 'El archivo no tiene filas con datos.'; return }
  const head = all[0].map(c => String(c).trim()); const rows = all.slice(1);
  const { data: mp } = await sb.from('mapeos').select('*').eq('cliente', cli).maybeSingle();
  let map = {}, guardado = false;
  if (mp?.columnas) { for (const [k, nombreCol] of Object.entries(mp.columnas)) { const i = head.findIndex(x => norm(x) === norm(nombreCol)); if (i >= 0) map[k] = i } guardado = Object.keys(map).length > 0 }
  for (const [k, , claves] of CAMPOS) if (map[k] == null) { const i = head.findIndex(x => claves.some(c => norm(x).includes(c))); if (i >= 0 && !Object.values(map).includes(i)) map[k] = i }
  XL = { nombre: file.name, cliente: cli, head, rows, map, guardado }; IMP = { pct: 0, msg: '' }; render();
}
function plantilla() {
  if (!window.XLSX) return toast('Todavía se está cargando el lector de Excel.', 1);
  const ws = XLSX.utils.aoa_to_sheet([CAMPOS.map(c => c[1]), ['1001', today().split('-').reverse().join('/'), 'Ana Pérez', 'Mitre 500', 'Quilmes', '1878', 'Particular', '', 'Timbre 2B']]);
  ws['!cols'] = CAMPOS.map(() => ({ wch: 22 })); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Pedidos'); XLSX.writeFile(wb, 'plantilla-pedidos.xlsx');
}

/* =============== MOVIMIENTOS (auditoría) =============== */
const evTxt = x => x.campo ? `${x.campo}: ${x.de || '(vacío)'} → ${x.a || '(vacío)'}` : (x.texto || '');
const quienEv = x => x.origen === 'cardinal' ? `Cardinal (importó ${x.usuario})` : x.usuario;
function vMov() {
  const users = [...new Set(ST.perfiles.map(p => p.nombre || p.usuario))].sort();
  return `<div class="cab"><h1>Movimientos</h1><span class="note">${MOVS.length} resultado(s)${MOVS.length >= 500 ? ', máximo 500' : ''}</span></div>
  <p class="note" style="max-width:72ch">Todo lo que cambia queda escrito acá: qué, de qué valor a cuál, quién y cuándo. Nadie puede editarlo ni borrarlo, tampoco un administrador.</p>
  <div class="panel fila" style="padding:14px 18px"><div><label for="mp">Período</label><select id="mp">${[['hoy', 'Hoy'], ['ayer', 'Ayer'], ['7', 'Últimos 7 días'], ['30', 'Últimos 30 días']].map(([v, t]) => `<option value="${v}" ${M.per === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
   <div><label for="mu">Quién</label><select id="mu"><option value="">Todos</option>${users.map(u => `<option ${M.por === u ? 'selected' : ''}>${h(u)}</option>`).join('')}</select></div>
   <div><label for="mt2">Tipo</label><select id="mt2"><option value="">Todos</option>${Object.entries(ORIG).map(([k, t]) => `<option value="${k}" ${M.tipo === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
   <div><label for="mq">Buscar</label><input id="mq" value="${h(M.q)}" placeholder="ID, campo o valor"></div><div class="fijo"><button id="mgo">Buscar</button></div></div>
  <div class="panel scroll"><table class="stack"><thead><tr><th>Cuándo</th><th>Quién</th><th>Envío</th><th>Qué cambió</th></tr></thead><tbody>${MOVS.map(x => `<tr><td>${hora(x.ts)}</td><td>${h(quienEv(x))}</td><td>${x.envio_id ? `<a href="#" data-open="${h(x.envio_id)}">${h(x.envio_id)}</a>` : ''}</td><td>${h(evTxt(x))}</td></tr>`).join('')}</tbody></table>${MOVS.length ? '' : '<p class="vacio">Sin movimientos para estos filtros.</p>'}</div>`;
}
async function loadMovs() {
  const now = new Date(); const lim = { hoy: 0, ayer: 1, '7': 7, '30': 30 }[M.per]; const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - lim);
  let q = sb.from('eventos').select('*').gte('ts', from.toISOString()).order('ts', { ascending: false }).limit(500);
  if (M.per === 'ayer') q = q.lt('ts', new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString());
  if (M.por) q = q.eq('usuario', M.por); if (M.tipo) q = q.eq('origen', M.tipo);
  if (M.q) { const t = M.q.replace(/[,()%*]/g, ' ').trim(); if (t) q = q.or(`envio_id.ilike.%${t}%,texto.ilike.%${t}%,de.ilike.%${t}%,a.ilike.%${t}%,campo.ilike.%${t}%`) }
  const { data, error } = await q; MOVS = error ? [] : data; render();
}

/* =============== MÁS =============== */
function vMas() {
  const it = cliente() ? [['cuenta', 'Mi cuenta', 'Cambiar tu contraseña.']] : [['cuenta', 'Mi cuenta', 'Tu contraseña y los avisos en este dispositivo.'], ['importar', 'Importar Cardinal', 'Subir los CSV del día.'], ['exportar', 'Exportar', 'Descargar los envíos como CSV.'],
    ...(admin() ? [['usuarios', 'Usuarios', 'Equipo y clientes externos, roles y contraseñas.'], ['responsables', 'Responsables y zonas', 'A quién se reclama según la localidad.'], ['reglas', 'Reglas de estados', 'Qué significa cada estado de Cardinal según el tipo.']] : [])];
  return `<h1>${cliente() ? 'Cuenta' : 'Más'}</h1><div class="panel" style="padding:4px 16px"><ul class="lista">${it.map(([k, t, d]) => `<li><a class="fila-link" href="#${k}"><span class="cuerpo"><span class="t">${t}</span><br><span class="note">${d}</span></span></a></li>`).join('')}</ul></div>`;
}
function vCuenta() {
  const perm = 'Notification' in window ? Notification.permission : 'na';
  return `<h1>Mi cuenta</h1><div class="dos"><section class="panel"><p class="note">Usuario <b>${h(ME.usuario)}</b>${ME.email && !ME.email.endsWith('@usuarios.local') ? `, mail ${h(ME.email)}` : '. Sin mail: si te olvidás la contraseña, te la cambia la administración.'}</p>
  <form id="pwf"><label for="p0">Contraseña actual</label><input id="p0" type="password" required autocomplete="current-password"><label for="p1">Nueva (mínimo 6)</label><input id="p1" type="password" required minlength="6" autocomplete="new-password"><label for="p2">Repetir nueva</label><input id="p2" type="password" required minlength="6" autocomplete="new-password"><p class="err" id="pwe"></p><button>Cambiar contraseña</button></form></section>
  <section class="panel"><h3>Avisos en este dispositivo</h3>${perm === 'granted' ? '<p class="ok">Activados. Te aviso cuando llega una notificación mientras la app está abierta o en segundo plano.</p>' : perm === 'denied' ? '<p class="note">Están bloqueados en este navegador. Activalos desde la configuración del sitio.</p>' : perm === 'na' ? '<p class="note">Este navegador no permite avisos.</p>' : '<p class="note">Te aviso cuando te asignan un reclamo, te dejan una tarea o el pase de turno.</p><button id="nperm2">Activar avisos</button>'}</section></div>`;
}
function pwMsg(c) { return `Hola ${c.nombre}, ${c.tipo === 'alta' ? 'ya tenés usuario' : 'te cambié la contraseña'} en Operaciones.\nEntrá en: ${location.origin + location.pathname}\nUsuario: ${c.usuario}\nContraseña: ${c.pw}\nDespués cambiala desde Más, Mi cuenta.` }
function vUsuarios() {
  if (!admin()) return '<p>Solo administradores.</p>'; const c = BOX, link = c ? wa(c.tel, pwMsg(c)) : ''; const fu = PWFORM && ST.perfiles.find(x => x.id === PWFORM);
  const rolTxt = r => ({ admin: 'Admin', operador: 'Operador', cliente: 'Cliente externo' })[r] || r;
  return `<h1>Usuarios</h1>
  ${c ? `<section class="panel" style="box-shadow:0 0 0 2px var(--hecho)"><h3>${c.tipo === 'alta' ? 'Usuario creado' : 'Contraseña cambiada'}: ${h(c.nombre)}</h3><dl class="kv" style="font-size:17px"><dt>Usuario</dt><dd class="id">${h(c.usuario)}</dd><dt>Contraseña</dt><dd class="id">${h(c.pw)}</dd></dl><p class="note">Pasásela ahora: cuando cierres este cuadro no se vuelve a mostrar.</p><label for="ct">WhatsApp de ${h(c.nombre)}</label><input id="ct" inputmode="tel" value="${h(c.tel)}" placeholder="11 1234-5678"><div class="acciones"><a class="wa" id="cwa" href="${h(link || '#')}" target="_blank" rel="noopener" ${link ? '' : 'style="opacity:.5"'}>Mandar por WhatsApp</a><a href="#" data-copy="${h(pwMsg(c))}">Copiar mensaje</a><a href="#" id="cclose">Listo, cerrar</a></div></section>` : ''}
  ${fu ? `<section class="panel" style="box-shadow:0 0 0 2px var(--cobalto)"><h3>Nueva contraseña para ${h(fu.nombre || fu.usuario)}</h3><div class="fila"><div><label for="np">Contraseña nueva (mínimo 6)</label><input id="np" minlength="6" autocomplete="off" autocapitalize="none"></div><div class="fijo"><button class="sec" id="npgen">Inventar una</button></div></div><p class="err" id="npe"></p><div class="fila"><div class="fijo"><button id="npok">Guardar contraseña</button></div><div class="fijo"><button class="sec" id="npx">Cancelar</button></div></div></section>` : ''}
  ${ST.perfiles.filter(u => u.pidio_reset).map(u => `<div class="aviso c-nar">${h(u.nombre || u.usuario)} pidió una contraseña nueva ${hace(u.pidio_reset)}. <button class="mini" data-pw="${h(u.id)}">Ponerle una nueva</button></div>`).join('')}
  <section class="panel"><h2>Nuevo usuario</h2><form id="uf"><div class="fila"><div><label for="un">Nombre</label><input id="un" required></div><div><label for="uu">Usuario</label><input id="uu" required autocapitalize="none"></div><div><label for="ur">Rol</label><select id="ur"><option value="operador">Operador</option><option value="admin">Admin</option><option value="cliente">Cliente externo</option></select></div></div>
   <div class="fila" id="ucw" hidden><div><label for="ucl">Empresa (como figura en Cardinal)</label><input id="ucl" list="ucll" placeholder="Hogarshops"><datalist id="ucll">${[...new Set(env().map(e => e.cliente).filter(Boolean))].sort().map(x => `<option value="${h(x)}">`).join('')}</datalist></div></div>
   <div class="fila"><div><label for="um">Mail (opcional, para recuperar solo)</label><input id="um" type="email" autocapitalize="none"></div><div><label for="up">Contraseña (mínimo 6)</label><input id="up" required minlength="6" autocomplete="off" autocapitalize="none"></div><div><label for="utel">WhatsApp (opcional)</label><input id="utel" inputmode="tel"></div></div><p class="err" id="ue"></p><button>Crear usuario</button></form>
   <p class="note" style="margin-top:8px">Un cliente externo solo ve los envíos de su empresa y sus propios reclamos.</p></section>
  <section class="panel scroll"><table class="stack"><thead><tr><th>Usuario</th><th>Nombre</th><th>Rol</th><th>Estado</th><th></th></tr></thead><tbody>${ST.perfiles.map(u => `<tr><td class="id">${h(u.usuario)}</td><td>${h(u.nombre)}${u.cliente_nombre ? `<br><span class="note">${h(u.cliente_nombre)}</span>` : ''}</td><td>${rolTxt(u.rol)}</td><td>${!u.activo ? '<span class="chip c-gris">Inactivo</span>' : u.pidio_reset ? '<span class="chip c-mal">Pidió contraseña</span>' : '<span class="chip c-ok">Activo</span>'}</td><td>${u.id !== ME.id ? `<button class="sec mini" data-pw="${h(u.id)}">Cambiar contraseña</button> <button class="sec mini" data-toggle="${h(u.id)}">${u.activo ? 'Desactivar' : 'Activar'}</button>` : '<a href="#cuenta">Cambiar la mía</a>'}</td></tr>`).join('')}</tbody></table></section>`;
}
function vResp() {
  if (!admin()) return '<p>Solo administradores.</p>';
  return `<h1>Responsables y zonas</h1><section class="panel"><form id="rf"><div class="fila"><div><label for="rn">Nombre</label><input id="rn" required></div><div><label for="rt">Teléfono</label><input id="rt" inputmode="tel"></div></div><label for="rz">Localidades y barrios, separados por coma</label><textarea id="rz" rows="2" placeholder="caballito, almagro, palermo"></textarea><p class="note">Si hay más de una coincidencia, gana la palabra más larga.</p><div class="fila"><div class="fijo"><button>Guardar responsable</button></div><div class="fijo"><button type="button" class="sec" id="rclr">Limpiar</button></div></div></form></section>
  <section class="panel scroll"><table class="stack"><thead><tr><th>Nombre</th><th>Teléfono</th><th>Zonas</th><th></th></tr></thead><tbody>${ST.resp.map(r => `<tr><td>${h(r.nombre)}</td><td>${h(r.tel)}</td><td>${h((r.zonas || []).join(', '))}</td><td><button class="sec mini" data-redit="${r.id}">Editar</button> <button class="sec mini" data-rdel="${r.id}">Borrar</button></td></tr>`).join('')}</tbody></table></section>`;
}
function vReglas() {
  if (!admin()) return '<p>Solo administradores.</p>';
  const sinRegla = [...new Set(env().filter(e => e.categoria === 'Estado nuevo: revisar').map(e => e.estado + ' (' + (e.tipo || '*') + ')'))];
  return `<h1>Reglas de estados</h1><p class="note" style="max-width:72ch">Para cada estado de Cardinal, y si hace falta para cada tipo, decís en qué situación queda el envío y si sigue abierto. La regla del tipo exacto gana sobre la general (*): así una inversa "Entregado" sigue abierta hasta que vuelve al depósito.</p>
  ${sinRegla.length ? `<div class="aviso c-nar">Llegaron de Cardinal estados sin regla: ${sinRegla.map(h).join(', ')}.</div>` : ''}
  <section class="panel"><h2>Agregar o cambiar una regla</h2><form id="gf"><div class="fila"><div><label for="ge1">Estado de Cardinal</label><input id="ge1" required list="gel"><datalist id="gel">${[...new Set(env().map(e => e.estado))].map(s => `<option value="${h(s)}">`).join('')}</datalist></div><div><label for="ge2">Tipo (* es cualquiera)</label><input id="ge2" value="*" list="gtl"><datalist id="gtl">${['*', 'Normal', 'Flex', 'Inversa', 'Retiro', 'Cambio', 'Particular'].map(s => `<option value="${s}">`).join('')}</datalist></div><div><label for="ge3">Situación</label><input id="ge3" required list="gcl"><datalist id="gcl">${CATS().map(c => `<option value="${h(c)}">`).join('')}</datalist></div><div><label for="ge4">¿Sigue abierto?</label><select id="ge4"><option value="1">Sí, hay que seguirlo</option><option value="0">No, queda cerrado</option></select></div></div><label for="ge5">Qué hay que hacer</label><input id="ge5"><p class="err" id="gerr"></p><div class="fila"><div class="fijo"><button>Guardar regla</button></div><div class="fijo"><button type="button" class="sec" id="recalc">Aplicar las reglas a los envíos cargados</button></div></div></form></section>
  <section class="panel scroll"><table class="stack"><thead><tr><th>Estado</th><th>Tipo</th><th>Situación</th><th>Abierto</th><th>Qué hacer</th><th></th></tr></thead><tbody>${ST.reglas.map(r => `<tr><td>${h(r.estado)}</td><td>${h(r.tipo)}</td><td>${h(r.categoria)}</td><td>${r.abierto ? '<span class="chip c-azul">Abierto</span>' : '<span class="chip c-ok">Cerrado</span>'}</td><td>${h(r.accion)}</td><td><button class="sec mini" data-gedit="${r.id}">Editar</button> <button class="sec mini" data-gdel="${r.id}">Borrar</button></td></tr>`).join('')}</tbody></table></section>`;
}
function vImportar() {
  return `<h1>Importar Cardinal</h1><section class="panel" style="max-width:820px"><p>Subí uno o varios CSV exportados de Cardinal. La base agrega lo nuevo, actualiza lo que ya estaba sin borrar lo que cargó el equipo, y aplica las <a href="#reglas">reglas de estados</a>.</p>
  <ul class="note"><li>Un Entregado normal que no seguíamos no se carga.</li><li>Un Entregado de inversa, retiro o cambio queda abierto hasta que vuelve al depósito.</li><li>Lo que cambió en Cardinal figura en Movimientos como "Cardinal".</li></ul>
  <label class="chk" style="border:0;padding-left:0"><input type="checkbox" id="icomp"><span><b>Estos archivos traen todos los estados del día.</b><br><span class="note">Lo que estaba abierto acá y no vino pasa a "${SALIO}". Si bajaste solo algunos estados, no lo marques.</span></span></label>
  <label for="if">Archivos CSV</label><input id="if" type="file" accept=".csv,text/csv" multiple><div class="prog" style="margin-top:14px"><i id="ip" style="width:${IMP.pct}%"></i></div><p id="im" class="note">${h(IMP.msg)}</p></section>
  ${ST.ultImp ? `<p class="note">Última importación ${hora(ST.ultImp.ts)} por ${h(ST.ultImp.usuario)}: ${ST.ultImp.nuevos} nuevos, ${ST.ultImp.actualizados} actualizados, ${ST.ultImp.cambios_estado} cambios de estado${ST.ultImp.completo ? `, ${ST.ultImp.salieron} salieron de Cardinal` : ''}.</p>` : ''}`;
}
function vExportar() { return `<h1>Exportar</h1><section class="panel"><p>Descargá los envíos cargados (abiertos y movidos en los últimos 14 días) como CSV para Excel o Google Sheets.</p><button id="xdl">Descargar CSV</button></section>` }

/* =============== render y rutas =============== */
function render() {
  const app = $('#app');
  if (!CFG.SUPABASE_URL || CFG.SUPABASE_URL.includes('TU-PROYECTO')) { app.innerHTML = '<main><h1>Falta configurar</h1><p>Completá <b>config.js</b> con la URL y la clave publicable de tu proyecto de Supabase. Los pasos están en LEEME.md.</p></main>'; return }
  if (!SES || RECOVERY) { if (!$('#lf') && !$('#pf2') && !$('#rcv')) app.innerHTML = loginView(); return }
  if (!ME) { app.innerHTML = '<main><h1>Operaciones</h1><p class="note">Cargando tus datos…</p></main>'; return }
  groups();
  const V = staff() ? { inicio: vInicio, envios: vEnvios, reclamos: vReclamos, 'nuevo-reclamo': vNuevoReclamo, ticket: vTicket, equipo: vEquipo, devoluciones: vDevoluciones, particulares: vParticulares, movimientos: vMov, mas: vMas, cuenta: vCuenta, usuarios: vUsuarios, responsables: vResp, reglas: vReglas, importar: vImportar, exportar: vExportar }
                    : { inicio: vInicio, envios: vEnvios, reclamos: vReclamos, 'nuevo-reclamo': vNuevoReclamo, ticket: vTicket, mas: vMas, cuenta: vCuenta };
  const fn = V[VIEW] || vInicio;
  const y = scrollY, a = document.activeElement, fid = a?.id, pos = a?.selectionStart, dy = document.querySelector('.cajon>div')?.scrollTop;
  app.innerHTML = shell(fn()) + (DLG ? detail(DLG) : ''); scrollTo(0, y);
  if (dy != null && DLG) { const d = document.querySelector('.cajon>div'); if (d) d.scrollTop = dy }
  if (fid && ['fq', 'mq', 'tq', 'bq'].includes(fid)) { const el = document.getElementById(fid); if (el) { el.focus(); try { el.setSelectionRange(pos, pos) } catch (e) {} } }
}
let PEND = false;
function soft() { const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.closest('main,.cajon,.login') && !['fq', 'mq', 'tq', 'bq'].includes(a.id)) { PEND = true; return } if (FOTOS.length && (VIEW === 'ticket' || VIEW === 'nuevo-reclamo')) { PEND = true; return } render() }
document.addEventListener('focusout', () => { if (PEND) setTimeout(() => { const a = document.activeElement; if (!(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) && !FOTOS.length) { PEND = false; render() } }, 150) });
function irA(link) { if (!link) return; if (location.hash === link) route(true); else location.hash = link }
function route(nav) {
  const [v, p] = (location.hash.slice(1) || 'inicio').split('/'); const prev = VIEW; VIEW = v; PARAM = p ? decodeURIComponent(p) : ''; DLG = null; if (nav) NOTIFS = false;
  if (v !== prev) { SEL.clear(); window.scrollTo(0, 0) }
  if (v === 'ticket') { TKDATA = null; openTicket(PARAM) }
  if (v === 'nuevo-reclamo' || v === 'ticket') FOTOS = [];
  if (v === 'movimientos') loadMovs();
  if (v === 'envio') { VIEW = 'envios'; openDetail(PARAM); return }
  render();
}
addEventListener('hashchange', () => route(true));
async function marcarLeidas(ids) { if (!ids.length) return; for (const n of ST.notifs) if (ids.includes(n.id)) n.leida = true; await sb.from('notificaciones').update({ leida: true }).in('id', ids); render() }

/* =============== CSV Cardinal =============== */
function parseCSV(t) {
  t = t.replace(/^﻿/, ''); const first = t.split('\n')[0]; const d = first.split(';').length >= first.split(',').length ? ';' : ',';
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c } else if (c === '"') q = true; else if (c === d) { row.push(f); f = '' } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); f = ''; if (row.some(x => x !== '')) rows.push(row); row = [] } else f += c }
  if (f || row.length) { row.push(f); rows.push(row) } const hd = rows.shift() || []; return rows.map(r => Object.fromEntries(hd.map((k, i) => [k.trim(), (r[i] || '').trim()])));
}
const setImp = (pct, msg, bar = '#ip', txt = '#im') => { IMP = { pct, msg }; const b = $(bar), m = $(txt); if (b) b.style.width = pct + '%'; if (m) m.textContent = msg };
async function importFiles(files) {
  const completo = !!$('#icomp')?.checked; files.sort((a, b) => a.name.localeCompare(b.name));
  const map = new Map(); let total = 0; for (const f of files) for (const r of parseCSV(await f.text())) { total++; if (r.internalID) map.set(r.internalID, r) }
  const rows = [...map.values()]; if (!rows.length) { setImp(0, 'No encontré filas con internalID en esos archivos.'); return }
  setImp(2, 'Preparando…');
  const { data: imp, error } = await sb.rpc('iniciar_importacion', { p_archivos: files.map(f => f.name), p_completo: completo }); if (error) { setImp(0, errMsg(error)); return }
  for (let i = 0; i < rows.length; i += 300) { const { error: e2 } = await sb.rpc('importar_lote', { p_imp: imp, p_filas: rows.slice(i, i + 300) }); if (e2) { setImp(IMP.pct, 'Error: ' + errMsg(e2) + '. Podés volver a importar: no duplica.'); return } setImp(Math.round(5 + 90 * Math.min(rows.length, i + 300) / rows.length), `Guardando ${Math.min(rows.length, i + 300)} de ${rows.length}…`) }
  const { data: fin, error: e3 } = await sb.rpc('finalizar_importacion', { p_imp: imp }); if (e3) { setImp(95, 'Error al terminar: ' + errMsg(e3)); return }
  await loadAll();
  setImp(100, `Listo: ${fin.nuevos} nuevos y ${fin.actualizados} actualizados (${fin.cambios_estado} cambiaron de estado en Cardinal). ${fin.ignorados} cerrados que no seguíamos no se cargaron.${fin.unificados ? ` ${fin.unificados} se unieron con fichas anteriores.` : ''}${fin.completo ? ` ${fin.salieron} abiertos no vinieron y quedaron en "${SALIO}".` : ''}${total - rows.length ? ` ${total - rows.length} filas repetidas entre archivos se unificaron.` : ''}`);
  render();
}

/* =============== eventos de la interfaz =============== */
const val = id => ($('#' + id)?.value || '').trim();
async function adminCall(body) { const { data, error } = await sb.functions.invoke('admin-usuarios', { body }); const err = error ? (await error.context?.json?.().catch(() => null))?.error || errMsg(error) : data?.error; if (err) toast(err, 1); return !err }
document.addEventListener('submit', async ev => {
  const id = ev.target.id; ev.preventDefault(); const btn = ev.target.querySelector('button:not([type=button])'); const lock = () => btn && (btn.disabled = true), unlock = () => btn && (btn.disabled = false);
  if (id === 'lf') { lock(); const email = await emailDe(val('lu')); const { error } = email ? await sb.auth.signInWithPassword({ email, password: $('#lp').value }) : { error: 1 }; if (error) { $('#le').textContent = 'Usuario o contraseña incorrectos, o el usuario está desactivado.'; unlock() } return }
  if (id === 'pf2') { lock(); const u = val('pu'); await sb.rpc('pedir_reset', { u }); const email = await emailDe(u); if (email && !email.endsWith('@usuarios.local')) await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); $('#pe2').className = 'ok'; $('#pe2').textContent = 'Listo. Si tu usuario tiene mail, revisá el correo (y el spam). La administración ya ve tu pedido.'; return }
  if (id === 'rcv') { if ($('#r1').value !== $('#r2').value) { $('#re').textContent = 'Las contraseñas no coinciden.'; return } lock(); const { error } = await sb.auth.updateUser({ password: $('#r1').value }); if (error) { $('#re').textContent = errMsg(error); unlock(); return } await sb.from('perfiles').update({ pidio_reset: null }).eq('id', SES.user.id); RECOVERY = false; history.replaceState(null, '', location.pathname + '#inicio'); await start(); return }
  if (id === 'bf') { F = { q: val('bq'), resp: '', origen: '', cat: '', alerta: false, gest: '' }; if (VIEW !== 'envios') location.hash = 'envios'; else render(); return }
  if (id === 'pwf') { const e = $('#pwe'); if ($('#p1').value !== $('#p2').value) { e.textContent = 'Las contraseñas nuevas no coinciden.'; return } lock(); const { error: e1 } = await sb.auth.signInWithPassword({ email: ME.email, password: $('#p0').value }); if (e1) { e.textContent = 'La contraseña actual no es correcta.'; unlock(); return } const { error } = await sb.auth.updateUser({ password: $('#p1').value }); if (error) { e.textContent = errMsg(error); unlock(); return } e.className = 'ok'; e.textContent = 'Contraseña cambiada.'; ev.target.reset(); unlock(); return }
  if (id === 'pasef') { const hice = val('ph'), falta = val('pf'); if (!hice && !falta) { $('#pe').textContent = 'Escribí qué hiciste o qué falta.'; return } lock(); const para = val('pp') || null;
    const { data, error } = await sb.from('pases').insert({ para, hice, pendiente: falta }).select().single(); if (error) { $('#pe').textContent = errMsg(error); unlock(); return }
    if ($('#ptar')?.checked && falta) { const lineas = falta.split('\n').map(x => x.replace(/^[-•*\s]+/, '').trim()).filter(Boolean); if (lineas.length) await sb.from('tareas').insert(lineas.map(titulo => ({ titulo: titulo.slice(0, 200), para, pase_id: data.id }))) }
    ST.pases.unshift(data); toast('Pase de turno guardado. Ya le llegó el aviso.'); ev.target.reset(); unlock(); render(); return }
  if (id === 'taf') { lock(); const { error } = await sb.from('tareas').insert({ titulo: val('tat'), para: val('tap') || null, vence: val('tav') || null, envio_id: val('tae') || null, detalle: val('tad') }); if (error) { $('#tae2').textContent = errMsg(error).includes('foreign') ? 'Ese ID de envío no existe.' : errMsg(error); unlock(); return } toast('Tarea creada.'); ev.target.reset(); unlock(); return }
  if (id === 'tkf') { lock(); const ref = val('nenv'); const envio = ST.envios.get(ref) || env().find(e => e.ext && e.ext === ref);
    const body = { tipo: val('nt'), titulo: val('nti'), descripcion: val('nde'), envio_id: envio?.id || null, referencia: envio ? '' : ref, prioridad: val('npr') };
    if (staff()) Object.assign(body, { cliente: val('ncli') || envio?.cliente || '', canal: val('ncan'), asignado: val('nas') || null });
    const { data, error } = await sb.from('tickets').insert(body).select().single(); if (error) { $('#ne').textContent = errMsg(error); unlock(); return }
    try { if (FOTOS.length) { const paths = await subirFotos(data.id, FOTOS); await sb.from('ticket_mensajes').insert({ ticket_id: data.id, texto: 'Fotos del reclamo', fotos: paths }) } } catch (e) { toast('El reclamo se creó, pero no se pudieron subir las fotos: ' + errMsg(e), 1) }
    FOTOS = []; upsert(ST.tickets, data); location.hash = 'ticket/' + data.id; return }
  if (id === 'mf') { const texto = val('mt'); if (!texto && !FOTOS.length) { $('#me').textContent = 'Escribí algo o adjuntá una foto.'; return } lock(); const tid = Number(PARAM);
    try { const fotos = FOTOS.length ? await subirFotos(tid, FOTOS) : []; const { error } = await sb.from('ticket_mensajes').insert({ ticket_id: tid, texto, fotos, interno: !!$('#mint')?.checked }); if (error) throw error; FOTOS = []; PEND = false; document.activeElement?.blur(); await openTicket(PARAM, true) } catch (e) { $('#me').textContent = errMsg(e); unlock() } return }
  if (id === 'uf') { lock(); const b = { accion: 'crear', nombre: val('un'), usuario: val('uu'), email: val('um'), rol: val('ur'), password: $('#up').value, tel: val('utel'), cliente_nombre: val('ucl') };
    const { data, error } = await sb.functions.invoke('admin-usuarios', { body: b }); const err = error ? (await error.context?.json?.().catch(() => null))?.error || errMsg(error) : data?.error;
    if (err) { $('#ue').textContent = err; unlock(); return } BOX = { usuario: b.usuario.toLowerCase().replace(/\s+/g, ''), nombre: b.nombre, tel: b.tel, pw: b.password, tipo: 'alta' }; ev.target.reset(); unlock(); render(); scrollTo(0, 0); return }
  if (id === 'rf') { lock(); const body = { nombre: val('rn'), tel: val('rt'), zonas: val('rz').split(/[,;\n]+/).map(norm).filter(Boolean) }; const rid = ev.target.dataset.id;
    const { error } = rid ? await sb.from('responsables').update(body).eq('id', rid) : await sb.from('responsables').insert(body); if (error) toast(errMsg(error), 1); else toast('Responsable guardado.'); ev.target.reset(); delete ev.target.dataset.id; unlock(); return }
  if (id === 'gf') { lock(); const body = { estado: val('ge1'), tipo: val('ge2') || '*', categoria: val('ge3'), abierto: val('ge4') === '1', accion: val('ge5') };
    const { error } = await sb.from('reglas').upsert(body, { onConflict: 'estado,tipo' }); if (error) { $('#gerr').textContent = errMsg(error); unlock(); return } const { data } = await sb.from('reglas').select('*').order('estado'); ST.reglas = data || []; unlock(); toast('Regla guardada. Tocá "Aplicar las reglas" para recalcular lo cargado.'); render(); return }
});
document.addEventListener('click', async ev => {
  if (ev.target.id === 'cajon') { DLG = null; render(); return }
  if (ev.target.classList?.contains('visor')) { ev.target.remove(); return }
  if (NOTIFS && !ev.target.closest('.notifs,#bell')) { NOTIFS = false; render() }
  const t = ev.target.closest('[data-notif],[data-pw],[data-lmode],[data-res],[data-open],[data-copy],[data-cat],[data-resp],[data-gest],[data-toggle],[data-redit],[data-rdel],[data-gedit],[data-gdel],[data-hecha],[data-reabrir],[data-tk],[data-ver],[data-etapa],[data-reclamar],button,a'); if (!t) return;
  if (t.id === 'out') { await sb.auth.signOut(); return }
  if (t.id === 'bell') { NOTIFS = !NOTIFS; render(); return }
  if (t.dataset.notif) { const n = ST.notifs.find(x => String(x.id) === t.dataset.notif); NOTIFS = false; if (n && !n.leida) marcarLeidas([n.id]); return }
  if (t.id === 'nall') { marcarLeidas(ST.notifs.filter(n => !n.leida).map(n => n.id)); return }
  if (t.id === 'nperm' || t.id === 'nperm2') { ev.preventDefault(); try { await Notification.requestPermission() } catch (e) {} render(); return }
  if (t.dataset.lmode) { ev.preventDefault(); LMODE = t.dataset.lmode; $('#app').innerHTML = loginView(); return }
  if (t.dataset.reclamar) { PARAM = t.dataset.reclamar; DLG = null; ev.preventDefault(); history.pushState(null, '', '#nuevo-reclamo'); VIEW = 'nuevo-reclamo'; FOTOS = []; render(); scrollTo(0, 0); return }
  if (t.dataset.open) { ev.preventDefault(); openDetail(t.dataset.open); return }
  if (t.id === 'dx') { DLG = null; render(); return }
  if (t.dataset.ver) { const v = document.createElement('div'); v.className = 'visor'; v.innerHTML = `<img src="${h(t.dataset.ver)}" alt="Foto ampliada">`; document.body.appendChild(v); return }
  if (t.dataset.copy !== undefined) { ev.preventDefault(); try { await navigator.clipboard.writeText(t.dataset.copy); t.textContent = 'Copiado' } catch (e) { t.textContent = 'No se pudo copiar' } return }
  if (t.dataset.cat) F = { q: '', resp: '', origen: '', cat: t.dataset.cat, alerta: false, gest: '' };
  if (t.dataset.resp) F = { q: '', resp: t.dataset.resp, origen: '', cat: '__abiertos', alerta: false, gest: '' };
  if (t.dataset.gest) F = { q: '', resp: '', origen: '', cat: '__abiertos', alerta: false, gest: t.dataset.gest };
  if (t.id === 'fqx') { ev.preventDefault(); F.q = ''; render(); return }
  if (t.dataset.tk) { TK.estado = t.dataset.tk; render(); return }
  if (t.dataset.res) { DRES = DRES === t.dataset.res ? '' : t.dataset.res; for (const b of document.querySelectorAll('#chips button')) b.classList.toggle('on', b.dataset.res === DRES); return }
  if (t.id === 'gsave') { const e = ST.envios.get(DLG); const a = val('ga'), txt = val('gn'); if (!DRES && !txt && a === (e.asignado || '')) { $('#ge').textContent = 'Elegí qué pasó, escribí una nota o cambiá quién lo tiene.'; return }
    t.disabled = true; t.textContent = 'Guardando…'; const { error } = await sb.rpc('registrar_gestion', { p_envio: DLG, p_resultado: DRES, p_canal: val('gc'), p_quien: val('gq'), p_texto: txt, p_asignado: a === (e.asignado || '') ? null : a });
    if (error) { t.disabled = false; t.textContent = 'Guardar gestión'; $('#ge').textContent = 'No se pudo guardar: ' + errMsg(error); return } toast('Gestión guardada.'); document.activeElement?.blur(); PEND = false; openDetail(DLG, true); return }
  if (t.dataset.hecha || t.dataset.reabrir) { t.disabled = true; const { error } = await sb.from('tareas').update({ hecha: t.dataset.hecha ? new Date().toISOString() : null }).eq('id', t.dataset.hecha || t.dataset.reabrir); if (error) toast(errMsg(error), 1); return }
  if (t.dataset.etapa) { const ids = [...SEL]; if (!ids.length) return; t.disabled = true; const { error } = await sb.rpc('cerrar_envios', { p_ids: ids, p_resultado: t.dataset.etapa }); if (error) toast(errMsg(error), 1); else toast(`${ids.length} paquete(s): ${t.dataset.etapa}.`); SEL.clear(); render(); return }
  if (t.id === 'cerrarSalio') { t.disabled = true; const { error } = await sb.rpc('cerrar_envios', { p_ids: filtered().map(e => e.id), p_resultado: 'Cerrado OK' }); if (error) toast(errMsg(error), 1); return }
  if (t.id === 'tsave') { t.disabled = true; const tk = TKDATA.t; const ref = val('tenv'); const envio = ref ? (ST.envios.get(ref) || env().find(e => e.ext === ref)) : null; if (ref && !envio) { $('#tge').textContent = 'No encuentro ese envío.'; t.disabled = false; return }
    const { error } = await sb.from('tickets').update({ estado: val('te'), asignado: val('ta') || null, prioridad: val('tp'), envio_id: envio?.id || null }).eq('id', tk.id); if (error) { $('#tge').textContent = errMsg(error); t.disabled = false; return } toast('Cambios guardados.'); openTicket(PARAM, true); return }
  if (t.id === 'mgo') { M.q = val('mq'); loadMovs(); return }
  if (t.id === 'xdl') { const cols = ['id', 'ext', 'fecha', 'cliente', 'tipo', 'tipo_cliente', 'chofer', 'dir', 'loc', 'cp', 'estado', 'categoria', 'abierto', 'asignado', 'resultado', 'gestion_por', 'gestion_ts', 'cerrado_cardinal', 'nota']; const csv = '﻿' + [cols.join(';'), ...env().map(e => cols.map(c => '"' + String(e[c] ?? '').replace(/"/g, '""') + '"').join(';'))].join('\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = 'envios-' + today() + '.csv'; a.click(); return }
  if (t.id === 'xplant') { plantilla(); return }
  if (t.id === 'xcancel') { XL = null; IMP = { pct: 0, msg: '' }; render(); return }
  if (t.id === 'xgo') { t.disabled = true; const filas = XL.rows.map(mapRow).filter(r => r.id_cliente || r.dir); const columnas = {}; for (const [k] of CAMPOS) if (XL.map[k] !== '' && XL.map[k] != null) columnas[k] = XL.head[XL.map[k]];
    await sb.from('mapeos').upsert({ cliente: XL.cliente, columnas, actualizado: new Date().toISOString() }); let tot = { nuevos: 0, en_cardinal: 0, actualizados: 0 };
    for (let i = 0; i < filas.length; i += 300) { const { data, error } = await sb.rpc('importar_excel_cliente', { p_cliente: XL.cliente, p_filas: filas.slice(i, i + 300) }); if (error) { setImp(IMP.pct, 'Error: ' + errMsg(error), '#xp', '#xm'); t.disabled = false; return } for (const k in tot) tot[k] += data[k]; setImp(Math.round(100 * Math.min(filas.length, i + 300) / filas.length), `Cargando ${Math.min(filas.length, i + 300)} de ${filas.length}…`, '#xp', '#xm') }
    await loadAll(); XL = null; IMP = { pct: 0, msg: '' }; toast(`Listo: ${tot.nuevos} particulares nuevos, ${tot.en_cardinal} ya estaban en Cardinal, ${tot.actualizados} actualizados.`); render(); return }
  if (t.id === 'pcerrar' || t.id === 'pabrir') { const ids = [...SEL]; t.disabled = true; const { data, error } = await sb.rpc('marcar_cerrado_cardinal', { p_ids: ids, p_cerrado: t.id === 'pcerrar' }); if (error) toast(errMsg(error), 1); else toast(`${data} pedido(s) ${t.id === 'pcerrar' ? 'marcados como cerrados' : 'desmarcados'} en Cardinal.`); SEL.clear(); return }
  if (t.dataset.pw) { PWFORM = t.dataset.pw; BOX = null; render(); scrollTo(0, 0); return }
  if (t.id === 'npx') { PWFORM = null; render(); return }
  if (t.id === 'npgen') { const w = ['casa', 'moto', 'ruta', 'paquete', 'zona', 'depo', 'mate', 'sol', 'norte', 'sur']; const r = crypto.getRandomValues(new Uint32Array(2)); $('#np').value = w[r[0] % w.length] + (1000 + r[1] % 9000); return }
  if (t.id === 'npok') { const pw = $('#np').value; if (pw.length < 6) { $('#npe').textContent = 'Mínimo 6 caracteres.'; return } const u = ST.perfiles.find(x => x.id === PWFORM); t.disabled = true; if (await adminCall({ accion: 'cambiar_password', id: u.id, password: pw })) { BOX = { usuario: u.usuario, nombre: u.nombre || u.usuario, tel: u.tel || '', pw, tipo: 'reset' }; PWFORM = null; render(); scrollTo(0, 0) } else t.disabled = false; return }
  if (t.id === 'cclose') { ev.preventDefault(); BOX = null; render(); return }
  if (t.dataset.toggle) { const u = ST.perfiles.find(x => x.id === t.dataset.toggle); t.disabled = true; await adminCall({ accion: 'activar', id: u.id, activo: !u.activo }); return }
  if (t.dataset.redit) { const r = ST.resp.find(x => String(x.id) === t.dataset.redit); $('#rn').value = r.nombre; $('#rt').value = r.tel || ''; $('#rz').value = (r.zonas || []).join(', '); $('#rf').dataset.id = r.id; scrollTo(0, 0); return }
  if (t.id === 'rclr') { $('#rf').reset(); delete $('#rf').dataset.id; return }
  if (t.dataset.rdel) { if (t.textContent !== '¿Seguro?') { t.textContent = '¿Seguro?'; return } const { error } = await sb.from('responsables').delete().eq('id', t.dataset.rdel); if (error) toast(errMsg(error), 1); return }
  if (t.dataset.gedit) { const r = ST.reglas.find(x => String(x.id) === t.dataset.gedit); $('#ge1').value = r.estado; $('#ge2').value = r.tipo; $('#ge3').value = r.categoria; $('#ge4').value = r.abierto ? '1' : '0'; $('#ge5').value = r.accion || ''; scrollTo(0, 0); return }
  if (t.dataset.gdel) { if (t.textContent !== '¿Seguro?') { t.textContent = '¿Seguro?'; return } const { error } = await sb.from('reglas').delete().eq('id', t.dataset.gdel); if (error) toast(errMsg(error), 1); const { data } = await sb.from('reglas').select('*').order('estado'); ST.reglas = data || []; render(); return }
  if (t.id === 'recalc') { t.disabled = true; t.textContent = 'Aplicando…'; const { data, error } = await sb.rpc('recalcular_categorias'); if (error) toast(errMsg(error), 1); else { await loadAll(); toast(`Listo: ${data} envíos recalculados.`); render() } return }
});
document.addEventListener('change', async ev => {
  const t = ev.target;
  if (t.id === 'fr') { F.resp = t.value; render() } if (t.id === 'fo') { F.origen = t.value; render() } if (t.id === 'fc') { F.cat = t.value; render() } if (t.id === 'fa') { F.alerta = t.checked; render() } if (t.id === 'fg') { F.gest = t.value; render() }
  if (t.id === 'mp') { M.per = t.value; loadMovs() } if (t.id === 'mu') { M.por = t.value; loadMovs() } if (t.id === 'mt2') { M.tipo = t.value; loadMovs() }
  if (t.id === 'tt') { TK.tipo = t.value; render() } if (t.id === 'tmio') { TK.mio = t.checked; render() }
  if (t.id === 'dvc') { DEV.cliente = t.value; SEL.clear(); render() }
  if (t.id === 'pcli') { PART.cliente = t.value; SEL.clear(); render() } if (t.id === 'pver') { PART.ver = t.value; SEL.clear(); render() }
  if (t.id === 'psall') { const l = env().filter(e => (e.origen || []).includes('excel') && (!PART.cliente || e.cliente === PART.cliente) && (PART.ver === 'todos' || (PART.ver === 'falta' ? !e.cerrado_cardinal : !!e.cerrado_cardinal))); for (const e of l) t.checked ? SEL.add(e.id) : SEL.delete(e.id); render() }
  if (t.dataset.sel) { t.checked ? SEL.add(t.dataset.sel) : SEL.delete(t.dataset.sel); render() }
  if (t.dataset.map != null && XL) { XL.map[t.dataset.map] = t.value === '' ? '' : Number(t.value); render() }
  if (t.id === 'ur') { const w = $('#ucw'); if (w) w.hidden = t.value !== 'cliente' }
  if (t.id === 'xfile' && t.files.length) { const cli = val('xcli'); if (!cli) { $('#xe').textContent = 'Primero escribí de qué cliente es el Excel.'; t.value = ''; return } leerExcel(t.files[0], cli); t.value = '' }
  if (t.id === 'if' && t.files.length) { importFiles([...t.files]); t.value = '' }
  if ((t.id === 'nfo' || t.id === 'mfo') && t.files.length) { FOTOS = FOTOS.concat([...t.files]).slice(0, 8); const box = $(t.id === 'nfo' ? '#nprev' : '#mprev'); if (box) box.innerHTML = FOTOS.map(f => `<img src="${URL.createObjectURL(f)}" alt="">`).join(''); t.value = '' }
});
let qt; document.addEventListener('input', ev => {
  const id = ev.target.id;
  if (id === 'fq') { clearTimeout(qt); qt = setTimeout(() => { F.q = ev.target.value; render() }, 250) }
  if (id === 'tq') { clearTimeout(qt); qt = setTimeout(() => { TK.q = ev.target.value; render() }, 250) }
  if (id === 'ct' && BOX) { const l = wa(ev.target.value, pwMsg(BOX)); const a = $('#cwa'); if (a) { a.href = l || '#'; a.style.opacity = l ? 1 : .5 } }
});
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') { if (document.querySelector('.visor')) document.querySelector('.visor').remove(); else if (NOTIFS) { NOTIFS = false; render() } else if (DLG) { DLG = null; render() } } if (ev.key === 'Enter' && ev.target.id === 'mq') { M.q = ev.target.value; loadMovs() } });

/* =============== arranque =============== */
async function start() {
  const { data } = await sb.from('perfiles').select('*').eq('id', SES.user.id).maybeSingle();
  if (!data || !data.activo) { await sb.auth.signOut(); return }
  ME = data; render();
  try { await loadAll() } catch (e) { toast('No se pudieron cargar los datos: ' + errMsg(e), 1) }
  if (staff()) { const { data: n } = await sb.rpc('generar_recordatorios'); if (n) { const { data: nn } = await sb.from('notificaciones').select('*').order('ts', { ascending: false }).limit(60); ST.notifs = nn || ST.notifs } }
  sb.from('perfiles').update({ ultimo_ingreso: new Date().toISOString() }).eq('id', ME.id).then(() => {});
  if (!window.__rt) { window.__rt = 1; realtime() }
  route();
}
sb.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') { SES = session; RECOVERY = true; $('#app').innerHTML = ''; render(); return }
  const prev = SES?.user?.id; SES = session;
  if (!session) { try { sb.removeAllChannels() } catch (e) {} window.__rt = 0; ME = null; LMODE = 'login'; DLG = null; BOX = null; PWFORM = null; XL = null; NOTIFS = false; history.replaceState(null, '', location.pathname); $('#app').innerHTML = ''; render(); return }
  if (!RECOVERY && session.user.id !== prev) setTimeout(start, 0);
});
render();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
