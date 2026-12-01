/* Espace ambassadeurs PandaSmile : connexion, QR code personnel, stats en direct (admin) */
(() => {
const KEY = 'ps-session';
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TZ = 'Europe/Paris';
const hhmm = (d) => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const frDate = (d) => new Date(d).toLocaleString('fr-FR', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const dayKey = (d) => new Date(d).toLocaleDateString('fr-CA', { timeZone: TZ });
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
const PROF_COLORS = { Dentiste: '#5fb8ff', Orthodontiste: '#7ed957', 'Chirurgien-dentiste': '#ffd166', Orthophoniste: '#ff9eb5', 'Kinésithérapeute': '#c49bff' };
const PROFS = Object.keys(PROF_COLORS);
const FIELD_NAMES = { prenom: 'Prénom', nom: 'Nom', profession: 'Profession', cabinet: 'Cabinet / société', adresse: 'Adresse', tel: 'Téléphone', email: 'E-mail', rgpd: 'Case RGPD' };

let session = null;
/* Catégorie affichée dans l'admin : journée de l'orthodontie (JO) ou webinaire (Webi). */
let CAT = 'jo';
try { const c = localStorage.getItem('ps-cat'); CAT = c === 'webi' || c === 'noel' || c === 'galette' ? c : 'jo'; } catch {}
const W_COLORS = { ...PROF_COLORS, 'Kinésithérapeute maxillo-facial': '#c49bff' };
try { session = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}

/* ---------- Connexion ---------- */
let chosen = '';
async function showLogin() {
  $('#app').hidden = true; $('#login').hidden = false;
  const box = $('#who');
  try {
    const people = await fetch('/api/people').then((r) => r.json());
    box.innerHTML = people.map((p) => `<button type="button" role="radio" aria-checked="false" data-id="${esc(p.id)}" class="${p.id.startsWith('invite') ? 'guest' : ''}">${esc(p.label)}</button>`).join('');
  } catch { $('#login-err').textContent = 'Impossible de charger la liste. Vérifie ta connexion.'; }
}
$('#who').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  chosen = b.dataset.id;
  document.querySelectorAll('#who button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
  $('#login-err').textContent = ''; $('#pin').focus();
});
$('#pin').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); });
$('#login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const err = $('#login-err'); err.textContent = '';
  if (!chosen) return (err.textContent = 'Choisis ton prénom.');
  const code = $('#pin').value;
  if (code.length !== 6) return (err.textContent = 'Le code fait 6 chiffres.');
  try {
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: chosen, code }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return (err.textContent = d.error || 'Code incorrect.');
    session = d;
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {}
    $('#pin').value = '';
    showApp();
  } catch { err.textContent = 'Pas de connexion internet.'; }
});
$('#logout').addEventListener('click', () => { try { localStorage.removeItem(KEY); } catch {} session = null; stopLive(); showLogin(); });

/* ---------- Application ---------- */
const panes = $('#panes');
let tabs = [];
let current = 0;
function showApp() {
  $('#login').hidden = true; $('#app').hidden = false;
  $('#me-name').textContent = session.label; $('#qr-name').textContent = session.label;
  const admin = !!session.admin;
  tabs = admin ? [['pane-qr', 'QR code'], ['pane-stats', 'Stats'], ['pane-leads', 'Inscrits'], ['pane-map', 'Carte']] : [['pane-qr', 'QR code']];
  ['pane-stats', 'pane-leads', 'pane-map'].forEach((id) => ($('#' + id).hidden = !admin));
  $('#tabs').hidden = !admin;
  $('#cat').hidden = !admin;
  setCat(CAT, true);
  $('#swipe-hint').hidden = !admin;
  $('#tabs').innerHTML = tabs.map(([, l], i) => `<button type="button" role="tab" data-i="${i}" class="${i === 0 ? 'on' : ''}">${l}</button>`).join('');
  drawQR();
  keepAwake();
  if (admin) startLive();
}
function setCat(c, quiet) {
  CAT = c;
  try { localStorage.setItem('ps-cat', c); } catch {}
  document.querySelectorAll('#cat button').forEach((b) => { b.classList.toggle('on', b.dataset.v === c); b.setAttribute('aria-checked', String(b.dataset.v === c)); });
  const w = c === 'webi', n = c === 'noel', g = c === 'galette';
  $('#webi-stats').hidden = !w; $('#noel-stats').hidden = !n; $('#galette-stats').hidden = !g; $('#jo-stats').hidden = w || n || g; $('#jo-selects').hidden = w || n || g;
  $('#q').placeholder = n || g ? 'Rechercher un nom, un e-mail, un téléphone…' : w ? 'Rechercher un nom, une profession, une ville…' : 'Rechercher un nom, un cabinet, une ville…';
  $('#reset-note').textContent = g ? 'Efface toutes les inscriptions à la galette des rois. Les autres catégories ne changent pas.' : n ? 'Efface toutes les participations au jeu de Noël, le poids réel et les gagnants. Le webinaire et la journée de l’orthodontie ne changent pas.' : w ? 'Efface toutes les réponses au questionnaire du webinaire. Les stats de la journée de l’orthodontie ne changent pas.' : 'Efface tous les scans et tous les inscrits de la journée de l’orthodontie (par exemple après les essais). Le webinaire et les codes des ambassadeurs ne changent pas.';
  $('#sort option[value=dept]').textContent = n ? 'Plus justes d’abord' : g ? 'Nom' : 'Département';
  $('#export').textContent = g ? 'Exporter les inscrits à la galette en Excel' : n ? 'Exporter le jeu de Noël en Excel' : w ? 'Exporter le webinaire en Excel' : 'Exporter tout en Excel';
  mapFitted = false;
  drawQR();
  if (!quiet) render();
}
$('#cat').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && b.dataset.v !== CAT) setCat(b.dataset.v); });
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) panes.scrollTo({ left: +b.dataset.i * panes.clientWidth, behavior: 'smooth' }); });
panes.addEventListener('scroll', () => {
  const i = Math.round(panes.scrollLeft / panes.clientWidth);
  if (i === current) return;
  current = i;
  document.querySelectorAll('#tabs button').forEach((b, j) => b.classList.toggle('on', j === i));
  if (tabs[i]?.[0] === 'pane-map') initMap();
  if (tabs[i]?.[0] !== 'pane-qr') load();
}, { passive: true });

/* ---------- QR code ---------- */
const isNoelQR = () => !!session?.admin && CAT === 'noel';
const isGaletteQR = () => !!session?.admin && CAT === 'galette';
function myUrl() { return isNoelQR() ? `${location.origin}/noel` : isGaletteQR() ? `${location.origin}/galette` : `${location.origin}/s/${session.id}`; }
function drawQR() {
  if (!session) return;
  const n = isNoelQR(), g = isGaletteQR();
  $('.qr-panda').hidden = n || g; $('.qr-bear').hidden = !n; $('.qr-crown').hidden = !g; $('.qr-offer').hidden = n || g;
  $('.qr-card').classList.toggle('noel', n); $('.qr-card').classList.toggle('galette', g);
  const qr = qrcode(0, 'H'); qr.addData(myUrl()); qr.make();
  $('#qr').innerHTML = qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
  const svg = $('#qr svg'); svg.querySelectorAll('path').forEach((p) => p.setAttribute('fill', '#0b0f19'));
  $('#qr-url').textContent = myUrl().replace(/^https?:\/\//, '');
}
$('#copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(myUrl()); $('#copy').textContent = 'Copié'; setTimeout(() => ($('#copy').textContent = 'Copier'), 1500); } catch {}
});
let wake;
async function keepAwake() { try { wake = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && session) { keepAwake(); load(); } });

/* ---------- Données (admin) ---------- */
let DATA = null, timer = null, lastLoad = 0, loading = false;
function startLive() { load(); timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 15000); setInterval(tickLive, 1000); }
function stopLive() { clearInterval(timer); timer = null; DATA = null; }
function tickLive() {
  if (!lastLoad) return;
  const s = Math.round((Date.now() - lastLoad) / 1000);
  $('#live-txt').textContent = `En direct · mis à jour il y a ${s < 5 ? 'quelques secondes' : s + ' s'}`;
}
async function load() {
  if (!session?.admin || loading) return;
  loading = true;
  try {
    const r = await fetch('/api/admin/data', { headers: { Authorization: 'Bearer ' + session.token }, cache: 'no-store' });
    if (r.status === 401) { $('#logout').click(); return; }
    DATA = dedupe(await r.json());
    lastLoad = Date.now(); $('.dot').classList.remove('off');
    fillFilterOptions(); render();
  } catch { $('.dot').classList.add('off'); $('#live-txt').textContent = 'Hors ligne · nouvel essai dans 15 s'; }
  finally { loading = false; }
}
$('#refresh').addEventListener('click', load);

/* Doublons : un téléphone = un scan par ambassadeur ; un e-mail ou un téléphone = un inscrit (le plus récent). */
function dedupe(d) {
  const seen = new Set();
  d.scans = d.scans.sort((a, b) => a.t.localeCompare(b.t)).filter((s) => { const k = s.a + '|' + s.vid; if (seen.has(k)) return false; seen.add(k); return true; });
  const byKey = new Set();
  d.leads = d.leads.sort((a, b) => b.t.localeCompare(a.t)).filter((l) => {
    const keys = [l.email && 'e' + l.email.toLowerCase(), (l.tel || '').replace(/\D/g, '').length >= 9 && 't' + l.tel.replace(/\D/g, '').replace(/^33/, '0')].filter(Boolean);
    if (keys.some((k) => byKey.has(k))) return false;
    keys.forEach((k) => byKey.add(k)); return true;
  });
  return d;
}
const PATIENTS = { '<20': 'Moins de 20 / an', '20-50': '20 à 50 / an', '50-100': '50 à 100 / an', '100-200': '100 à 200 / an', '>200': 'Plus de 200 / an' };

