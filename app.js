// Pegada MVP: tudo no navegador, eventos vêm de eventos.json.
// Para receber os eventos do formulário "Divulgar" no seu WhatsApp, coloque o número aqui
// (só dígitos, com DDI e DDD, ex.: '5511999999999').
const WHATSAPP_PEGADA = '';

const TZ = 'America/Sao_Paulo';
const CORES = {
  'Música': '#3B2A1F', 'Samba': '#1C3A2D', 'Forró': '#3D2E12', 'Festa': '#3A2238',
  'Humor': '#2A2A40', 'Teatro': '#40202A', 'Arte': '#24304A', 'Feira': '#353A1C',
  'Comida': '#3E2618', 'Festival': '#1F2E3D', 'Natal': '#173828', 'Esporte': '#1D3838'
};
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let EVENTOS = [];
let pos = null;
const filtro = { quando: 'Tudo', gratis: false, ate50: false, cat: 'Todas', busca: '' };

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};
let salvos = new Set(store.get('pegada:salvos', []));

// ---------- datas ----------
const diaSP = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d); // AAAA-MM-DD
const hora = (d) => new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(d).replace(':00', 'h').replace(':', 'h');
const semana = (d) => new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, weekday: 'short', day: '2-digit', month: '2-digit' }).format(d).replace('.', '');
function addDias(d, n) { return new Date(d.getTime() + n * 864e5); }
function diaSemanaSP(d) { return new Date(diaSP(d) + 'T12:00:00Z').getUTCDay(); }

function quandoTexto(e, agora) {
  const ini = e._ini, fim = e._fim;
  if (ini <= agora && agora < fim) return { txt: 'Rolando agora, até ' + hora(fim), agora: true };
  const hoje = diaSP(agora), amanha = diaSP(addDias(agora, 1)), d = diaSP(ini);
  if (d === hoje) return { txt: 'Hoje, ' + hora(ini) };
  if (d === amanha) return { txt: 'Amanhã, ' + hora(ini) };
  return { txt: semana(ini) + ', ' + hora(ini) };
}

function cabeNoQuando(e, agora) {
  if (filtro.quando === 'Tudo') return true;
  const hoje = diaSP(agora);
  const cobre = (dia) => diaSP(e._ini) <= dia && dia <= diaSP(new Date(e._fim.getTime() - 1));
  if (filtro.quando === 'Hoje') return cobre(hoje);
  if (filtro.quando === 'Amanhã') return cobre(diaSP(addDias(agora, 1)));
  if (filtro.quando === 'Fim de semana') {
    const dow = diaSemanaSP(agora);
    const dias = [];
    for (let i = 0; i < 7; i++) {
      const x = addDias(agora, i), w = (dow + i) % 7;
      if (w === 5 || w === 6 || w === 0) dias.push(diaSP(x));
      if (w === 0) break;
    }
    return dias.some(cobre);
  }
  return true;
}

// ---------- distância ----------
function km(a, b) {
  const R = 6371, r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
const distTxt = (e) => (pos ? (e._km < 1 ? Math.round(e._km * 1000) + ' m' : e._km.toFixed(1).replace('.', ',') + ' km') : '');

function ativos() {
  const agora = new Date();
  let lista = EVENTOS.filter((e) => e._fim > agora);
  if (pos) lista.forEach((e) => (e._km = km(pos, e)));
  lista.sort((a, b) => {
    const aa = Math.max(a._ini, agora), bb = Math.max(b._ini, agora);
    const diaA = diaSP(new Date(aa)), diaB = diaSP(new Date(bb));
    if (diaA !== diaB) return diaA < diaB ? -1 : 1;
    if (pos) return a._km - b._km;
    return aa - bb;
  });
  return lista;
}

function filtrados() {
  const agora = new Date();
  const q = filtro.busca.trim().toLowerCase();
  return ativos().filter((e) =>
    cabeNoQuando(e, agora) &&
    (!filtro.gratis || e.min === 0) &&
    (!filtro.ate50 || (e.min !== null && e.min <= 50)) &&
    (filtro.cat === 'Todas' || e.cat === filtro.cat) &&
    (!q || (e.titulo + ' ' + e.local + ' ' + e.bairro + ' ' + e.cat + ' ' + e.preco).toLowerCase().includes(q))
  );
}

// ---------- links ----------
const rota = (e) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(e.local + ', ' + e.endereco + ', ' + e.bairro + ', São Paulo');

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), 2200);
}

