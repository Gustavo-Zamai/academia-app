'use strict';
const KEY = 'meus-treinos-v1';
const $ = s => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num = v => parseFloat(String(v).replace(',', '.')) || 0;
const fmt = n => Number(n.toFixed(1)).toLocaleString('pt-BR');

function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.plans) return d; } catch {}
  return { plans: [], history: [], session: null, rest: 90 };
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }

let S = load();
let tab = S.session ? 'treinar' : 'treinar';
let restEnd = 0;

/* ---------- planos vindos do arquivo planos.json ---------- */
let FP = [], fileMsg = '';
const slug = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const allPlans = () => [...FP, ...S.plans];
async function loadFile() {
  if (location.protocol === 'file:') return;
  try {
    const r = await fetch('planos.json', { cache: 'no-store' });
    if (r.status === 404) return;
    if (!r.ok) throw 0;
    const d = await r.json();
    FP = (d.planos || []).map((p, a) => ({
      id: 'f-' + (slug(p.nome) || a), name: String(p.nome ?? 'Plano ' + (a + 1)), fixed: true,
      exercises: (p.exercicios || []).map((e, b) => ({
        id: `f${a}-${b}`, name: String(e.nome ?? ''), type: /^cardio$/i.test(e.tipo) ? 'car' : 'mus',
        sets: Math.min(20, Math.max(1, parseInt(e.series) || 3)), reps: String(e.reps ?? '10'), bi: !!e.biset
      }))
    }));
  } catch { fileMsg = 'Não consegui ler o planos.json. Confira se o arquivo é um JSON válido.'; }
  render();
}

/* ---------- helpers ---------- */
function lastOf(name) {
  for (const h of S.history) {
    const it = h.items.find(i => i.name.toLowerCase() === name.toLowerCase());
    if (it) return it;
  }
  return null;
}
function volume(items) {
  return items.reduce((t, i) => t + (i.type === 'mus' ? i.sets.reduce((a, s) => a + num(s.kg) * num(s.reps), 0) : 0), 0);
}
function weekStart() {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}
const dateStr = t => new Date(t).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' });
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function itemSummary(i) {
  if (i.type === 'car') return `${fmt(num(i.min))} min` + (num(i.km) ? ` · ${fmt(num(i.km))} km` : '');
  return i.sets.map(s => `${fmt(num(s.kg))}×${s.reps}`).join('  ');
}