/* ---------- Filtres ---------- */
const F = { period: 'today', amb: '', prof: '', dept: '' };
try { Object.assign(F, JSON.parse(localStorage.getItem('ps-filters') || '{}')); } catch {}
function saveF() { try { localStorage.setItem('ps-filters', JSON.stringify(F)); } catch {} }
document.querySelectorAll('#f-period button').forEach((b) => b.classList.toggle('on', b.dataset.v === F.period));
$('#f-period').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  F.period = b.dataset.v; saveF();
  document.querySelectorAll('#f-period button').forEach((x) => x.classList.toggle('on', x === b));
  render();
});
[['#f-amb', 'amb'], ['#f-prof', 'prof'], ['#f-dept', 'dept']].forEach(([s, k]) => $(s).addEventListener('change', (e) => { F[k] = e.target.value; saveF(); render(); }));
function fillFilterOptions() {
  const set = (sel, first, opts, val) => {
    const el = $(sel); const html = `<option value="">${first}</option>` + opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
    if (el.dataset.sig !== html) { el.innerHTML = html; el.dataset.sig = html; }
    el.value = val;
  };
  set('#f-amb', 'Tous les ambassadeurs', DATA.people.map((p) => [p.id, p.label]), F.amb);
  set('#f-prof', 'Toutes professions', PROFS.map((p) => [p, p]), F.prof);
  const depts = [...new Map(DATA.leads.filter((l) => l.geo?.deptCode).map((l) => [l.geo.deptCode, `${l.geo.deptCode} · ${l.geo.deptName}`])).entries()].sort();
  set('#f-dept', 'Tous départements', depts, F.dept);
}
function since() {
  const now = Date.now();
  if (F.period === '24h') return now - 864e5;
  if (F.period === '7d') return now - 7 * 864e5;
  if (F.period === 'today') { const d = new Date(new Date().toLocaleString('en-US', { timeZone: TZ })); const off = Date.now() - d.getTime(); d.setHours(0, 0, 0, 0); return d.getTime() + off; }
  return 0;
}
function filtered() {
  const from = since();
  const inP = (x) => Date.parse(x.t) >= from;
  const inA = (x) => !F.amb || x.a === F.amb;
  const leads = DATA.leads.filter((l) => inP(l) && inA(l) && (!F.prof || l.profession === F.prof) && (!F.dept || l.geo?.deptCode === F.dept));
  // Profession et département ne concernent que les inscrits : les scans ne suivent que la période et l'ambassadeur.
  const scans = DATA.scans.filter((s) => inP(s) && inA(s));
  const events = DATA.events.filter((e) => inP(e) && inA(e));
  return { scans, events, leads };
}
const nameOf = (id) => DATA.people.find((p) => p.id === id)?.label || (id ? id : 'Sans ambassadeur');

/* ---------- Rendu ---------- */
let chart;
function render() {
  if (!DATA) return;
  if (CAT === 'webi') { renderWebi(); renderLeads(); renderMap(); return; }
  if (CAT === 'noel') { renderNoel(); renderLeads(); renderMap(); return; }
  if (CAT === 'galette') { renderGalette(); renderLeads(); renderMap(); return; }
  const { scans, events, leads } = filtered();
  const uniq = new Set(scans.map((s) => s.vid)).size;
  const starts = new Set(events.filter((e) => e.type === 'start').map((e) => e.s || e.id)).size;
  const durs = leads.map((l) => l.durationSec).filter((x) => Number.isFinite(x) && x < 3600);
  const avg = durs.length ? Math.round(durs.reduce((a, b) => a + b, 0) / durs.length) : null;
  $('#kpis').innerHTML = [
    [scans.length, 'Scans'],
    [uniq, 'Personnes uniques'],
    [starts, 'Formulaires commencés'],
    [leads.length, 'Inscrits', 'hl'],
    [pct(leads.length, uniq) + ' %', 'Conversion (inscrits / personnes)'],
    [avg == null ? '–' : avg >= 60 ? `${Math.floor(avg / 60)} min ${String(avg % 60).padStart(2, '0')}`.replace(' min ', ' min\u00a0') : `${avg} s`, 'Temps moyen pour remplir'],
  ].map(([v, l, c]) => `<div class="kpi ${c || ''}"><b>${v}</b><span>${l}</span></div>`).join('');

  renderTime(scans, leads);
  renderFunnel(scans.length, uniq, starts, leads.length);
  renderAmb(scans, events, leads);
  bars('#b-prof', count(leads, (l) => l.profession), PROF_COLORS);
  bars('#b-dept', count(leads, (l) => (l.geo?.deptCode ? `${l.geo.deptCode} · ${l.geo.deptName}` : 'Adresse non reconnue')), null, 8);
  bars('#b-os', count(scans, (s) => s.os));
  bars('#b-pat', count(leads.filter((l) => l.patients), (l) => PATIENTS[l.patients]), null, 6, 'Pas encore de réponse.');
  const ab = events.filter((e) => e.type === 'abandon');
  bars('#b-ab', count(ab, (e) => FIELD_NAMES[e.field] || e.field || 'Inconnu'), null, 8, 'Aucun abandon pour l’instant.');
  bars('#b-city', count(scans, (s) => s.city || 'Inconnue'), null, 8);
  bars('#b-hour', count(scans, (s) => `${new Date(s.t).toLocaleString('fr-FR', { hour: '2-digit', hour12: false, timeZone: TZ }).replace(/\D/g, '')} h`), null, 8);
  renderFeed(scans, leads);
  renderLeads();
  renderMap();
}
function count(arr, fn) { const m = new Map(); arr.forEach((x) => { const k = fn(x); m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].sort((a, b) => b[1] - a[1]); }
function bars(sel, entries, colors, max = 10, empty = 'Rien pour l’instant.') {
  const el = $(sel);
  if (!entries.length) { el.innerHTML = `<p class="empty">${empty}</p>`; return; }
  const top = entries[0][1];
  el.innerHTML = entries.slice(0, max).map(([k, v]) => `<div class="bar"><span class="n" title="${esc(k)}">${esc(k)}</span><span class="t"><i style="width:${Math.max(3, (v / top) * 100)}%;${colors?.[k] ? `background:${colors[k]}` : ''}"></i></span><span class="v">${v}</span></div>`).join('');
}
function renderFunnel(sc, un, st, ld) {
  const steps = [['Scans', sc], ['Personnes uniques', un], ['Ont commencé', st], ['Inscrits', ld]];
  const top = Math.max(1, sc);
  $('#funnel').innerHTML = steps.map(([l, v], i) => `<div class="fstep"><span>${l}</span><span class="t"><i style="width:${Math.max(2, (v / top) * 100)}%"></i></span><span class="v">${v}${i ? ` <small>${pct(v, steps[i - 1][1])} %</small>` : ''}</span></div>`).join('');
}
function bucket15(t) { const d = new Date(t); d.setMinutes(Math.floor(d.getMinutes() / 15) * 15, 0, 0); return d.getTime(); }
function renderTime(scans, leads) {
  const box = $('#ch-time'), empty = $('#ch-empty');
  if (!window.Chart) { setTimeout(() => renderTime(scans, leads), 300); return; }
  if (!scans.length && !leads.length) { box.parentElement.hidden = true; empty.hidden = false; return; }
  box.parentElement.hidden = false; empty.hidden = true;
  const all = [...scans, ...leads].map((x) => Date.parse(x.t));
  let start = bucket15(Math.min(...all)), end = bucket15(Math.max(Date.now(), ...all));
  if (F.period === 'today' || F.period === '24h') end = bucket15(Date.now());
  let step = 15 * 60e3;
  while ((end - start) / step > 96) step *= 4; // au-delà de 24 h : regroupe par heure, puis par 4 h
  const keys = []; for (let t = start - ((start % step) % step); t <= end; t += step) keys.push(t);
  const idx = (t) => Math.min(keys.length - 1, Math.max(0, Math.floor((Date.parse(t) - keys[0]) / step)));
  const s = keys.map(() => 0), l = keys.map(() => 0);
  scans.forEach((x) => s[idx(x.t)]++); leads.forEach((x) => l[idx(x.t)]++);
  const multiDay = new Set(keys.map(dayKey)).size > 1;
  const labels = keys.map((t) => (multiDay ? frDate(t) : hhmm(t)));
  const cfg = {
    type: 'bar',
    data: { labels, datasets: [
      { label: 'Scans', data: s, backgroundColor: '#9aa6ff', borderRadius: 4 },
      { label: 'Inscrits', data: l, backgroundColor: '#7ed957', borderRadius: 4 },
    ] },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { labels: { color: '#a6b0c8', boxWidth: 10, boxHeight: 10 } }, tooltip: { callbacks: { title: (it) => `${labels[it[0].dataIndex]} · tranche de ${step / 60e3} min` } } },
      scales: {
        x: { ticks: { color: '#a6b0c8', maxRotation: 0, autoSkip: true, maxTicksLimit: 8 }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: '#a6b0c8', precision: 0 }, grid: { color: '#2a345466' } },
      },
    },
  };
  if (chart) { chart.data = cfg.data; chart.options = cfg.options; chart.update('none'); } else chart = new Chart(box, cfg);
}
function ambRows(scans, events, leads) {
  return DATA.people.map((p) => {
    const sc = scans.filter((s) => s.a === p.id);
    const ld = leads.filter((l) => l.a === p.id);
    const un = new Set(sc.map((s) => s.vid)).size;
    const st = new Set(events.filter((e) => e.a === p.id && e.type === 'start').map((e) => e.s || e.id)).size;
    const last = sc.reduce((m, s) => (s.t > m ? s.t : m), '');
    return { p, scans: sc.length, uniq: un, starts: st, leads: ld.length, conv: pct(ld.length, un), last };
  }).sort((a, b) => b.leads - a.leads || b.scans - a.scans || a.p.label.localeCompare(b.p.label, 'fr'));
}
function renderAmb(scans, events, leads) {
  const rows = ambRows(scans, events, leads);
  $('#t-amb').innerHTML = `<thead><tr><th>Ambassadeur</th><th>Scans</th><th>Uniques</th><th>Inscrits</th><th>Conv.</th><th>Dernier</th></tr></thead><tbody>` +
    rows.map((r, i) => `<tr class="${r.scans || r.leads ? '' : 'zero'}"><td><span class="rank ${r.scans || r.leads ? 'r' + (i + 1) : ''}">${i + 1}</span>${esc(r.p.label)}</td><td>${r.scans}</td><td>${r.uniq}</td><td><b>${r.leads}</b></td><td>${r.uniq ? r.conv + ' %' : '–'}</td><td>${r.last ? hhmm(r.last) : '–'}</td></tr>`).join('') + '</tbody>';
}
function renderFeed(scans, leads) {
  const items = [...scans.map((s) => ({ t: s.t, a: s.a, txt: `${s.os}${s.city ? ' · ' + s.city : ''}`, kind: 'scan', firstVisit: s.firstVisit })),
    ...leads.map((l) => ({ t: l.t, a: l.a, txt: `${l.prenom} ${l.nom} · ${l.profession}`, kind: 'lead' }))]
    .sort((a, b) => b.t.localeCompare(a.t)).slice(0, 15);
  $('#feed').innerHTML = items.length ? items.map((x) => `<li><time>${hhmm(x.t)}</time><span><b>${esc(nameOf(x.a))}</b> · ${esc(x.txt)}</span><span class="tag ${x.kind === 'lead' ? 'ok' : ''}">${x.kind === 'lead' ? 'Inscrit' : x.firstVisit ? 'Nouveau scan' : 'Re-scan'}</span></li>`).join('') : '<li class="muted">Aucune activité sur cette période.</li>';
}

