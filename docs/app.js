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
const ST = { envios: new Map(), resp: [], reps: [], reglas: [], perfiles: [], eventos: [], ultImp: null, tickets: [], tareas: [], pases: [], notifs: [], online: false, urls: {} };
let SES = null, ME = null, VIEW = 'inicio', PARAM = '', DLG = null, DLGEV = [], DRES = '', RECOVERY = false, NOTIFS = false, LMODE = 'login';
let F = { q: '', resp: '', origen: '', cat: '__abiertos', alerta: false, gest: '' }, M = { per: 'hoy', por: '', tipo: '', q: '' }, MOVS = [];
let TK = { estado: 'abiertos', tipo: '', mio: false, q: '' }, TKDATA = null, FOTOS = [], SEL = new Set(), IMP = { pct: 0, msg: '' }, BOX = null, PWFORM = null;
let XL = null, PART = { cliente: '', ver: 'falta' }, DEV = { cliente: '' };
let IMPN = null, IMPV = null, DMAS = false, DGA = false, IMPQ = null, ET = [], ETG = { firma: '', depo: false, guardando: false }, CF = { q: '', resp: '', dias: '', foto: '', cli: '' }, RC = { ver: 'rep', tipo: '', cuando: 'hasta_hoy' }, JM = null, JF = [], JN = '', DLGJ = [];
const staff = () => ME && ['admin', 'operador'].includes(ME.rol);
const admin = () => ME?.rol === 'admin';
const cliente = () => ME?.rol === 'cliente';
const yoNombre = () => ME?.nombre || ME?.usuario || '';

/* =============== vocabulario =============== */
const RES = ['Entregado','Se entrega hoy','Reprogramado','Ingresó a depo','Lista para devolver','Rendido al vendedor','Lo tiene el chofer','No lo tiene','Sigue en la tienda','Sin respuesta','Escalar a encargada','Perdido o siniestro','Cerrado OK'];
const RESC = {'Sigue en la tienda':'c-gris','Entregado':'c-ok','Recuperado en depo':'c-ok','Ingresó a depo':'c-ok','Rendido al vendedor':'c-ok','Cerrado OK':'c-ok','Se entrega hoy':'c-ok','Lista para devolver':'c-vio','Lo tiene el chofer':'c-azul','En depo':'c-azul','Reprogramado':'c-nar','No lo tiene':'c-mal','Sin respuesta':'c-mal','Escalar a encargada':'c-mal','Perdido o siniestro':'c-mal'};
const PC = { ALTA: 'c-mal', MEDIA: 'c-nar', NORMAL: 'c-azul', OK: 'c-ok' };
const estC = s => ({'Entregado':'c-ok','Devuelto':'c-ok','Pedido Cancelado':'c-mal','Reprogramado':'c-nar','Primera Visita':'c-nar','Entrega diferida':'c-nar','Devolución':'c-nar','En Reparto':'c-azul','Asignado':'c-azul','API':'c-vio','En Proceso':'c-vio','Cargado por cliente':'c-vio'})[s] || 'c-gris';
const ORIG = { cardinal: 'Cardinal', manual: 'Cambio manual', salida: 'Salida', etiqueta: 'Etiqueta', reclamo: 'Consulta', unificado: 'Unificación', sistema: 'Sistema', usuarios: 'Usuarios' };
const DCOL = { reclamo: 'var(--precintoF)', manual: 'var(--cobalto)', salida: 'var(--cobalto)', cardinal: 'var(--gris)', unificado: 'var(--violeta)', sistema: 'var(--gris)', usuarios: 'var(--violeta)' };
const TT = { reclamo: 'Reclamo', cancelacion: 'Cancelación', devolucion: 'Devolución', cambio: 'Cambio / inversa', faltante: 'Faltante', danado: 'Llegó dañado', otro: 'Otro' };
const TE = { nuevo: ['Nuevo', 'c-nar'], en_curso: ['En curso', 'c-azul'], esperando: ['Esperando respuesta', 'c-vio'], resuelto: ['Resuelto', 'c-ok'], cerrado: ['Cerrado', 'c-gris'] };
const TP = { baja: 'c-gris', normal: 'c-azul', alta: 'c-nar', urgente: 'c-mal' };
const SALIO = 'Se cerró en Cardinal: confirmar';
// cómo se muestran algunos resultados (el valor guardado no cambia)
const RES1 = ['Lo tiene el chofer', 'Se entrega hoy', 'Reprogramado', 'Sin respuesta', 'Entregado', 'Ingresó a depo'];
const RESL = { 'Ingresó a depo': 'En el depósito', 'En depo': 'En el depósito', 'Recuperado en depo': 'En el depósito', 'Rendido al vendedor': 'Devuelto a la tienda' };
const resTxt = r => RESL[r] || r;
const CIERRA = ['Entregado', 'Rendido al vendedor', 'Cerrado OK', 'Perdido o siniestro'];
const PIDE = [...CIERRA, 'Ingresó a depo', 'Recuperado en depo', 'Lista para devolver', 'Sigue en la tienda'];
const DEPO = ['En depo', 'Ingresó a depo', 'Recuperado en depo'];
const ENTREGA = ['En Reparto', 'Asignado', 'Reprogramado', 'Primera Visita', 'Entrega diferida', 'Programado', 'Cargado por cliente'];
const MOT = [['Entregado', 'Entregado', 'c-ok'], ['En el depósito', 'Ingresó a depo', 'c-azul'], ['Devuelto a la tienda', 'Rendido al vendedor', 'c-ok'], ['Sigue en la calle', 'Lo tiene el chofer', 'c-nar'], ['Consulté, sin novedad', '', 'c-gris'], ['Perdido o siniestro', 'Perdido o siniestro', 'c-mal']];
const DEVMOT = [['En el depósito', 'Ingresó a depo', 'c-azul'], ['Lista para devolver', 'Lista para devolver', 'c-vio'], ['Devuelto a la tienda', 'Rendido al vendedor', 'c-ok'], ['Solo una nota', '', 'c-gris']];
const uniq = a => [...new Set(a)].sort((x, y) => String(x).localeCompare(String(y)));
const INV = t => ['Inversa', 'Retiro', 'Cambio'].includes(t);

/* =============== reglas de pantalla =============== */
const env = () => [...ST.envios.values()];
// Jefe de zona SUGERIDO por la localidad (no es lo mismo que el chofer de Cardinal ni que "lo tiene").
// Si la fecha del envío es sábado, primero busca en las zonas de los sábados.
const sabado = f => !!f && new Date(String(f).slice(0, 10) + 'T12:00').getDay() === 6;
function zonaEn(txt, sab) { const l = ' ' + norm(txt) + ' '; let best = null, bl = 0; for (const r of ST.resp) { if (r.activo === false) continue; for (const z of (sab ? r.zonas_sabado : r.zonas) || []) { const k = norm(z); if (k.length > 2 && l.includes(k) && k.length > bl) { best = r; bl = k.length } } } return best }
function zona(e, sab) { return zonaEn(e.loc, sab) || zonaEn(String(e.dir || '').split(',').slice(1).join(' '), sab) }
function sug(e) { const sab = sabado(e.fecha); const rs = sab ? zona(e, true) : null; const r = rs || zona(e); return r ? { r, sab: !!rs, sinSab: sab && !rs } : null }
const chofer = e => String(e.chofer || '').replace(/\s+/g, ' ').trim();
function tiene(e) { if (e.asignado) return { t: 'lo', n: e.asignado }; const c = chofer(e); if (c) return { t: 'cardinal', n: c }; const s = sug(e); return s ? { t: 'sug', n: s.r.nombre, s } : { t: 'nadie', n: '' } }
const quien = e => tiene(e).n || 'Sin zona';
const quienTxt = e => { const t = tiene(e); return t.t === 'lo' ? 'Lo tiene ' + t.n : t.t === 'cardinal' ? 'Chofer ' + t.n : t.t === 'sug' ? 'Sugerido: ' + t.n : 'Sin zona' };
const nodoTxt = s => s ? `${s.r.nodo || 'Nodo 1'}${s.sab ? ', sábado' : s.sinSab ? ', sábado sin dato' : ''}` : '';
function quienHtml(e) {
  const t = tiene(e), s = sug(e);
  const jefe = s && t.t !== 'sug' && norm(s.r.nombre) !== norm(t.n) ? ` <span class="note">Jefe de zona: ${h(s.r.nombre)} (${h(nodoTxt(s))})</span>` : '';
  if (t.t === 'lo') return `<span class="quien ok">Lo tiene: <b>${h(t.n)}</b></span>${jefe}`;
  if (t.t === 'cardinal') return `<span class="quien car">Chofer en Cardinal: <b>${h(t.n)}</b></span>${jefe}`;
  if (t.t === 'sug') return `<span class="quien sug">Sin chofer en Cardinal. Sugerido: <b>${h(t.n)}</b> (${h(nodoTxt(t.s))})</span>`;
  return '<span class="quien nadie">Sin chofer en Cardinal y sin zona conocida</span>';
}
const repDe = n => { const k = norm(n).replace(/\s+/g, ' '); if (!k) return null; return ST.reps.find(r => norm(r.nombre).replace(/\s+/g, ' ') === k || (r.alias || []).some(a => norm(a).replace(/\s+/g, ' ') === k)) || null };
const telDe = n => repDe(n)?.tel || ST.resp.find(r => norm(r.nombre) === norm(n))?.tel || '';
const paraRevisar = () => env().filter(e => e.revisar);
const paraConfirmar = () => env().filter(e => !done(e) && e.categoria === SALIO);
const salioDias = e => e.salio_de_cardinal ? days(e.salio_de_cardinal) : 0;
function pista(e) {
  if (INV(e.tipo)) return 'Confirmar que el paquete esté en el depósito';
  if (e.estado === 'Pedido Cancelado') return '¿Volvió al depósito o se devolvió a la tienda?';
  if (e.estado === 'Devolución') return '¿Llegó al depósito o se devolvió a la tienda?';
  if (['API', 'En Proceso', 'En Depósito'].includes(e.estado)) return 'No había salido: buscarlo en Cardinal';
  return 'Probablemente entregado';
}
// un solo mensaje de WhatsApp con la lista de paquetes (para un repartidor o un jefe de zona)
function msgLista(nombre, l, tipo) {
  const head = tipo === 'rep' ? `Hola ${nombre}, soy ${yoNombre()} de ${CFG.EMPRESA || 'la logística'}. Te figuran estos paquetes sin entregar:` : `Hola ${nombre}, soy ${yoNombre()} de seguimiento de ${CFG.EMPRESA || 'la logística'}. Te consulto por estos paquetes de tu zona:`;
  const items = l.slice(0, 40).map((e, i) => `${i + 1}) ${e.dir || ''}${e.loc ? ', ' + e.loc : ''} (${e.id}${e.ext ? ' / ' + e.ext : ''})${tipo === 'rep' ? '' : ' - ' + (e.estado || '')}${tipo !== 'rep' && chofer(e) ? ', chofer ' + chofer(e) : ''}`);
  return [head, ...items, l.length > 40 ? `…y ${l.length - 40} más.` : '', tipo === 'rep' ? '¿Me confirmás cuáles entregaste y cuáles siguen con vos? Gracias.' : '¿Me decís cómo vienen? Gracias.'].filter(Boolean).join('\n');
}
function avisoBox(nombre, tel, l, tipo) {
  const m = msgLista(nombre, l, tipo), link = wa(tel, m), ids = l.map(e => e.id).join(','), txt = tipo === 'rep' ? 'Recordatorio de entrega' : 'Consulta por la zona';
  return `<div class="acciones">${link ? `<a class="wa" href="${h(link)}" target="_blank" rel="noopener" data-avisar="${h(ids)}" data-quien="${h(nombre)}" data-atxt="${txt}">WhatsApp a ${h(nombre)} con ${l.length}</a>` : ''}<a href="#" data-copy="${h(m)}" data-avisar="${h(ids)}" data-quien="${h(nombre)}" data-atxt="${txt}">Copiar mensaje</a></div>`;
}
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
    const [r, g, p, ev, imp, t, ta, pa, n, rp] = await Promise.all([
      sb.from('responsables').select('*').order('nombre'), sb.from('reglas').select('*').order('estado'), sb.from('perfiles').select('*').order('creado'),
      sb.from('eventos').select('*').order('ts', { ascending: false }).limit(40),
      sb.from('importaciones').select('*').eq('terminado', true).order('ts', { ascending: false }).limit(1), tk,
      sb.from('tareas').select('*').or(`hecha.is.null,hecha.gte.${desde}`).order('creado', { ascending: false }).limit(300),
      sb.from('pases').select('*').order('ts', { ascending: false }).limit(30), nt, sb.from('repartidores').select('*').order('nombre')]);
    ST.reps = rp.data || [];
    if (admin()) { const { data: cp } = await sb.from('copias').select('*').order('ts', { ascending: false }).limit(1); ST.ultCopia = cp?.[0] || null }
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
    .on('postgres_changes', { event: '*', schema: 'public', table: 'repartidores' }, async () => { const { data } = await sb.from('repartidores').select('*').order('nombre'); ST.reps = data || []; soon() })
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
// fotos de justificación de un envío: envios/<lote>/<archivo>.jpg (solo las ve el equipo)
async function subirEvid(files) {
  const lote = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
  const out = []; for (const f of files) { const b = await shrink(f); const path = `envios/${lote}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`; const { error } = await sb.storage.from('adjuntos').upload(path, b, { contentType: 'image/jpeg' }); if (error) throw error; out.push(path) } return out;
}
// vuelve a leer algunos envíos del servidor (después de confirmar, por si el tiempo real tarda)
async function refrescar(ids) { for (let i = 0; i < ids.length; i += 150) { const { data } = await sb.from('envios').select('*').in('id', ids.slice(i, i + 150)); for (const e of data || []) ST.envios.set(e.id, e) } }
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
  confirmar: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1h11"/>',
  recordatorios: '<path d="M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z"/><path d="M12 8v4l2 2"/>',
  etiquetas: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h3v3H8zM13 8h3v3h-3zM8 13h3v3H8zM14 14h2v2h-2z"/>',
  cierre: '<path d="M12 3a9 9 0 109 9"/><path d="M12 7v5l3 3"/><path d="M17 3l4 4-4 4"/>',
  mas: '<path d="M12 8a2 2 0 100-4 2 2 0 000 4zm0 6a2 2 0 100-4 2 2 0 000 4zm0 6a2 2 0 100-4 2 2 0 000 4z"/>',
  campana: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 20a2 2 0 004 0"/>'
};
const ico = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;