async function compartilhar(e) {
  const url = location.origin + location.pathname + '#e=' + e.id;
  const texto = e.titulo + ' · ' + e.local + ' · ' + quandoTexto(e, new Date()).txt;
  try {
    if (navigator.share) { await navigator.share({ title: e.titulo, text: texto, url }); return; }
  } catch { return; }
  try { await navigator.clipboard.writeText(texto + '\n' + url); toast('Link copiado'); }
  catch { location.href = 'https://wa.me/?text=' + encodeURIComponent(texto + '\n' + url); }
}

function alternarSalvo(id, btn) {
  if (salvos.has(id)) salvos.delete(id); else salvos.add(id);
  store.set('pegada:salvos', [...salvos]);
  btn.classList.toggle('on', salvos.has(id));
  btn.setAttribute('aria-pressed', salvos.has(id));
  toast(salvos.has(id) ? 'Salvo' : 'Removido dos salvos');
}

// ---------- feed ----------
const ICON = {
  salvar: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z"/></svg>',
  share: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>',
  ir: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8z"/></svg>'
};

function renderFeed(focoId) {
  const lista = ativos();
  const agora = new Date();
  const el = $('#feed');
  if (!lista.length) { el.innerHTML = '<div class="vazio">Sem eventos por agora. Volte mais tarde ou divulgue o seu.</div>'; return; }
  el.innerHTML = lista.map((e, i) => {
    const q = quandoTexto(e, agora);
    return `<article class="card" id="c-${esc(e.id)}" style="background:${CORES[e.cat] || '#222'}">
      <div class="marca" aria-hidden="true">${esc(e.cat)}</div>
      <div class="scrim"></div>
      <div class="info">
        <div class="tags"><span class="tag">${esc(e.cat)}</span>${q.agora ? '<span class="tag agora">Rolando agora</span>' : ''}${e.min === 0 ? '<span class="tag gratis">Grátis</span>' : ''}</div>
        <h2>${esc(e.titulo)}</h2>
        <div class="onde">${esc(e.local)} · ${esc(e.bairro)}</div>
        <div class="meta"><span>${esc(q.txt)}</span><span class="preco">${esc(e.preco)}</span>${pos ? `<span class="dist">${distTxt(e)}</span>` : ''}</div>
        <a class="fonte" href="${esc(e.fonte)}" target="_blank" rel="noopener">Fonte e ingressos</a>
      </div>
      <div class="acoes">
        <button class="acao${salvos.has(e.id) ? ' on' : ''}" data-act="salvar" data-id="${esc(e.id)}" aria-pressed="${salvos.has(e.id)}" type="button">${ICON.salvar}Salvar</button>
        <button class="acao" data-act="share" data-id="${esc(e.id)}" type="button">${ICON.share}Chamar</button>
        <a class="acao" href="${rota(e)}" target="_blank" rel="noopener">${ICON.ir}Ir</a>
      </div>
      ${i === 0 ? '<div class="dica">Arraste para cima</div>' : ''}
    </article>`;
  }).join('');
  if (focoId) { const c = document.getElementById('c-' + focoId); if (c) c.scrollIntoView(); }
}

$('#feed').addEventListener('click', (ev) => {
  const b = ev.target.closest('button[data-act]');
  if (!b) return;
  const e = EVENTOS.find((x) => x.id === b.dataset.id);
  if (b.dataset.act === 'salvar') alternarSalvo(e.id, b);
  else compartilhar(e);
});

// ---------- lista ----------
function chips(el, opcoes, ativo, onPick) {
  el.innerHTML = opcoes.map((o) => `<button type="button" class="chip" aria-pressed="${ativo(o)}" data-v="${esc(o)}">${esc(o)}</button>`).join('');
  el.onclick = (ev) => { const b = ev.target.closest('.chip'); if (b) onPick(b.dataset.v); };
}