/* ---------- Liste des inscrits ---------- */
$('#q').addEventListener('input', renderLeads);
$('#sort').addEventListener('change', renderLeads);
function renderLeads() {
  if (!DATA) return;
  if (CAT === 'webi') return renderWebiLeads();
  if (CAT === 'noel') return renderNoelLeads();
  if (CAT === 'galette') return renderGaletteLeads();
  const q = $('#q').value.trim().toLowerCase();
  let rows = filtered().leads.filter((l) => !q || [l.prenom, l.nom, l.cabinet, l.adresse, l.email, l.tel, l.geo?.city, l.profession, nameOf(l.a)].join(' ').toLowerCase().includes(q));
  const s = $('#sort').value;
  rows.sort(s === 'old' ? (a, b) => a.t.localeCompare(b.t) : s === 'name' ? (a, b) => a.nom.localeCompare(b.nom, 'fr') : s === 'dept' ? (a, b) => (a.geo?.deptCode || 'zz').localeCompare(b.geo?.deptCode || 'zz') : (a, b) => b.t.localeCompare(a.t));
  $('#leads-count').textContent = `${rows.length} inscrit${rows.length > 1 ? 's' : ''}${F.period !== 'all' ? ' sur la période' : ''}`;
  $('#leads').innerHTML = rows.length ? rows.map((l) => `<li><details class="lead"><summary><span class="pdot" style="background:${PROF_COLORS[l.profession] || '#888'}"></span><span class="nm">${esc(l.prenom)} ${esc(l.nom)}</span><span class="when">${frDate(l.t)}</span><span class="sub">${esc(l.profession)}${l.cabinet ? ' · ' + esc(l.cabinet) : ''}</span></summary>
    <dl><dt>Téléphone</dt><dd>${esc(l.tel)}</dd><dt>E-mail</dt><dd>${esc(l.email)}</dd><dt>Adresse</dt><dd>${esc(l.adresse)}</dd>${l.geo ? `<dt>Département</dt><dd>${esc(l.geo.deptCode)} · ${esc(l.geo.deptName)}, ${esc(l.geo.region)}</dd>` : ''}<dt>Patients EF par an</dt><dd>${l.patients ? PATIENTS[l.patients] : 'Non renseigné'}</dd><dt>Ambassadeur</dt><dd>${esc(nameOf(l.a))}</dd><dt>Rempli en</dt><dd>${Number.isFinite(l.durationSec) ? l.durationSec + ' s' : '–'}</dd></dl><button type="button" class="del" data-id="${esc(l.id)}" data-t="${esc(l.t)}">Supprimer cet inscrit</button></details></li>`).join('') : '<li class="muted">Aucun inscrit pour ces filtres.</li>';
}

/* Suppression : deux appuis pour confirmer (pas de fenêtre de confirmation du navigateur). */
function armed(btn, label) {
  if (btn.dataset.armed) return true;
  btn.dataset.armed = '1'; const old = btn.textContent; btn.textContent = label; btn.classList.add('armed');
  setTimeout(() => { delete btn.dataset.armed; btn.textContent = old; btn.classList.remove('armed'); }, 4000);
  return false;
}
async function adminPost(body) {
  const r = await fetch('/api/admin/delete', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.token }, body: JSON.stringify(body) });
  return r.ok;
}
$('#leads').addEventListener('click', async (e) => {
  const pk = e.target.closest('.pick-noel');
  if (pk) { if (!pk.disabled) await onPick(pk); return; }
  const gb = e.target.closest('.del-galette');
  if (gb) {
    if (!armed(gb, 'Appuie encore pour supprimer définitivement')) return;
    gb.disabled = true; gb.textContent = 'Suppression…';
    if (await adminPost({ galetteId: gb.dataset.id, t: gb.dataset.t })) { DATA.galette = DATA.galette.filter((x) => x.id !== gb.dataset.id); render(); load(); }
    else { gb.disabled = false; gb.textContent = 'Échec, réessaie'; }
    return;
  }
  const nb = e.target.closest('.del-noel');
  if (nb) {
    if (!armed(nb, 'Appuie encore pour supprimer définitivement')) return;
    nb.disabled = true; nb.textContent = 'Suppression…';
    if (await adminPost({ noelId: nb.dataset.id, t: nb.dataset.t })) { DATA.noel = DATA.noel.filter((x) => x.id !== nb.dataset.id); render(); load(); }
    else { nb.disabled = false; nb.textContent = 'Échec, réessaie'; }
    return;
  }
  const wb = e.target.closest('.del-webi');
  if (wb) {
    if (!armed(wb, 'Appuie encore pour supprimer définitivement')) return;
    wb.disabled = true; wb.textContent = 'Suppression…';
    if (await adminPost({ webiId: wb.dataset.id, t: wb.dataset.t })) { DATA.webi = DATA.webi.filter((x) => x.id !== wb.dataset.id); render(); load(); }
    else { wb.disabled = false; wb.textContent = 'Échec, réessaie'; }
    return;
  }
  const b = e.target.closest('.del'); if (!b) return;
  if (!armed(b, 'Appuie encore pour supprimer définitivement')) return;
  b.disabled = true; b.textContent = 'Suppression…';
  if (await adminPost({ id: b.dataset.id, t: b.dataset.t })) { DATA.leads = DATA.leads.filter((l) => l.id !== b.dataset.id); render(); load(); }
  else { b.disabled = false; b.textContent = 'Échec, réessaie'; }
});
$('#reset').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  if (!armed(b, 'Appuie encore : tout sera effacé')) return;
  b.disabled = true; b.textContent = 'Effacement…';
  const ok = await adminPost({ reset: true, cat: CAT });
  b.disabled = false; b.textContent = ok ? 'Stats remises à zéro ✓' : 'Échec, réessaie';
  setTimeout(() => (b.textContent = 'Remettre les stats à zéro'), 3000);
  load();
});

/* ---------- Carte ----------
   Dézoomé : un cercle par département (zoom ≤ 7) ou par ville (zoom 8 à 10), taille proportionnelle au nombre d'inscrits.
   Zoomé (≥ 11) : un point par cabinet, coloré selon la profession. */