/* ---------- views ---------- */
function viewTreinar() {
  const ses = S.session;
  if (!ses) {
    if (!allPlans().length) return `<div class="empty">Você ainda não tem planos.<br>Crie o primeiro na aba Planos.</div>`;
    return `<h2>Iniciar Treino Querida</h2>` + allPlans().map(p => `
      <div class="card row between">
        <div><h3>${esc(p.name)}</h3><div class="muted">${p.exercises.length} exercício(s)</div></div>
        <button class="primary" data-act="start" data-id="${p.id}">Iniciar</button>
      </div>`).join('');
  }
  const row = (it, i, j, lab) => { const x = it.sets[j]; return `
        <div class="set ${x.done ? 'done' : ''}">
          <span class="n">${lab}</span>
          <input inputmode="decimal" data-i="${i}" data-j="${j}" data-f="kg" value="${esc(x.kg)}" aria-label="Carga em kg">
          <input inputmode="numeric" data-i="${i}" data-j="${j}" data-f="reps" value="${esc(x.reps)}" aria-label="Repetições">
          <button class="chk" data-act="done" data-i="${i}" data-j="${j}" aria-label="Concluir série">✓</button>
        </div>`; };
  const btns = (i, it) => `<div class="actions">
        <button data-act="add-set" data-i="${i}">+ Série</button>
        ${it.sets.length > 1 ? `<button class="ghost" data-act="del-set" data-i="${i}">Remover última</button>` : ''}
      </div>`;
  const items = ses.items.map((it, i) => {
    if (it.biB) return '';
    if (it.type === 'car') return `
    <div class="card cardio">
      <div class="row between"><h3>${esc(it.name)}</h3><span class="tag">cardio</span></div>
      <div class="set-head" style="margin-top:8px"><span>minutos</span><span>km</span><span></span></div>
      <div class="set ${it.done ? 'done' : ''}">
        <input inputmode="decimal" data-i="${i}" data-f="min" value="${esc(it.min)}" aria-label="Minutos">
        <input inputmode="decimal" data-i="${i}" data-f="km" value="${esc(it.km)}" aria-label="Distância em km">
        <button class="chk" data-act="done" data-i="${i}" aria-label="Concluir">✓</button>
      </div>
    </div>`;
    if (it.bi) {
      const b = ses.items[i + 1], n = Math.max(it.sets.length, b.sets.length);
      let rounds = '';
      for (let j = 0; j < n; j++) rounds += `<div class="round"><div class="muted">Série ${j + 1} · sem descanso entre A e B</div>
        ${it.sets[j] ? row(it, i, j, 'A') : ''}${b.sets[j] ? row(b, i + 1, j, 'B') : ''}</div>`;
      return `
    <div class="card mus">
      <div class="row between"><h3>Bi-set</h3><span class="tag">musculação</span></div>
      <div class="muted"><b>A</b> ${esc(it.name)} &nbsp; <b>B</b> ${esc(b.name)}</div>
      <div class="set-head" style="margin-top:8px"><span></span><span>kg</span><span>reps</span><span></span></div>
      ${rounds}${btns(i, it)}
    </div>`;
    }
    return `
    <div class="card mus">
      <div class="row between"><h3>${esc(it.name)}</h3><span class="tag">musculação</span></div>
      <div class="set-head" style="margin-top:8px"><span>#</span><span>kg</span><span>reps</span><span></span></div>
      ${it.sets.map((x, j) => row(it, i, j, j + 1)).join('')}${btns(i, it)}
    </div>`;
  }).join('');
  return `
    <div class="row between"><h2>${esc(ses.planName)}</h2>
      <div style="width:110px"><label for="restSel">Descanso (s)</label>
      <input id="restSel" inputmode="numeric" value="${S.rest}"></div></div>
    ${items}
    <button class="primary full" data-act="finish">Finalizar treino</button>
    <div class="actions"><button class="ghost danger" data-act="cancel">Descartar treino</button></div>`;
}

function canBi(p, k) {
  const e = p.exercises[k], n = p.exercises[k + 1];
  return e.type === 'mus' && n && n.type === 'mus' && !n.bi && !(k > 0 && p.exercises[k - 1].bi);
}
function viewPlanos() {
  const list = allPlans().map(p => `
    <div class="card">
      <div class="row between"><h3>${esc(p.name)}</h3>
        ${p.fixed ? '<span class="tag">do arquivo</span>' : `<div class="row"><button class="ghost" data-act="open-plan" data-id="${p.id}">${openPlan === p.id ? 'Fechar' : 'Editar'}</button>
        <button class="ghost danger" data-act="del-plan" data-id="${p.id}">Excluir</button></div>`}</div>
      ${p.exercises.length ? `<ul class="plain">${p.exercises.map((e, k) => `
        <li><span>${esc(e.name)} <span class="muted">${e.type === 'mus' ? `${e.sets}×${esc(e.reps)}` : 'cardio'}</span>${e.bi ? ' <span class="tag">bi-set com o próximo ↓</span>' : ''}</span>
        ${openPlan === p.id ? `<span class="row">${e.bi || canBi(p, k) ? `<button class="ghost" data-act="toggle-bi" data-id="${p.id}" data-ex="${e.id}">${e.bi ? 'Desfazer bi-set' : 'Bi-set com próximo'}</button>` : ''}<button class="ghost danger" data-act="del-ex" data-id="${p.id}" data-ex="${e.id}" aria-label="Remover">✕</button></span>` : ''}</li>`).join('')}</ul>`
        : `<p class="muted">Nenhum exercício ainda.</p>`}
      ${openPlan === p.id ? `
      <form data-form="exercise" data-id="${p.id}" style="margin-top:12px">
        <div class="field"><label>Exercício</label><input name="name" required placeholder="Ex.: Supino reto"></div>
        <div class="grid">
          <div class="field"><label>Tipo</label><select name="type"><option value="mus">Musculação</option><option value="car">Cardio</option></select></div>
          <div class="field"><label>Séries</label><input name="sets" inputmode="numeric" value="3"></div>
        </div>
        <div class="field"><label>Repetições (meta)</label><input name="reps" value="10" placeholder="Ex.: 8-12"></div>
        <button class="primary full">Adicionar exercício</button>
      </form>` : ''}
    </div>`).join('');
  return `<h2>Novo plano</h2>
    <form data-form="plan" class="card row">
      <input name="name" required placeholder="Ex.: Treino A – Peito e tríceps" aria-label="Nome do plano">
      <button class="primary">Criar</button>
    </form>
    <h2>Meus planos</h2>${fileMsg ? `<p class="muted">${esc(fileMsg)}</p>` : ''}${list || '<div class="empty">Nenhum plano criado.</div>'}`;
}