function renderChips() {
  const quando = ['Tudo', 'Hoje', 'Amanhã', 'Fim de semana', 'Grátis', 'Até R$ 50', 'Salvos'];
  chips($('#chips-quando'), quando, (o) =>
    o === 'Grátis' ? filtro.gratis : o === 'Até R$ 50' ? filtro.ate50 : o === 'Salvos' ? !!filtro.salvos : filtro.quando === o,
  (v) => {
    if (v === 'Grátis') filtro.gratis = !filtro.gratis;
    else if (v === 'Até R$ 50') filtro.ate50 = !filtro.ate50;
    else if (v === 'Salvos') filtro.salvos = !filtro.salvos;
    else filtro.quando = v;
    renderLista();
  });
  const cats = ['Todas', ...new Set(EVENTOS.map((e) => e.cat))];
  chips($('#chips-cat'), cats, (o) => filtro.cat === o, (v) => { filtro.cat = v; renderLista(); });
}

function renderLista() {
  renderChips();
  const agora = new Date();
  let lista = filtrados();
  if (filtro.salvos) lista = lista.filter((e) => salvos.has(e.id));
  $('#lista').innerHTML = lista.length ? lista.map((e) => {
    const q = quandoTexto(e, agora);
    return `<li class="item" data-id="${esc(e.id)}" tabindex="0" role="link">
      <span class="thumb" style="background:${CORES[e.cat] || '#222'}">${esc(e.cat)}</span>
      <span class="tx"><b>${esc(e.titulo)}</b><small>${esc(e.local)} · ${esc(e.bairro)}${pos ? ' · ' + distTxt(e) : ''}</small>
      <span class="q">${esc(q.txt)} · <em>${esc(e.preco)}</em></span></span></li>`;
  }).join('') : '<li class="vazio" style="height:auto;padding:40px 0">Nada com esses filtros.</li>';
}

$('#lista').addEventListener('click', (ev) => { const li = ev.target.closest('.item'); if (li) location.hash = 'e=' + li.dataset.id; });
$('#lista').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { const li = ev.target.closest('.item'); if (li) location.hash = 'e=' + li.dataset.id; } });
$('#busca').addEventListener('input', (ev) => { filtro.busca = ev.target.value; renderLista(); });