let map, layer, mapFitted = false;
function initMap() {
  if (map || !window.L) { if (!window.L) setTimeout(initMap, 300); return; }
  map = L.map('map', { zoomControl: true, attributionControl: true }).setView([46.6, 2.4], 6);
  // Fond de carte OpenStreetMap : gratuit, sans clé ni compte. Passé en gris clair par CSS (.tiles-grey).
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, className: 'tiles-grey', attribution: '© les contributeurs OpenStreetMap' }).addTo(map);
  layer = L.layerGroup().addTo(map);
  map.on('zoomend', () => renderMap());
  renderMap(true);
}
function groupLeads(leads, level) {
  const m = new Map();
  leads.forEach((l) => {
    const k = level === 'dept' ? l.geo.deptCode || '?' : `${l.geo.postcode}|${l.geo.city}`;
    if (!m.has(k)) m.set(k, { label: level === 'dept' ? `${l.geo.deptCode} · ${l.geo.deptName}` : `${l.geo.city} (${l.geo.postcode})`, items: [] });
    m.get(k).items.push(l);
  });
  return [...m.values()];
}
function renderMap(fit) {
  if (!map || !DATA) return;
  setTimeout(() => map.invalidateSize(), 50);
  layer.clearLayers();
  if (CAT === 'noel') { $('#legend').innerHTML = '<b>Jeu de Noël</b><small>Pas de carte : le jeu ne demande pas d’adresse.</small>'; return; }
  if (CAT === 'galette') { $('#legend').innerHTML = '<b>Galette des rois</b><small>Pas de carte : l’inscription ne demande pas d’adresse.</small>'; return; }
  const leads = mapItems().filter((l) => l.geo?.lat);
  const COL = CAT === 'webi' ? W_COLORS : PROF_COLORS;
  const z = map.getZoom();
  const level = z <= 7 ? 'dept' : z <= 10 ? 'city' : 'point';
  if (level === 'point') {
    leads.forEach((l) => {
      L.circleMarker([l.geo.lat, l.geo.lon], { radius: 8, color: '#0b0f19', weight: 2, fillColor: COL[l.profession] || '#fff', fillOpacity: 0.95 })
        .bindPopup(`<b>${esc(l.prenom)} ${esc(l.nom)}</b><br>${esc(l.profession)}<br>${l.cabinet ? esc(l.cabinet) + '<br>' : ''}${esc(l.geo.label || l.adresse)}<br><small>${l.src ? esc(l.src) : 'Ambassadeur : ' + esc(nameOf(l.a))}</small>`)
        .addTo(layer);
    });
    const profs = CAT === 'webi' ? [...new Set(leads.map((l) => l.profession))] : PROFS;
    $('#legend').innerHTML = `<b>${CAT === 'webi' ? 'Webinaire · un point par répondant' : 'Un point par cabinet'}</b>` + profs.map((p) => `<span><i style="background:${COL[p] || '#888'}"></i>${esc(p)}</span>`).join('');
  } else {
    // Regroupe les cercles qui se chevauchent à l'écran : un seul cercle avec le total de la zone.
    let groups = groupLeads(leads, level).map((g) => ({ ...g, labels: [g.label] }));
    let max = Math.max(1, ...groups.map((g) => g.items.length));
    let rad = (n) => 9 + 34 * Math.sqrt(n / max); // surface proportionnelle au nombre d'inscrits
    const center = (g) => { const n = g.items.length; return [g.items.reduce((s, l) => s + l.geo.lat, 0) / n, g.items.reduce((s, l) => s + l.geo.lon, 0) / n]; };
    for (let pass = 0; pass < 6; pass++) {
      let merged = false;
      groups.sort((x, y) => y.items.length - x.items.length);
      const out = [];
      for (const g of groups) {
        const pg = map.latLngToContainerPoint(center(g));
        const host = out.find((h) => map.latLngToContainerPoint(center(h)).distanceTo(pg) < rad(h.items.length) + rad(g.items.length) + 2);
        if (host) { host.items.push(...g.items); host.labels.push(...g.labels); merged = true; }
        else out.push({ ...g, items: [...g.items], labels: g.labels || [g.label] });
      }
      groups = out.map((g) => ({ ...g, labels: g.labels || [g.label] }));
      max = Math.max(1, ...groups.map((g) => g.items.length));
      if (!merged) break;
    }
    groups.forEach((g) => { g.label = g.labels.length > 1 ? `Zone : ${g.labels.slice(0, 4).join(', ')}${g.labels.length > 4 ? '…' : ''}` : g.labels[0]; });
    groups.sort((a, b) => b.items.length - a.items.length).forEach((g) => {
      const n = g.items.length;
      const [lat, lon] = center(g);
      const byProf = count(g.items, (l) => l.profession).map(([p, v]) => `<span style="color:${COL[p] || '#888'}">●</span> ${esc(p)} : <b>${v}</b>`).join('<br>');
      L.circleMarker([lat, lon], { radius: rad(n), color: '#ffffff', weight: 1.5, fillColor: '#e5484d', fillOpacity: 0.78 })
        .bindTooltip(String(n), { permanent: true, direction: 'center', className: 'cnt' })
        .bindPopup(`<b>${esc(g.label)}</b><br>${n} ${CAT === 'webi' ? 'répondant' : 'inscrit'}${n > 1 ? 's' : ''}<br>${byProf}`)
        .addTo(layer);
    });
    const steps = [...new Set([max, Math.ceil(max / 2), 1])].filter((v) => v > 0);
    $('#legend').innerHTML = `<b>${CAT === 'webi' ? 'Webinaire · répondants' : 'Inscrits'} par zone${level === 'dept' ? ' (départements)' : ' (villes)'}</b>` +
      steps.map((v) => `<span><i style="width:${Math.round(rad(v) * 1.1)}px;height:${Math.round(rad(v) * 1.1)}px;background:#e5484dc7;border:1px solid #fff"></i>${v}</span>`).join('') +
      '<small>Zoome pour le détail</small>';
  }
  if ((fit || !mapFitted) && leads.length) { mapFitted = true; map.fitBounds(leads.map((l) => [l.geo.lat, l.geo.lon]), { padding: [40, 40], maxZoom: 7 }); }
}