function viewHistorico() {
  const ws = weekStart();
  const wk = S.history.filter(h => h.date >= ws);
  const stats = `<div class="stats">
    <div class="stat"><b>${wk.length}</b><span>treinos na semana</span></div>
    <div class="stat"><b>${fmt(volume(wk.flatMap(h => h.items)) / 1000)}</b><span>toneladas na semana</span></div>
    <div class="stat"><b>${S.history.length}</b><span>treinos no total</span></div></div>`;
  const list = S.history.map(h => `
    <div class="card">
      <div class="row between"><div><h3>${esc(h.planName)}</h3><div class="muted">${dateStr(h.date)} · ${h.duration} min · ${fmt(volume(h.items))} kg de volume</div></div>
      <button class="ghost danger" data-act="del-hist" data-id="${h.id}">Excluir</button></div>
      <ul class="plain">${h.items.map(i => `<li><span>${esc(i.name)}</span><span class="muted">${esc(itemSummary(i))}</span></li>`).join('')}</ul>
    </div>`).join('');
  return `<h2>Resumo</h2>${stats}
    <h2>Treinos feitos</h2>${list || '<div class="empty">Nada registrado ainda.</div>'}
    <h2>Backup</h2>
    <div class="actions"><button data-act="export">Exportar dados</button>
    <button data-act="import">Importar dados</button>
    <input type="file" id="file" accept="application/json" hidden></div>`;
}

let openPlan = null;
function render() {
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  $('#app').innerHTML = tab === 'treinar' ? viewTreinar() : tab === 'planos' ? viewPlanos() : viewHistorico();
}

/* ---------- ações ---------- */
function startSession(id) {
  const p = allPlans().find(x => x.id === id);
  if (!p || !p.exercises.length) return alert('Adicione exercícios ao plano antes de iniciar.');
  S.session = {
    start: Date.now(), planName: p.name,
    items: p.exercises.map(e => {
      const l = lastOf(e.name);
      if (e.type === 'car') return { name: e.name, type: 'car', min: l?.min ?? '', km: l?.km ?? '', done: false };
      return { name: e.name, type: 'mus', sets: Array.from({ length: e.sets }, (_, i) => {
        const ls = l?.sets?.[i] ?? l?.sets?.at(-1);
        return { kg: ls?.kg ?? '', reps: ls?.reps ?? e.reps, done: false };
      }) };
    })
  };
  const it = S.session.items;
  for (let i = 0; i < it.length - 1; i++) {
    if (p.exercises[i].bi && it[i].type === 'mus' && it[i + 1].type === 'mus') { it[i].bi = true; it[i + 1].biB = true; i++; }
  }
}

function finish() {
  const ses = S.session;
  const items = ses.items.map(it => it.type === 'car'
    ? (it.done ? { name: it.name, type: 'car', min: it.min, km: it.km } : null)
    : (sets => sets.length ? { name: it.name, type: 'mus', sets: sets.map(({ kg, reps }) => ({ kg, reps })) } : null)(it.sets.filter(s => s.done))
  ).filter(Boolean);
  if (!items.length && !confirm('Nenhuma série foi concluída. Finalizar mesmo assim?')) return;
  S.history.unshift({ id: uid(), date: Date.now(), planName: ses.planName, duration: Math.max(1, Math.round((Date.now() - ses.start) / 60000)), items });
  S.session = null; stopRest(); save(); tab = 'historico'; render();
}