// ---------- mapa (Leaflet carregado só quando abre) ----------
let mapa = null, camada = null;
function carregar(tag, attrs) {
  return new Promise((ok, erro) => { const el = document.createElement(tag); Object.assign(el, attrs); el.onload = ok; el.onerror = erro; document.head.appendChild(el); });
}
async function abrirMapa() {
  if (!window.L) {
    await Promise.all([
      carregar('link', { rel: 'stylesheet', href: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css' }),
      carregar('script', { src: 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js' })
    ]);
  }
  if (!mapa) {
    mapa = L.map('mapa', { zoomControl: false, attributionControl: true }).setView([-23.555, -46.64], 12);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      maxZoom: 19, subdomains: 'abcd',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>'
    }).addTo(mapa);
    camada = L.layerGroup().addTo(mapa);
  }
  setTimeout(() => mapa.invalidateSize(), 50);
  renderMapa();
}

function renderMapa(selId) {
  if (!mapa) return;
  camada.clearLayers();
  const agora = new Date();
  const lista = ativos().filter((e) => cabeNoQuando(e, agora));
  const porLugar = new Map();
  lista.forEach((e) => { const k = e.lat + ',' + e.lng; if (!porLugar.has(k)) porLugar.set(k, e); });
  porLugar.forEach((e) => {
    const rotulo = (e.min === 0 ? 'Grátis' : e.min ? 'R$ ' + Math.round(e.min) : e.cat);
    const icon = L.divIcon({ className: '', html: `<span class="pino${e.id === selId ? ' sel' : ''}">${esc(rotulo)}</span>`, iconSize: [0, 0] });
    L.marker([e.lat, e.lng], { icon, title: e.titulo, keyboard: true }).on('click', () => { renderMapa(e.id); cardMapa(e); }).addTo(camada);
  });
  if (pos) L.circleMarker([pos.lat, pos.lng], { radius: 8, color: '#fff', weight: 3, fillColor: '#3B82F6', fillOpacity: 1 }).addTo(camada);
}

function cardMapa(e) {
  const c = $('#mapa-card'), q = quandoTexto(e, new Date());
  c.innerHTML = `<span class="thumb" style="width:64px;height:64px;flex:none;border-radius:12px;background:${CORES[e.cat] || '#222'}"></span>
    <span style="min-width:0;display:flex;flex-direction:column;gap:3px"><b>${esc(e.titulo)}</b>
    <small style="color:var(--muted)">${esc(e.local)} · ${esc(e.bairro)}${pos ? ' · ' + distTxt(e) : ''}</small>
    <span style="font-size:13px;font-weight:600">${esc(q.txt)} · <span style="color:var(--sol)">${esc(e.preco)}</span></span></span>`;
  c.hidden = false;
  c.onclick = () => (location.hash = 'e=' + e.id);
}

// ---------- divulgar ----------
$('#form-divulgar').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = Object.fromEntries(new FormData(ev.target));
  const texto = `Novo evento para o Pegada\n\n${f.titulo}\nLocal: ${f.local}\nEndereço: ${f.endereco}\nQuando: ${f.dia} às ${f.hora}\nEntrada: ${f.preco || 'não informado'}\nLink: ${f.link || '-'}\nContato: ${f.contato || '-'}`;
  const msg = $('#divulgar-msg');
  if (WHATSAPP_PEGADA) {
    window.open('https://wa.me/' + WHATSAPP_PEGADA + '?text=' + encodeURIComponent(texto), '_blank', 'noopener');
    msg.textContent = 'Abrimos o WhatsApp com seu evento. É só enviar a mensagem.';
  } else {
    try { await navigator.clipboard.writeText(texto); msg.textContent = 'Evento copiado. Em breve o envio direto estará ativo.'; }
    catch { msg.textContent = 'Envio direto ainda não está ativo.'; }
  }
});

// ---------- perto de mim ----------
$('#btn-perto').addEventListener('click', () => {
  if (pos) { pos = null; $('#btn-perto').classList.remove('on'); $('#perto-label').textContent = 'Perto de mim'; return rotear(); }
  if (!navigator.geolocation) return toast('Seu navegador não mostra a localização');
  $('#perto-label').textContent = 'Localizando…';
  navigator.geolocation.getCurrentPosition(
    (p) => { pos = { lat: p.coords.latitude, lng: p.coords.longitude }; $('#btn-perto').classList.add('on'); $('#perto-label').textContent = 'Perto de você'; rotear(); },
    () => { $('#perto-label').textContent = 'Perto de mim'; toast('Não deu para pegar sua localização'); },
    { enableHighAccuracy: false, timeout: 8000, maximumAge: 600000 }
  );
});

// ---------- rotas ----------
function rotear() {
  const h = location.hash.slice(1) || 'feed';
  let tab = h, foco = null;
  if (h.startsWith('e=')) { tab = 'feed'; foco = h.slice(2); }
  if (!['feed', 'lista', 'mapa', 'divulgar'].includes(tab)) tab = 'feed';
  document.body.className = 't-' + tab;
  document.querySelectorAll('.view').forEach((v) => (v.hidden = v.id !== 'view-' + tab));
  document.querySelectorAll('.nav a').forEach((a) => (a.dataset.tab === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (tab === 'feed') renderFeed(foco);
  if (tab === 'lista') renderLista();
  if (tab === 'mapa') abrirMapa().catch(() => toast('Não foi possível carregar o mapa'));
}
window.addEventListener('hashchange', rotear);

fetch('eventos.json', { cache: 'no-cache' })
  .then((r) => r.json())
  .then((dados) => {
    EVENTOS = dados.map((e) => ({ ...e, _ini: new Date(e.inicio), _fim: new Date(e.fim || new Date(new Date(e.inicio).getTime() + 2 * 36e5)) }));
    rotear();
  })
  .catch(() => ($('#feed').innerHTML = '<div class="vazio">Não deu para carregar os eventos. Tente de novo.</div>'));