/* ---------- Export Excel ---------- */
$('#export').addEventListener('click', () => {
  if (!DATA || !window.XLSX) return;
  if (CAT === 'webi') return exportWebi();
  if (CAT === 'noel') return exportNoel();
  if (CAT === 'galette') return exportGalette();
  const { scans, events, leads } = filtered();
  const wb = XLSX.utils.book_new();
  const add = (name, rows, widths) => { const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Aucune donnée' }]); if (rows.length) ws['!autofilter'] = { ref: ws['!ref'] }; if (widths) ws['!cols'] = widths.map((w) => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, name); };
  const dt = (t) => new Date(t).toLocaleString('fr-FR', { timeZone: TZ });
  add('Inscrits', leads.map((l) => ({ 'Date et heure': dt(l.t), Ambassadeur: nameOf(l.a), Prénom: l.prenom, Nom: l.nom, Profession: l.profession, 'Cabinet / société': l.cabinet, Adresse: l.adresse, 'Code postal': l.geo?.postcode || '', Ville: l.geo?.city || '', Département: l.geo ? `${l.geo.deptCode} ${l.geo.deptName}` : '', Région: l.geo?.region || '', Téléphone: l.tel, 'E-mail': l.email, 'Patients en éducation fonctionnelle par an': l.patients ? PATIENTS[l.patients] : '', 'Rempli en (s)': l.durationSec ?? '', Latitude: l.geo?.lat ?? '', Longitude: l.geo?.lon ?? '' })), [18, 14, 14, 16, 18, 26, 40, 10, 16, 20, 22, 15, 28, 12, 10, 10]);
  add('Scans', scans.map((s) => ({ 'Date et heure': dt(s.t), Ambassadeur: nameOf(s.a), 'Visiteur (anonyme)': s.vid.slice(0, 8), 'Premier scan de ce téléphone': s.firstVisit ? 'Oui' : 'Non', Système: s.os, Navigateur: s.browser, Appareil: s.device, Langue: s.lang, 'Ville approx.': s.city, Région: s.region, Pays: s.country })), [18, 14, 14, 12, 10, 10, 10, 8, 16, 18, 6]);
  // Par 15 minutes
  const m = new Map();
  const slot = (t) => { const k = bucket15(t); if (!m.has(k)) m.set(k, { s: 0, u: new Set(), l: 0 }); return m.get(k); };
  scans.forEach((s) => { const b = slot(s.t); b.s++; b.u.add(s.vid); }); leads.forEach((l) => slot(l.t).l++);
  add('Par 15 minutes', [...m.entries()].sort((a, b) => a[0] - b[0]).map(([k, v]) => ({ Jour: new Date(k).toLocaleDateString('fr-FR', { timeZone: TZ }), Début: hhmm(k), Fin: hhmm(k + 15 * 60e3), Scans: v.s, 'Personnes uniques': v.u.size, Inscrits: v.l })), [12, 8, 8, 8, 16, 9]);
  add('Par ambassadeur', ambRows(scans, events, leads).map((r, i) => ({ Rang: i + 1, Ambassadeur: r.p.label, 'Nom complet': r.p.fullName, Scans: r.scans, 'Personnes uniques': r.uniq, 'Formulaires commencés': r.starts, Inscrits: r.leads, 'Conversion (%)': r.uniq ? r.conv : '', 'Dernier scan': r.last ? dt(r.last) : '' })), [6, 14, 22, 8, 16, 20, 9, 13, 18]);
  const cross = PROFS.map((p) => { const row = { Profession: p, Total: leads.filter((l) => l.profession === p).length }; DATA.people.forEach((a) => (row[a.label] = leads.filter((l) => l.profession === p && l.a === a.id).length)); return row; });
  add('Par profession', cross);
  add('Par département', count(leads, (l) => (l.geo ? `${l.geo.deptCode} ${l.geo.deptName}` : 'Non reconnu')).map(([k, v]) => ({ Département: k, Inscrits: v })), [28, 9]);
  add('Abandons', events.filter((e) => e.type === 'abandon').map((e) => ({ 'Date et heure': dt(e.t), Ambassadeur: nameOf(e.a), 'Dernier champ touché': FIELD_NAMES[e.field] || e.field, 'Champs remplis': e.filled ?? '' })), [18, 14, 20, 14]);
  const stamp = new Date().toLocaleString('fr-FR', { timeZone: TZ }).replace(/[/:]/g, '-').replace(/\s/g, '_');
  XLSX.writeFile(wb, `PandaSmile_stats_${stamp}.xlsx`);
});

/* ---------- Webinaire ---------- */
/* Pays des répondants : liste de tous les pays (noms en français par le navigateur), recherche « FR » → France. */
const norm = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const RN = (() => { try { return new Intl.DisplayNames(['fr'], { type: 'region' }); } catch { return null; } })();
const ALIAS = { GB: 'uk angleterre royaume uni', US: 'usa etats unis amerique', AE: 'emirats dubai', NL: 'hollande', CI: 'cote d ivoire', CD: 'rdc congo kinshasa', CG: 'congo brazzaville', KR: 'coree du sud', KP: 'coree du nord', CZ: 'tchequie republique tcheque', MK: 'macedoine', XK: 'kosovo' };
const COUNTRIES = 'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'.split(' ')
  .map((c) => { let n = c; try { n = RN?.of(c) || c; } catch {} return { c, n, k: norm(n).replace(/[^a-z0-9]+/g, ' '), a: ALIAS[c] || '' }; })
  .sort((a, b) => a.n.localeCompare(b.n, 'fr'));
const CBY = Object.fromEntries(COUNTRIES.map((x) => [x.c, x]));
const flag = (c) => (c && /^[A-Z]{2}$/.test(c) ? String.fromCodePoint(...[...c].map((ch) => 0x1f1a5 + ch.charCodeAt(0))) : '');
const cName = (c) => (c ? CBY[c]?.n || c : '');
const cLabel = (c) => (c ? `${flag(c)} ${cName(c)}` : '');
function cMatch(q) {
  const n = norm(q).replace(/[^a-z0-9]+/g, ' ').trim();
  if (!n) return COUNTRIES.slice(0, 8);
  const score = (x) => (x.c.toLowerCase() === n || x.a.split(' ').includes(n) ? 0 : x.k.startsWith(n) ? 1 : x.a.split(' ').some((w) => w.startsWith(n)) || x.a.startsWith(n) ? 2 : x.k.split(' ').some((w) => w.startsWith(n)) ? 3 : x.k.includes(n) ? 4 : 9);
  return COUNTRIES.map((x) => [score(x), x]).filter(([v]) => v < 9).sort((a, b) => a[0] - b[0] || a[1].n.localeCompare(b[1].n, 'fr')).slice(0, 8).map(([, x]) => x);
}
const STARS = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
function webiFiltered() {
  const from = since();
  const inP = (x) => Date.parse(x.t) >= from;
  return { answers: (DATA.webi || []).filter(inP).sort((a, b) => b.t.localeCompare(a.t)), events: (DATA.webiEvents || []).filter(inP) };
}
function mapItems() {
  if (CAT === 'noel' || CAT === 'galette') return [];
  if (CAT !== 'webi') return filtered().leads;
  return webiFiltered().answers.map((r) => ({ prenom: r.name, nom: '', profession: r.profession, cabinet: '', geo: r.geo, adresse: r.postcode, a: '', src: 'Webinaire · note ' + r.rating + '/5' }));
}
const fixed = (arr, fn, order) => { const c = new Map(count(arr, fn)); const extra = [...c.keys()].filter((k) => !order.includes(k)); return [...order, ...extra].map((k) => [k, c.get(k) || 0]).filter(([k, v]) => v || order.includes(k)); };
function renderWebi() {
  const { answers, events } = webiFiltered();
  const avg = answers.length ? (answers.reduce((s, r) => s + r.rating, 0) / answers.length).toFixed(1).replace('.', ',') : '–';
  const refs = answers.filter((r) => r.referral).length;
  const sess = (t) => new Set(events.filter((e) => e.type === t).map((e) => e.s || e.id)).size;
  const promo = new Set(events.filter((e) => e.type === 'copy' || e.type === 'open').map((e) => e.s || e.id)).size;
  $('#w-kpis').innerHTML = [
    [answers.length, 'Réponses au questionnaire'],
    [answers.filter((r) => r.rating >= 4).length, 'Notes de 4 ou 5'],
    [avg + (answers.length ? ' / 5' : ''), 'Note moyenne', 'hl'],
    [answers.filter((r) => r.tryApp === 'Oui, dès maintenant').length, 'Veulent essayer PandaSmile'],
    [refs, 'Confrères recommandés'],
    [promo, 'Codes promo copiés ou ouverts'],
  ].map(([v, l, c]) => `<div class="kpi ${c || ''}"><b>${v}</b><span>${l}</span></div>`).join('');
  const steps = [['Page ouverte', sess('view')], ['Identité saisie', sess('pick')], ['Questionnaire envoyé', answers.length], ['Code promo copié', promo]];
  const top = Math.max(1, ...steps.map((x) => x[1]));
  $('#w-funnel').innerHTML = steps.map(([l, v], i) => `<div class="fstep"><span>${l}</span><span class="t"><i style="width:${Math.max(2, (v / top) * 100)}%"></i></span><span class="v">${v}${i && steps[i - 1][1] ? ` <small>${pct(v, steps[i - 1][1])} %</small>` : ''}</span></div>`).join('');
  bars('#w-rating', [5, 4, 3, 2, 1].map((n) => [STARS(n), answers.filter((r) => r.rating === n).length]), null, 5, 'Pas encore de réponse.');
  bars('#w-learned', fixed(answers, (r) => r.learned, ['Énormément', 'Beaucoup', 'Un peu']), null, 5, 'Pas encore de réponse.');
  bars('#w-try', fixed(answers, (r) => r.tryApp, ['Oui, dès maintenant', "Je veux d'abord en savoir plus", "Pas pour l'instant"]), { 'Oui, dès maintenant': '#7ed957', "Je veux d'abord en savoir plus": '#ffd166', "Pas pour l'instant": '#a6b0c8' }, 5, 'Pas encore de réponse.');
  bars('#w-prof', count(answers, (r) => r.profession), W_COLORS, 8, 'Pas encore de réponse.');
  bars('#w-source', count(answers, (r) => (r.source === 'Autre' ? 'Autre : ' + r.sourceOther : r.source)), null, 10, 'Pas encore de réponse.');
  bars('#w-length', fixed(answers.filter((r) => r.length), (r) => r.length, ['Trop courte', 'Parfaite', 'Trop longue']), null, 5, 'Pas encore de réponse.');
  bars('#w-country', count(answers, (r) => (r.country ? cLabel(r.country) : 'Non renseigné')), null, 10, 'Pas encore de réponse.');
  bars('#w-dept', count(answers, (r) => (r.geo?.deptCode ? `${r.geo.deptCode} · ${r.geo.deptName}` : 'Code postal ' + r.postcode)), null, 8, 'Pas encore de réponse.');
  const lst = (sel, key, empty) => { const xs = answers.filter((r) => r[key]); $(sel).innerHTML = xs.length ? xs.map((r) => `<li><span><b>${esc(r.name)}</b> · ${esc(r[key])}</span></li>`).join('') : `<li class="muted">${empty}</li>`; };
  lst('#w-topics', 'topic', 'Aucun sujet proposé pour l’instant.');
  lst('#w-msgs', 'message', 'Aucun message pour l’instant.');
}
function renderWebiLeads() {
  if (document.activeElement?.classList.contains('ctry-in')) { ctryStale = true; return; }
  ctryStale = false;
  const q = $('#q').value.trim().toLowerCase();
  let rows = webiFiltered().answers.filter((r) => !q || [r.name, r.email, r.profession, r.geo?.city, r.postcode, r.source, r.referral?.email, r.country, cName(r.country)].join(' ').toLowerCase().includes(q));
  const s = $('#sort').value;
  rows.sort(s === 'old' ? (a, b) => a.t.localeCompare(b.t) : s === 'name' ? (a, b) => a.name.localeCompare(b.name, 'fr') : s === 'dept' ? (a, b) => (a.geo?.deptCode || 'zz').localeCompare(b.geo?.deptCode || 'zz') : (a, b) => b.t.localeCompare(a.t));
  $('#leads-count').textContent = `${rows.length} réponse${rows.length > 1 ? 's' : ''} au webinaire${F.period !== 'all' ? ' sur la période' : ''}`;
  const dd = (k, v) => (v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '');
  const items = rows.map((r) => `<li><details class="lead"><summary><span class="pdot" style="background:${W_COLORS[r.profession] || '#888'}"></span><span class="nm">${esc(r.name)}</span><span class="when">${frDate(r.t)}</span><span class="sub"><span class="stars-s">${STARS(r.rating)}</span> · ${esc(r.profession)}${r.geo?.city ? ' · ' + esc(r.geo.city) : ''}${r.referral ? ' · 1 confrère recommandé' : ''}</span></summary>
    <dl>${dd('E-mail', r.email)}${dd('Note', r.rating + ' / 5')}${dd('A appris', r.learned)}${dd('Durée', r.length)}${dd('PandaSmile', r.tryApp)}${dd('Connu par', r.source === 'Autre' ? 'Autre : ' + r.sourceOther : r.source)}${dd('Cabinet', r.geo ? `${r.geo.city} (${r.postcode}) · ${r.geo.deptName}` : r.postcode)}${dd('Sujet proposé', r.topic)}${dd('Message', r.message)}${r.referral ? dd('Confrère recommandé', [r.referral.prenom, r.referral.email, r.referral.profession].filter(Boolean).join(' · ')) : ''}${r.listed ? '' : dd('Liste', 'Absent de la liste des inscrits')}${dd('Rempli en', Number.isFinite(r.durationSec) ? r.durationSec + ' s' : '')}</dl>
    <button type="button" class="del del-webi" data-id="${esc(r.id)}" data-t="${esc(r.t)}">Supprimer cette réponse</button></details>
    <div class="ctry" data-id="${esc(r.id)}" data-t="${esc(r.t)}" data-c="${esc(r.country || '')}"><span class="ctry-l">Pays</span><input class="ctry-in" type="text" value="${esc(cLabel(r.country))}" placeholder="Choisir : tape FR, Belgique…" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-label="Pays de ${esc(r.name)}"><span class="ctry-ok" aria-live="polite"></span><ul class="ctry-list" role="listbox" hidden></ul></div></li>`);
  const refs = rows.filter((r) => r.referral);
  const extra = refs.length ? `<li><p class="sec-title">Confrères recommandés (${refs.length})</p></li>` + refs.map((r) => `<li><details class="lead"><summary><span class="pdot" style="background:#ffd166"></span><span class="nm">${esc(r.referral.prenom || r.referral.email)}</span><span class="when">${frDate(r.referral.t || r.t)}</span><span class="sub">${esc(r.referral.email)}${r.referral.profession ? ' · ' + esc(r.referral.profession) : ''} · recommandé par ${esc(r.name)}</span></summary></details></li>`).join('') : '';
  $('#leads').innerHTML = items.length ? items.join('') + extra : '<li class="muted">Aucune réponse au questionnaire pour l’instant.</li>';
}
/* Menu pays : taper pour filtrer, clic ou Entrée pour choisir, enregistré tout de suite. */
let ctryStale = false;
const ctryBox = (el) => el.closest('.ctry');
function ctryOpen(box) {
  const inp = box.querySelector('.ctry-in'), ul = box.querySelector('.ctry-list');
  const typed = inp.value === cLabel(box.dataset.c) ? '' : inp.value;
  const xs = cMatch(typed);
  ul.innerHTML = xs.length ? xs.map((x, i) => `<li role="option" data-c="${x.c}" class="${i ? '' : 'on'}"><span>${flag(x.c)}</span> ${esc(x.n)} <small>${x.c}</small></li>`).join('') : '<li class="none">Aucun pays trouvé</li>';
  ul.hidden = false; inp.setAttribute('aria-expanded', 'true');
}
function ctryClose(box) { const ul = box.querySelector('.ctry-list'); ul.hidden = true; box.querySelector('.ctry-in').setAttribute('aria-expanded', 'false'); }
async function ctrySave(box, c) {
  const inp = box.querySelector('.ctry-in'), ok = box.querySelector('.ctry-ok');
  ctryClose(box);
  const prev = box.dataset.c;
  inp.value = cLabel(c);
  if (c === prev) return;
  box.dataset.c = c; ok.textContent = 'Enregistrement…'; ok.className = 'ctry-ok';
  try {
    const r = await fetch('/api/admin/webi-country', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.token }, body: JSON.stringify({ webiId: box.dataset.id, t: box.dataset.t, country: c }) });
    if (!r.ok) throw 0;
    const rec = (DATA.webi || []).find((x) => x.id === box.dataset.id); if (rec) { if (c) rec.country = c; else delete rec.country; }
    ok.textContent = '✓'; ok.className = 'ctry-ok good';
    setTimeout(() => { if (ok.textContent === '✓') ok.textContent = ''; }, 2500);
    renderWebi();
  } catch {
    box.dataset.c = prev; inp.value = cLabel(prev); ok.textContent = 'Échec, réessaie'; ok.className = 'ctry-ok bad';
  }
}
$('#leads').addEventListener('focusin', (e) => { const b = e.target.classList.contains('ctry-in') && ctryBox(e.target); if (b) { e.target.select(); ctryOpen(b); } });
$('#leads').addEventListener('input', (e) => { const b = e.target.classList.contains('ctry-in') && ctryBox(e.target); if (b) ctryOpen(b); });
$('#leads').addEventListener('keydown', (e) => {
  const b = e.target.classList.contains('ctry-in') && ctryBox(e.target); if (!b) return;
  const ul = b.querySelector('.ctry-list'), opts = [...ul.querySelectorAll('li[data-c]')], i = opts.findIndex((o) => o.classList.contains('on'));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (ul.hidden) return ctryOpen(b); if (!opts.length) return;
    const j = (i + (e.key === 'ArrowDown' ? 1 : opts.length - 1)) % opts.length;
    opts.forEach((o, k) => o.classList.toggle('on', k === j)); opts[j].scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (!e.target.value.trim()) return ctrySave(b, '');
    if (!ul.hidden && opts[Math.max(0, i)]) ctrySave(b, opts[Math.max(0, i)].dataset.c);
  } else if (e.key === 'Escape') { e.target.value = cLabel(b.dataset.c); ctryClose(b); e.target.blur(); }
});
$('#leads').addEventListener('mousedown', (e) => { const o = e.target.closest('.ctry-list li[data-c]'); if (o) { e.preventDefault(); ctrySave(ctryBox(o), o.dataset.c); } });
$('#leads').addEventListener('focusout', (e) => {
  const b = e.target.classList.contains('ctry-in') && ctryBox(e.target); if (!b) return;
  if (!e.target.value.trim() && b.dataset.c) ctrySave(b, ''); else { e.target.value = cLabel(b.dataset.c); ctryClose(b); }
  setTimeout(() => { if (ctryStale && !document.activeElement?.classList.contains('ctry-in')) renderLeads(); }, 0);
});
function exportWebi() {
  const { answers } = webiFiltered();
  const wb = XLSX.utils.book_new();
  const add = (name, rows, widths) => { const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Aucune donnée' }]); if (rows.length) ws['!autofilter'] = { ref: ws['!ref'] }; if (widths) ws['!cols'] = widths.map((w) => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, name); };
  const dt = (t) => new Date(t).toLocaleString('fr-FR', { timeZone: TZ });
  add('Réponses', answers.map((r) => ({ 'Date et heure': dt(r.t), Nom: r.name, 'E-mail': r.email, Note: r.rating, 'A appris': r.learned, Durée: r.length, 'Essayer PandaSmile': r.tryApp, Profession: r.profession, 'Connu par': r.source === 'Autre' ? 'Autre : ' + r.sourceOther : r.source, Pays: cName(r.country), 'Code postal': r.postcode, Ville: r.geo?.city || '', Département: r.geo ? `${r.geo.deptCode} ${r.geo.deptName}` : '', 'Sujet proposé': r.topic, Message: r.message, 'Confrère : prénom': r.referral?.prenom || '', 'Confrère : e-mail': r.referral?.email || '', 'Confrère : profession': r.referral?.profession || '', 'Rempli en (s)': r.durationSec ?? '' })), [18, 22, 28, 6, 14, 12, 26, 18, 18, 16, 8, 16, 20, 30, 30, 14, 26, 18, 10]);
  add('Confrères recommandés', answers.filter((r) => r.referral).map((r) => ({ Prénom: r.referral.prenom, 'E-mail': r.referral.email, Profession: r.referral.profession, 'Recommandé par': r.name, Date: dt(r.referral.t || r.t) })), [14, 30, 22, 22, 18]);
  add('Synthèse', [
    ...[5, 4, 3, 2, 1].map((n) => ({ Question: 'Note', Réponse: n + ' / 5', Nombre: answers.filter((r) => r.rating === n).length })),
    ...count(answers, (r) => r.learned).map(([k, v]) => ({ Question: 'A appris', Réponse: k, Nombre: v })),
    ...count(answers, (r) => r.tryApp).map(([k, v]) => ({ Question: 'Essayer PandaSmile', Réponse: k, Nombre: v })),
    ...count(answers, (r) => r.profession).map(([k, v]) => ({ Question: 'Profession', Réponse: k, Nombre: v })),
    ...count(answers, (r) => cName(r.country) || 'Pays non renseigné').map(([k, v]) => ({ Question: 'Pays', Réponse: k, Nombre: v })),
    ...count(answers, (r) => (r.source === 'Autre' ? 'Autre : ' + r.sourceOther : r.source)).map(([k, v]) => ({ Question: 'Connu par', Réponse: k, Nombre: v })),
  ], [22, 36, 9]);
  const stamp = new Date().toLocaleString('fr-FR', { timeZone: TZ }).replace(/[/:]/g, '-').replace(/\s/g, '_');
  XLSX.writeFile(wb, `PandaSmile_webinaire_${stamp}.xlsx`);
}


/* ---------- Jeu de Noël ---------- */
const gfmt = (g) => (g == null ? '–' : g < 1000 ? `${g} g` : `${(g / 1000).toLocaleString('fr-FR', { minimumFractionDigits: g % 1000 ? 1 : 0, maximumFractionDigits: 3 })} kg`);
function noelAll() { return (DATA.noel || []).slice().sort((a, b) => b.t.localeCompare(a.t)); }
function noelFiltered() {
  const from = since();
  const inP = (x) => Date.parse(x.t) >= from;
  return { parts: noelAll().filter(inP), events: (DATA.noelEvents || []).filter(inP) };
}
const NST = () => DATA.noelState || { realWeight: null, casque: null, peluche: null, history: [] };
const partById = (id) => (DATA.noel || []).find((x) => x.id === id);
let nChart;
function renderNoel() {
  const { parts, events } = noelFiltered();
  const st = NST();
  const sess = (t) => new Set(events.filter((e) => e.type === t).map((e) => e.s || e.id)).size;
  const guesses = parts.map((r) => r.guess).sort((a, b) => a - b);
  const med = guesses.length ? guesses[Math.floor((guesses.length - 1) / 2)] : null;
  const target = st.realWeight ? Math.round(st.realWeight / 100) * 100 : null;
  const good = target ? noelAll().filter((r) => r.guess === target).length : null;
  $('#n-kpis').innerHTML = [
    [parts.length, 'Participations', 'hl'],
    [sess('view'), 'Pages ouvertes'],
    [pct(parts.length, sess('view')) + ' %', 'Conversion (participations / pages)'],
    [gfmt(med), 'Pronostic médian'],
    [st.realWeight ? gfmt(st.realWeight) : '?', 'Poids réel'],
    [good == null ? '–' : good, 'Bonnes réponses (tout le jeu)'],
  ].map(([v, l, c]) => `<div class="kpi ${c || ''}"><b>${v}</b><span>${l}</span></div>`).join('');
  const steps = [['Page ouverte', sess('view')], ['Formulaire atteint', sess('form')], ['Formulaire commencé', sess('start')], ['Participation envoyée', parts.length]];
  const top = Math.max(1, ...steps.map((x) => x[1]));
  $('#n-funnel').innerHTML = steps.map(([l, v], i) => `<div class="fstep"><span>${l}</span><span class="t"><i style="width:${Math.max(2, (v / top) * 100)}%"></i></span><span class="v">${v}${i && steps[i - 1][1] ? ` <small>${pct(v, steps[i - 1][1])} %</small>` : ''}</span></div>`).join('');
  renderNoelChart(parts, target);
  bars('#n-day', count(parts, (r) => new Date(r.t).toLocaleDateString('fr-FR', { timeZone: TZ, weekday: 'short', day: '2-digit', month: '2-digit' })), null, 10, 'Pas encore de participation.');
  bars('#n-os', count(parts, (r) => r.os || 'Autre'), null, 6, 'Pas encore de participation.');
  $('#n-feed').innerHTML = parts.length ? parts.slice(0, 15).map((r) => `<li><time>${hhmm(r.t)}</time><span><b>${esc(r.prenom)} ${esc(r.nom)}</b> · ${gfmt(r.guess)}</span>${target && r.guess === target ? '<span class="tag ok">Bonne réponse</span>' : ''}</li>`).join('') : '<li class="muted">Aucune participation sur cette période.</li>';
  renderDraw();
}
function renderNoelChart(parts, target) {
  const box = $('#n-chart'), empty = $('#n-chart-empty');
  if (!window.Chart) { setTimeout(() => renderNoelChart(parts, target), 300); return; }
  if (!parts.length) { box.parentElement.hidden = true; empty.hidden = false; return; }
  box.parentElement.hidden = false; empty.hidden = true;
  const keys = []; for (let g = 100; g <= 3000; g += 100) keys.push(g);
  const data = keys.map((g) => parts.filter((r) => r.guess === g).length);
  const cfg = {
    type: 'bar',
    data: { labels: keys.map(gfmt), datasets: [{ label: 'Pronostics', data, backgroundColor: keys.map((g) => (g === target ? '#ffd166' : '#e5484d')), borderRadius: 4 }] },
    options: {
      responsive: true, maintainAspectRatio: false, animation: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { title: (it) => it[0].label + (keys[it[0].dataIndex] === target ? ' · poids réel' : '') } } },
      scales: { x: { ticks: { color: '#a6b0c8', maxRotation: 0, autoSkip: true, maxTicksLimit: 10 }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: '#a6b0c8', precision: 0 }, grid: { color: '#2a345466' } } },
    },
  };
  if (nChart) { nChart.data = cfg.data; nChart.options = cfg.options; nChart.update('none'); } else nChart = new Chart(box, cfg);
}
const LOTS = { casque: '🎧 Casque JBL Tune 680NC', peluche: '🧸 Le nounours' };
/* Participants classés du pronostic le plus juste au moins juste (à écart égal : le premier arrivé d'abord). */
function ranked() {
  const st = NST(); if (!st.realWeight) return [];
  return noelAll().slice().sort((a, b) => Math.abs(a.guess - st.realWeight) - Math.abs(b.guess - st.realWeight) || a.t.localeCompare(b.t));
}
function winnerCard(kind) {
  const st = NST(); const w = st[kind]; const r = w && partById(w.id);
  if (!w) return `<h3>${LOTS[kind]}</h3><p class="meta">${st.realWeight ? 'Pas encore attribué. Choisis le gagnant dans le classement ci-dessous.' : 'Entre d’abord le poids réel : les participants seront classés du plus juste au moins juste.'}</p>`;
  if (!r) return `<h3>${LOTS[kind]}</h3><span class="who">Participant supprimé</span><div class="acts"><button type="button" class="btn line" data-act="clear" data-kind="${kind}">Retirer</button></div>`;
  const ecart = st.realWeight != null ? ` · écart ${gfmt(Math.abs(r.guess - st.realWeight))}` : '';
  return `<h3>${LOTS[kind]}</h3><span class="who">${esc(r.prenom)} ${esc(r.nom)}</span>
    <span class="meta">Pronostic ${gfmt(r.guess)}${ecart}</span>
    <span class="meta">📞 <a href="tel:${esc(r.tel.replace(/[^\d+]/g, ''))}">${esc(r.tel)}</a> · ✉️ <a href="mailto:${esc(r.email)}">${esc(r.email)}</a></span>
    <p class="meta">À prévenir par le cabinet (téléphone ou e-mail). Attribué le ${frDate(w.at)}.</p>
    <div class="acts"><button type="button" class="btn line" data-act="clear" data-kind="${kind}">Retirer ce lot</button></div>`;
}
function pickButtons(r, st, compact) {
  const out = [];
  for (const kind of ['casque', 'peluche']) {
    const other = kind === 'casque' ? 'peluche' : 'casque';
    if (st[kind]?.id === r.id || st[other]?.id === r.id) continue;
    out.push(`<button type="button" class="btn ${kind === 'casque' ? '' : 'red'} pick-noel${compact ? ' sm' : ''}" data-kind="${kind}" data-id="${esc(r.id)}" title="${kind === 'casque' ? 'Donner le casque' : 'Donner le nounours'}">${compact ? (kind === 'casque' ? '🎧' : '🧸') : kind === 'casque' ? '🎧 Donner le casque' : '🧸 Donner le nounours'}</button>`);
  }
  return out.join('');
}
function renderDraw() {
  const st = NST();
  const inp = $('#n-weight'); if (document.activeElement !== inp) inp.value = st.realWeight || '';
  $('#n-weight-info').textContent = st.realWeight ? `Poids réel : ${gfmt(st.realWeight)}. Les participants sont classés ci-dessous du plus juste au moins juste.` : 'À peser à la fin du jeu. Dès qu’il est enregistré, tous les participants sont classés du plus juste au moins juste.';
  $('#n-casque').innerHTML = winnerCard('casque');
  $('#n-peluche').innerHTML = winnerCard('peluche');
  renderScale(st);
  const h = (st.history || []).slice().reverse();
  $('#n-hist').innerHTML = h.length ? h.map((x) => `<li><time>${frDate(x.t)}</time><span>${esc(x.what)}</span></li>`).join('') : '<li class="muted">Rien pour l’instant.</li>';
}
/* Balance : le poids du nounours au centre, les pronostics plus lourds au-dessus, les plus légers en dessous.
   Chaque ligne = un poids, avec les prénoms de ceux qui l'ont choisi ; plus on s'éloigne du centre, moins c'est juste. */