function startRest(add) {
  const now = Date.now();
  restEnd = add && restEnd > now ? restEnd + add * 1000 : now + (add || S.rest) * 1000;
  $('#rest').hidden = false; tickRest();
}
function stopRest() { restEnd = 0; $('#rest').hidden = true; }
function tickRest() {
  if (!restEnd) return;
  const left = Math.ceil((restEnd - Date.now()) / 1000);
  if (left <= 0) { stopRest(); try { navigator.vibrate?.([200, 100, 200]); } catch {} return; }
  $('#restTime').textContent = mmss(left);
}
setInterval(tickRest, 500);

document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab],[data-act]');
  if (!t) return;
  if (t.dataset.tab) { tab = t.dataset.tab; return render(); }
  const { act, id, i, j, ex } = t.dataset;
  const ses = S.session;
  switch (act) {
    case 'start': startSession(id); break;
    case 'done': {
      const o = j !== undefined ? ses.items[i].sets[j] : ses.items[i];
      o.done = !o.done; if (o.done && j !== undefined && !ses.items[i].bi) startRest(); break;
    }
    case 'add-set': { const its = ses.items[i].bi ? [ses.items[i], ses.items[+i + 1]] : [ses.items[i]]; its.forEach(x => { const l = x.sets.at(-1) || {}; x.sets.push({ kg: l.kg ?? '', reps: l.reps ?? '', done: false }); }); break; }
    case 'del-set': (ses.items[i].bi ? [ses.items[i], ses.items[+i + 1]] : [ses.items[i]]).forEach(x => x.sets.length > 1 && x.sets.pop()); break;
    case 'finish': return finish();
    case 'cancel': if (!confirm('Descartar este treino?')) return; S.session = null; stopRest(); break;
    case 'rest-add': return startRest(15);
    case 'rest-stop': return stopRest();
    case 'open-plan': openPlan = openPlan === id ? null : id; break;
    case 'del-plan': if (!confirm('Excluir este plano?')) return; S.plans = S.plans.filter(p => p.id !== id); break;
    case 'toggle-bi': { const e = S.plans.find(p => p.id === id).exercises.find(x => x.id === ex); e.bi = !e.bi; break; }
    case 'del-ex': { const p = S.plans.find(p => p.id === id); p.exercises = p.exercises.filter(x => x.id !== ex); break; }
    case 'del-hist': if (!confirm('Excluir este treino do histórico?')) return; S.history = S.history.filter(h => h.id !== id); break;
    case 'export': {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }));
      a.download = `treinos-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href); return;
    }
    case 'import': return $('#file').click();
  }
  save(); render();
});

document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'restSel') { S.rest = Math.max(5, parseInt(el.value) || 60); return save(); }
  if (el.dataset.f === undefined || !S.session) return;
  const it = S.session.items[el.dataset.i];
  (el.dataset.j !== undefined ? it.sets[el.dataset.j] : it)[el.dataset.f] = el.value;
  save();
});

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, d = Object.fromEntries(new FormData(f));
  if (f.dataset.form === 'plan') {
    const p = { id: uid(), name: d.name.trim(), exercises: [] };
    S.plans.push(p); openPlan = p.id;
  } else if (f.dataset.form === 'exercise') {
    S.plans.find(p => p.id === f.dataset.id).exercises.push({
      id: uid(), name: d.name.trim(), type: d.type,
      sets: Math.min(20, Math.max(1, parseInt(d.sets) || 3)), reps: d.reps.trim() || '10'
    });
  }
  save(); render();
});

document.addEventListener('change', e => {
  if (e.target.id !== 'file') return;
  const file = e.target.files[0]; if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!Array.isArray(d.plans) || !Array.isArray(d.history)) throw 0;
      if (!confirm('Isso substituirá todos os dados atuais. Continuar?')) return;
      S = { rest: 60, session: null, ...d }; save(); render();
    } catch { alert('Arquivo inválido.'); }
  };
  r.readAsText(file);
});

render();
loadFile();