/* =============== armazón =============== */
function navItems() {
  if (cliente()) return [['inicio', 'Inicio'], ['envios', 'Mis envíos'], ['reclamos', 'Reclamos', ticketsAbiertos().filter(t => t.estado === 'esperando').length], ['mas', 'Cuenta']];
  return [['inicio', 'Mi turno'], ['envios', 'Envíos', env().filter(e => !done(e) && !e.gestion_ts).length], ['confirmar', 'Confirmar', paraConfirmar().length], ['reclamos', 'Reclamos de clientes', ST.tickets.filter(t => t.estado === 'nuevo').length],
    ['recordatorios', 'Recordatorios'], ['devoluciones', 'Devoluciones'], ['particulares', 'Particulares'], ['equipo', 'Equipo', misTareas().length], ['movimientos', 'Movimientos'], ['cierre', 'Cierre del día'], ['mas', 'Más']];
}
const SUBV = { copia: 'mas', etiquetas: 'envios', repartidores: 'recordatorios', ticket: 'reclamos', 'nuevo-reclamo': 'reclamos', cuenta: 'mas', usuarios: 'mas', responsables: 'mas', reglas: 'mas', importar: 'mas', exportar: 'mas' };
function shell(body) {
  const items = navItems(), cur = SUBV[VIEW] || VIEW, n = unread();
  const movil = cliente() ? items : [items[0], items[1], items[2], [items[3][0], 'Reclamos', items[3][2]], ['mas', 'Más']];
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
  const paradas = [0, 25, 50, 75, 100]; const conf = paraConfirmar().length, conf3 = paraConfirmar().filter(e => salioDias(e) >= 3).length;
  return `<section class="tira" aria-label="Avance del día">
   <h1>${saludo}, ${h(yoNombre())}.</h1>
   <p class="sub">Hoy el equipo gestionó ${hoyG.length} de ${total} envíos. ${urg.length ? `Quedan ${urg.length} urgentes sin tocar.` : 'No quedan urgentes sin tocar.'}</p>
   <div class="ruta" role="img" aria-label="${pct}% del día gestionado"><div class="via"></div><div class="hecho" style="width:${pct}%"></div>
    ${paradas.map(p => `<div class="parada ${pct >= p ? 'ya' : ''}" style="left:${p}%"><i></i><span>${p === 0 ? 'Inicio' : p === 100 ? 'Todo gestionado' : p + '%'}</span></div>`).join('')}
    <svg class="camion" style="left:${pct}%" width="30" height="22" viewBox="0 0 30 22" aria-hidden="true"><rect x="1" y="3" width="17" height="12" rx="2" fill="#fff"/><path d="M18 7h6l4 4v4H18z" fill="#FFB07A"/><circle cx="7" cy="17" r="3" fill="#1E2633" stroke="#fff" stroke-width="2"/><circle cx="23" cy="17" r="3" fill="#1E2633" stroke="#fff" stroke-width="2"/></svg></div>
   <a class="cierreb" href="#cierre">${ico('cierre')}Cierre del día</a>
   <div class="cifras"><a href="#confirmar"><b>${conf}</b><span>para confirmar</span></a><a href="#envios" data-gest="sinhoy"><b>${open.filter(sinGestionHoy).length}</b><span>para consultar hoy</span></a><a href="#reclamos"><b>${ticketsAbiertos().length}</b><span>reclamos abiertos</span></a><a href="#equipo"><b>${tareas.length}</b><span>tareas para vos</span></a></div>
  </section>
  <div class="dos"><div>
   <section class="panel"><div class="cab"><h2>Para hacer ahora</h2><a href="#envios" data-gest="sinhoy">Ver todo lo pendiente</a></div>
    ${conf + paraRevisar().length + tareas.length + tkNuevos.length + urg.length + (admin() && (diasCopia() === null || diasCopia() > 7) ? 1 : 0) ? `<ul class="lista">
     ${admin() && (diasCopia() === null || diasCopia() > 7) ? `<li><span class="punto" style="background:var(--alerta)"></span><a class="fila-link" href="#copia"><span class="cuerpo"><span class="t">Hacé la copia de seguridad semanal</span><br><span class="note">${diasCopia() === null ? 'Todavía no se hizo ninguna.' : `La última fue hace ${diasCopia()} días.`}</span></span></a></li>` : ''}
     ${paraRevisar().length ? `<li><span class="punto" style="background:var(--alerta)"></span><a class="fila-link" href="#envios" data-rev="1"><span class="cuerpo"><span class="t">${paraRevisar().length} no coinciden con Cardinal: revisalos</span><br><span class="note">Alguien los gestionó y Cardinal dice otra cosa. No se pisó nada.</span></span></a></li>` : ''}
     ${conf ? `<li><span class="punto" style="background:${conf3 ? 'var(--alerta)' : 'var(--precintoF)'}"></span><a class="fila-link" href="#confirmar"><span class="cuerpo"><span class="t">${conf} se cerraron en Cardinal y hay que confirmar qué pasó</span><br><span class="note">${conf3 ? `${conf3} hace 3 días o más. ` : ''}Con una nota o una foto, uno por uno o en lote.</span></span></a></li>` : ''}
     ${tareas.slice(0, 6).map(t => `<li><span class="punto" style="background:var(--precintoF)"></span><div class="cuerpo"><span class="t">${h(t.titulo)}</span><br><span class="note">Tarea de ${h(t.de_nombre)}${t.para ? '' : ' para el equipo'}, ${hace(t.creado)}${t.envio_id ? ` · envío <a href="#" data-open="${h(t.envio_id)}">${h(t.envio_id)}</a>` : ''}</span></div><button class="sec mini" data-hecha="${t.id}">Hecha</button></li>`).join('')}
     ${tkNuevos.slice(0, 6).map(t => `<li><span class="punto" style="background:var(--alerta)"></span><a class="fila-link" href="#ticket/${t.id}"><span class="cuerpo"><span class="t">Reclamo #${t.id}: ${h(t.titulo)}</span><br><span class="note">${h(TT[t.tipo] || t.tipo)}${t.cliente ? ', ' + h(t.cliente) : ''}, ${hace(t.creado)}</span></span><span class="chip ${TE[t.estado][1]}">${TE[t.estado][0]}</span></a></li>`).join('')}
     ${urg.slice(0, 8).map(e => `<li><span class="punto" style="background:var(--cobalto)"></span><div class="cuerpo"><a href="#" data-open="${h(e.id)}" class="t" style="color:inherit">${h(e.dir || e.id)}</a><br><span class="note">${h(e.categoria)}, ${days(e.fecha)} días. ${h(quienTxt(e))}</span></div></li>`).join('')}
    </ul>${urg.length > 8 ? `<p class="note" style="margin-top:8px"><a href="#envios" data-gest="sinhoy">Y ${urg.length - 8} urgentes más</a></p>` : ''}` : '<p class="vacio">Nada urgente. Revisá los reclamos o dejá el pase de turno.</p>'}</section>
   <section class="panel"><div class="cab"><h2>Últimos movimientos</h2><a href="#movimientos">Ver auditoría</a></div><ul class="lista">${ST.eventos.slice(0, 7).map(movLi).join('') || '<li class="vacio">Todavía no hay movimientos.</li>'}</ul></section>
  </div><div>
   ${pase ? paseCard(pase) : `<div class="pase"><div class="cinta"></div><div class="in"><h3>Sin pase de turno</h3><p class="note">Nadie te dejó notas todavía.</p></div></div>`}
   <section class="panel"><h2>Dejar el pase de turno</h2><p class="note">Contale al que sigue qué hiciste y qué falta. En <a href="#cierre">Cierre del día</a> te lo armo solo.</p>${paseForm()}</section>
  </div></div>`;
}
const movLi = x => `<li><span class="punto" style="background:${DCOL[x.origen] || 'var(--gris)'}"></span><div class="cuerpo"><span>${h(evTxt(x))}</span><br><span class="note">${h(quienEv(x))}, ${hace(x.ts)}${x.envio_id ? ` · <a href="#" data-open="${h(x.envio_id)}">${h(x.envio_id)}</a>` : ''}</span></div></li>`;
function paseCard(p) {
  const r = p.resumen || {};
  return `<article class="pase"><div class="cinta"></div><div class="in"><h3>${h(p.autor_nombre)} te dejó el pase</h3><p class="note">${hora(p.ts)}${p.para ? ', para vos' : ', para todo el equipo'}</p>
   ${p.pendiente ? `<strong>Qué falta</strong><pre>${h(p.pendiente)}</pre>` : ''}${p.hice ? `<strong>Qué hizo</strong><pre>${h(p.hice)}</pre>` : ''}
   <p class="note">Al dejarlo había ${r.abiertos ?? '—'} envíos abiertos, ${r.sin_gestion ?? '—'} sin gestionar y ${r.tickets_abiertos ?? '—'} reclamos abiertos. Ese día se gestionaron ${r.gestionados_hoy ?? '—'}.</p></div></article>`;
}
function paseForm(hice = '', falta = '') {
  const otros = ST.perfiles.filter(p => p.activo && ['admin', 'operador'].includes(p.rol) && p.id !== ME.id);
  return `<form id="pasef"><label for="pp">Para</label><select id="pp"><option value="">Todo el equipo</option>${otros.map(p => `<option value="${p.id}">${h(p.nombre || p.usuario)}</option>`).join('')}</select>
  <label for="ph">Qué hice</label><textarea id="ph" rows="3" placeholder="Consulté a los jefes de zona sur. Cerré 12 cancelados de Casa Jarse.">${h(hice)}</textarea>
  <label for="pf">Qué falta (una cosa por línea)</label><textarea id="pf" rows="${Math.max(3, falta.split('\n').length)}" placeholder="Cerrar en Cardinal los 3 de Juncal 2158&#10;Llamar a Sergio por Los Nogales 379">${h(falta)}</textarea>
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
   ${staff() ? `<span class="quienl">${quienHtml(e)}</span>` : ''}
   <span><span class="chip ${estC(e.estado)}">${h(e.estado)}</span>${e.categoria && !['Cerrado', 'Pendiente de entrega'].includes(e.categoria) ? `<span class="chip c-gris">${h(e.categoria)}</span>` : ''}${g ? `<span class="chip c-vio">Grupo de ${g.n}</span>` : ''}${e.resultado ? `<span class="chip ${RESC[e.resultado] || 'c-gris'}">${h(resTxt(e.resultado))}</span>` : ''}${e.con_foto && staff() ? '<span class="chip c-vio">Con foto</span>' : ''}${e.revisar && staff() ? '<span class="chip c-mal">Para revisar</span>' : ''}</span>
   ${g && !g.alerta.startsWith('Mismo destino') ? `<span class="note c-nar" style="display:block;font-weight:600">${h(g.alerta)}</span>` : ''}
  </span><span class="der">${e.fecha ? `${dd(e.fecha)}<br><span class="${done(e) ? '' : days(e.fecha) >= 4 ? 'c-mal' : days(e.fecha) >= 2 ? 'c-nar' : 'c-ok'}">${days(e.fecha)} días</span>` : ''}<br>${staff() ? (done(e) ? '' : e.gestion_ts ? `<span class="${isToday(e.gestion_ts) ? 'c-ok' : 'c-nar'}">${h(e.gestion_por)}, ${isToday(e.gestion_ts) ? 'hoy' : hace(e.gestion_ts)}</span>` : '<span class="c-mal">Sin gestionar</span>') : ''}</span></button>`;
}
const CATS = () => [...new Set([...env().map(e => e.categoria), ...ST.reglas.map(r => r.categoria), SALIO])].filter(Boolean).sort();
function filtered(soloAbiertos) {
  const q = norm(F.q);
  return env().filter(e => {
    if (soloAbiertos && done(e)) return false;
    if (q && !norm([e.id, e.ext, e.dir, e.loc, e.cliente, e.chofer, e.asignado, e.cp, e.comprador, e.destinatario, e.id_cliente].join(' ')).includes(q)) return false;
    if (F.resp) { const t = tiene(e);
      if (F.resp === '__sin') { if (t.t === 'lo' || t.t === 'cardinal') return false }
      else if (F.resp.startsWith('jefe:')) { if (sug(e)?.r.nombre !== F.resp.slice(5)) return false }
      else if (t.t + ':' + t.n !== F.resp) return false }
    if (F.nodo && (sug(e)?.r.nodo || '') !== F.nodo) return false;
    if (F.foto && (F.foto === 'con') !== !!e.con_foto) return false;
    if (F.origen === 'inversa' && !INV(e.tipo)) return false;
    if (F.origen === 'excel' && !(e.origen || []).includes('excel')) return false;
    if (F.cat === '__revisar' && !e.revisar) return false;
    if (F.cat === '__abiertos' && done(e)) return false;
    if (F.cat && !F.cat.startsWith('__') && e.categoria !== F.cat) return false;
    if (F.alerta && !e._g) return false;
    if (F.gest === 'sin' && (e.gestion_ts || done(e))) return false;
    if (F.gest === 'sinhoy' && !sinGestionHoy(e)) return false;
    if (F.gest === 'hoy' && !isToday(e.gestion_ts)) return false;
    if (F.desde && (!e.fecha || e.fecha < F.desde)) return false;
    if (F.hasta && (!e.fecha || e.fecha > F.hasta)) return false;
    if (F.cli && e.cliente !== F.cli) return false;
    if (F.est && e.estado !== F.est) return false;
    return true;
  }).sort(ORDEN[F.orden || 'prio'] || ORDEN.prio);
}
// formas de ordenar la lista de envíos
const PR = { ALTA: 0, MEDIA: 1, NORMAL: 2, OK: 3 }, fe = e => String(e.fecha || '9999'), gts = e => e.gestion_ts ? new Date(e.gestion_ts).getTime() : 0;
const ORDEN = {
  prio: (a, b) => PR[prio(a)] - PR[prio(b)] || fe(a).localeCompare(fe(b)),
  viejo: (a, b) => fe(a).localeCompare(fe(b)) || String(a.id).localeCompare(String(b.id)),
  nuevo: (a, b) => String(b.fecha || '0000').localeCompare(String(a.fecha || '0000')) || String(a.id).localeCompare(String(b.id)),
  gestion: (a, b) => gts(a) - gts(b) || fe(a).localeCompare(fe(b)),
  cliente: (a, b) => String(a.cliente).localeCompare(String(b.cliente)) || fe(a).localeCompare(fe(b)),
  loc: (a, b) => String(a.loc).localeCompare(String(b.loc)) || fe(a).localeCompare(fe(b))
};
const ORDENES = [['prio', 'Prioridad (urgentes primero)'], ['viejo', 'Más antiguo primero'], ['nuevo', 'Más nuevo primero'], ['gestion', 'Hace más tiempo sin gestionar'], ['cliente', 'Cliente (A a Z)'], ['loc', 'Localidad (A a Z)']];
const filtrosActivos = () => ['q', 'resp', 'nodo', 'foto', 'origen', 'gest', 'desde', 'hasta', 'cli', 'est'].filter(k => F[k]).length + (F.alerta ? 1 : 0) + (F.cat !== '__abiertos' ? 1 : 0);
// Filtros de Envíos: a la vista solo lo de todos los días (situación y orden); el resto se despliega en "Más filtros"
let FMAS = false;
const EXTRA = ['resp', 'nodo', 'cli', 'est', 'desde', 'hasta', 'origen', 'gest', 'foto', 'alerta'];
const extrasActivos = () => EXTRA.filter(k => F[k]);
function etiquetaFiltro(k) {
  const v = F[k];
  if (k === 'resp') { if (v === '__sin') return 'Sin chofer ni asignado'; const [t, ...n] = v.split(':'); return ({ jefe: 'Jefe sugerido', cardinal: 'Chofer', lo: 'Lo tiene' }[t] || '') + ': ' + n.join(':') }
  if (k === 'desde') return 'Desde ' + dd(v); if (k === 'hasta') return 'Hasta ' + dd(v);
  if (k === 'foto') return v === 'con' ? 'Con foto' : 'Sin foto';
  if (k === 'origen') return v === 'inversa' ? 'Inversas, retiros y cambios' : 'De Excel de cliente';
  if (k === 'gest') return { sinhoy: 'Sin gestionar hoy', sin: 'Nunca gestionados', hoy: 'Gestionados hoy' }[v];
  if (k === 'alerta') return 'Solo grupos';
  if (k === 'cli') return 'Cliente: ' + v; if (k === 'est') return 'Cardinal: ' + v; if (k === 'nodo') return v;
  return v;
}
function filtros() {
  const sel = (id, lab, opts, val) => `<div><label for="${id}">${lab}</label><select id="${id}">${opts.map(([v, t]) => `<option value="${h(v)}" ${(val || '') === v ? 'selected' : ''}>${h(t)}</option>`).join('')}</select></div>`;
  const ext = staff() ? extrasActivos() : [];
  const barra = `<div class="fbar">
   ${cliente() ? `<div class="fbusca"><label for="fq">Buscar</label><input id="fq" value="${h(F.q)}" placeholder="ID o dirección"></div>` : ''}
   <div><label for="fc">Mostrar</label><select id="fc"><option value="__abiertos" ${F.cat === '__abiertos' ? 'selected' : ''}>Todos los abiertos</option><option value="" ${F.cat === '' ? 'selected' : ''}>Todos, también cerrados</option><option value="__revisar" ${F.cat === '__revisar' ? 'selected' : ''}>Para revisar: no coincide con Cardinal (${paraRevisar().length})</option>${CATS().map(c => `<option ${F.cat === c ? 'selected' : ''}>${h(c)}</option>`).join('')}</select></div>
   ${sel('fs', 'Ordenar', ORDENES, F.orden || 'prio')}
   ${staff() ? `<div class="fijo"><button type="button" class="sec fmasb" id="fmas" aria-expanded="${FMAS}">${FMAS ? 'Menos filtros' : 'Más filtros'}${ext.length ? ` <b class="cnt">${ext.length}</b>` : ''} <span aria-hidden="true">${FMAS ? '▴' : '▾'}</span></button></div>` : ''}
  </div>`;
  const chips = ext.length ? `<div class="fchips">${ext.map(k => `<button type="button" class="fchip" data-fx="${k}" aria-label="Quitar filtro ${h(etiquetaFiltro(k))}">${h(etiquetaFiltro(k))} <span aria-hidden="true">✕</span></button>`).join('')}<button type="button" class="fchip limpiar" id="fclr">Quitar todos</button></div>` : '';
  let mas = '';
  if (staff() && FMAS) {
    const ts = env().filter(e => !done(e)).map(tiene); const lo = uniq(ts.filter(t => t.t === 'lo').map(t => t.n)), car = uniq(ts.filter(t => t.t === 'cardinal').map(t => t.n)), nodos = uniq(ST.resp.map(r => r.nodo || 'Nodo 1'));
    const opt = (v, t) => `<option value="${h(v)}" ${F.resp === v ? 'selected' : ''}>${h(t)}</option>`;
    mas = `<div class="fmas">
     <div><label for="fr">Quién lo tiene</label><select id="fr"><option value="">Todos</option>${opt('__sin', 'Sin chofer en Cardinal ni asignado')}
      <optgroup label="Jefe de zona (sugerido)">${ST.resp.map(r => opt('jefe:' + r.nombre, r.nombre)).join('')}</optgroup>
      <optgroup label="Chofer en Cardinal">${car.map(n => opt('cardinal:' + n, n)).join('')}</optgroup>
      <optgroup label="Lo tiene (confirmado)">${lo.map(n => opt('lo:' + n, n)).join('')}</optgroup></select></div>
     <div><label for="fcl">Cliente</label><select id="fcl"><option value="">Todos</option>${uniq(env().map(e => e.cliente).filter(Boolean)).map(c => `<option ${F.cli === c ? 'selected' : ''}>${h(c)}</option>`).join('')}</select></div>
     <div><label for="fe">Estado en Cardinal</label><select id="fe"><option value="">Todos</option>${uniq(env().map(e => e.estado).filter(Boolean)).map(c => `<option ${F.est === c ? 'selected' : ''}>${h(c)}</option>`).join('')}</select></div>
     ${sel('fg', 'Gestión', [['', 'Todas'], ['sinhoy', 'Sin gestionar hoy'], ['sin', 'Nunca gestionados'], ['hoy', 'Gestionados hoy']], F.gest)}
     <div><label for="fd1">Entrega desde</label><input id="fd1" type="date" value="${h(F.desde || '')}"></div>
     <div><label for="fd2">Entrega hasta</label><input id="fd2" type="date" value="${h(F.hasta || '')}"></div>
     ${sel('fo', 'Tipo', [['', 'Todos'], ['inversa', 'Inversas, retiros y cambios'], ['excel', 'De Excel de cliente']], F.origen)}
     ${sel('ff', 'Fotos', [['', 'Con o sin foto'], ['con', 'Con foto'], ['sin', 'Sin foto']], F.foto)}
     ${nodos.length > 1 ? sel('fn', 'Nodo', [['', 'Todos'], ...nodos.map(n => [n, n])], F.nodo) : ''}
     <label class="chk" style="border:0;align-self:end;padding:0 0 8px"><input type="checkbox" id="fa" ${F.alerta ? 'checked' : ''}><span>Solo grupos (misma dirección)</span></label>
    </div>`;
  }
  return `<div class="panel filtros">${barra}${chips}${mas}</div>`;
}
function vEnvios() {
  const l = filtered();
  return `<div class="cab"><h1>${cliente() ? 'Mis envíos' : 'Envíos'}</h1><span class="cab-der"><span class="note">${l.length} envío(s)${F.q ? ` con "${h(F.q)}" · <a href="#" id="fqx">Borrar búsqueda</a>` : ''}</span>${staff() ? `<a href="#etiquetas" class="btn-et">${ico('etiquetas')}Fotos de etiquetas</a>` : ''}</span></div>${filtros()}
  ${F.cat === SALIO && l.length && staff() ? `<div class="aviso c-nar">Estos se cerraron en Cardinal y hay que confirmar qué pasó, con una nota o una foto. <a href="#confirmar">Ir a Confirmar</a></div>` : ''}
  ${staff() && String(F.resp || '').startsWith('jefe:') ? jefeBox(F.resp.slice(5), l.filter(e => !done(e))) : ''}
  <div class="panel" style="padding:4px 14px">${l.length ? l.slice(0, 300).map(envioRow).join('') : '<p class="vacio">No hay envíos con estos filtros.</p>'}</div>${l.length > 300 ? '<p class="note">Mostrando 300. Afiná los filtros.</p>' : ''}`;
}
function jefeBox(nombre, ab) {
  const r = ST.resp.find(x => x.nombre === nombre); if (!r || !ab.length) return '';
  return `<section class="panel"><h3>Consultarle todo junto a ${h(r.nombre)}</h3><p class="note">Un solo mensaje con los ${ab.length} abiertos de su zona${ab.length > 40 ? ' (van los primeros 40)' : ''}. Al mandarlo o copiarlo queda anotada la consulta en cada envío. Recordá que es el jefe <b>sugerido</b> por la localidad.</p>${avisoBox(r.nombre, r.tel, ab, 'jefe')}</section>`;
}
// re-dibuja la ficha sin perder lo que se estaba escribiendo
async function keepForm(fn) { const v = { gq: $('#gq')?.value, gc: $('#gc')?.value, gn: $('#gn')?.value, ga: $('#ga')?.value }; await fn(); for (const [k, x] of Object.entries(v)) { const el = $('#' + k); if (el && x != null) el.value = x } }
async function openDetail(id, keep) {
  const [ev, e, j] = await Promise.all([staff() ? sb.from('eventos').select('*').eq('envio_id', id).order('ts', { ascending: false }).limit(200) : { data: [] }, sb.from('envios').select('*').eq('id', id).maybeSingle(),
    staff() ? sb.from('evidencias').select('*').eq('envio_id', id).order('ts', { ascending: false }) : { data: [] }]);
  if (e.data) ST.envios.set(id, e.data); else if (!keep) { toast('No encontré ese envío.', 1); return }
  if (!keep) { DRES = ''; JF = []; DGA = false; DMAS = false }
  DLGJ = j.data || []; await fotosUrls(DLGJ.flatMap(x => x.fotos || []));
  DLG = id; DLGEV = ev.data || []; render(); if (!keep) document.querySelector('.cajon>div')?.scrollTo(0, 0);
}
function detail(id) {
  const e = ST.envios.get(id); if (!e) return ''; groups(); const sg = sug(e), r = sg?.r, g = e._g, p = prio(e); const tks = ST.tickets.filter(t => t.envio_id === id);
  const msg = `Hola${r ? ' ' + r.nombre : ''}, soy ${yoNombre()} de seguimiento. Consulto por ${INV(e.tipo) ? 'el ' + e.tipo.toUpperCase() : 'el envío'} ${e.id}${e.ext ? ' (' + e.ext + ')' : ''}, ${e.dir}, ${e.loc}. ¿Cómo viene?`;
  const link = r && staff() ? wa(r.tel, msg) : '';
  const tl = []; for (const it of DLGEV) { const last = tl[tl.length - 1]; const who = quienEv(it); if (last && last.who === who && Math.abs(new Date(last.ts) - new Date(it.ts)) < 10000) last.txt.push(evTxt(it)); else tl.push({ ts: it.ts, who, tipo: it.origen, txt: [evTxt(it)] }) }
  return `<div class="cajon" id="cajon"><div role="dialog" aria-label="Detalle del envío"><div class="cab2"><button class="cerrar" id="dx" aria-label="Cerrar">✕</button>
   <div><span class="chip ${estC(e.estado)}">${h(e.estado || 'Sin estado')}</span>${INV(e.tipo) ? `<span class="chip c-vio">${h(e.tipo)}</span>` : ''}${staff() ? `<span class="chip ${PC[p]}">Prioridad ${p.toLowerCase()}</span>` : ''}${e.fecha ? `<span class="chip c-gris">${dd(e.fecha)}, ${days(e.fecha)} días</span>` : ''}</div>
   <h2>${h(e.dir || 'Sin dirección')}</h2><p class="note" style="margin:0">${h(e.loc)} ${h(e.cp)}. ${h(e.cliente)}${e.destinatario ? ', para ' + h(e.destinatario) : ''}. <span class="id">${h(e.id)}</span></p>
   <div class="acciones">${link ? `<a class="wa" href="${h(link)}" target="_blank" rel="noopener">WhatsApp a ${h(r.nombre)}</a>` : ''}<a href="${h(maps(e))}" target="_blank" rel="noopener">Ver en el mapa</a><a href="#nuevo-reclamo" data-reclamar="${h(e.id)}">Abrir un reclamo</a></div></div>
  <div class="cuerpo2">
   ${staff() ? `<section class="panel resumen"><dl>
     ${e.revisar ? `<dt class="c-mal">Revisar</dt><dd class="revisar">${h(e.revisar)}<br><span class="note">Se borra cuando guardás una gestión abajo.</span></dd>` : ''}
     <dt>Qué hacer</dt><dd><span class="punto2" style="background:${done(e) ? 'var(--hecho)' : 'var(--precintoF)'}"></span>${h(done(e) ? (e.categoria || 'Cerrado') : (e.accion || e.categoria || ''))}</dd>
     <dt>Quién lo tiene</dt><dd>${quienHtml(e)} <button type="button" class="link" id="gacam">${DGA ? 'Listo' : 'Cambiar'}</button>
      ${sg && !e.asignado && !DGA ? `<div class="sugbtns">${[sg.r.nombre, chofer(e)].filter((x, i, a) => x && a.indexOf(x) === i).map(n => `<button type="button" class="mini sec" data-lotiene="${h(n)}">Lo tiene ${h(n)} ✓</button>`).join('')}</div>` : ''}
      <div ${DGA ? '' : 'hidden'} class="garow"><input id="ga" value="${h(e.asignado || '')}" list="gal" placeholder="Nombre del repartidor, jefe o Depósito" aria-label="Quién tiene el paquete"><datalist id="gal"><option value="Depósito">${ST.resp.map(r => `<option value="${h(r.nombre)}">`).join('')}</datalist></div></dd>
     <dt>Última gestión</dt><dd>${e.gestion_ts ? `${h(e.gestion_por)}, ${hace(e.gestion_ts)}${e.resultado ? ': ' + h(resTxt(e.resultado)) : ''}` : done(e) ? '—' : '<span class="c-mal">Nadie todavía</span>'}</dd>
     ${g ? `<dt>Ojo</dt><dd>${h(g.alerta)}: ${g.ids.filter(x => x !== id).map(x => `<a href="#" data-open="${h(x)}">${h(x)}</a>`).join(', ')}</dd>` : ''}
     ${tks.length ? `<dt>Reclamos</dt><dd>${tks.map(t => `<a href="#ticket/${t.id}">#${t.id} ${h(TE[t.estado][0].toLowerCase())}</a>`).join(', ')}</dd>` : ''}
    </dl></section>
   <section class="panel"><h3>Registrar qué pasó</h3>
    <div class="pills" id="chips">${RES.filter(x => RES1.includes(x) || DMAS || x === DRES).map(x => `<button type="button" class="pill ${DRES === x ? 'on' : ''}" data-res="${h(x)}">${h(resTxt(x))}</button>`).join('')}<button type="button" class="pill mas" id="gmas">${DMAS ? 'Menos' : 'Más opciones'}</button></div>
    <div class="fila" style="margin-top:12px"><div><label for="gq">Consulté a</label><input id="gq" value="${h(r?.nombre || chofer(e) || '')}"></div><div style="flex:0 1 190px"><label for="gc">Por</label><select id="gc">${['WhatsApp', 'Llamada', 'Grupo de reporte', 'En persona', 'Sin contacto (solo actualizo)'].map(x => `<option>${x}</option>`).join('')}</select></div></div>
    <label for="gn" id="gnl">${PIDE.includes(DRES) ? 'Por qué <span class="c-nar">(obligatorio, o sumá una foto)</span>' : 'Qué te respondieron (opcional)'}</label><textarea id="gn" rows="2" placeholder="${PIDE.includes(DRES) ? 'Ej.: en Cardinal figura entregado el 11/12' : 'Ej.: lo tiene en la camioneta, sale mañana'}"></textarea>
    <div class="fila" style="align-items:center;margin-top:10px"><div class="fijo"><label class="btnfoto" for="gfo">📷 Sumar foto</label><input id="gfo" type="file" accept="image/*" multiple class="oculto"></div><div class="previas" id="gprev">${JF.map(f => `<img src="${URL.createObjectURL(f)}" alt="">`).join('')}</div></div>
    <p class="err" id="ge"></p><button id="gsave" style="width:100%">Guardar</button></section>
   <details class="datos hist"><summary>Historial${DLGJ.length ? ' y justificaciones' : ''} (${DLGEV.length + DLGJ.length})</summary>
   ${DLGJ.length ? `<ul class="lista" style="margin-bottom:8px">${DLGJ.map(j => `<li><span class="punto" style="background:var(--violeta)"></span><div class="cuerpo"><span class="t">${h(j.motivo)}</span>${j.nota ? `: ${h(j.nota)}` : ''}<br><span class="note">${h(j.usuario)}, ${hora(j.ts)}</span>${(j.fotos || []).length ? `<div class="fotos">${j.fotos.map(f => ST.urls[f] ? `<img src="${h(ST.urls[f])}" alt="Foto de la justificación" data-ver="${h(ST.urls[f])}">` : '').join('')}</div>` : ''}</div></li>`).join('')}</ul>` : ''}
   ${tl.length ? `<ul class="tl">${tl.map(x => `<li style="--dc:${DCOL[x.tipo] || 'var(--gris)'}"><div class="w">${hora(x.ts)}, ${h(x.who)}</div>${x.txt.map(t => `<div>${h(t)}</div>`).join('')}</li>`).join('')}</ul>` : '<p class="note">Sin movimientos todavía.</p>'}</details>` : `<div class="aviso ${done(e) ? 'c-ok' : 'c-nar'}"><strong>${h(e.categoria || '')}</strong></div>`}
   <details class="datos"><summary>Datos del envío</summary><dl class="kv">${[['ID', e.id], ['ID externo', e.ext], ['ID del cliente', e.id_cliente], ['Chofer en Cardinal', e.chofer], ['Lo tiene', e.asignado], ['Comprador', e.comprador || e.destinatario], ['Tipo según el cliente', e.tipo_cliente], ['Cerrado en Cardinal', e.cerrado_cardinal ? hora(e.cerrado_cardinal) + ', ' + (e.cerrado_cardinal_por || '') : ''], ['No vino en el export de abiertos', e.salio_de_cardinal && e.categoria === SALIO ? hora(e.salio_de_cardinal) : ''], ['Confirmado', e.confirmado ? hora(e.confirmado) + ', ' + (e.confirmado_por || '') : ''], ['Visto en Cardinal', e.visto_cardinal ? hora(e.visto_cardinal) : ''], ['Nota', e.nota], ['Última actualización', hora(e.actualizado) + (e.actualizado_por ? ', ' + e.actualizado_por : '')]].filter(x => x[1]).map(([a, b]) => `<dt>${a}</dt><dd>${h(b)}</dd>`).join('')}</dl></details>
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

/* =============== CONFIRMAR (se cerraron en Cardinal) =============== */
function jPanel(ctx) {
  const n = SEL.size, opts = ctx === 'devol' ? DEVMOT : MOT;
  return `<section class="panel just" id="jp"><h2>${n ? `${n} seleccionado${n > 1 ? 's' : ''}` : 'Elegí envíos de la lista'}</h2>
   <p class="note" style="margin:0 0 6px">1. Qué pasó</p><div class="chips">${opts.map(([t, , c]) => `<button type="button" class="${c} ${JM && JM[0] === t ? 'on' : ''}" data-jm="${h(t)}"><i></i><span>${h(t)}</span></button>`).join('')}</div>
   <label for="jn">2. Por qué (obligatorio si no subís foto)</label><textarea id="jn" rows="3" placeholder="${ctx === 'devol' ? 'Lo trajo Néstor, está en el estante de Casa Jarse' : 'Vi en Cardinal que figura Entregado el 11/12'}">${h(JN)}</textarea>
   <label for="jfo">3. Foto o captura (opcional, mejor si hay)</label><input id="jfo" type="file" accept="image/*" multiple><div class="previas" id="jprev">${JF.map(f => `<img src="${URL.createObjectURL(f)}" alt="">`).join('')}</div>
   <p class="err" id="jerr"></p><button id="jgo" style="width:100%" ${n && JM ? '' : 'disabled'}>${n && JM ? `Confirmar ${n}: ${h(JM[0])}` : 'Confirmar'}</button>
   <p class="note" style="margin-top:8px">Queda en Movimientos y en la ficha de cada envío, con tu nombre y la hora. No se puede borrar.</p></section>`;
}
function confRow(e) {
  const d = salioDias(e);
  return `<label class="chk"><input type="checkbox" data-sel="${h(e.id)}" ${SEL.has(e.id) ? 'checked' : ''}><span style="flex:1"><b>${h(e.dir || e.id)}</b>${e.loc ? ', ' + h(e.loc) : ''}<br>
   <span class="note">${h(e.cliente)}${e.tipo ? ', ' + h(e.tipo) : ''}. Último estado en Cardinal: <b>${h(e.estado)}</b>. <span class="id">${h(e.id)}</span></span><br>${quienHtml(e)}<br>
   <span class="chip ${d >= 3 ? 'c-mal' : d >= 1 ? 'c-nar' : 'c-gris'}">No vino ${d ? `hace ${d} día${d > 1 ? 's' : ''}` : 'hoy'}</span><span class="chip c-azul">${h(pista(e))}</span>${e.con_foto ? '<span class="chip c-vio">Con foto</span>' : ''}${e.gestion_ts && isToday(e.gestion_ts) ? `<span class="chip c-ok">Gestionado hoy</span>` : ''} <a href="#" data-open="${h(e.id)}">Ver ficha</a></span></label>`;
}
function vConfirmar() {
  const base = paraConfirmar(), q = norm(CF.q);
  const l = base.filter(e => (!q || norm([e.id, e.ext, e.dir, e.loc, e.cliente, e.chofer].join(' ')).includes(q))
    && (!CF.resp || (CF.resp.startsWith('jefe:') ? sug(e)?.r.nombre === CF.resp.slice(5) : chofer(e) === CF.resp.slice(9)))
    && (!CF.dias || salioDias(e) >= Number(CF.dias)) && (!CF.foto || (CF.foto === 'con') === !!e.con_foto) && (!CF.cli || e.cliente === CF.cli))
    .sort((a, b) => salioDias(b) - salioDias(a) || String(a.fecha).localeCompare(String(b.fecha)));
  const jefes = uniq(base.map(e => sug(e)?.r.nombre).filter(Boolean)), chs = uniq(base.map(chofer).filter(Boolean)), clis = uniq(base.map(e => e.cliente).filter(Boolean));
  const viejos = base.filter(e => salioDias(e) >= 3).length;
  return `<div class="cab"><h1>Confirmar</h1><span class="note">${base.length} para confirmar${viejos ? `, <b class="c-mal">${viejos} hace 3 días o más</b>` : ''}</span></div>
  <p class="note" style="max-width:76ch">Estaban abiertos acá y <b>no vinieron en el último export de abiertos</b> de Cardinal: allá ya se entregaron o se devolvieron. Elegí uno o varios, decí qué pasó y por qué. Si tenés una foto o una captura, sumala. Te lo recuerdo todos los días hasta que esté confirmado.</p>
  ${base.length ? `<div class="panel fila" style="padding:14px 18px"><div><label for="cq">Buscar</label><input id="cq" value="${h(CF.q)}" placeholder="ID, dirección, cliente"></div>
   <div><label for="cr">Jefe sugerido o chofer</label><select id="cr"><option value="">Todos</option><optgroup label="Jefe de zona (sugerido)">${jefes.map(n => `<option value="jefe:${h(n)}" ${CF.resp === 'jefe:' + n ? 'selected' : ''}>${h(n)}</option>`).join('')}</optgroup><optgroup label="Chofer en Cardinal">${chs.map(n => `<option value="cardinal:${h(n)}" ${CF.resp === 'cardinal:' + n ? 'selected' : ''}>${h(n)}</option>`).join('')}</optgroup></select></div>
   <div><label for="cd">Hace cuánto</label><select id="cd">${[['', 'Todos'], ['1', '1 día o más'], ['3', '3 días o más'], ['7', '7 días o más']].map(([v, t]) => `<option value="${v}" ${CF.dias === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
   <div><label for="cfo">Fotos</label><select id="cfo">${[['', 'Con o sin foto'], ['con', 'Con foto'], ['sin', 'Sin foto']].map(([v, t]) => `<option value="${v}" ${CF.foto === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
   <div><label for="ccl">Cliente</label><select id="ccl"><option value="">Todos</option>${clis.map(c => `<option ${CF.cli === c ? 'selected' : ''}>${h(c)}</option>`).join('')}</select></div></div>
  <div class="dos conf"><div class="panel" style="padding:4px 14px">${l.length ? `<label class="chk" style="font-weight:650;border-top:0"><input type="checkbox" id="csall" ${l.every(e => SEL.has(e.id)) ? 'checked' : ''}><span>Seleccionar los ${l.length} que se ven</span></label>${l.slice(0, 300).map(confRow).join('')}` : '<p class="vacio">Nada con estos filtros.</p>'}</div>
   <div>${jPanel('confirmar')}</div></div>` : '<div class="panel"><p class="vacio">No hay nada para confirmar. Cuando importes el export de abiertos marcando "trae todos los abiertos", lo que no venga aparece acá.</p></div>'}`;
}

/* =============== FOTOS DE ETIQUETAS =============== */
// El QR de las etiquetas de Cardinal trae {"internalID": "...", "externalID": "..."}
async function leerQR(file) {
  if (!window.jsQR) return '';
  const bmp = await createImageBitmap(file); const base = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  for (const k of [base, base * 0.6, Math.min(1, base * 1.5), base * 0.4]) {
    const w = Math.round(bmp.width * k), hh = Math.round(bmp.height * k); const c = document.createElement('canvas'); c.width = w; c.height = hh;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0, w, hh);
    const r = jsQR(x.getImageData(0, 0, w, hh).data, w, hh, { inversionAttempts: 'attemptBoth' }); if (r?.data) return r.data;
  }
  return '';
}
function idsDeQR(t) { try { const j = JSON.parse(t); return { id: String(j.internalID || '').trim(), ext: String(j.externalID || '').trim() } } catch { const m = String(t || '').match(/[A-Z0-9]{3}\d{15}/); return { id: m ? m[0] : '', ext: '' } } }
function refEt(it) { const r = (it.ref || '').trim(); return /^[A-Z0-9]{18}$/i.test(r) ? { id: r.toUpperCase(), ext: it.ext || '' } : { id: '', ext: r } }
function envioDeEt(it) { const { id, ext } = refEt(it); if (id && ST.envios.get(id)) return ST.envios.get(id); if (!ext) return null; const d = String(ext).replace(/\D/g, ''); if (d.length < 4) return null; const l = env().filter(e => String(e.ext || '').replace(/\D/g, '') === d); return l.length === 1 ? l[0] : null }
async function agregarEtiquetas(files) {
  const nuevos = [...files].map(f => ({ file: f, url: URL.createObjectURL(f), ref: '', ext: '', estado: 'leyendo', firma: '' })); ET = ET.concat(nuevos); render();
  for (const it of nuevos) { try { const q = idsDeQR(await leerQR(it.file)); it.ref = q.id || q.ext; it.ext = q.ext; it.estado = it.ref ? 'ok' : 'sin' } catch { it.estado = 'sin' } }
  render();
}
function etCard(it, i) {
  const e = envioDeEt(it), r = refEt(it);
  const est = it.estado === 'leyendo' ? '<span class="chip c-gris">Leyendo el QR…</span>' : it.estado === 'guardado' ? '<span class="chip c-ok">Guardada</span>' : it.estado === 'error' ? `<span class="chip c-mal">${h(it.msg || 'Error')}</span>` : it.ref ? (it.estado === 'ok' ? '<span class="chip c-ok">QR leído</span>' : '<span class="chip c-azul">Escrito a mano</span>') : '<span class="chip c-nar">No se pudo leer el QR</span>';
  return `<div class="panel etq"><img src="${h(it.url)}" alt="Foto de etiqueta ${i + 1}" data-ver="${h(it.url)}"><div>${est}
   <label for="etr${i}">ID de Cardinal o número externo</label><input id="etr${i}" data-etref="${i}" value="${h(it.ref)}" placeholder="TDA101226135030031 o 27815" ${it.estado === 'guardado' ? 'disabled' : ''}>
   <p class="note" style="margin:6px 0">${e ? `<b>${h(e.dir || e.id)}</b>${e.loc ? ', ' + h(e.loc) : ''}. ${h(e.cliente)}, ${h(e.estado)}.` : it.ref ? (r.id ? 'No está en el sistema: se crea la ficha con este ID y se completa cuando venga en un export de Cardinal.' : 'No encontré un envío con ese número externo. Escribí el ID de Cardinal.') : 'Escribí el ID que figura como "Orden" en la etiqueta.'}</p>
   <label for="etf${i}">Firma escrita (opcional)</label><input id="etf${i}" data-etfirma="${i}" value="${h(it.firma)}" placeholder="${h(ETG.firma || 'GE, Garano, Iván…')}" ${it.estado === 'guardado' ? 'disabled' : ''}>
   ${it.estado !== 'guardado' ? `<button type="button" class="sec mini" data-etdel="${i}" style="margin-top:8px">Quitar</button>` : ''}</div></div>`;
}
function vEtiquetas() {
  const pend = ET.filter(it => it.estado !== 'guardado'), listos = pend.filter(it => it.ref && (refEt(it).id || envioDeEt(it))), guard = ET.filter(it => it.estado === 'guardado').length;
  return `<div class="cab"><h1>Fotos de etiquetas</h1><span class="note">${ET.length ? `${ET.length} foto(s), ${guard} guardada(s)` : ''}</span></div>
  <p class="note" style="max-width:76ch">Subí varias fotos juntas. Leo el <b>código QR</b> de cada etiqueta (trae el ID de Cardinal) y pego la foto en su envío, donde queda como justificación. Si alguna no se lee, escribí el número que figura como "Orden". La <b>firma escrita a mano</b> (GE, Garano, Iván…) es la marca del depósito: queda anotada.</p>
  <section class="panel"><div class="fila"><div><label for="etin">Fotos</label><input id="etin" type="file" accept="image/*" multiple></div>
   <div><label for="etfirma">Firma del depósito que tienen (para todas, opcional)</label><input id="etfirma" value="${h(ETG.firma)}" placeholder="GE"></div></div>
   <label class="chk" style="border:0;padding-left:0"><input type="checkbox" id="etdepo" ${ETG.depo ? 'checked' : ''}><span><b>Están en el depósito ahora.</b> <span class="note">Los marca "Ingresó a depo" y la foto queda como prueba. Si solo querés guardar la foto, no lo tildes.</span></span></label>
   ${pend.length ? `<div class="fila" style="margin-top:8px"><div class="fijo"><button id="etgo" ${listos.length && !ETG.guardando ? '' : 'disabled'}>${ETG.guardando ? 'Guardando…' : `Guardar ${listos.length} foto(s)`}</button></div>${pend.length > listos.length ? `<p class="note">${pend.length - listos.length} sin ID: escribilo o quitala.</p>` : ''}</div>` : ''}
   ${guard && !pend.length ? `<div class="fila" style="margin-top:8px"><div class="fijo"><button class="sec" id="etclr">Empezar otra tanda</button></div></div>` : ''}</section>
  <div class="etgrid">${ET.map(etCard).join('')}</div>`;
}

/* =============== DEVOLUCIONES =============== */
const etapa = e => e.resultado === 'Rendido al vendedor' ? 'devuelto' : e.resultado === 'Lista para devolver' ? 'lista' : DEPO.includes(e.resultado) ? 'depo' : e.gestion_tipo === 'reclamo' ? 'pedido' : 'sinpedir';
const esDevol = e => (INV(e.tipo) || ['Pedido Cancelado', 'Devolución'].includes(e.estado) || ['En devolución', 'Cancelado: recuperar'].includes(e.categoria) || ['Lista para devolver', 'Rendido al vendedor', ...DEPO].includes(e.resultado))
  && (!done(e) || (e.resultado === 'Rendido al vendedor' && days(e.actualizado) <= 7));
function vDevoluciones() {
  const base = env().filter(esDevol);
  const clientes = uniq(base.map(e => e.cliente).filter(Boolean)); const l = base.filter(e => !DEV.cliente || e.cliente === DEV.cliente);
  const cols = [['sinpedir', 'Sin pedir', 'Nadie se lo pidió todavía al jefe de zona o al chofer'], ['pedido', 'Pedidos', 'Ya se pidieron: esperando que vuelvan'], ['depo', 'En el depósito', 'Separar por tienda'], ['lista', 'Listas para devolver', 'Esperan que las retire la tienda'], ['devuelto', 'Devueltas', 'Últimos 7 días']];
  const tks = ST.tickets.filter(t => ['devolucion', 'cambio', 'cancelacion'].includes(t.tipo) && !['resuelto', 'cerrado'].includes(t.estado));
  const porPedir = l.filter(e => ['sinpedir', 'pedido'].includes(etapa(e)) && !(isToday(e.gestion_ts) && e.gestion_tipo === 'reclamo'));
  const grupos = new Map(); for (const e of porPedir) { const k = chofer(e) || sug(e)?.r.nombre || ''; if (!k) continue; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(e) }
  return `<div class="cab"><h1>Devoluciones, inversas y cambios</h1><span class="note">${l.length} paquete(s)</span></div>
  <p class="note" style="max-width:74ch">Cancelados, inversas, retiros y cambios hasta que vuelven a la tienda. Elegí paquetes y movelos de etapa: cada paso pide un porqué (o una foto) y queda en la ficha del envío.</p>
  <div class="panel fila" style="padding:14px 18px"><div><label for="dvc">Cliente (tienda)</label><select id="dvc"><option value="">Todas</option>${clientes.map(c => `<option ${DEV.cliente === c ? 'selected' : ''}>${h(c)}</option>`).join('')}</select></div></div>
  ${SEL.size ? jPanel('devol') : ''}
  <div class="dos" style="grid-template-columns:repeat(auto-fit,minmax(230px,1fr))">${cols.map(([k, t, d]) => { const x = l.filter(e => etapa(e) === k); return `<section class="panel"><div class="cab"><h3>${t}</h3><b class="id">${x.length}</b></div><p class="note">${d}</p>${x.length ? x.slice(0, 120).map(e => `<label class="chk"><input type="checkbox" data-sel="${h(e.id)}" ${SEL.has(e.id) ? 'checked' : ''}><span><b>${h(e.dir)}</b><br><span class="note">${h(e.cliente)}, ${h(e.tipo || '')} ${h(e.estado)}${k === 'pedido' && e.gestion_ts ? `. Pedido ${hace(e.gestion_ts)}` : ''}. <a href="#" data-open="${h(e.id)}">Ver</a></span><br><span class="note">${h(quienTxt(e))}</span></span></label>`).join('') : '<p class="vacio">Vacío.</p>'}</section>` }).join('')}</div>
  ${grupos.size ? `<section class="panel"><h2>Pedirlos por WhatsApp, uno por persona</h2><p class="note">Los que faltan pedir hoy, agrupados por chofer de Cardinal o, si no tiene, por jefe de zona sugerido. Al mandar o copiar, pasan a "Pedidos".</p>
   ${[...grupos].sort((a, b) => b[1].length - a[1].length).map(([k, x]) => `<div class="grupo"><b>${h(k)}</b> <span class="note">${x.length} paquete(s)</span>${avisoBox(k, telDe(k), x, 'jefe')}</div>`).join('')}</section>` : ''}
  ${tks.length ? `<h2>Reclamos de devolución abiertos</h2>${ticketList(tks)}` : ''}`;
}

/* =============== RECORDATORIOS (repartidores y jefes de zona) =============== */
function vRecordar() {
  const base = env().filter(e => !done(e) && e.categoria !== SALIO && !DEPO.includes(e.resultado) && e.resultado !== 'Lista para devolver'
    && (RC.tipo === '' || (RC.tipo === 'flex' ? e.tipo === 'Flex' : e.tipo !== 'Flex' || (e.origen || []).includes('excel')))
    && (RC.cuando === 'todo' || !e.fecha || e.fecha <= today()) && (RC.cuando !== 'hoy' || e.fecha === today()));
  const grupos = new Map();
  for (const e of base) {
    let k = '';
    if (RC.ver === 'rep') { if (!ENTREGA.includes(e.estado) && !(e.origen || []).includes('excel')) continue; k = chofer(e) || (e.asignado && e.asignado !== 'Depósito' ? e.asignado : '') }
    else k = sug(e)?.r.nombre || '';
    if (!k) continue; if (!grupos.has(k)) grupos.set(k, []); grupos.get(k).push(e);
  }
  const sinPersona = base.filter(e => RC.ver === 'rep' ? (ENTREGA.includes(e.estado) && !chofer(e) && !e.asignado) : !sug(e)).length;
  const gl = [...grupos].sort((a, b) => b[1].length - a[1].length);
  const cardHtml = ([k, l]) => { const tel = RC.ver === 'rep' ? telDe(k) : (ST.resp.find(r => r.nombre === k)?.tel || ''); const av = l.filter(e => isToday(e.gestion_ts) && e.gestion_tipo === 'reclamo').length; const r = RC.ver === 'jefe' ? ST.resp.find(x => x.nombre === k) : null;
    return `<section class="panel"><div class="cab"><h3>${h(k)}${r ? ` <span class="chip c-gris">${h(r.nodo || 'Nodo 1')}</span>` : ''}</h3><span class="note">${l.length} paquete(s)${av ? `, <span class="c-ok">avisado hoy: ${av}</span>` : ''}</span></div>
     <ul class="mini">${l.slice(0, 8).map(e => `<li><a href="#" data-open="${h(e.id)}">${h(e.dir || e.id)}</a>${e.loc ? ', ' + h(e.loc) : ''} <span class="note">${h(e.estado)}${e.fecha ? ', ' + days(e.fecha) + ' d' : ''}</span></li>`).join('')}</ul>${l.length > 8 ? `<p class="note">Y ${l.length - 8} más (van todos en el mensaje, hasta 40).</p>` : ''}
     ${avisoBox(k, tel, l, RC.ver === 'rep' ? 'rep' : 'jefe')}${!tel && RC.ver === 'rep' ? `<p class="note">No tengo su WhatsApp. <a href="#" data-reptel="${h(k)}">Cargarlo</a></p>` : ''}</section>` };
  const sinTel = uniq(env().filter(e => !done(e)).map(chofer).filter(n => n && !repDe(n)));
  return `<div class="cab"><h1>Recordatorios</h1><span class="note">${base.length} abiertos con estos filtros</span></div>
  <div class="seg" role="tablist"><button role="tab" class="${RC.ver === 'rep' ? 'on' : ''}" data-rc="rep">A los repartidores</button><button role="tab" class="${RC.ver === 'jefe' ? 'on' : ''}" data-rc="jefe">A los jefes de zona</button></div>
  <p class="note" style="max-width:74ch">${RC.ver === 'rep' ? 'Lo que cada repartidor tiene en Cardinal y todavía no entregó. Un toque y le llega un solo WhatsApp con su lista; en cada envío queda anotado que se le recordó.' : 'Todo lo abierto agrupado por el jefe de zona <b>sugerido</b> por la localidad (Nodo y sábados incluidos). Un solo mensaje por jefe con todas las direcciones.'}</p>
  <div class="panel fila" style="padding:14px 18px"><div><label for="rct">Tipo</label><select id="rct">${[['', 'Todos'], ['part', 'Particulares y normales (sin Flex)'], ['flex', 'Solo Flex']].map(([v, t]) => `<option value="${v}" ${RC.tipo === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
   <div><label for="rcc">Fecha de entrega</label><select id="rcc">${[['hasta_hoy', 'De hoy o atrasados'], ['hoy', 'Solo de hoy'], ['todo', 'Todos, también futuros']].map(([v, t]) => `<option value="${v}" ${RC.cuando === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
  ${sinPersona ? `<div class="aviso c-nar">${sinPersona} paquete(s) no tienen ${RC.ver === 'rep' ? 'chofer en Cardinal ni alguien asignado' : 'una zona conocida'}: buscalos en <a href="#envios">Envíos</a>.</div>` : ''}
  <div class="dos" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">${gl.length ? gl.map(cardHtml).join('') : '<div class="panel"><p class="vacio">No hay nada para recordar con estos filtros.</p></div>'}</div>
  ${RC.ver === 'rep' ? `<section class="panel" id="repsec"><h2>Repartidores y sus WhatsApp</h2><p class="note">El nombre tiene que ser como figura en la columna "chofer" de Cardinal. Si aparece de varias formas, ponelas en "otros nombres".</p>
   <form id="repf"><div class="fila"><div><label for="rpn">Nombre (como en Cardinal)</label><input id="rpn" required list="rpl"><datalist id="rpl">${sinTel.map(n => `<option value="${h(n)}">`).join('')}</datalist></div><div><label for="rpt">WhatsApp</label><input id="rpt" inputmode="tel" placeholder="11 1234-5678"></div><div><label for="rpa">Otros nombres (separados por coma)</label><input id="rpa"></div></div><p class="err" id="rpe"></p><div class="fila"><div class="fijo"><button>Guardar repartidor</button></div><div class="fijo"><button type="button" class="sec" id="rpclr">Limpiar</button></div></div></form>
   ${sinTel.length ? `<p class="note" style="margin-top:10px">Choferes de Cardinal sin WhatsApp cargado: ${sinTel.map(n => `<a href="#" data-reptel="${h(n)}">${h(n)}</a>`).join(', ')}.</p>` : ''}
   ${ST.reps.length ? `<div class="scroll"><table class="stack"><thead><tr><th>Nombre</th><th>WhatsApp</th><th>Otros nombres</th><th></th></tr></thead><tbody>${ST.reps.map(r => `<tr><td data-l="Nombre">${h(r.nombre)}</td><td data-l="WhatsApp">${h(r.tel)}</td><td data-l="Otros nombres">${h((r.alias || []).join(', '))}</td><td><button class="sec mini" data-repedit="${r.id}">Editar</button> <button class="sec mini" data-repdel="${r.id}">Borrar</button></td></tr>`).join('')}</tbody></table></div>` : ''}</section>` : ''}`;
}

/* =============== CIERRE DEL DÍA =============== */
function vCierre() {
  const ab = env().filter(e => !done(e)), imp = ST.ultImp, impHoy = imp && isToday(imp.ts);
  const conf = paraConfirmar().length, sinHoy = ab.filter(sinGestionHoy).length;
  const entregar = ab.filter(e => ENTREGA.includes(e.estado) && e.fecha && e.fecha <= today() && e.categoria !== SALIO && !DEPO.includes(e.resultado));
  const entregarSinAviso = entregar.filter(e => !isToday(e.gestion_ts)).length;
  const dv = { sinpedir: 0, pedido: 0, depo: 0, lista: 0, devuelto: 0 }; for (const e of env().filter(esDevol)) dv[etapa(e)]++;
  const devHoy = env().filter(e => e.resultado === 'Rendido al vendedor' && isToday(e.actualizado)).length;
  const entHoy = env().filter(e => done(e) && isToday(e.actualizado) && (e.estado === 'Entregado' || e.resultado === 'Entregado')).length;
  const confHoy = env().filter(e => isToday(e.confirmado)).length, avisHoy = env().filter(e => isToday(e.gestion_ts) && e.gestion_tipo === 'reclamo').length;
  const tkN = ST.tickets.filter(t => t.estado === 'nuevo').length;
  const pasos = [
    [impHoy && imp.completo, 'Importar el export de abiertos de Cardinal', impHoy ? `Hecho ${hora(imp.ts)} por ${imp.usuario}${imp.completo ? '' : '. Ojo: sin marcar "trae todos los abiertos", así no se detecta lo que se cerró.'}` : 'Todavía no se importó hoy.', '#importar'],
    [conf === 0, 'Confirmar lo que se cerró en Cardinal', conf ? `Faltan ${conf}.` : 'No queda nada.', '#confirmar'],
    [entregarSinAviso === 0, 'Recordar a los repartidores lo que no entregaron', entregar.length ? `${entregar.length} de hoy o atrasados siguen sin entregar; ${entregarSinAviso} sin aviso hoy.` : 'No queda nada sin entregar.', '#recordatorios'],
    [dv.sinpedir === 0, 'Pedir los cancelados y devoluciones', `${dv.sinpedir} sin pedir, ${dv.pedido} pedidos, ${dv.depo} en el depósito, ${dv.lista} listos para devolver.`, '#devoluciones'],
    [sinHoy === 0, 'Gestionar lo abierto', `${sinHoy} abiertos sin gestionar hoy.`, '#envios'],
    [tkN === 0, 'Responder los reclamos de clientes', tkN ? `${tkN} sin responder.` : 'Ninguno nuevo.', '#reclamos']];
  const hice = [impHoy ? `Importé Cardinal (${hora(imp.ts)}).` : '', confHoy ? `Confirmé ${confHoy} que se habían cerrado en Cardinal.` : '', avisHoy ? `Consulté o recordé ${avisHoy} paquetes.` : '', entHoy ? `Se entregaron ${entHoy}.` : '', devHoy ? `Volvieron ${devHoy} a las tiendas.` : ''].filter(Boolean).join(' ');
  const falta = [conf ? `Confirmar ${conf} que se cerraron en Cardinal` : '', entregarSinAviso ? `Seguir ${entregarSinAviso} paquetes de hoy o atrasados que no se entregaron` : '', dv.sinpedir ? `Pedir ${dv.sinpedir} cancelados o devoluciones` : '', dv.depo + dv.lista ? `Devolver ${dv.depo + dv.lista} paquetes del depósito a las tiendas` : '', tkN ? `Responder ${tkN} reclamos de clientes nuevos` : ''].filter(Boolean).join('\n');
  const listos = pasos.filter(p => p[0]).length;
  return `<div class="cab"><h1>Cierre del día</h1><span class="note">${listos} de ${pasos.length} pasos listos</span></div>
  <div class="dos"><section class="panel"><h2>Antes de irte</h2><ol class="lista pasos">${pasos.map(([ok, t, d, link]) => `<li><span class="marca2 ${ok ? 'si' : 'no'}" aria-label="${ok ? 'Listo' : 'Falta'}">${ok ? '✓' : '!'}</span><a class="fila-link" href="${link}" ${link === '#envios' ? 'data-gest="sinhoy"' : ''}><span class="cuerpo"><span class="t">${t}</span><br><span class="note">${h(d)}</span></span></a></li>`).join('')}</ol></section>
  <section class="panel"><h2>Dejar el pase de turno</h2><p class="note">Te lo armé con lo de hoy. Corregilo si hace falta: cada línea de "qué falta" queda como tarea.</p>${paseForm(hice, falta)}</section></div>`;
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
    ...(admin() ? [['usuarios', 'Usuarios', 'Equipo y clientes externos, roles y contraseñas.'], ['responsables', 'Responsables y zonas', 'A quién se le consulta según la localidad.'], ['reglas', 'Reglas de estados', 'Qué significa cada estado de Cardinal según el tipo.'], ['copia', 'Copia de seguridad', ST.ultCopia ? 'Última: ' + hora(ST.ultCopia.ts) + '.' : 'Todavía no se hizo ninguna.']] : [])];
  const secc = cliente() ? [] : [['recordatorios', 'Recordatorios', 'WhatsApp a repartidores y jefes de zona.'], ['devoluciones', 'Devoluciones', 'Cancelados, inversas y cambios hasta la tienda.'], ['particulares', 'Particulares', 'Excel de los clientes.'], ['equipo', 'Equipo', 'Tareas y pases de turno.'], ['movimientos', 'Movimientos', 'La auditoría: quién cambió qué.'], ['cierre', 'Cierre del día', 'Lo que falta antes de irte y el pase de turno.'], ['etiquetas', 'Fotos de etiquetas', 'Subir varias juntas: leo el QR y las pego en su envío.']];
  return `<h1>${cliente() ? 'Cuenta' : 'Más'}</h1>${secc.length ? `<div class="panel solo-movil" style="padding:4px 16px"><ul class="lista">${secc.map(([k, t, d]) => `<li><a class="fila-link" href="#${k}">${ico(k)}<span class="cuerpo"><span class="t">${t}</span><br><span class="note">${d}</span></span></a></li>`).join('')}</ul></div>` : ''}<div class="panel" style="padding:4px 16px"><ul class="lista">${it.map(([k, t, d]) => `<li><a class="fila-link" href="#${k}"><span class="cuerpo"><span class="t">${t}</span><br><span class="note">${d}</span></span></a></li>`).join('')}</ul></div>`;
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
  const nodos = uniq(['Nodo 1', 'Nodo 2', ...ST.resp.map(r => r.nodo || 'Nodo 1')]);
  return `<h1>Responsables y zonas</h1><p class="note" style="max-width:74ch">De acá sale el <b>jefe sugerido</b> de cada envío según la localidad. Si la fecha del envío es sábado, se usan las zonas de los sábados; si no hay dato para ese sábado, se usa la de lunes a viernes y se avisa.</p>
  <section class="panel"><form id="rf"><div class="fila"><div><label for="rn">Nombre</label><input id="rn" required></div><div><label for="rt">Teléfono</label><input id="rt" inputmode="tel"></div><div><label for="rnodo">Nodo</label><input id="rnodo" list="rnl" value="Nodo 1"><datalist id="rnl">${nodos.map(n => `<option value="${h(n)}">`).join('')}</datalist></div></div>
   <label for="rz">Localidades y barrios de lunes a viernes, separados por coma</label><textarea id="rz" rows="2" placeholder="caballito, almagro, palermo"></textarea>
   <label for="rzs">Localidades y barrios de los sábados (si cambian)</label><textarea id="rzs" rows="2" placeholder="lanus, san fernando"></textarea>
   <p class="note">Si hay más de una coincidencia, gana la palabra más larga.</p><div class="fila"><div class="fijo"><button>Guardar responsable</button></div><div class="fijo"><button type="button" class="sec" id="rclr">Limpiar</button></div></div></form></section>
  ${nodos.map(n => { const rs = ST.resp.filter(r => (r.nodo || 'Nodo 1') === n); return rs.length ? `<section class="panel scroll"><h2>${h(n)}</h2><table class="stack"><thead><tr><th>Nombre</th><th>Teléfono</th><th>Lunes a viernes</th><th>Sábados</th><th></th></tr></thead><tbody>${rs.map(r => `<tr><td data-l="Nombre">${h(r.nombre)}</td><td data-l="Teléfono">${h(r.tel)}</td><td data-l="L a V">${h((r.zonas || []).join(', '))}</td><td data-l="Sábados">${(r.zonas_sabado || []).length ? h(r.zonas_sabado.join(', ')) : '<span class="note">Igual que en la semana</span>'}</td><td><button class="sec mini" data-redit="${r.id}">Editar</button> <button class="sec mini" data-rdel="${r.id}">Borrar</button></td></tr>`).join('')}</tbody></table></section>` : '' }).join('')}`;
}
function vReglas() {
  if (!admin()) return '<p>Solo administradores.</p>';
  const sinRegla = [...new Set(env().filter(e => e.categoria === 'Estado nuevo: revisar').map(e => e.estado + ' (' + (e.tipo || '*') + ')'))];
  return `<h1>Reglas de estados</h1><p class="note" style="max-width:72ch">Para cada estado de Cardinal, y si hace falta para cada tipo, decís en qué situación queda el envío y si sigue abierto. La regla del tipo exacto gana sobre la general (*): así una inversa "Entregado" sigue abierta hasta que vuelve al depósito.</p>
  ${sinRegla.length ? `<div class="aviso c-nar">Llegaron de Cardinal estados sin regla: ${sinRegla.map(h).join(', ')}.</div>` : ''}
  <section class="panel"><h2>Agregar o cambiar una regla</h2><form id="gf"><div class="fila"><div><label for="ge1">Estado de Cardinal</label><input id="ge1" required list="gel"><datalist id="gel">${[...new Set(env().map(e => e.estado))].map(s => `<option value="${h(s)}">`).join('')}</datalist></div><div><label for="ge2">Tipo (* es cualquiera)</label><input id="ge2" value="*" list="gtl"><datalist id="gtl">${['*', 'Normal', 'Flex', 'Inversa', 'Retiro', 'Cambio', 'Particular'].map(s => `<option value="${s}">`).join('')}</datalist></div><div><label for="ge3">Situación</label><input id="ge3" required list="gcl"><datalist id="gcl">${CATS().map(c => `<option value="${h(c)}">`).join('')}</datalist></div><div><label for="ge4">¿Qué hacemos con este estado?</label><select id="ge4"><option value="1">Seguirlo (queda abierto)</option><option value="0">Ya terminó (queda cerrado)</option><option value="esp">En espera: no nos llegó, no seguirlo</option></select></div></div><label for="ge5">Qué hay que hacer</label><input id="ge5"><p class="err" id="gerr"></p><div class="fila"><div class="fijo"><button>Guardar regla</button></div><div class="fijo"><button type="button" class="sec" id="recalc">Aplicar las reglas a los envíos cargados</button></div></div></form></section>
  <section class="panel scroll"><table class="stack"><thead><tr><th>Estado</th><th>Tipo</th><th>Situación</th><th>Abierto</th><th>Qué hacer</th><th></th></tr></thead><tbody>${ST.reglas.map(r => `<tr><td>${h(r.estado)}</td><td>${h(r.tipo)}</td><td>${h(r.categoria)}</td><td>${r.seguir === false ? '<span class="chip c-gris">En espera</span>' : r.abierto ? '<span class="chip c-azul">Abierto</span>' : '<span class="chip c-ok">Cerrado</span>'}</td><td>${h(r.accion)}</td><td><button class="sec mini" data-gedit="${r.id}">Editar</button> <button class="sec mini" data-gdel="${r.id}">Borrar</button></td></tr>`).join('')}</tbody></table></section>`;
}
function vImportar() {
  return `<h1>Importar Cardinal</h1><section class="panel" style="max-width:820px"><p>Subí uno o varios CSV exportados de Cardinal. La base agrega lo nuevo, actualiza lo que ya estaba sin borrar lo que cargó el equipo, y aplica las <a href="#reglas">reglas de estados</a>.</p>
  <p><a class="sec mini" href="#etiquetas" style="display:inline-flex;align-items:center;min-height:38px;padding:0 12px;border-radius:var(--r1);text-decoration:none">Subir fotos de etiquetas</a></p>
  <ul class="note"><li>No hace falta exportar los Entregados: lo que desaparece del export de abiertos se detecta solo.</li><li>Un Entregado normal que no seguíamos no se carga.</li><li>Un Entregado de inversa, retiro o cambio queda abierto hasta que vuelve al depósito.</li><li>Lo que cambió en Cardinal figura en Movimientos como "Cardinal".</li></ul>
  <label class="chk" style="border:0;padding-left:0"><input type="checkbox" id="icomp" checked><span><b>Este export trae todos los abiertos</b> (todos los estados menos Entregado; los Devueltos pueden venir o no).<br><span class="note">Lo que estaba abierto acá y no vino pasa a <a href="#confirmar">Confirmar</a>: en Cardinal ya se entregó o se devolvió. Si bajaste solo algunos estados, destildalo.</span></span></label>
  ${IMPN ? `<div class="aviso c-nar" role="alertdialog" aria-labelledby="impnt"><b id="impnt">Llegaron estados de Cardinal que la app no conoce.</b> Por ahora quedaron abiertos en "Estado nuevo: revisar". Decí qué hacer con cada uno:
   <ul class="lista" style="margin-top:6px">${IMPN.map(c => `<li style="align-items:center"><div class="cuerpo"><b>${h(c.estado)}</b> <span class="note">${c.n} envío${c.n > 1 ? 's' : ''}</span></div>${admin() ? `<div class="estbtns"><button class="mini" data-estn="seguir" data-est="${h(c.estado)}">Seguirlo</button><button class="mini sec" data-estn="esp" data-est="${h(c.estado)}">No nos llega: en espera</button><button class="mini sec" data-estn="x" data-est="${h(c.estado)}">Después</button></div>` : '<span class="note">Avisale a un administrador</span>'}</li>`).join('')}</ul></div>` : ''}
  ${IMPV ? `<div class="aviso c-nar" role="alertdialog" aria-labelledby="impvt"><b id="impvt">Este archivo es de ${hora(IMPV.ex)} (${haceTxt(IMPV.ex)}).</b>
   <ul style="margin:6px 0 8px 18px;padding:0">${IMPV.motivos.map(m => `<li>${h(m)}</li>`).join('')}</ul>
   No se va a pisar nada más nuevo: lo que ya está actualizado se saltea, y lo que no coincida queda en <b>Para revisar</b>.
   <div class="fila" style="margin-top:10px;align-items:end"><div style="flex:0 1 240px"><label for="impvh">¿Lo bajaste de Cardinal a otra hora? Corregila</label><input id="impvh" type="datetime-local" value="${h(dtLocal(IMPV.ex))}"></div><div class="fijo"><button data-impv="si">Importar igual</button></div><div class="fijo"><button class="sec" data-impv="x">Cancelar</button></div></div></div>` : ''}
  ${IMPQ ? `<div class="aviso c-nar" role="alertdialog" aria-labelledby="impqt"><b id="impqt">Este archivo no trae ${IMPQ.faltan} de los ${IMPQ.total} envíos abiertos (${Math.round(IMPQ.faltan * 100 / IMPQ.total)} %).</b><br>Si el export trae todos los abiertos, esos ${IMPQ.faltan} pasan a Confirmar como cerrados en Cardinal. Si bajaste solo algunos estados, importalo sin marcar.
   <div class="fila" style="margin-top:10px"><div class="fijo"><button data-impq="si">Sí, trae todos: marcarlos</button></div><div class="fijo"><button class="sec" data-impq="no">Importar sin marcar</button></div><div class="fijo"><button class="sec" data-impq="x">Cancelar</button></div></div></div>` : ''}
  <label for="if">Archivos: CSV de selección y/o Excel de ruta (route_….xlsx)</label><input id="if" type="file" accept=".csv,text/csv,.xlsx,.xls" multiple>
  <p class="note">El Excel de ruta trae el chofer, el destinatario y los Entregados de esa ruta: se cierran solos. Como trae una sola ruta, no cuenta como "todos los abiertos". El PDF de ruta no hace falta: trae lo mismo que el Excel.</p><div class="prog" style="margin-top:14px"><i id="ip" style="width:${IMP.pct}%"></i></div><p id="im" class="note">${h(IMP.msg)}</p></section>
  ${ST.ultImp ? `<p class="note">Última importación ${hora(ST.ultImp.ts)} por ${h(ST.ultImp.usuario)}: ${ST.ultImp.nuevos} nuevos, ${ST.ultImp.actualizados} actualizados, ${ST.ultImp.cambios_estado} cambios de estado${ST.ultImp.completo ? `, ${ST.ultImp.salieron} pasaron a Confirmar` : ''}.</p>` : ''}`;
}
function vExportar() { return `<h1>Exportar</h1><section class="panel"><p>Descargá los envíos cargados (abiertos y movidos en los últimos 14 días) como CSV para Excel o Google Sheets.</p><button id="xdl">Descargar CSV</button></section>` }

/* =============== COPIA DE SEGURIDAD =============== */
const TABLAS_COPIA = [['envios', 'id'], ['eventos', 'id'], ['evidencias', 'id'], ['reclamos', 'id'], ['importaciones', 'id'], ['tickets', 'id'], ['ticket_mensajes', 'id'], ['tareas', 'id'], ['pases', 'id'],
  ['perfiles', 'creado'], ['responsables', 'id'], ['reglas', 'id'], ['repartidores', 'id'], ['mapeos', 'cliente'], ['copias', 'id']];
const diasCopia = () => ST.ultCopia ? days(ST.ultCopia.ts) : null;
function vCopia() {
  const d = diasCopia();
  return `<h1>Copia de seguridad</h1><section class="panel" style="max-width:760px">
   <p>El plan gratis de Supabase <b>no guarda copias solo</b>. Una vez por semana, descargá la copia completa y guardala en tu Drive. Si algún día se borra algo por error, con ese archivo se recupera.</p>
   <p class="${d === null || d > 7 ? 'c-mal' : 'c-ok'}"><b>${d === null ? 'Todavía no se hizo ninguna copia.' : `Última copia: ${hora(ST.ultCopia.ts)}, por ${h(ST.ultCopia.usuario)}${d > 7 ? `. Hace ${d} días: toca hacer otra.` : '.'}`}</b></p>
   <ul class="note"><li>Es un Excel con una hoja por tabla: envíos, movimientos, justificaciones, consultas, reclamos de clientes, tareas, pases, usuarios, jefes de zona, reglas y repartidores.</li><li>Las fotos no van en el Excel: quedan en Supabase (Storage).</li><li>Si pasan 7 días sin copia, te llega un aviso.</li></ul>
   <button id="copgo">Descargar copia completa</button><p class="note" id="copmsg"></p></section>`;
}
async function hacerCopia(btn) {
  if (!window.XLSX) { toast('No cargó el armador de Excel. Recargá la página.', 1); return }
  btn.disabled = true; const msg = $('#copmsg'); const wb = XLSX.utils.book_new(), cuenta = {};
  const plano = v => v == null ? '' : Array.isArray(v) ? v.join(' | ') : typeof v === 'object' ? JSON.stringify(v) : typeof v === 'string' && v.length > 32000 ? v.slice(0, 32000) : v;
  try {
    for (const [t, ord] of TABLAS_COPIA) {
      if (msg) msg.textContent = `Leyendo ${t}…`;
      const filas = await pageAll(() => sb.from(t).select('*').order(ord)); cuenta[t] = filas.length;
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(filas.length ? filas.map(f => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, plano(v)]))) : [{ vacia: '' }]), t.slice(0, 31));
    }
    XLSX.writeFile(wb, `copia-operaciones-${today()}.xlsx`);
    const { error } = await sb.rpc('registrar_copia', { p_detalle: cuenta }); if (error) throw error;
    const { data } = await sb.from('copias').select('*').order('ts', { ascending: false }).limit(1); ST.ultCopia = data?.[0] || null;
    toast(`Copia descargada: ${Object.values(cuenta).reduce((a, b) => a + b, 0)} filas. Guardala en tu Drive.`); render();
  } catch (e) { if (msg) msg.textContent = 'No se pudo hacer la copia: ' + errMsg(e); btn.disabled = false }
}

/* =============== render y rutas =============== */
function render() {
  const app = $('#app');
  if (!CFG.SUPABASE_URL || CFG.SUPABASE_URL.includes('TU-PROYECTO')) { app.innerHTML = '<main><h1>Falta configurar</h1><p>Completá <b>config.js</b> con la URL y la clave publicable de tu proyecto de Supabase. Los pasos están en LEEME.md.</p></main>'; return }
  if (!SES || RECOVERY) { if (!$('#lf') && !$('#pf2') && !$('#rcv')) app.innerHTML = loginView(); return }
  if (!ME) { app.innerHTML = '<main><h1>Operaciones</h1><p class="note">Cargando tus datos…</p></main>'; return }
  groups();
  const V = staff() ? { copia: admin() ? vCopia : vMas, inicio: vInicio, envios: vEnvios, etiquetas: vEtiquetas, confirmar: vConfirmar, recordatorios: vRecordar, cierre: vCierre, reclamos: vReclamos, 'nuevo-reclamo': vNuevoReclamo, ticket: vTicket, equipo: vEquipo, devoluciones: vDevoluciones, particulares: vParticulares, movimientos: vMov, mas: vMas, cuenta: vCuenta, usuarios: vUsuarios, responsables: vResp, reglas: vReglas, importar: vImportar, exportar: vExportar }
                    : { inicio: vInicio, envios: vEnvios, reclamos: vReclamos, 'nuevo-reclamo': vNuevoReclamo, ticket: vTicket, mas: vMas, cuenta: vCuenta };
  const fn = V[VIEW] || vInicio;
  const y = scrollY, a = document.activeElement, fid = a?.id, pos = a?.selectionStart, dy = document.querySelector('.cajon>div')?.scrollTop;
  app.innerHTML = shell(fn()) + (DLG ? detail(DLG) : ''); scrollTo(0, y);
  if (dy != null && DLG) { const d = document.querySelector('.cajon>div'); if (d) d.scrollTop = dy }
  if (fid && ['fq', 'mq', 'tq', 'bq', 'cq'].includes(fid)) { const el = document.getElementById(fid); if (el) { el.focus(); try { el.setSelectionRange(pos, pos) } catch (e) {} } }
}
let PEND = false;
function soft() { const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.closest('main,.cajon,.login') && !['fq', 'mq', 'tq', 'bq', 'cq'].includes(a.id)) { PEND = true; return } if (FOTOS.length && (VIEW === 'ticket' || VIEW === 'nuevo-reclamo')) { PEND = true; return } if (JF.length || (VIEW === 'etiquetas' && ET.length)) { PEND = true; return } render() }
document.addEventListener('focusout', () => { if (PEND) setTimeout(() => { const a = document.activeElement; if (!(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) && !FOTOS.length && !JF.length && !(VIEW === 'etiquetas' && ET.length)) { PEND = false; render() } }, 150) });
function irA(link) { if (!link) return; if (location.hash === link) route(true); else location.hash = link }
function route(nav) {
  const [v, p] = (location.hash.slice(1) || 'inicio').split('/'); const prev = VIEW; VIEW = v; PARAM = p ? decodeURIComponent(p) : ''; DLG = null; if (nav) NOTIFS = false;
  if (v !== prev) { SEL.clear(); JM = null; JF = []; JN = ''; window.scrollTo(0, 0) }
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
const dtLocal = ms => { const d = new Date(ms); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16) };
const haceTxt = ms => { const m = Math.round((Date.now() - ms) / 60000); return m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} días` };
async function recalcYa() { const { data } = await sb.from('reglas').select('*').order('estado'); ST.reglas = data || []; const { error } = await sb.rpc('recalcular_categorias'); if (error) { toast(errMsg(error), 1); return false } await loadAll(); return true }
const setImp = (pct, msg, bar = '#ip', txt = '#im') => { IMP = { pct, msg }; const b = $(bar), m = $(txt); if (b) b.style.width = pct + '%'; if (m) m.textContent = msg };
// Excel de ruta de Cardinal (route_….xlsx) → mismas columnas que el CSV de selección
async function leerImp(f) {
  if (/\.pdf$/i.test(f.name)) throw new Error(`"${f.name}" es el PDF de ruta: subí el Excel de ruta (route_….xlsx), que trae lo mismo y más.`);
  if (!/\.xlsx?$/i.test(f.name)) return { ruta: false, rows: parseCSV(await f.text()) };
  if (!window.XLSX) throw new Error('No cargó el lector de Excel. Recargá la página.');
  const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }), ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false });
  if (!rows.length || !('Int. ID' in rows[0])) throw new Error(`"${f.name}" no parece un Excel de ruta de Cardinal (no tiene la columna "Int. ID").`);
  const t = v => String(v ?? '').trim();
  return { ruta: true, rows: rows.map(r => ({ entrega: t(r['Fecha']), internalID: t(r['Int. ID']), externalID: t(r['Ext. ID']), client: t(r['Cliente']), tipo: t(r['Tipo Orden']), chofer: t(r['Chofer']), address: t(r['Destino']), town: t(r['Localidad']), CP: t(r['CP']), status: t(r['Estado']), destinatario: t(r['Nombre']) })) };
}
async function importFiles(files, opts = {}) {
  let completo = opts.completo ?? !!$('#icomp')?.checked; files.sort((a, b) => a.name.localeCompare(b.name));
  const map = new Map(); let total = 0, rutas = 0;
  for (const f of files) { let r0; try { r0 = await leerImp(f) } catch (e) { setImp(0, e.message); return } if (r0.ruta) rutas++; for (const r of r0.rows) { total++; if (r.internalID) map.set(r.internalID, r) } }
  if (rutas) completo = false;
  // hora en que se bajó de Cardinal: la del archivo más viejo (la que tiene la compu al descargarlo)
  const ex = opts.ex ?? Math.min(...files.map(f => f.lastModified || Date.now()));
  if (!opts.visto) {
    const { data: ant } = await sb.rpc('antes_de_importar', { p_exportado: new Date(ex).toISOString() });
    const motivos = [];
    if (ant?.ult_exportado && new Date(ant.ult_exportado) > ex) motivos.push(`${ant.ult_usuario === yoNombre() ? 'Vos ya importaste' : ant.ult_usuario + ' ya importó'} un archivo más nuevo (bajado ${hora(ant.ult_exportado)}).`);
    if (Date.now() - ex > 3600e3 && ant?.gestiones) motivos.push(`Después de esa hora hubo ${ant.gestiones} gestiones${ant.quienes?.length ? ' (' + ant.quienes.join(', ') + ')' : ''}.`);
    if (motivos.length) { IMPV = { files, ex, motivos, opts: { ...opts, completo } }; setImp(0, ''); render(); return }
  }
  // si falta mucho de lo abierto, seguramente el export no traía todos: preguntar antes de mandarlos a Confirmar
  if (completo && !opts.forzar) {
    const ab = env().filter(e => !done(e) && (e.origen || []).includes('cardinal') && e.categoria !== SALIO), faltan = ab.filter(e => !map.has(e.id)).length;
    if (ab.length >= 20 && faltan > 10 && faltan / ab.length > 0.3) { IMPQ = { files, faltan, total: ab.length, ex }; setImp(0, ''); render(); return }
  }
  const rows = [...map.values()]; const reglaDe = r => ST.reglas.find(g => g.estado === r.status && g.tipo === r.tipo) || ST.reglas.find(g => g.estado === r.status && g.tipo === '*');
  const cuenta = {}; for (const r of rows) if (r.status) { const g = reglaDe(r), k = r.status; cuenta[k] = cuenta[k] || { estado: k, n: 0, nueva: !g, espera: g?.seguir === false }; cuenta[k].n++ }
  if (!rows.length) { setImp(0, 'No encontré filas con internalID en esos archivos.'); return }
  setImp(2, 'Preparando…');
  const { data: imp, error } = await sb.rpc('iniciar_importacion', { p_archivos: files.map(f => f.name), p_completo: completo, p_exportado: new Date(ex).toISOString() }); if (error) { setImp(0, errMsg(error)); return }
  for (let i = 0; i < rows.length; i += 300) { const { error: e2 } = await sb.rpc('importar_lote', { p_imp: imp, p_filas: rows.slice(i, i + 300) }); if (e2) { setImp(IMP.pct, 'Error: ' + errMsg(e2) + '. Podés volver a importar: no duplica.'); return } setImp(Math.round(5 + 90 * Math.min(rows.length, i + 300) / rows.length), `Guardando ${Math.min(rows.length, i + 300)} de ${rows.length}…`) }
  const { data: fin, error: e3 } = await sb.rpc('finalizar_importacion', { p_imp: imp }); if (e3) { setImp(95, 'Error al terminar: ' + errMsg(e3)); return }
  await loadAll();
  const fr = (n, t) => n ? ' ' + t.replace('#', n) : '';
  setImp(100, `Listo. Archivo de Cardinal bajado ${hora(new Date(ex).toISOString())}: ${fin.nuevos} nuevos y ${fin.actualizados} actualizados.` + fr(fin.cambios_estado, '# cambiaron de estado en Cardinal.') + fr(fin.ignorados, '# cerrados que no seguíamos no se cargaron.') + fr(fin.en_espera, '# en espera (por ejemplo API: no nos llegaron) no se cargaron.') + fr(fin.unificados, '# se unieron con fichas anteriores.') + (fin.completo ? fr(fin.salieron, '# abiertos no vinieron: pasaron a Confirmar.') : '') + fr(total - rows.length, '# filas repetidas entre archivos se unificaron.') + fr(fin.viejos, '# no se tocaron porque ya había datos más nuevos.') + fr(fin.choques, '# no coinciden con lo que gestionó el equipo: quedaron en "Para revisar".') + (rutas ? ' Excel de ruta: no se buscó qué faltó, porque una ruta no trae todos los abiertos.' : ''));
  const nuevos = Object.values(cuenta).filter(c => c.nueva); IMPN = nuevos.length ? nuevos : null;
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
  if (id === 'repf') { lock(); const body = { nombre: val('rpn').replace(/\s+/g, ' '), tel: val('rpt'), alias: val('rpa').split(/[,;\n]+/).map(x => x.trim()).filter(Boolean) }; const rid = ev.target.dataset.id;
    const { error } = rid ? await sb.from('repartidores').update(body).eq('id', rid) : await sb.from('repartidores').upsert(body, { onConflict: 'nombre' });
    if (error) { $('#rpe').textContent = errMsg(error); unlock(); return } const { data } = await sb.from('repartidores').select('*').order('nombre'); ST.reps = data || []; toast('Repartidor guardado.'); render(); return }
  if (id === 'rf') { lock(); const body = { nombre: val('rn'), tel: val('rt'), nodo: val('rnodo') || 'Nodo 1', zonas: val('rz').split(/[,;\n]+/).map(norm).filter(Boolean), zonas_sabado: val('rzs').split(/[,;\n]+/).map(norm).filter(Boolean) }; const rid = ev.target.dataset.id;
    const { error } = rid ? await sb.from('responsables').update(body).eq('id', rid) : await sb.from('responsables').insert(body); if (error) toast(errMsg(error), 1); else toast('Responsable guardado.'); ev.target.reset(); delete ev.target.dataset.id; unlock(); return }
  if (id === 'gf') { lock(); const v4 = val('ge4'); const body = { estado: val('ge1'), tipo: val('ge2') || '*', categoria: val('ge3') || (v4 === 'esp' ? 'En espera: no nos llegó' : ''), abierto: v4 === '1', seguir: v4 !== 'esp', accion: val('ge5') || (v4 === 'esp' ? 'No se sigue hasta que Cardinal lo pase a otro estado' : '') };
    const { error } = await sb.from('reglas').upsert(body, { onConflict: 'estado,tipo' }); if (error) { $('#gerr').textContent = errMsg(error); unlock(); return } const { data } = await sb.from('reglas').select('*').order('estado'); ST.reglas = data || []; unlock(); if (await recalcYa()) toast('Regla guardada y aplicada a lo que ya estaba cargado.'); render(); return }
});
document.addEventListener('click', async ev => {
  if (ev.target.id === 'cajon') { DLG = null; render(); return }
  if (ev.target.classList?.contains('visor')) { ev.target.remove(); return }
  if (NOTIFS && !ev.target.closest('.notifs,#bell')) { NOTIFS = false; render() }
  const t = ev.target.closest('[data-notif],[data-pw],[data-lmode],[data-res],[data-open],[data-copy],[data-cat],[data-resp],[data-gest],[data-toggle],[data-redit],[data-rdel],[data-gedit],[data-gdel],[data-hecha],[data-reabrir],[data-tk],[data-ver],[data-reclamar],[data-impq],[data-fx],[data-etdel],[data-jm],[data-lotiene],[data-avisar],[data-rc],[data-reptel],[data-repedit],[data-repdel],button,a'); if (!t) return;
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
  if (t.dataset.avisar) { const ids = t.dataset.avisar.split(',').filter(Boolean); sb.rpc('avisar_envios', { p_ids: ids, p_quien: t.dataset.quien, p_canal: 'WhatsApp', p_texto: t.dataset.atxt || 'Consulta' }).then(async ({ error }) => { if (error) toast(errMsg(error), 1); else { await refrescar(ids); toast(`Anotado en ${ids.length} envío(s): se le avisó a ${t.dataset.quien}.`); render() } }) }
  if (t.dataset.copy !== undefined) { ev.preventDefault(); try { await navigator.clipboard.writeText(t.dataset.copy); t.textContent = 'Copiado' } catch (e) { t.textContent = 'No se pudo copiar' } return }
  if (t.dataset.cat) F = { q: '', resp: '', origen: '', cat: t.dataset.cat, alerta: false, gest: '' };
  if (t.dataset.resp) F = { q: '', resp: t.dataset.resp, origen: '', cat: '__abiertos', alerta: false, gest: '' };
  if (t.dataset.rev) F = { q: '', resp: '', origen: '', cat: '__revisar', alerta: false, gest: '' };
  if (t.dataset.gest) F = { q: '', resp: '', origen: '', cat: '__abiertos', alerta: false, gest: t.dataset.gest };
  if (t.id === 'fqx') { ev.preventDefault(); F.q = ''; render(); return }
  if (t.dataset.tk) { TK.estado = t.dataset.tk; render(); return }
  if (t.dataset.res) { DRES = DRES === t.dataset.res ? '' : t.dataset.res; for (const b of document.querySelectorAll('#chips [data-res]')) b.classList.toggle('on', b.dataset.res === DRES);
    const pide = PIDE.includes(DRES), l = $('#gnl'), n = $('#gn'); if (l) l.innerHTML = pide ? 'Por qué <span class="c-nar">(obligatorio, o sumá una foto)</span>' : 'Qué te respondieron (opcional)'; if (n) n.placeholder = pide ? 'Ej.: en Cardinal figura entregado el 11/12' : 'Ej.: lo tiene en la camioneta, sale mañana'; return }
  if (t.id === 'gmas') { DMAS = !DMAS; keepForm(() => render()); return }
  if (t.id === 'gacam') { DGA = !DGA; keepForm(() => render()); return }
  if (t.dataset.lotiene) { const n = t.dataset.lotiene; DGA = true; await keepForm(() => render()); const a = $('#ga'); if (a) a.value = n; const q = $('#gq'); if (q) q.value = n; $('#gn')?.focus(); toast(`Anotado ${n} como quien lo tiene. Escribí cómo lo confirmaste y tocá "Guardar".`); return }
  if (t.dataset.jm) { const opts = VIEW === 'devoluciones' ? DEVMOT : MOT; JM = opts.find(x => x[0] === t.dataset.jm) || null; JN = $('#jn')?.value || JN;
    if (JM && JM[0] === 'Entregado' && !JN.trim()) JN = 'No vino en el export de abiertos de Cardinal: allá figura entregado.'; render(); return }
  if (t.id === 'jgo') { const ids = [...SEL]; if (!ids.length || !JM) return; const nota = val('jn'); if (!nota && !JF.length) { $('#jerr').textContent = 'Escribí por qué o subí una foto.'; return }
    t.disabled = true; t.textContent = 'Guardando…';
    try { const fotos = JF.length ? await subirEvid(JF) : []; const { data, error } = await sb.rpc('confirmar_envios', { p_ids: ids, p_motivo: JM[0], p_resultado: JM[1], p_nota: nota, p_fotos: fotos }); if (error) throw error;
      toast(`${data} envío(s): ${JM[0]}. Quedó en la auditoría.`); SEL.clear(); JM = null; JF = []; JN = ''; await refrescar(ids); render() }
    catch (e) { const er = $('#jerr'); if (er) er.textContent = 'No se pudo guardar: ' + errMsg(e); t.disabled = false; t.textContent = 'Confirmar' } return }
  if (t.dataset.rc) { RC.ver = t.dataset.rc; render(); return }
  if (t.dataset.estn) { const est = t.dataset.est, k = t.dataset.estn; IMPN = (IMPN || []).filter(c => c.estado !== est); if (!IMPN.length) IMPN = null;
    if (k === 'x') { render(); return }
    if (k === 'seguir') { location.hash = 'reglas'; await new Promise(r => setTimeout(r, 250)); const a = $('#ge1'); if (a) { a.value = est; $('#ge4').value = '1'; $('#ge3').focus(); toast(`Elegí en qué situación queda "${est}" y qué hay que hacer.`) } return }
    t.disabled = true; const { error } = await sb.from('reglas').upsert({ estado: est, tipo: '*', categoria: 'En espera: no nos llegó', abierto: false, seguir: false, accion: 'No se sigue hasta que Cardinal lo pase a otro estado' }, { onConflict: 'estado,tipo' });
    if (error) { toast(errMsg(error), 1); render(); return } if (await recalcYa()) toast(`"${est}" queda en espera: no se sigue hasta que cambie en Cardinal.`); render(); return }
  if (t.dataset.impv) { const q = IMPV, v = $('#impvh')?.value; IMPV = null; render(); if (q && t.dataset.impv === 'si') importFiles(q.files, { ...q.opts, ex: v ? new Date(v).getTime() : q.ex, visto: true }); else setImp(0, 'Importación cancelada.'); return }
  if (t.dataset.impq) { const q = IMPQ; IMPQ = null; render(); if (q && t.dataset.impq === 'si') importFiles(q.files, { forzar: true, ex: q.ex, visto: true }); else if (q && t.dataset.impq === 'no') importFiles(q.files, { completo: false, ex: q.ex, visto: true }); return }
  if (t.id === 'copgo') { hacerCopia(t); return }
  if (t.id === 'fmas') { FMAS = !FMAS; render(); return }
  if (t.dataset.fx) { const k = t.dataset.fx; F[k] = k === 'alerta' ? false : ''; render(); return }
  if (t.id === 'fclr') { for (const k of EXTRA) F[k] = k === 'alerta' ? false : ''; render(); return }
  if (t.dataset.etdel) { ET.splice(+t.dataset.etdel, 1); render(); return }
  if (t.id === 'etclr') { ET = []; render(); return }
  if (t.id === 'etgo') { ETG.guardando = true; render(); const ids = []; let ok = 0, mal = 0;
    for (const it of ET) { if (it.estado === 'guardado' || !it.ref) continue; const r = refEt(it); const e = envioDeEt(it); if (!r.id && !e) continue;
      try { const [foto] = await subirEvid([it.file]); const { data, error } = await sb.rpc('agregar_etiqueta', { p_id: e ? e.id : r.id, p_ext: r.ext || it.ext || '', p_foto: foto, p_firma: it.firma || ETG.firma, p_en_depo: ETG.depo, p_nota: '' }); if (error) throw error;
        it.estado = 'guardado'; it.envio = data.id; ids.push(data.id); ok++ } catch (er) { it.estado = 'error'; it.msg = errMsg(er); mal++ } }
    ETG.guardando = false; if (ids.length) await refrescar(ids); toast(`${ok} foto(s) guardada(s) en su envío${mal ? `, ${mal} con error` : ''}.`); render(); return }
  if (t.dataset.reptel) { ev.preventDefault(); RC.ver = 'rep'; if (VIEW !== 'recordatorios') { location.hash = 'recordatorios'; await new Promise(r => setTimeout(r, 50)) } else render(); const n = $('#rpn'); if (n) { const r = repDe(t.dataset.reptel); n.value = r?.nombre || t.dataset.reptel; $('#rpt').value = r?.tel || ''; $('#rpa').value = (r?.alias || []).join(', '); if (r) $('#repf').dataset.id = r.id; $('#repsec').scrollIntoView({ block: 'start' }); $('#rpt').focus() } return }
  if (t.dataset.repedit) { const r = ST.reps.find(x => String(x.id) === t.dataset.repedit); $('#rpn').value = r.nombre; $('#rpt').value = r.tel || ''; $('#rpa').value = (r.alias || []).join(', '); $('#repf').dataset.id = r.id; $('#repsec').scrollIntoView({ block: 'start' }); return }
  if (t.dataset.repdel) { if (t.textContent !== '¿Seguro?') { t.textContent = '¿Seguro?'; return } const { error } = await sb.from('repartidores').delete().eq('id', t.dataset.repdel); if (error) toast(errMsg(error), 1); const { data } = await sb.from('repartidores').select('*').order('nombre'); ST.reps = data || []; render(); return }
  if (t.id === 'rpclr') { $('#repf').reset(); delete $('#repf').dataset.id; return }
  if (t.id === 'gsave') { const e = ST.envios.get(DLG); const a = val('ga'), txt = val('gn'); if (!DRES && !txt && !JF.length && a === (e.asignado || '')) { $('#ge').textContent = 'Elegí qué pasó, escribí una nota o cambiá quién lo tiene.'; return }
    if (PIDE.includes(DRES) && DRES !== (e.resultado || '') && !txt && !JF.length) { $('#ge').textContent = `Para marcarlo como "${DRES}" escribí por qué o subí una foto.`; return }
    t.disabled = true; t.textContent = 'Guardando…'; let fotos = [];
    try { if (JF.length) fotos = await subirEvid(JF) } catch (er) { t.disabled = false; t.textContent = 'Guardar'; $('#ge').textContent = 'No se pudieron subir las fotos: ' + errMsg(er); return }
    const { error } = await sb.rpc('registrar_gestion', { p_envio: DLG, p_resultado: DRES, p_canal: val('gc'), p_quien: val('gq'), p_texto: txt, p_asignado: a === (e.asignado || '') ? null : a, p_fotos: fotos });
    if (error) { t.disabled = false; t.textContent = 'Guardar'; $('#ge').textContent = 'No se pudo guardar: ' + errMsg(error); return } JF = []; toast('Gestión guardada.'); document.activeElement?.blur(); PEND = false; openDetail(DLG, true); return }
  if (t.dataset.hecha || t.dataset.reabrir) { t.disabled = true; const { error } = await sb.from('tareas').update({ hecha: t.dataset.hecha ? new Date().toISOString() : null }).eq('id', t.dataset.hecha || t.dataset.reabrir); if (error) toast(errMsg(error), 1); return }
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
  if (t.dataset.redit) { const r = ST.resp.find(x => String(x.id) === t.dataset.redit); $('#rn').value = r.nombre; $('#rt').value = r.tel || ''; $('#rz').value = (r.zonas || []).join(', '); $('#rzs').value = (r.zonas_sabado || []).join(', '); $('#rnodo').value = r.nodo || 'Nodo 1'; $('#rf').dataset.id = r.id; scrollTo(0, 0); return }
  if (t.id === 'rclr') { $('#rf').reset(); delete $('#rf').dataset.id; return }
  if (t.dataset.rdel) { if (t.textContent !== '¿Seguro?') { t.textContent = '¿Seguro?'; return } const { error } = await sb.from('responsables').delete().eq('id', t.dataset.rdel); if (error) toast(errMsg(error), 1); return }
  if (t.dataset.gedit) { const r = ST.reglas.find(x => String(x.id) === t.dataset.gedit); $('#ge1').value = r.estado; $('#ge2').value = r.tipo; $('#ge3').value = r.categoria; $('#ge4').value = r.seguir === false ? 'esp' : r.abierto ? '1' : '0'; $('#ge5').value = r.accion || ''; scrollTo(0, 0); return }
  if (t.dataset.gdel) { if (t.textContent !== '¿Seguro?') { t.textContent = '¿Seguro?'; return } const { error } = await sb.from('reglas').delete().eq('id', t.dataset.gdel); if (error) toast(errMsg(error), 1); const { data } = await sb.from('reglas').select('*').order('estado'); ST.reglas = data || []; render(); return }
  if (t.id === 'recalc') { t.disabled = true; t.textContent = 'Aplicando…'; const { data, error } = await sb.rpc('recalcular_categorias'); if (error) toast(errMsg(error), 1); else { await loadAll(); toast(`Listo: ${data} envíos recalculados.`); render() } return }
});
document.addEventListener('change', async ev => {
  const t = ev.target;
  if (t.id === 'fs') { F.orden = t.value; render() } if (t.id === 'fd1') { F.desde = t.value; render() } if (t.id === 'fd2') { F.hasta = t.value; render() }
  if (t.id === 'fcl') { F.cli = t.value; render() } if (t.id === 'fe') { F.est = t.value; render() }
  if (t.id === 'fr') { F.resp = t.value; render() } if (t.id === 'fn') { F.nodo = t.value; render() } if (t.id === 'ff') { F.foto = t.value; render() }
  if (t.id === 'cr') { CF.resp = t.value; SEL.clear(); render() } if (t.id === 'cd') { CF.dias = t.value; SEL.clear(); render() } if (t.id === 'cfo') { CF.foto = t.value; SEL.clear(); render() } if (t.id === 'ccl') { CF.cli = t.value; SEL.clear(); render() }
  if (t.id === 'csall') { const sel = [...document.querySelectorAll('[data-sel]')].map(x => x.dataset.sel); for (const id of sel) t.checked ? SEL.add(id) : SEL.delete(id); JN = $('#jn')?.value ?? JN; render() }
  if (t.id === 'rct') { RC.tipo = t.value; render() } if (t.id === 'rcc') { RC.cuando = t.value; render() }
  if ((t.id === 'jfo' || t.id === 'gfo') && t.files.length) { JF = JF.concat([...t.files]).slice(0, 6); const box = $(t.id === 'jfo' ? '#jprev' : '#gprev'); if (box) box.innerHTML = JF.map(f => `<img src="${URL.createObjectURL(f)}" alt="">`).join(''); t.value = '' } if (t.id === 'fo') { F.origen = t.value; render() } if (t.id === 'fc') { F.cat = t.value; render() } if (t.id === 'fa') { F.alerta = t.checked; render() } if (t.id === 'fg') { F.gest = t.value; render() }
  if (t.id === 'mp') { M.per = t.value; loadMovs() } if (t.id === 'mu') { M.por = t.value; loadMovs() } if (t.id === 'mt2') { M.tipo = t.value; loadMovs() }
  if (t.id === 'tt') { TK.tipo = t.value; render() } if (t.id === 'tmio') { TK.mio = t.checked; render() }
  if (t.id === 'dvc') { DEV.cliente = t.value; SEL.clear(); render() }
  if (t.id === 'pcli') { PART.cliente = t.value; SEL.clear(); render() } if (t.id === 'pver') { PART.ver = t.value; SEL.clear(); render() }
  if (t.id === 'psall') { const l = env().filter(e => (e.origen || []).includes('excel') && (!PART.cliente || e.cliente === PART.cliente) && (PART.ver === 'todos' || (PART.ver === 'falta' ? !e.cerrado_cardinal : !!e.cerrado_cardinal))); for (const e of l) t.checked ? SEL.add(e.id) : SEL.delete(e.id); render() }
  if (t.dataset.sel) { t.checked ? SEL.add(t.dataset.sel) : SEL.delete(t.dataset.sel); JN = $('#jn')?.value ?? JN; render() }
  if (t.dataset.map != null && XL) { XL.map[t.dataset.map] = t.value === '' ? '' : Number(t.value); render() }
  if (t.id === 'ur') { const w = $('#ucw'); if (w) w.hidden = t.value !== 'cliente' }
  if (t.id === 'xfile' && t.files.length) { const cli = val('xcli'); if (!cli) { $('#xe').textContent = 'Primero escribí de qué cliente es el Excel.'; t.value = ''; return } leerExcel(t.files[0], cli); t.value = '' }
  if (t.id === 'if' && t.files.length) { importFiles([...t.files]); t.value = '' }
  if (t.id === 'etin' && t.files.length) { agregarEtiquetas(t.files); t.value = '' }
  if (t.id === 'etdepo') { ETG.depo = t.checked }
  if ((t.id === 'nfo' || t.id === 'mfo') && t.files.length) { FOTOS = FOTOS.concat([...t.files]).slice(0, 8); const box = $(t.id === 'nfo' ? '#nprev' : '#mprev'); if (box) box.innerHTML = FOTOS.map(f => `<img src="${URL.createObjectURL(f)}" alt="">`).join(''); t.value = '' }
});
let qt; document.addEventListener('input', ev => {
  const id = ev.target.id;
  if (id === 'fq') { clearTimeout(qt); qt = setTimeout(() => { F.q = ev.target.value; render() }, 250) }
  if (id === 'tq') { clearTimeout(qt); qt = setTimeout(() => { TK.q = ev.target.value; render() }, 250) }
  if (id === 'cq') { clearTimeout(qt); qt = setTimeout(() => { CF.q = ev.target.value; render() }, 250) }
  if (id === 'jn') JN = ev.target.value;
  if (id === 'etfirma') ETG.firma = ev.target.value;
  if (ev.target.dataset.etfirma) ET[+ev.target.dataset.etfirma].firma = ev.target.value;
  if (ev.target.dataset.etref) { const it = ET[+ev.target.dataset.etref]; it.ref = ev.target.value.trim(); if (it.estado === 'sin' || it.estado === 'ok') it.estado = it.ref ? 'mano' : 'sin'; clearTimeout(qt); qt = setTimeout(() => { const pos = ev.target.selectionStart, idf = ev.target.id; render(); const n = $('#' + idf); if (n) { n.focus(); n.setSelectionRange(pos, pos) } }, 500) }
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