let SIDE = 'all';
function renderScale(st) {
  const box = $('#n-rank');
  if (!st.realWeight) { box.innerHTML = '<li class="muted">Entre le poids réel pour voir tous les participants rangés autour du poids du nounours.</li>'; return; }
  const W = st.realWeight, all = noelAll();
  const groups = new Map();
  all.forEach((r) => { if (!groups.has(r.guess)) groups.set(r.guess, []); groups.get(r.guess).push(r); });
  const weights = [...groups.keys()];
  const above = weights.filter((g) => g > W).sort((a, b) => b - a);   // du plus loin au plus proche
  const exact = weights.filter((g) => g === W);
  const below = weights.filter((g) => g < W).sort((a, b) => b - a);   // du plus proche au plus loin
  const sign = (g) => (g > W ? '+' : g < W ? '−' : '');
  const row = (g, side) => {
    const ppl = groups.get(g).sort((a, b) => a.t.localeCompare(b.t));
    return `<li class="lvl ${side}"><span class="wt"><b>${gfmt(g)}</b><small>${sign(g)}${gfmt(Math.abs(g - W))}</small></span><span class="ppl">${ppl.map((r) => {
      const won = st.casque?.id === r.id ? ' won-c' : st.peluche?.id === r.id ? ' won-p' : '';
      return `<span class="pp${won}"><span class="pn">${esc(r.prenom)} ${esc(r.nom.charAt(0))}.${won ? (won === ' won-c' ? ' 🎧' : ' 🧸') : ''}</span>${pickButtons(r, st, true)}</span>`;
    }).join('')}</span></li>`;
  };
  const center = `<li class="lvl center"><span class="bear-w">🧸 Le nounours pèse <b>${gfmt(W)}</b></span>${exact.length ? `<span class="ppl">${exact.map((g) => groups.get(g).map((r) => { const won = st.casque?.id === r.id ? ' won-c' : st.peluche?.id === r.id ? ' won-p' : ''; return `<span class="pp${won}"><span class="pn">${esc(r.prenom)} ${esc(r.nom.charAt(0))}.${won ? (won === ' won-c' ? ' 🎧' : ' 🧸') : ''}</span>${pickButtons(r, st, true)}</span>`; }).join('')).join('')}</span>` : '<span class="meta">Personne n’a trouvé le poids exact.</span>'}</li>`;
  const nA = above.reduce((n, g) => n + groups.get(g).length, 0), nB = below.reduce((n, g) => n + groups.get(g).length, 0);
  const chips = `<li class="scale-chips"><div class="chips">${[['all', `Tous (${all.length})`], ['above', `Au-dessus (${nA})`], ['below', `En dessous (${nB})`]].map(([v, l]) => `<button type="button" data-side="${v}" class="${SIDE === v ? 'on' : ''}">${l}</button>`).join('')}</div></li>`;
  box.innerHTML = chips + (SIDE !== 'below' ? above.map((g) => row(g, 'up')).join('') : '') + center + (SIDE !== 'above' ? below.map((g) => row(g, 'down')).join('') : '');
}
$('#n-rank').addEventListener('click', (e) => { const c = e.target.closest('[data-side]'); if (c) { SIDE = c.dataset.side; renderScale(NST()); } });

async function noelAction(body) {
  $('#n-err').textContent = '';
  try {
    const r = await fetch('/api/admin/noel', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.token }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { $('#logout').click(); return false; }
    if (!r.ok) { $('#n-err').textContent = d.error || 'Échec, réessaie.'; render(); return false; }
    DATA.noelState = d.state; render(); return true;
  } catch { $('#n-err').textContent = 'Pas de connexion internet.'; return false; }
}
$('#n-weight-save').addEventListener('click', () => noelAction({ action: 'weight', grams: Number($('#n-weight').value) }));
$('#n-weight').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#n-weight-save').click(); });
function goLeads() { const i = tabs.findIndex(([id]) => id === 'pane-leads'); if (i >= 0) panes.scrollTo({ left: i * panes.clientWidth, behavior: 'smooth' }); }
$('#n-see').addEventListener('click', goLeads);
async function onPick(b) {
  if (!armed(b, b.dataset.kind === 'casque' ? 'Confirmer : casque' : 'Confirmer : nounours')) return;
  b.disabled = true;
  await noelAction({ action: 'pick', kind: b.dataset.kind, id: b.dataset.id });
}
$('#noel-stats').addEventListener('click', async (e) => {
  const pk = e.target.closest('.pick-noel'); if (pk && !pk.disabled) return onPick(pk);
  const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
  if (b.dataset.act === 'clear') { if (!armed(b, 'Appuie encore pour retirer')) return; b.disabled = true; await noelAction({ action: 'clear', kind: b.dataset.kind }); }
});
function renderNoelLeads() {
  const q = $('#q').value.trim().toLowerCase();
  const st = NST();
  const target = st.realWeight ? Math.round(st.realWeight / 100) * 100 : null;
  let rows = noelFiltered().parts.filter((r) => !q || [r.prenom, r.nom, r.email, r.tel, gfmt(r.guess)].join(' ').toLowerCase().includes(q));
  const s = $('#sort').value;
  const near = (r) => (st.realWeight ? Math.abs(r.guess - st.realWeight) : r.guess);
  rows.sort(s === 'old' ? (a, b) => a.t.localeCompare(b.t) : s === 'name' ? (a, b) => a.nom.localeCompare(b.nom, 'fr') : s === 'dept' ? (a, b) => near(a) - near(b) || a.t.localeCompare(b.t) : (a, b) => b.t.localeCompare(a.t));
  $('#leads-count').textContent = `${rows.length} participation${rows.length > 1 ? 's' : ''} au jeu de Noël${F.period !== 'all' ? ' sur la période' : ''}`;
  const dd = (k, v) => (v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '');
  $('#leads').innerHTML = rows.length ? rows.map((r) => {
    const badges = (st.casque?.id === r.id ? '<span class="badge gold">Casque</span>' : '') + (st.peluche?.id === r.id ? '<span class="badge bear">Nounours</span>' : '') + (target && r.guess === target ? '<span class="badge ok">Bonne réponse</span>' : '');
    return `<li><details class="lead"><summary><span class="pdot" style="background:${target && r.guess === target ? '#ffd166' : '#e5484d'}"></span><span class="nm">${esc(r.prenom)} ${esc(r.nom)}${badges}</span><span class="when">${frDate(r.t)}</span><span class="sub">Pronostic <b>${gfmt(r.guess)}</b>${st.realWeight ? ` · écart ${gfmt(Math.abs(r.guess - st.realWeight))}` : ''}</span></summary>
    <dl>${dd('E-mail', r.email)}${dd('Téléphone', r.tel)}${dd('Pronostic', gfmt(r.guess))}${dd('Téléphone utilisé', [r.device, r.os].filter(Boolean).join(' · '))}${dd('Rempli en', Number.isFinite(r.durationSec) ? r.durationSec + ' s' : '')}</dl>
    <div class="pick">${pickButtons(r, st)}</div>
    <button type="button" class="del del-noel" data-id="${esc(r.id)}" data-t="${esc(r.t)}">Supprimer cette participation</button></details></li>`;
  }).join('') : '<li class="muted">Aucune participation pour l’instant.</li>';
}
function exportNoel() {
  const { parts } = noelFiltered();
  const st = NST();
  const wb = XLSX.utils.book_new();
  const add = (name, rows, widths) => { const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Aucune donnée' }]); if (rows.length) ws['!autofilter'] = { ref: ws['!ref'] }; if (widths) ws['!cols'] = widths.map((w) => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, name); };
  const dt = (t) => new Date(t).toLocaleString('fr-FR', { timeZone: TZ });
  add('Participations', parts.map((r) => ({ 'Date et heure': dt(r.t), Prénom: r.prenom, Nom: r.nom, 'E-mail': r.email, Téléphone: r.tel, 'Pronostic (g)': r.guess, 'Écart (g)': st.realWeight ? Math.abs(r.guess - st.realWeight) : '', Gagnant: st.casque?.id === r.id ? 'Casque' : st.peluche?.id === r.id ? 'Nounours' : '', 'Rempli en (s)': r.durationSec ?? '' })), [18, 14, 16, 28, 15, 12, 10, 10, 14, 10]);
  const near = (r) => (st.realWeight ? Math.abs(r.guess - st.realWeight) : 0);
  if (st.realWeight) add('Classement', parts.slice().sort((a, b) => near(a) - near(b) || a.t.localeCompare(b.t)).map((r, i) => ({ Rang: i + 1, Prénom: r.prenom, Nom: r.nom, 'Pronostic (g)': r.guess, 'Écart (g)': near(r), Téléphone: r.tel, 'E-mail': r.email })), [6, 14, 16, 12, 10, 15, 28]);
  const by = []; for (let g = 100; g <= 3000; g += 100) by.push({ Pronostic: gfmt(g), 'Grammes': g, Nombre: parts.filter((r) => r.guess === g).length });
  add('Par poids', by, [12, 10, 9]);
  add('Historique', (st.history || []).map((h) => ({ 'Date et heure': dt(h.t), Action: h.what })), [18, 70]);
  const stamp = new Date().toLocaleString('fr-FR', { timeZone: TZ }).replace(/[/:]/g, '-').replace(/\s/g, '_');
  XLSX.writeFile(wb, `PandaSmile_jeu_noel_${stamp}.xlsx`);
}

/* ---------- Galette des rois ---------- */
function galetteAll() { return (DATA.galette || []).slice().sort((a, b) => b.t.localeCompare(a.t)); }
function galetteFiltered() {
  const from = since();
  const inP = (x) => Date.parse(x.t) >= from;
  return { regs: galetteAll().filter(inP), events: (DATA.galetteEvents || []).filter(inP) };
}
function renderGalette() {
  const { regs, events } = galetteFiltered();
  const sess = (t) => new Set(events.filter((e) => e.type === t).map((e) => e.s || e.id)).size;
  $('#g-kpis').innerHTML = [
    [regs.length, 'Inscrits', 'hl'],
    [galetteAll().length, 'Inscrits (total)'],
    [sess('view'), 'Pages ouvertes'],
    [pct(regs.length, sess('view')) + ' %', 'Conversion (inscrits / pages)'],
  ].map(([v, l, c]) => `<div class="kpi ${c || ''}"><b>${v}</b><span>${l}</span></div>`).join('');
  const steps = [['Page ouverte', sess('view')], ['Formulaire atteint', sess('form')], ['Formulaire commencé', sess('start')], ['Inscription envoyée', regs.length]];
  const top = Math.max(1, ...steps.map((x) => x[1]));
  $('#g-funnel').innerHTML = steps.map(([l, v], i) => `<div class="fstep"><span>${l}</span><span class="t"><i style="width:${Math.max(2, (v / top) * 100)}%"></i></span><span class="v">${v}${i && steps[i - 1][1] ? ` <small>${pct(v, steps[i - 1][1])} %</small>` : ''}</span></div>`).join('');
  bars('#g-day', count(regs, (r) => new Date(r.t).toLocaleDateString('fr-FR', { timeZone: TZ, weekday: 'short', day: '2-digit', month: '2-digit' })), null, 10, 'Pas encore d’inscription.');
  bars('#g-os', count(regs, (r) => r.os || 'Autre'), null, 6, 'Pas encore d’inscription.');
  $('#g-feed').innerHTML = regs.length ? regs.slice(0, 15).map((r) => `<li><time>${hhmm(r.t)}</time><span><b>${esc(r.prenom)} ${esc(r.nom)}</b> · ${esc(r.tel)}</span><span class="tag ok">Inscrit</span></li>`).join('') : '<li class="muted">Aucune inscription sur cette période.</li>';
}
$('#g-see').addEventListener('click', goLeads);
function renderGaletteLeads() {
  const q = $('#q').value.trim().toLowerCase();
  let rows = galetteFiltered().regs.filter((r) => !q || [r.prenom, r.nom, r.email, r.tel].join(' ').toLowerCase().includes(q));
  const s = $('#sort').value;
  rows.sort(s === 'old' ? (a, b) => a.t.localeCompare(b.t) : s === 'name' || s === 'dept' ? (a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr') : (a, b) => b.t.localeCompare(a.t));
  $('#leads-count').textContent = `${rows.length} inscrit${rows.length > 1 ? 's' : ''} à la galette des rois${F.period !== 'all' ? ' sur la période' : ''}`;
  const dd = (k, v) => (v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '');
  $('#leads').innerHTML = rows.length ? rows.map((r) => `<li><details class="lead"><summary><span class="pdot" style="background:#d9a441"></span><span class="nm">${esc(r.prenom)} ${esc(r.nom)}</span><span class="when">${frDate(r.t)}</span><span class="sub">${esc(r.tel)} · ${esc(r.email)}</span></summary>
    <dl>${dd('E-mail', r.email)}${dd('Téléphone', r.tel)}${dd('Téléphone utilisé', [r.device, r.os].filter(Boolean).join(' · '))}${dd('Rempli en', Number.isFinite(r.durationSec) ? r.durationSec + ' s' : '')}</dl>
    <p class="pick"><a class="btn" href="tel:${esc(r.tel.replace(/[^\d+]/g, ''))}">Appeler</a> <a class="btn" href="mailto:${esc(r.email)}">Écrire</a></p>
    <button type="button" class="del del-galette" data-id="${esc(r.id)}" data-t="${esc(r.t)}">Supprimer cette inscription</button></details></li>`).join('') : '<li class="muted">Aucune inscription pour l’instant.</li>';
}
function exportGalette() {
  const { regs } = galetteFiltered();
  const wb = XLSX.utils.book_new();
  const dt = (t) => new Date(t).toLocaleString('fr-FR', { timeZone: TZ });
  const rows = regs.slice().sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map((r) => ({ Nom: r.nom, Prénom: r.prenom, 'E-mail': r.email, Téléphone: r.tel, 'Inscrit le': dt(r.t) }));
  const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: 'Aucune donnée' }]);
  if (rows.length) ws['!autofilter'] = { ref: ws['!ref'] };
  ws['!cols'] = [16, 14, 30, 16, 18].map((w) => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws, 'Inscrits');
  const stamp = new Date().toLocaleString('fr-FR', { timeZone: TZ }).replace(/[/:]/g, '-').replace(/\s/g, '_');
  XLSX.writeFile(wb, `PandaSmile_galette_des_rois_${stamp}.xlsx`);
}

/* ---------- Démarrage ---------- */
if (session?.token) showApp(); else showLogin();
})();
