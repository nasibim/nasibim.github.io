// Nasibim — основное приложение
import * as fb from './fb.js?v=20270102f';
import { firebaseConfig, CONTACT_EMAIL } from './firebase-config.js?v=20270102f';
import { I } from './i18n.js?v=20270102f';

// ================= Язык =================
let LANG = 'ru';
try { LANG = localStorage.getItem('nasibim_lang') || ((navigator.language || '').startsWith('tr') ? 'tr' : (navigator.language || '').startsWith('ky') ? 'ky' : 'ru'); } catch (e) {}
const T = k => (I[LANG] && I[LANG][k] !== undefined) ? I[LANG][k] : (I.ru[k] !== undefined ? I.ru[k] : k);

// ================= Состояние =================
const S = { photos: {},
  user: null, role: null, me: null, cand: undefined, myPairs: [], contacts: {},
  cands: [], notes: {}, pairs: [], prospects: [], signups: [], team: [],
  seminars: [], articles: [], books: [], refs: { m: [], f: [] }, refsPriv: { phones: {} }, booted: false
};
let view = 'home', tab = 'cands', filter = 'all', openId = null, cabTab = 'app';
let reg = {}, regStep = 1, su = {}, pairDraft = { m: '', f: '' }, semOpen = null, semTab = 'sem', semDet = null, artId = null, bookFilter = 'all', prosFilter = 'all', prosForm = false;
let unsubs = [], noteUnsub = null, CH = {};

const NSTEP = 6;
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STC = { draft: 'p-draft', new: 'p-new', check: 'p-check', ok: 'p-ok', no: 'p-no', pause: 'p-pause' };
const ST_RU = { draft: 'Анкета не заполнена', new: 'Новая', check: 'Говорим с рекомендателем', ok: 'Одобрена', no: 'Отклонена', pause: 'На паузе (в паре)' };
const ts = t => t && t.toDate ? t.toDate() : (t instanceof Date ? t : null);
const fmtDate = t => { const d = ts(t); return d ? d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' }) : ''; };
const byNewest = (a, b) => (ts(b.createdAt) || 0) - (ts(a.createdAt) || 0);
function toast(t, ms) { const e = $('#toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), ms || Math.max(2600, t.length * 60)); }
async function safe(fn, msg) { try { return await fn(); } catch (e) { console.error(e); toast(msg || T('netErr')); throw e; } }

// Не перерисовываем страницу, пока человек печатает
let pendingRender = false;
function softRender() {
  const a = document.activeElement;
  if (a && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) && $('#app').contains(a)) { pendingRender = true; return; }
  render();
}
document.addEventListener('focusout', () => { if (pendingRender) { pendingRender = false; setTimeout(render, 0); } });

const LOGO = `<svg viewBox="0 0 40 44" fill="none" stroke-linecap="round" stroke-width="2"><path d="M6 41V19Q6 6 20 2Q34 6 34 19V41" stroke="#1f4d43"/><circle cx="16" cy="27" r="7.5" stroke="#c9a24e"/><circle cx="24" cy="27" r="7.5" stroke="#1f4d43"/></svg>`;
const MEDAL = `<svg class="medal-bg" viewBox="0 0 200 200" aria-hidden="true"><g fill="none" stroke="#d6c493" stroke-width="1"><rect x="45" y="45" width="110" height="110"/><rect x="45" y="45" width="110" height="110" transform="rotate(45 100 100)"/><circle cx="100" cy="100" r="92" stroke-dasharray="2 5"/><circle cx="100" cy="100" r="62" fill="#fffdf8" stroke="#e1dccd"/></g></svg>`;
const ICONS = {
  lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`,
  eye: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><path d="M4 4l16 16"/></svg>`,
  hands: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M3 20c0-3 2.5-5 5-5s3 1 4 2c1-1 1.5-2 4-2s5 2 5 5"/></svg>`
};

// ================= Запуск =================
function configured() { return firebaseConfig.apiKey && !/ВСТАВЬТЕ/.test(firebaseConfig.apiKey); }

function boot() {
  if (!configured()) { $('#app').innerHTML = setupNotice(); return; }
  fb.init(firebaseConfig);
  // Публичные данные: семинары, книги, список рекомендателей
  fb.watchCol('seminars', d => { S.seminars = d; softRender(); });
  fb.watchCol('articles', d => { S.articles = d.sort((a, b) => (ts(b.createdAt) || 0) - (ts(a.createdAt) || 0)); softRender(); }, e => console.error(e));
  fb.watchCol('books', d => { S.books = d; softRender(); });
  fb.watchDoc('settings/referrers', d => { S.refs = { m: (d && d.m) || [], f: (d && d.f) || [] }; softRender(); });
  fb.onAuth(onUser);
}

function stopListeners() { unsubs.forEach(u => u && u()); unsubs = []; if (noteUnsub) { noteUnsub(); noteUnsub = null; } }

async function onUser(user) {
  stopListeners();
  Object.assign(S, { user, role: null, me: null, cand: undefined, myPairs: [], contacts: {}, cands: [], pairs: [], prospects: [], signups: [], team: [] });
  if (!user) { S.booted = true; if (['cab', 'reg', 'team'].includes(view)) view = 'home'; render(); return; }
  let teamDoc = null;
  try { teamDoc = await fb.get('team/' + user.uid); } catch (e) { console.error(e); }
  if (teamDoc) {
    S.role = 'team'; S.me = { uid: user.uid, name: teamDoc.name || user.email, admin: teamDoc.admin === true };
    const w = (path, key) => unsubs.push(fb.watchCol(path, d => { S[key] = d; softRender(); }, e => console.error(path, e)));
    w('candidates', 'cands'); w('pairs', 'pairs'); w('prospects', 'prospects'); w('seminarSignups', 'signups'); w('team', 'team');
    unsubs.push(fb.watchDoc('settings/referrersPrivate', d => { S.refsPriv = d || { phones: {} }; softRender(); }));
    view = 'team'; tab = 'cands'; filter = 'all'; openId = null;
  } else {
    S.role = 'cand';
    unsubs.push(fb.watchDoc('candidates/' + user.uid, d => { S.cand = d; softRender(); }, e => console.error(e)));
    const pm = {}, pf = {};
    const merge = () => { S.myPairs = [...Object.values(pm), ...Object.values(pf)].sort(byNewest); loadContacts(); softRender(); };
    unsubs.push(fb.watchCol('pairs', d => { Object.keys(pm).forEach(k => delete pm[k]); d.forEach(p => pm[p.id] = p); merge(); }, e => console.error(e), 'm', user.uid));
    unsubs.push(fb.watchCol('pairs', d => { Object.keys(pf).forEach(k => delete pf[k]); d.forEach(p => pf[p.id] = p); merge(); }, e => console.error(e), 'f', user.uid));
    if (['home', 'clogin', 'login', 'signup'].includes(view)) view = 'cab';
  }
  S.booted = true; render();
}

async function loadContacts() {
  for (const p of S.myPairs) {
    if (p.askM === 'yes' && p.askF === 'yes' && !S.contacts[p.id]) {
      try { S.contacts[p.id] = await fb.get('pairContacts/' + p.id); softRender(); } catch (e) { console.error(e); }
    }
  }
}

// ================= Навигация и каркас =================
function go(v) { view = v; openId = null; if (noteUnsub) { noteUnsub(); noteUnsub = null; } render(); window.scrollTo(0, 0); }
function setLang(l) { LANG = l; try { localStorage.setItem('nasibim_lang', l); } catch (e) {} if (view === 'reg') localizeReg(); render(); }
// Ответы с вариантами хранятся текстом на языке сайта. При смене языка переводим их,
// чтобы выбранные варианты не терялись и не смешивались языки.
const OPT_FIELDS = { langs: 'langsO', move: 'moveO', interNat: 'interNatO', eduLevel: 'edu', workSt: 'work', kids: 'yesno', prayer: 'prayerO', quran: 'quranO', hijab: 'hijabO', sohbet: 'sohbetO', mosque: 'mosqueO', sapat: 'sapatO', sapatDone: 'sapatDoneO', commYes: 'commO', smoke: 'smokeO', pPrev: 'pPrevO', when: 'whenO', pHijab: 'pHijabO', secondWife: 'secondWifeO', games: 'gamesO', wifeWork: 'wifeWorkO', workAfter: 'workAfterO' };
function localizeReg() {
  const tr = (key, v) => { const i = optIdx(key, v); return i >= 0 ? T(key)[i] : v; };
  for (const [f, key] of Object.entries(OPT_FIELDS)) {
    if (Array.isArray(reg[f])) reg[f] = [...new Set(reg[f].map(v => tr(key, v)))];
    else if (reg[f]) reg[f] = tr(key, reg[f]);
  }
  if (reg.marital) { const mk = reg.g === 'f' ? 'maritalF' : 'maritalM'; const i = Math.max(optIdx('maritalM', reg.marital), optIdx('maritalF', reg.marital)); if (i >= 0) reg.marital = T(mk)[i]; }
  if (reg.region && reg.cCode === 'KG') reg.region = tr('regionO', reg.region);
  if (reg.bRegion && reg.bcCode === 'KG') reg.bRegion = tr('regionO', reg.bRegion);
  (reg.eduList || []).forEach(e => { if (e.type) e.type = tr('eduTypeO', e.type); });
}
async function logout() { await fb.logOut(); view = 'home'; }

function render() {
  const team = S.role === 'team', pub = !team;
  $('#langbox').innerHTML = pub ? `<div class="lang">${['tr', 'ru', 'ky'].map(l => `<button class="${LANG === l ? 'on' : ''}" onclick="A.setLang('${l}')">${l.toUpperCase()}</button>`).join('')}</div>` : '';
  const isCand = S.role === 'cand';
  $('#nav').innerHTML = pub ? [
    ['home', T('home')], ['sem', T('sem')], ['arts', T('artTab')], ['books', T('books')],
    ['contact', T('contacts')], isCand ? ['cab', T('cab')] : ['clogin', T('clogin')], ...(isCand ? [] : [['login', T('tlogin')]])
  ].map(([v, t]) => `<a onclick="A.go('${v}')" class="${view === v ? 'on' : ''}">${t}</a>`).join('') : '';
  const IC = {
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    sem: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/><path d="M22 9v6"/>',
    arts: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h7M9 16h7M9 8h3"/>',
    books: '<path d="M4 5c3-1 6-1 8 1v14c-2-2-5-2-8-1z"/><path d="M20 5c-3-1-6-1-8 1v14c2-2 5-2 8-1z"/>',
    cab: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>' };
  const cabV = isCand ? 'cab' : 'clogin';
  $('#tabbar').innerHTML = pub ? [['home', T('homeShort')], ['sem', T('semTab')], ['arts', T('artTab')], ['books', T('books')], [cabV, isCand ? T('cab') : T('cabShort')]]
    .map(([v, t]) => `<a onclick="A.go('${v}')" class="${view === v || (v === 'clogin' && ['clogin', 'signup', 'reg'].includes(view)) || (v === 'arts' && view === 'art') ? 'on' : ''}"><svg viewBox="0 0 24 24">${IC[v === 'clogin' ? 'cab' : v]}</svg>${t}</a>`).join('') : '';
  document.body.classList.toggle('has-tabs', pub);
  $('#authbox').innerHTML = (pub && !S.user) ? `<button class="btn small pill-out" onclick="A.go('clogin')">${T('signin')}</button>` : '';
  $('#who').innerHTML = team ? `${esc(S.me.name)} · команда <button class="btn small ghost" onclick="A.logout()">Выйти</button>`
    : isCand ? `<button class="btn small ghost" onclick="A.logout()">${T('logout')}</button>` : '';
  $('#menuBtn').style.display = pub ? '' : 'none';
  $('#nav').classList.remove('open');
  const L = pub ? T : (k => I.ru[k]);
  $('#foot').innerHTML = `<div>${L('contact')} <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a></div>` + (pub ? `<div class="foot-links"><a onclick="A.go('terms')">${T('termsF')}</a><a onclick="A.go('terms')">${T('privF')}</a><a onclick="A.go('contact')">${T('contacts')}</a></div><div class="foot-copy">© ${new Date().getFullYear()} Nasibim. ${T('rights')}</div>` : '');
  document.documentElement.lang = LANG;
  document.body.dataset.view = view;
  const views = { home: homeV, sem: semV, arts: artsV, art: artV, books: booksV, contact: contactV, terms: termsV, clogin: () => loginV('cand'), login: () => loginV('team'), signup: signupV, cab: cabV, reg: regV, team: teamV };
  let html;
  if (!S.booted && ['cab', 'reg', 'team'].includes(view)) html = `<p class="loading">${T('loading')}</p>`;
  else html = (views[view] || homeV)();
  $('#app').innerHTML = html;
  if (view === 'reg') saveDraft();
  if (pub) reveal();
}

// ---------- Плавное появление блоков при прокрутке ----------
const RV_SEL = {
  home: '.hero > *, .hsec .s-label, .hsec h2, .step-card, .about-home, .diff-box, .note-box, .trust-item, .cta-box',
  sem: '#app > .card, #app > h3', arts: '#app > .card', books: '#app > .card, .book', contact: '#app > .card', art: '#app > .card'
};
const rvSeen = new Set();
// Подстраховка: при быстрой прокрутке открываем всё, что уже выше нижнего края экрана
let rvTick = false;
addEventListener('scroll', () => { if (rvTick) return; rvTick = true; requestAnimationFrame(() => { rvTick = false;
  document.querySelectorAll('#app .rv:not(.in)').forEach(el => { if (el.getBoundingClientRect().top < innerHeight) { el.classList.add('in'); rvSeen.add(el.dataset.rk); } }); }); }, { passive: true });
let rvIO = null;
function reveal() {
  const sel = RV_SEL[view];
  if (!sel || !('IntersectionObserver' in window)) return;
  if (!rvIO) rvIO = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting && e.boundingClientRect.top > 0) return; // ещё ниже экрана
    e.target.classList.add('in'); rvSeen.add(e.target.dataset.rk); rvIO.unobserve(e.target);
  }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  rvIO.disconnect();
  $('#app').querySelectorAll(sel).forEach((el, i) => {
    const key = view + ':' + i; el.dataset.rk = key; el.classList.add('rv');
    if (rvSeen.has(key)) { el.classList.add('in'); return; }
    const sib = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
    if (el.matches('.step-card, .trust-item, .hero > *')) el.style.transitionDelay = Math.min(sib, 5) * 110 + 'ms';
    rvIO.observe(el);
  });
}

// ================= Главная =================
function homeV() {
  const apply = `A.apply()`;
  return `
  <section class="hsec hero">
    <p class="h-tag">${T('tag')}</p>
    <div class="medal">${MEDAL}<div class="h-mark"><div class="h-logo">${LOGO}</div><span class="h-word">NASIBIM</span></div></div>
    <div class="orn"><span></span>✦<span></span></div>
    <h1>${T('h1')}</h1>
    <p class="h-sub">${T('desc')}</p>
    <button class="btn h-cta" onclick="${apply}">${T('apply')}</button>
    <a class="h-more" onclick="document.getElementById('how').scrollIntoView({behavior:'smooth'})">${T('howBtn')} ↓</a>
  </section>
  <section class="hsec sec-left" id="how">
    <p class="s-label">${T('procL')}</p>
    <h2>${T('howH')}</h2>
    <div class="step-cards">${[1, 2, 3, 4].map(i => `<div class="step-card"><span>0${i}</span><p>${T('how' + i)}</p></div>`).join('')}</div>
  </section>
  <section class="hsec" id="about">
    <div class="about about-home">
      <div class="orn"><span></span>✦<span></span></div>
      <h2 class="sec-h">${T('aboutH')}</h2>
      ${T('aboutP').map(p => `<p>${p}</p>`).join('')}
    </div>
  </section>
  <section class="hsec" style="padding-top:0">
    <div class="note-box"><div class="note-ic">!</div><div><p><b>${T('forP')[0]}</b></p><p>${T('forP')[1]}</p></div></div>
  </section>
  <section class="hsec">
    <h2 class="sec-h">${T('diffH')}</h2>
    <div class="diff-box"><span class="diff-star">✦</span>${[1, 2, 3, 4].map(i => `<p>${T('diff' + i)}</p>`).join('')}</div>
  </section>
  <section class="hsec">
    <h2 class="sec-h">${T('safeH')}</h2>
    <div class="trust">${[['eye', 1], ['lock', 2], ['hands', 3]].map(([ic, i]) => `<div class="trust-item"><div class="trust-ic">${ICONS[ic]}</div><p>${T('safe' + i)}</p></div>`).join('')}</div>
  </section>
  <section class="hsec" style="padding-bottom:10px">
    <div class="cta-box">
      <div class="orn light"><span></span>✦<span></span></div>
      <h2>${T('readyT')}</h2>
      <p>${T('readyP')}</p>
      <button class="btn cta-gold" onclick="${apply}">${T('applyNow')} →</button>
    </div>
  </section>`;
}
function apply() { if (S.role === 'cand') { cabTab = 'app'; go('cab'); } else go('signup'); }

function contactV() {
  return `<div class="card center" style="max-width:520px;margin:0 auto"><button class="back" style="display:block" onclick="A.go('home')">← ${T('back')}</button>
    <div style="font-size:34px">✉️</div><h2>${T('qT')}</h2><p class="muted">${T('qP')}</p>
    <p style="font-size:18px;margin:14px 0"><a href="mailto:${CONTACT_EMAIL}" style="font-weight:600">${CONTACT_EMAIL}</a></p>
    <button class="btn ghost small" onclick="A.copyText('${CONTACT_EMAIL}')">${T('copy')}</button></div>`;
}
function termsV() { return `<div class="card"><button class="back" onclick="A.go('home')">← ${T('back')}</button><h2>${T('termsF')} · ${T('privF')}</h2><p>${T('termsText')}</p></div>`; }
function copyText(t) { try { navigator.clipboard.writeText(t).then(() => toast(T('copied')), () => toast(t)); } catch (e) { toast(t); } }

// ================= Вход и регистрация =================
function loginV(kind) {
  const team = kind === 'team';
  return `<div class="card auth"><button class="back" onclick="A.go('home')">← ${T('back')}</button>
    <h2>${team ? T('loginT') : T('loginC')}</h2>
    <form onsubmit="event.preventDefault();A.doLogin()">
      <label>${T('email')}</label><input id="l_email" type="email" autocomplete="username" required>
      <label>${T('pass')}</label><input id="l_pass" type="password" autocomplete="current-password" required>
      <p id="l_err" class="err"></p>
      <div class="row" style="justify-content:space-between;align-items:center"><button class="btn" type="submit" id="l_btn">${T('login')}</button>
      <a href="#" class="mini" onclick="event.preventDefault();A.forgot()">${T('forgot')}</a></div>
    </form>
    ${team ? '' : `<p class="mini muted" style="margin:16px 0 0">${T('noAcc')} <a href="#" onclick="event.preventDefault();A.go('signup')" style="font-weight:600">${T('register')}</a></p>`}</div>`;
}
const authMsg = e => {
  const c = (e && e.code) || '';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found') || c.includes('invalid-email')) return T('loginErr');
  if (c.includes('email-already-in-use')) return T('usedEmail');
  if (c.includes('weak-password')) return T('weakPass');
  if (c.includes('too-many-requests')) return T('tooMany');
  return T('netErr');
};
async function doLogin() {
  const em = $('#l_email').value.trim(), pw = $('#l_pass').value;
  if (!em || !pw) { $('#l_err').textContent = T('req'); return; }
  $('#l_btn').disabled = true;
  try { await fb.signIn(em, pw); }
  catch (e) { $('#l_err').textContent = authMsg(e); $('#l_btn').disabled = false; }
}
async function forgot() {
  const em = $('#l_email').value.trim();
  if (!em) { $('#l_err').textContent = T('enterEmail'); return; }
  try { await fb.resetPassword(em, LANG); } catch (e) { console.error(e); }
  toast(T('resetSent'));   // одинаковое сообщение, чтобы не раскрывать, есть ли такой email
}

function signupV() {
  const v = k => esc(su[k] || '');
  const lnk = k => `<a href="#" onclick="event.preventDefault();A.go('terms')" style="font-weight:600">${T(k)}</a>`;
  return `<div class="card auth">
    <div class="center"><div style="width:44px;height:48px;margin:0 auto">${LOGO}</div><h2 style="margin:6px 0 2px">${T('signup')}</h2>
    <p class="muted mini" style="margin:0">${T('haveAcc')} <a href="#" onclick="event.preventDefault();A.go('clogin')" style="font-weight:600">${T('goLogin')}</a></p></div>
    <hr style="border:0;border-top:1px solid var(--line);margin:14px -18px">
    <label>${T('fullName')}</label><input value="${v('full')}" placeholder="${T('fullNamePh')}" oninput="A.su('full',this.value)" autocomplete="name" maxlength="80">
    <label>${T('gender')}</label>
    <div class="grid2" style="grid-template-columns:1fr 1fr"><button type="button" class="choice center ${su.g === 'm' ? 'on' : ''}" onclick="A.su('g','m',1)">${T('man')}</button>
    <button type="button" class="choice center ${su.g === 'f' ? 'on' : ''}" onclick="A.su('g','f',1)">${T('woman')}</button></div>
    <label>${T('email')}</label><input type="email" value="${v('email')}" placeholder="example@gmail.com" oninput="A.su('email',this.value)" autocomplete="email">
    <label>${T('pass')}</label><input type="password" value="${v('pass')}" oninput="A.su('pass',this.value)" autocomplete="new-password">
    <p class="mini muted" style="margin:4px 0 0">${T('passRule')}</p>
    <label>${T('pass2')}</label><input type="password" value="${v('pass2')}" oninput="A.su('pass2',this.value)" autocomplete="new-password">
    <label style="display:flex;gap:8px;align-items:flex-start;font-weight:400;margin-top:14px"><input type="checkbox" ${su.agree ? 'checked' : ''} onchange="A.su('agree',this.checked)" style="width:auto;margin-top:4px">
      <span>${T('consentA')}${lnk('terms')}${T('consentB')}${lnk('privacy')}${T('consentC')}</span></label>
    <p id="su_err" class="err"></p>
    <button class="btn" id="su_btn" style="width:100%;margin-top:4px" onclick="A.doSignup()">${T('signup')}</button></div>`;
}
function setSu(k, v, rerender) { su[k] = v; if (rerender) render(); }
async function doSignup() {
  const e = m => { $('#su_err').textContent = m; };
  const full = (su.full || '').trim().split(/\s+/).filter(Boolean);
  if (full.length < 2 || !su.g || !su.email || !su.pass) return e(T('req'));
  if (!/^\S+@\S+\.\S+$/.test(su.email.trim())) return e(T('badEmail'));
  const p = su.pass;
  if (!(p.length >= 8 && /\p{Lu}/u.test(p) && /\p{Ll}/u.test(p) && /\d/.test(p) && /[^\p{L}\d\s]/u.test(p))) return e(T('weakPass'));
  if (p !== su.pass2) return e(T('passMis'));
  if (!su.agree) return e(T('needAgree'));
  $('#su_btn').disabled = true;
  try {
    const user = await fb.signUp(su.email.trim(), p);
    await fb.set('candidates/' + user.uid, {
      uid: user.uid, g: su.g, name: full[0].slice(0, 40), surname: full.slice(1).join(' ').slice(0, 60),
      email: user.email, status: 'draft', lang: LANG, createdAt: fb.now(), consentAt: fb.now()
    });
    fb.verifyEmail(user, LANG).catch(() => {});
    su = {}; cabTab = 'app'; view = 'cab'; render(); toast(T('verifySent'));
  } catch (err) { console.error(err); e(authMsg(err)); const b = $('#su_btn'); if (b) b.disabled = false; }
}

// ================= Кабинет кандидата =================
function cabV() {
  if (S.role !== 'cand') return loginV('cand');
  const c = S.cand;
  if (!c) return `<p class="loading">${T('loading')}</p>`;
  const k = c.g === 'm' ? 'askM' : 'askF';
  const n = S.myPairs.filter(p => !p.result && !p[k] && p.askM !== 'no' && p.askF !== 'no').length;
  const tabs = `<div class="tabs"><button class="tab ${cabTab === 'app' ? 'on' : ''}" onclick="A.cabTab('app')">${T('tApp')}</button>
    <button class="tab ${cabTab === 'match' ? 'on' : ''}" onclick="A.cabTab('match')">${T('tMatch')}${n ? ` <span class="dot">${n}</span>` : ''}</button></div>`;
  return `<h2 style="margin:4px 4px 10px">${T('hello')}, ${esc(c.name)}!</h2>` + tabs + (cabTab === 'app' ? cabApp(c) : cabMatch(c));
}
const refIds = c => Array.isArray(c.ref) ? c.ref : (c.ref ? [c.ref] : []);
function refName(c) {
  return refIds(c).map(id => id === 'other' ? (c.refName || '') + ' (не из списка)' : ([...S.refs.m, ...S.refs.f].find(x => x.id === id) || {}).name || '').filter(Boolean).join(', ');
}
const resumable = c => c.status === 'draft' && c.form && Object.keys(c.form).some(k => !['g', '__step', 'traits', 'langs', 'imp'].includes(k) && c.form[k] !== '' && c.form[k] != null);
function cabApp(c) {
  const draft = c.status === 'draft';
  return `<div class="card"><p class="muted" style="margin:0 0 8px">${T('stTitle')}</p>
    <span class="pill ${STC[c.status]}">${T('st')[c.status] || ''}</span><p style="margin:10px 0 0">${draft && resumable(c) ? `<b>${T('resumeT')}</b><br>${T('resumeP').replace('{n}', Math.min(c.form.__step || 1, NSTEP)).replace('{t}', NSTEP)}` : (T('stMsg')[c.status] || '')}</p>
    <div class="row" style="margin-top:12px">
      ${draft ? `<button class="btn" onclick="A.startReg()">${resumable(c) ? T('resumeBtn') : T('fillApp')}</button>` : (c.status !== 'pause' ? `<button class="btn ghost small" onclick="A.startReg()">${T('editApp')}</button>` : '')}
    </div></div>
  ${draft ? '' : `<div class="card"><h3>${T('myApp')}</h3><dl class="kv">
    <dt>${T('name')}</dt><dd>${esc(c.name)} ${esc(c.surname || '')}${c.age ? ', ' + esc(c.age) : ''}</dd><dt>${T('email')}</dt><dd>${esc(c.email || '')}</dd>
    <dt>${T('city')}</dt><dd>${esc(c.city)}, ${esc(c.country)}</dd>
    ${c.edu ? `<dt>${T('eduLevel')}</dt><dd>${esc(c.edu)}</dd>` : ''}${c.work ? `<dt>${T('job')}</dt><dd>${esc(c.work)}</dd>` : ''}
    <dt>${T('refBy')}</dt><dd>${esc(refName(c))}</dd></dl>
    <p class="mini muted" style="margin:10px 0 0">${T('onlyTeam')}</p></div>
  ${delReqV(c)}`}`;
}
// ---------- Запрос на удаление анкеты (кандидат → админ) ----------
let delOpen = false;
function delReqV(c) {
  if (c.delReq) return `<div class="card"><h3>${T('delReqSentT')}</h3><p class="muted" style="margin:0 0 6px">${T('delReqSentP')}</p>
    <p class="mini"><b>${T('delReason')}:</b> ${esc(c.delReq.reason || '')}</p>
    <button class="btn small ghost" onclick="A.delReqCancel()">${T('delReqCancel')}</button></div>`;
  if (!delOpen) return `<div class="center" style="margin:6px 0 14px"><button class="btn small ghost" style="color:#b3261e;border-color:#e6b7b2" onclick="A.delOpen(true)">${T('delApp')}</button></div>`;
  return `<div class="card"><h3>${T('delApp')}</h3><p style="margin:0 0 8px">${T('delInfo')}</p>
    <label>${T('delReason')} <span style="color:var(--red)">*</span></label><textarea id="del_reason" maxlength="1000" placeholder="${T('delReasonPh')}"></textarea>
    <div class="row" style="margin-top:10px"><button class="btn small" onclick="A.delReqSend()">${T('delSend')}</button><button class="btn small ghost" onclick="A.delOpen(false)">${T('cancel')}</button></div></div>`;
}
async function delReqSend() {
  const reason = ($('#del_reason').value || '').trim();
  if (!reason) return toast(T('delNeedReason'));
  try { await safe(() => fb.update('candidates/' + S.cand.id, { delReq: { reason, at: fb.now() } }), T('errSave')); delOpen = false; toast(T('delReqSentT')); } catch (e) {}
}
async function delReqCancel() { try { await safe(() => fb.update('candidates/' + S.cand.id, { delReq: null }), T('errSave')); } catch (e) {} }
function cabMatch(c) {
  const ps = S.myPairs;
  if (!ps.length) return `<div class="card"><p class="muted" style="margin:0">${T('noMatch')}</p></div>`;
  const isM = c.g === 'm', mineK = isM ? 'askM' : 'askF', otherK = isM ? 'askF' : 'askM';
  return ps.map(p => {
    const o = (isM ? p.profF : p.profM) || {};
    const my = p[mineK], their = p[otherK], both = my === 'yes' && their === 'yes';
    let foot;
    if (my === 'no') foot = `<p class="mini muted" style="margin:0">${T('sureDecline')}</p>`;
    else if ((p.result && !both) || their === 'no') foot = `<p class="mini muted" style="margin:0">${T('closed')}</p>`;
    else if (both) {
      const ct = S.contacts[p.id] && S.contacts[p.id][isM ? 'f' : 'm'];
      foot = `<div class="lock">${T('bothYes')}<br>${ct ? `<b>${esc(ct.name)} ${esc(ct.surname || '')}</b> · ${esc(ct.phone || '')} · ${esc(ct.email || '')}` : T('loading')}</div>`;
    }
    else if (my === 'yes') foot = `<p class="mini" style="margin:0;color:var(--brown)">${T('waitOther')}</p>`;
    else foot = `<div class="row"><button class="btn" onclick="A.answer('${p.id}','yes')">${T('accept')}</button><button class="btn ghost" onclick="A.answer('${p.id}','no')">${T('decline')}</button></div>`;
    return `<div class="card"><p class="mini muted" style="margin:0 0 8px">${T('matchIntro')}</p>
      <h3 style="margin:0">${esc(o.name)}${o.age ? ', ' + esc(o.age) + ' ' + T('ageY') : ''}</h3>
      <p class="mini muted" style="margin:2px 0 8px">${esc(o.city || '')}${o.country ? ', ' + esc(o.country) : ''}</p>
      <dl class="kv">${o.edu ? `<dt>${T('eduLevel')}</dt><dd>${esc(o.edu)}</dd>` : ''}${o.work ? `<dt>${T('job')}</dt><dd>${esc(o.work)}</dd>` : ''}
      ${o.practice ? `<dt>${T('relig')}</dt><dd>${esc(o.practice)}</dd>` : ''}${o.about ? `<dt>${T('fieldsAbout')}</dt><dd>${esc(o.about)}</dd>` : ''}${o.want ? `<dt>${T('fieldsWants')}</dt><dd>${esc(o.want)}</dd>` : ''}</dl>
      <div style="margin-top:12px">${foot}</div></div>`;
  }).join('');
}
async function answer(pid, v) {
  const p = S.myPairs.find(x => x.id === pid); if (!p) return;
  const k = S.cand.g === 'm' ? 'askM' : 'askF';
  await safe(() => fb.update('pairs/' + pid, { [k]: v }));
}

// ================= Анкета (6 шагов) =================
// ---------- Черновик анкеты: сохраняется сам, чтобы можно было продолжить позже ----------
let draftTimer = null;
function saveDraft(now) {
  if (S.role !== 'cand' || !S.cand || S.cand.status !== 'draft' || view !== 'reg') return;
  clearTimeout(draftTimer);
  const doSave = () => {
    const form = JSON.parse(JSON.stringify({ ...reg, __step: regStep }));
    fb.update('candidates/' + S.user.uid, { form, updatedAt: fb.now() }).catch(e => console.warn('draft save', e));
  };
  if (now) doSave(); else draftTimer = setTimeout(doSave, 1500);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveDraft(true); });
function startReg() {
  if (S.role !== 'cand' || !S.cand) { go('signup'); return; }
  reg = S.cand.form ? JSON.parse(JSON.stringify(S.cand.form)) : { traits: [], langs: [], imp: [] };
  reg.g = S.cand.g;
  const findCode = name => { const i = optIdx('countryO', name); const c = Object.keys(CODE_IDX).find(k => CODE_IDX[k] === i); if (c) return c;
    return WORLD.find(k => ['ru', 'tr', 'ky', 'en'].some(l => { try { return new Intl.DisplayNames([l], { type: 'region' }).of(k) === name; } catch (e) { return false; } })) || null; };
  if (reg.country && !reg.cCode) { reg.cCode = findCode(reg.country); reg.cPick = reg.cCode ? (reg.cCode in CODE_IDX ? CODE_IDX[reg.cCode] : 5) : null; }
  if (reg.bCountry && !reg.bcCode) reg.bcCode = findCode(reg.bCountry);
  if (reg.nation && reg.nPick == null) { const i = optIdx('nationO', reg.nation); if (i >= 0 && i < 8) reg.nPick = i; else { reg.nPick = 8; reg.nationOther = reg.nation; } }
  regStep = (S.cand.status === 'draft' && +reg.__step >= 1) ? Math.min(+reg.__step, NSTEP) : 1;
  delete reg.__step;
  loadMyPhotos();
  localizeReg();
  if (!reg.refs) reg.refs = reg.ref ? [].concat(reg.ref) : [];
  { const ny = new Date().getFullYear(); if (!reg.pYearFrom && reg.pAgeMax) reg.pYearFrom = String(ny - +reg.pAgeMax); if (!reg.pYearTo && reg.pAgeMin) reg.pYearTo = String(ny - +reg.pAgeMin); }
  if (!reg.eduList) { reg.eduList = []; if (reg.uni) reg.eduList.push({ type: T('eduTypeO')[0], name: reg.uni, major: reg.uniMajor || '', from: '', to: reg.uniYear || '', now: optIdx('uniStO', reg.uniSt) === 1 }); }
  go('reg');
}
const sv = k => esc(reg[k] || '');
function inp(k, label, type = 'text', ph = '', req = false, max = 120) {
  return `<div class="fld${M(k)}"><label>${label}${req ? ' <span style="color:var(--red)">*</span>' : ''}</label><input type="${type}" value="${sv(k)}" placeholder="${ph}" maxlength="${max}" oninput="A.reg('${k}',this.value)"></div>`;
}
// Телефон: «+» стоит всегда, человек пишет код страны и номер
function phoneInp(k, label, req = true) {
  const v = String(reg[k] || '').replace(/^\+/, '');
  return `<div class="fld${M(k)}"><label>${label}${req ? ' <span style="color:var(--red)">*</span>' : ''}</label><div class="phone"><span>+</span><input type="tel" inputmode="tel" value="${esc(v)}" placeholder="${T('phonePh')}" maxlength="24" oninput="A.phone('${k}',this)"></div></div>`;
}
function setPhone(k, el) {
  const clean = el.value.replace(/[^\d\s()-]/g, '');
  if (clean !== el.value) el.value = clean;
  reg[k] = clean.trim() ? '+' + clean.trim() : ''; if (reg[k]) unmiss(k);
  saveDraft();
}
// ---------- Подсветка пропущенных обязательных вопросов ----------
let miss = new Set();
const M = k => miss.has(k) ? ' miss' : '';
const fld = (k, html) => `<div class="fld${M(k)}">${html}</div>`;
function missingFor(st) {
  const r = reg, m = [], need = (ok, k) => { if (!ok) m.push(k); };
  if (st === 1) { need((r.refs || []).length, 'ref'); if ((r.refs || []).includes('other')) { need((r.refName || '').trim(), 'refName'); } }
  if (st === 2) {
    need(r.birth, 'birth'); need(r.height, 'height'); need(r.weight, 'weight'); need(r.contact, 'contact'); need(r.bcCode, 'bCountry');
    if (r.bcCode in CODE_IDX) need(r.bRegion, 'bRegion');
    need(r.cCode, 'country');
    if (r.cCode in CODE_IDX) need(r.region, 'region'); else if (r.cCode) need((r.city || '').trim(), 'city');
    need(r.nPick != null, 'nation'); if (r.nPick === 8) need((r.nationOther || '').trim(), 'nationOther');
    need(r.move, 'move'); need((r.langs || []).length, 'langs');
    if ((r.langs || []).some(x => optIdx('langsO', x) === LANG_OTHER)) need((r.langsOther || '').trim(), 'langsOther');
    need(r.interNat, 'interNat');
  }
  if (st === 3) {
    need(r.eduLevel, 'eduLevel'); need(r.sapat, 'sapat'); const sp = optIdx('sapatO', r.sapat) === 0; if (sp) { need(r.sapatName, 'sapatName'); need(r.sapatDone, 'sapatDone'); } const lyc = sp && optIdx('sapatDoneO', r.sapatDone) === 0; if (!sp || (r.sapatDone && !lyc)) need((r.school || '').trim(), 'school'); if (!sp || r.sapatDone) need(r.schoolYear, 'schoolYear'); need(r.workSt, 'workSt'); if ([0, 2, 3].includes(optIdx('work', r.workSt))) need((r.workPlace || '').trim(), 'workPlace');
    (r.eduList || []).forEach((e, i) => need(e.type && (e.name || '').trim() && (e.major || '').trim() && e.from && (e.now || e.to), 'edu' + i));
  }
  if (st === 4) { need(r.marital, 'marital'); need(r.kids, 'kids'); if (optIdx('yesno', r.kids) === 1) need((r.kidsInfo || '').trim(), 'kidsInfo'); need((r.about || '').trim(), 'about'); need((r.hobbies || '').trim(), 'hobbies'); need((r.freeTime || '').trim(), 'freeTime'); if (r.g === 'm') { need(r.smoke, 'smoke'); need(r.games, 'games'); } need((r.health || '').trim(), 'health'); need(r.ph_full, 'ph_full'); need(r.ph_face, 'ph_face'); }
  if (st === 5) { 
    need(r.prayer, 'prayer'); if (r.g === 'm') need(r.mosque, 'mosque'); need(r.quran, 'quran'); if (r.g === 'f') need(r.hijab, 'hijab'); need(r.sohbet, 'sohbet');
    need((r.faithDaily || '').trim(), 'faithDaily'); need((r.faithValues || '').trim(), 'faithValues'); need(r.commYes, 'commYes'); if (optIdx('commO', r.commYes) === 0) need((r.community || '').trim(), 'community'); }
  if (st === 6) { need(r.pYearFrom && r.pYearTo, 'pYear'); need(r.pPrev, 'pPrev'); need(r.when, 'when'); if (r.g === 'm') { need(r.pHijab, 'pHijab'); need(r.wifeWork, 'wifeWork'); need(r.secondWife, 'secondWife'); } else need(r.workAfter, 'workAfter'); ['want', 'pNo', 'pBehav', 'familyExp'].forEach(k => need((r[k] || '').trim(), k)); need(r.agree, 'agree'); }

  return m;
}
function showMissing(list, msg) {
  miss = new Set(list); render(); toast(msg || T('reqRed'));
  setTimeout(() => { const el = document.querySelector('.wiz .miss'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50);
}
const unmiss = k => { if (miss.has(k)) miss.delete(k); };
function C(k, optKey, multi, labelKey, req) {
  const opts = T(optKey); CH[k] = opts;
  return fld(k, `${labelKey ? `<label>${T(labelKey)}${req ? ' <span style="color:var(--red)">*</span>' : ''}</label>` : ''}<div class="chips">${opts.map((o, i) => {
    const on = multi ? (reg[k] || []).includes(o) : reg[k] === o;
    return `<button type="button" class="chip ${on ? 'on' : ''}" onclick="A.pick('${k}',${i},${multi ? 1 : 0})">${esc(o)}</button>`;
  }).join('')}</div>`);
}
function pick(k, i, multi) {
  const o = CH[k][i]; unmiss(k);
  if (multi) { reg[k] = reg[k] || []; reg[k] = reg[k].includes(o) ? reg[k].filter(x => x !== o) : [...reg[k], o]; }
  else reg[k] = reg[k] === o ? '' : o;
  render();
}
function regV() {
  if (S.role !== 'cand') return loginV('cand');
  CH = {};
  if (regStep > NSTEP) {
    return `<div class="card center"><div style="font-size:40px">✓</div><h2>${T('doneT')}</h2><p>${T('doneP')}</p>
      <div class="row" style="justify-content:center"><button class="btn" onclick="A.go('cab')">${T('cab')}</button><button class="btn ghost" onclick="A.go('home')">${T('home')}</button></div></div>`;
  }
  const s = regStep;
  const head = `<span class="mini muted">${T('step')} ${s} ${T('of')} ${NSTEP}</span>
    <div class="steps">${Array.from({ length: NSTEP }, (_, i) => `<span class="${i < s ? 'on' : ''}"></span>`).join('')}</div>
    <h2 style="margin:6px 0 2px">${T(['p6', 'p1', 'p2', 'p3', 'p4', 'p5'][s - 1])}</h2>`;
  let body = '';
  if (s === 1) body = refV();
  if (s === 2) {
    const cs = T('countryO'), star = ' <span style="color:var(--red)">*</span>';
    body = `    ${fld('birth', birthV())}
    <div class="grid2">${inp('height', T('height'), 'number', '170', true, 3)}${inp('weight', T('weight'), 'number', '60', true, 3)}</div>
    ${phoneInp('contact', T('phone'))}
    ${fld('bCountry', `<label>${T('bCountry')}${star}</label>${bcSel()}`)}
    ${reg.bcCode in CODE_IDX ? regionSel('bRegion', CODE_IDX[reg.bcCode]) : ''}
    ${fld('country', `<label>${T('liveCountry')}${star}</label>${countrySel(reg.cCode, TOP_LIVE, 'A.country')}`)}
    ${reg.cCode ? (reg.cCode in CODE_IDX ? regionSel('region', CODE_IDX[reg.cCode]) : inp('city', T('city'), 'text', '', true, 60)) : ''}
    ${fld('nation', `<label>${T('nation')}${star}</label>${idxSel(T('nationO'), reg.nPick, 'A.nat')}`)}
    ${reg.nPick === 8 ? inp('nationOther', T('nationOther'), 'text', '', true, 60) : ''}
    ${C('move', 'moveO', false, 'move', true)}
    ${fld('langs', `<label>${T('langs')}${star}</label>${langSel()}`)}
    ${(reg.langs || []).some(x => optIdx('langsO', x) === LANG_OTHER) ? inp('langsOther', T('langsOther'), 'text', '', true, 120) : ''}
    ${C('interNat', 'interNatO', false, 'interNat', true)}`;
  }
  const sapYes = optIdx('sapatO', reg.sapat) === 0, lycDone = sapYes && optIdx('sapatDoneO', reg.sapatDone) === 0;
  if (s === 3) body = `${C('eduLevel', 'edu', false, 'eduLevel', true)}
    ${C('sapat', 'sapatO', false, 'sapatQ', true)}
    ${sapYes ? fld('sapatName', `<label>${T('sapatWhich')} <span style="color:var(--red)">*</span></label><select onchange="A.reg('sapatName',this.value,1)"><option value="">${T('choose')}</option>${(reg.g === 'm' ? SAPAT_M : SAPAT_F).map(x => `<option ${reg.sapatName === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`) : ''}
    ${sapYes ? C('sapatDone', 'sapatDoneO', false, 'sapatDoneQ', true) : ''}
    ${!sapYes ? `<div class="grid2">${inp('school', T('schoolT'), 'text', '', true, 100)}${inp('schoolYear', T('schoolY'), 'number', '2015', true, 4)}</div>` : lycDone ? inp('schoolYear', T('lycY'), 'number', '2015', true, 4) : reg.sapatDone ? `<div class="grid2">${inp('school', T('schoolDoneT'), 'text', '', true, 100)}${inp('schoolYear', T('schoolY'), 'number', '2015', true, 4)}</div>` : ''}
    ${eduListV()}
    ${C('workSt', 'work', false, 'workSt', true)}
    ${[0, 2, 3].includes(optIdx('work', reg.workSt)) ? `<div class="grid2">${inp('workPlace', T('workPlace'), 'text', '', true, 100)}${inp('job', T('jobT') + ` <span class="mini muted">(${T('optional')})</span>`, 'text', '', false, 80)}</div>` : ''}`;
  if (s === 4) body = `${C('marital', reg.g === 'f' ? 'maritalF' : 'maritalM', false, 'marital', true)}${C('kids', 'yesno', false, 'kids', true)}
    ${optIdx('yesno', reg.kids) === 1 ? ta('kidsInfo', T('kidsInfo'), true) : ''}
    ${ta('about', T('aboutT'), true, 1500, T('aboutPh'))}
    ${inp('hobbies', T('hobbies'), 'text', '', true, 200)}
    ${ta('freeTime', T('freeTime'), true, 500)}
    ${reg.g === 'm' ? C('smoke', 'smokeO', false, 'smoke', true) + C('games', 'gamesO', false, 'games', true) : ''}
    ${ta('health', T('health'), true, 800, T('noneHint'))}
    ${photosV()}`;
  if (s === 5) body = `${C('prayer', 'prayerO', false, 'prayer', true)}${reg.g === 'm' ? C('mosque', 'mosqueO', false, 'mosque', true) : ''}${C('quran', 'quranO', false, 'quran', true)}${reg.g === 'f' ? C('hijab', 'hijabO', false, 'hijab', true) : ''}${C('sohbet', 'sohbetO', false, 'sohbet', true)}
    ${ta('faithDaily', T('faithDaily'), true)}${ta('faithValues', T('faithValues'), true)}${C('commYes', 'commO', false, 'commQ', true)}${optIdx('commO', reg.commYes) === 0 ? inp('community', T('commWhich'), 'text', '', true, 120) : ''}`;
  if (s === 6) body = `${pYearV()}
    ${C('pPrev', 'pPrevO', false, 'pPrev', true)}${C('when', 'whenO', false, 'when', true)}
    ${reg.g === 'm' ? C('pHijab', 'pHijabO', false, 'pHijab', true) + C('wifeWork', 'wifeWorkO', false, 'wifeWork', true) + C('secondWife', 'secondWifeO', false, 'secondWife', true) : C('workAfter', 'workAfterO', false, 'workAfter', true)}
    ${ta('want', T('wantT'), true, 1500)}${ta('pNo', T('pNo'), true)}${ta('pBehav', T('pBehav'), true)}${ta('familyExp', T('familyExp'), true)}
    <div class="agree fld${M('agree')}"><h4>${T('agreeH')}</h4>${T('agreeP').map(p => `<p>${p}</p>`).join('')}
      <label class="agree-c"><input type="checkbox" ${reg.agree ? 'checked' : ''} onchange="A.reg('agree',this.checked)"> ${T('agreeC')}</label></div>`;
  return `<div class="card wiz">${head}${body}
    <div class="row" style="margin-top:18px;justify-content:space-between">
      <button class="btn ghost" onclick="A.prevStep()">← ${T('back')}</button>
      ${s < NSTEP ? `<button class="btn" onclick="A.nextStep()">${T('next')} →</button>` : `<button class="btn" id="reg_send" onclick="A.submitReg()">${T('send')}</button>`}
    </div></div>`;
}
// Номер варианта ответа на любом из трёх языков (анкеты заполняют на TR/RU/KY)
const LANG_OTHER = 6; // номер «Другой» в списке языков
function optIdx(key, val) {
  if (val == null || val === '') return -1;
  for (const l of ['ru', 'tr', 'ky']) { const a = (I[l] || {})[key]; if (Array.isArray(a)) { const i = a.indexOf(val); if (i >= 0) return i; } }
  return -1;
}
const SAPAT_M = ["Чыңгыз Айтматов атындагы Бишкек эркек балдар лицейи", "Жусуп Баласагын атындагы Токмок эркек балдар лицейи", "Жайыл Баатыр атындагы Кара-Балта эркек балдар лицейи", "Хусейин Карасаев атындагы Каракол эркек балдар лицейи", "Мурат Субакожоев атындагы Нарын эркек балдар лицейи", "«Манас Ата» Талас эркек балдар лицейи", "«Сема» Ош эркек балдар лицейи", "Курманбек Баатыр атындагы Жалал-Абад эркек балдар лицейи", "Исхак Раззаков атындагы Кызыл-Кыя эркек балдар лицейи", "«Семетей» Кадамжай эркек балдар лицейи"];
const SAPAT_F = ["Айчүрөк атындагы Бишкек кыздар лицейи", "«Үмүт» Токмок кыздар лицейи", "Зияш Бектенов атындагы Ысык-Көл кыздар лицейи", "«Мээрим» Талас кыздар лицейи", "Курманжан Датка атындагы Ош кыздар лицейи", "Зуура Нурматова атындагы Жалал-Абад кыздар лицейи"];
const KZ_REG = ['Астана','Алматы','Шымкент','Абайская область','Акмолинская область','Актюбинская область','Алматинская область','Атырауская область','Восточно-Казахстанская область','Жамбылская область','Жетысуская область','Западно-Казахстанская область','Карагандинская область','Костанайская область','Кызылординская область','Мангистауская область','Павлодарская область','Северо-Казахстанская область','Туркестанская область','Улытауская область'];
const TR_REG = ['Adana','Adıyaman','Afyonkarahisar','Ağrı','Aksaray','Amasya','Ankara','Antalya','Ardahan','Artvin','Aydın','Balıkesir','Bartın','Batman','Bayburt','Bilecik','Bingöl','Bitlis','Bolu','Burdur','Bursa','Çanakkale','Çankırı','Çorum','Denizli','Diyarbakır','Düzce','Edirne','Elazığ','Erzincan','Erzurum','Eskişehir','Gaziantep','Giresun','Gümüşhane','Hakkari','Hatay','Iğdır','Isparta','İstanbul','İzmir','Kahramanmaraş','Karabük','Karaman','Kars','Kastamonu','Kayseri','Kilis','Kırıkkale','Kırklareli','Kırşehir','Kocaeli','Konya','Kütahya','Malatya','Manisa','Mardin','Mersin','Muğla','Muş','Nevşehir','Niğde','Ordu','Osmaniye','Rize','Sakarya','Samsun','Şanlıurfa','Siirt','Sinop','Şırnak','Sivas','Tekirdağ','Tokat','Trabzon','Tunceli','Uşak','Van','Yalova','Yozgat','Zonguldak'];
const RU_REG = ['Москва','Санкт-Петербург','Московская область','Ленинградская область','Республика Татарстан','Республика Башкортостан','Республика Дагестан','Чеченская Республика','Республика Ингушетия','Кабардино-Балкарская Республика','Карачаево-Черкесская Республика','Республика Северная Осетия','Республика Адыгея','Краснодарский край','Ставропольский край','Ростовская область','Волгоградская область','Астраханская область','Самарская область','Саратовская область','Пензенская область','Ульяновская область','Оренбургская область','Нижегородская область','Республика Мордовия','Чувашская Республика','Республика Марий Эл','Удмуртская Республика','Кировская область','Пермский край','Свердловская область','Челябинская область','Тюменская область','Ханты-Мансийский АО','Ямало-Ненецкий АО','Курганская область','Омская область','Новосибирская область','Томская область','Кемеровская область','Алтайский край','Республика Алтай','Красноярский край','Иркутская область','Республика Бурятия','Республика Тыва','Республика Хакасия','Забайкальский край','Республика Саха (Якутия)','Амурская область','Хабаровский край','Приморский край','Сахалинская область','Камчатский край','Магаданская область','Чукотский АО','Еврейская АО','Калининградская область','Псковская область','Новгородская область','Тверская область','Смоленская область','Брянская область','Калужская область','Тульская область','Рязанская область','Владимирская область','Ивановская область','Ярославская область','Костромская область','Вологодская область','Архангельская область','Мурманская область','Республика Карелия','Республика Коми','Ненецкий АО','Орловская область','Курская область','Белгородская область','Воронежская область','Липецкая область','Тамбовская область','Республика Калмыкия','Республика Крым','Севастополь'];
const US_STATES = ['Alabama','Alaska','Arizona','Arkansas','California','Colorado','Connecticut','Delaware','District of Columbia','Florida','Georgia','Hawaii','Idaho','Illinois','Indiana','Iowa','Kansas','Kentucky','Louisiana','Maine','Maryland','Massachusetts','Michigan','Minnesota','Mississippi','Missouri','Montana','Nebraska','Nevada','New Hampshire','New Jersey','New Mexico','New York','North Carolina','North Dakota','Ohio','Oklahoma','Oregon','Pennsylvania','Rhode Island','South Carolina','South Dakota','Tennessee','Texas','Utah','Vermont','Virginia','Washington','West Virginia','Wisconsin','Wyoming'];
// Список областей/штатов для страны (0 КГ, 1 США, 2 КЗ, 3 Турция, 4 Россия)
const regList = i => i === 0 ? T('regionO') : i === 1 ? US_STATES : i === 2 ? KZ_REG : i === 3 ? TR_REG : i === 4 ? RU_REG : null;
const regLabel = i => i === 1 ? T('state') : i === 3 ? T('province') : T('region');
function regionSel(field, ci) {
  const list = regList(ci); if (!list) return '';
  return fld(field, `<label>${regLabel(ci)} <span style="color:var(--red)">*</span></label><select onchange="A.reg('${field}',this.value,1)"><option value="">${T('choose')}</option>${list.map(x => `<option ${reg[field] === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`);
}
// ---------- Страна рождения: все страны мира, основные сверху ----------
const WORLD = ['AF','AL','DZ','AD','AO','AG','AR','AM','AU','AT','AZ','BS','BH','BD','BB','BY','BE','BZ','BJ','BT','BO','BA','BW','BR','BN','BG','BF','BI','KH','CM','CA','CV','CF','TD','CL','CN','CO','KM','CG','CD','CR','CI','HR','CU','CY','CZ','DK','DJ','DM','DO','EC','EG','SV','GQ','ER','EE','SZ','ET','FJ','FI','FR','GA','GM','GE','DE','GH','GR','GD','GT','GN','GW','GY','HT','HN','HU','IS','IN','ID','IR','IQ','IE','IL','IT','JM','JP','JO','KZ','KE','KI','XK','KW','KG','LA','LV','LB','LS','LR','LY','LI','LT','LU','MG','MW','MY','MV','ML','MT','MH','MR','MU','MX','FM','MD','MC','MN','ME','MA','MZ','MM','NA','NR','NP','NL','NZ','NI','NE','NG','KP','MK','NO','OM','PK','PW','PS','PA','PG','PY','PE','PH','PL','PT','QA','RO','RU','RW','KN','LC','VC','WS','SM','ST','SA','SN','RS','SC','SL','SG','SK','SI','SB','SO','ZA','KR','SS','ES','LK','SD','SR','SE','CH','SY','TW','TJ','TZ','TH','TL','TG','TO','TT','TN','TR','TM','TV','UG','UA','AE','GB','US','UY','UZ','VU','VA','VE','VN','YE','ZM','ZW'];
const TOP_BC = ['KG', 'KZ', 'TR', 'RU'];
const CODE_IDX = { KG: 0, US: 1, KZ: 2, TR: 3, RU: 4 };
function cName(code) {
  if (code in CODE_IDX) return T('countryO')[CODE_IDX[code]];
  try { return new Intl.DisplayNames([LANG === 'ky' ? 'ky' : LANG, 'ru'], { type: 'region' }).of(code) || code; } catch (e) { return code; }
}
function countrySel(cur, top, fn) {
  const rest = WORLD.filter(c => !top.includes(c)).map(c => [c, cName(c)]).sort((a, b) => a[1].localeCompare(b[1], LANG));
  const o = ([c, n]) => `<option value="${c}" ${cur === c ? 'selected' : ''}>${esc(n)}</option>`;
  return `<select onchange="${fn}(this.value)"><option value="">${T('choose')}</option>${top.map(c => o([c, cName(c)])).join('')}<option disabled>──────────</option>${rest.map(o).join('')}</select>`;
}
const bcSel = () => countrySel(reg.bcCode, TOP_BC, 'A.bCountry');
const TOP_LIVE = ['KG', 'KZ', 'TR', 'RU', 'US'];
// Выпадающий список по номеру варианта
function idxSel(opts, cur, fn) {
  return `<select onchange="${fn}(this.value === '' ? null : +this.value)"><option value="">${T('choose')}</option>${opts.map((o, i) => `<option value="${i}" ${cur === i ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
}
// Список с галочками для нескольких языков: выглядит как обычный выпадающий список
let langsOpen = false;
function langSel() {
  const opts = T('langsO'), chosen = (reg.langs || []);
  const label = chosen.length ? chosen.map(esc).join(', ') : `<span class="muted">${T('choose')}</span>`;
  return `<details class="msel" ${langsOpen ? 'open' : ''} ontoggle="A.langsOpen(this.open)"><summary>${label}</summary>
    <div class="msel-list">${opts.map((o, i) => `<label class="msel-item"><input type="checkbox" ${chosen.includes(o) ? 'checked' : ''} onchange="A.lang(${i})"> ${esc(o)}</label>`).join('')}</div></details>`;
}
function toggleLang(i) { unmiss('langs'); const o = T('langsO')[i]; reg.langs = reg.langs || []; reg.langs = reg.langs.includes(o) ? reg.langs.filter(x => x !== o) : [...reg.langs, o]; langsOpen = true; render(); }
function pickCountry(c) { c = c || null; if (c) unmiss('country'); if (c !== reg.cCode) { reg.region = ''; reg.city = ''; } reg.cCode = c; reg.cPick = c ? (c in CODE_IDX ? CODE_IDX[c] : 5) : null; render(); }
function ta(k, label, req = false, max = 800, ph = '') {
  return `<div class="fld${M(k)}"><label>${label}${req ? ' <span style="color:var(--red)">*</span>' : ` <span class="mini muted" style="font-weight:400">(${T('optL')})</span>`}</label><textarea maxlength="${max}" placeholder="${ph}" oninput="A.reg('${k}',this.value)">${sv(k)}</textarea></div>`;
}
// ---------- Год рождения будущего супруга: от и до, выбор из списка ----------
let refsOpen = false;
function refV() {
  const refs = S.refs[reg.g] || [], star = ' <span style="color:var(--red)">*</span>';
  const opts = [...refs.map(r => [r.id, r.name]), ['other', T('refOther')]], chosen = reg.refs || [];
  const label = chosen.length ? opts.filter(o => chosen.includes(o[0])).map(o => esc(o[1])).join(', ') : `<span class="muted">${T('choose')}</span>`;
  return `<div class="fld${M('ref')}"><label>${T('ref')}${star}</label><p class="mini muted" style="margin:0 0 6px">${T('refHint')}</p>
    <details class="msel" ${refsOpen ? 'open' : ''} ontoggle="A.refsOpen(this.open)"><summary>${label}</summary>
    <div class="msel-list">${opts.map(([id, n]) => `<label class="msel-item"><input type="checkbox" ${chosen.includes(id) ? 'checked' : ''} onchange="A.refT('${id}')"> ${esc(n)}</label>`).join('')}</div></details></div>
    ${chosen.includes('other') ? `<div class="grid2">${inp('refName', T('refName'), 'text', '', true, 80)}${phoneInp('refPhone', T('refPhone') + ` <span class="mini muted">(${T('optional')})</span>`, false)}</div>` : ''}`;
}
function refToggle(id) { const c = reg.refs || [];
  // «Узнал от другого человека» исключает выбор из списка, и наоборот
  reg.refs = c.includes(id) ? c.filter(x => x !== id) : id === 'other' ? ['other'] : [...c.filter(x => x !== 'other'), id]; unmiss('ref'); refsOpen = true; render(); }
// ---------- Фото: 2 штуки, сжимаются в браузере и хранятся в Firestore ----------
let photoPrev = {}, photoBusy = {};
function photosV() {
  const box = k => `<div class="ph-box fld${M('ph_' + k)}">
    <div class="ph-img">${photoPrev[k] ? `<img src="${photoPrev[k]}" alt="">` : `<span>${k === 'full' ? '🧍' : '🙂'}</span>`}</div>
    <b>${T(k === 'full' ? 'phFull' : 'phFace')} <span style="color:var(--red)">*</span></b>
    <label class="btn ghost small ph-btn">${photoBusy[k] ? T('phLoading') : (photoPrev[k] ? T('phChange') : T('phUpload'))}
      <input type="file" accept="image/*" style="display:none" onchange="A.photo('${k}',this)"></label></div>`;
  return `<label>${T('phT')}</label><p class="mini muted" style="margin:0 0 8px">${T('phHint')}</p><div class="ph-row">${box('full')}${box('face')}</div>`;
}
function resizeImg(file, max = 900, q = 0.72) {
  return new Promise((res, rej) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', q)); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('bad image')); };
    img.src = url;
  });
}
async function uploadPhoto(k, el) {
  const f = el.files && el.files[0]; if (!f) return;
  photoBusy[k] = true; render();
  try {
    let data = await resizeImg(f); if (data.length > 850000) data = await resizeImg(f, 700, 0.6);
    await fb.set(`candidates/${S.user.uid}/photos/${k}`, { data, at: fb.now() });
    photoPrev[k] = data; reg['ph_' + k] = true; unmiss('ph_' + k); saveDraft(true);
  } catch (e) { console.error(e); toast(T('phErr')); }
  photoBusy[k] = false; render();
}
async function loadMyPhotos() {
  for (const k of ['full', 'face']) { try { const d = await fb.get(`candidates/${S.user.uid}/photos/${k}`); if (d && d.data) { photoPrev[k] = d.data; reg['ph_' + k] = true; } } catch (e) {} }
  if (view === 'reg') render();
}
function pYearV() {
  const now = new Date().getFullYear(); let o = '';
  const opts = cur => { let h = ''; for (let y = now - 18; y >= now - 75; y--) h += `<option ${+cur === y ? 'selected' : ''}>${y}</option>`; return h; };
  return `<div class="fld${M('pYear')}"><label>${T('pYear')} <span style="color:var(--red)">*</span></label><div class="bd-row">
    <select onchange="A.reg('pYearFrom',this.value)"><option value="">${T('pYearFrom')}</option>${opts(reg.pYearFrom)}</select>
    <select onchange="A.reg('pYearTo',this.value)"><option value="">${T('pYearTo')}</option>${opts(reg.pYearTo)}</select></div></div>`;
}
// ---------- Учёба после школы: можно добавить несколько мест ----------
function eduListV() {
  const list = reg.eduList || [], types = T('eduTypeO'), now = new Date().getFullYear();
  const yrs = (a, b, cur) => { let o = ''; for (let y = b; y >= a; y--) o += `<option ${+cur === y ? 'selected' : ''}>${y}</option>`; return o; };
  const star = ' <span style="color:var(--red)">*</span>';
  return `<label>${T('eduAfter')}</label>
    ${list.map((e, i) => `<div class="edu-item fld${M('edu' + i)}">
      <div class="row" style="justify-content:space-between;align-items:center"><b class="mini">${i + 1}.</b><a class="mini" style="cursor:pointer;color:var(--red)" onclick="A.eduDel(${i})">${T('eduRemove')}</a></div>
      <label>${T('eduType')}${star}</label><select onchange="A.eduSet(${i},'type',this.value)"><option value="">${T('choose')}</option>${types.map(t => `<option ${e.type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
      <label>${T('eduName')}${star}</label><input maxlength="120" value="${esc(e.name || '')}" oninput="A.eduSet(${i},'name',this.value,1)">
      <label>${T('eduMajor')}${star}</label><input maxlength="100" value="${esc(e.major || '')}" oninput="A.eduSet(${i},'major',this.value,1)">
      <div class="grid2"><div><label>${T('eduFrom')}${star}</label><select onchange="A.eduSet(${i},'from',this.value)"><option value="">${T('year')}</option>${yrs(1975, now, e.from)}</select></div>
      <div><label>${T('eduTo')}${e.now ? '' : star}</label><select ${e.now ? 'disabled' : ''} onchange="A.eduSet(${i},'to',this.value)"><option value="">${T('year')}</option>${yrs(1975, now + 6, e.to)}</select></div></div>
      <label class="agree-c" style="font-weight:400;margin-top:8px"><input type="checkbox" ${e.now ? 'checked' : ''} onchange="A.eduSet(${i},'now',this.checked)"> ${T('eduNow')}</label>
    </div>`).join('')}
    <button type="button" class="btn ghost small" style="margin-top:6px" onclick="A.eduAdd()">${T('eduAdd')}</button>`;
}
function eduSet(i, k, v, quiet) { reg.eduList[i][k] = v; if (!quiet) unmiss('edu' + i); if (k === 'now' && v) reg.eduList[i].to = ''; if (quiet) saveDraft(); else render(); }
function eduAdd() { reg.eduList = [...(reg.eduList || []), { type: '', name: '', major: '', from: '', to: '', now: false }]; render(); }
function eduDel(i) { reg.eduList.splice(i, 1); render(); }
const eduLine = e => `${e.type}: ${e.name}${e.major ? ', ' + e.major : ''} (${e.from}–${e.now ? T('eduNowShort') : e.to})`;
// ---------- Дата рождения: год и месяц из списка, день — в календаре ----------
function ageFrom(b) {
  if (!b) return 0; const [y, m, d] = b.split('-').map(Number), n = new Date();
  let a = n.getFullYear() - y; if (n.getMonth() + 1 < m || (n.getMonth() + 1 === m && n.getDate() < d)) a--; return a;
}
function birthV() {
  const [by, bm, bd] = (reg.birth || '').split('-').map(Number);
  const y = reg.bY || by || '', m = reg.bM || bm || '';
  const now = new Date().getFullYear(), years = []; for (let i = now - 18; i >= now - 75; i--) years.push(i);
  let cal = '';
  if (y && m && (!reg.birth || reg.bOpen)) {
    const first = (new Date(y, m - 1, 1).getDay() + 6) % 7, days = new Date(y, m, 0).getDate();
    cal = `<div class="cal">${T('wd').map(w => `<span class="wd">${w}</span>`).join('')}${'<span></span>'.repeat(first)}${Array.from({ length: days }, (_, i) => i + 1).map(d => `<button type="button" class="${by === +y && bm === +m && bd === d ? 'on' : ''}" onclick="A.bDay(${d})">${d}</button>`).join('')}</div>`;
  }
  const chosen = reg.birth ? `<p class="mini" style="margin:8px 0 0">✓ ${bd} ${T('months')[bm - 1]} ${by} · ${ageFrom(reg.birth)} ${T('ageY')}${reg.bOpen ? '' : ` · <a onclick="A.bEdit()" style="cursor:pointer;text-decoration:underline">${T('edit')}</a>`}</p>` : (y && m ? `<p class="mini muted" style="margin:6px 0 0">${T('pickDay')}</p>` : '');
  return `<label>${T('birth')} <span style="color:var(--red)">*</span></label>
    <div class="bd-row"><select onchange="A.bSet('bY',this.value)"><option value="">${T('year')}</option>${years.map(v => `<option ${+y === v ? 'selected' : ''}>${v}</option>`).join('')}</select>
    <select onchange="A.bSet('bM',this.value)"><option value="">${T('month')}</option>${T('months').map((v, i) => `<option value="${i + 1}" ${+m === i + 1 ? 'selected' : ''}>${v}</option>`).join('')}</select></div>${cal}${chosen}`;
}
function bSet(k, v) {
  const [by, bm] = (reg.birth || '').split('-').map(Number);
  reg.bY = reg.bY || by || ''; reg.bM = reg.bM || bm || '';
  reg[k] = +v || ''; reg.birth = ''; render();
}
function bDay(d) {
  const [by, bm] = (reg.birth || '').split('-').map(Number);
  const y = reg.bY || by, m = reg.bM || bm;
  reg.birth = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; reg.bY = y; reg.bM = m; reg.bOpen = false; unmiss('birth'); render();
}
function setReg(k, v, rerender) { reg[k] = v; if (v !== '' && v != null) unmiss(k); if (rerender) render(); else saveDraft(); }
function prevStep() { miss = new Set(); if (regStep === 1) { saveDraft(true); go('cab'); } else { regStep--; saveDraft(true); render(); window.scrollTo(0, 0); } }
function nextStep() {
  const r = reg, s = regStep;
  if (s === 2) {
    r.country = r.cCode ? cName(r.cCode) : '';
    if (r.cPick === 5 || r.cPick == null) r.region = ''; else r.city = r.region || '';
    if (!(r.bcCode in CODE_IDX)) r.bRegion = '';
    r.age = r.birth ? String(ageFrom(r.birth)) : '';
    r.bCountry = r.bcCode ? cName(r.bcCode) : '';
    r.nation = r.nPick === 8 ? (r.nationOther || '').trim() : (r.nPick != null ? T('nationO')[r.nPick] : '');
    if (!(r.langs || []).some(x => optIdx('langsO', x) === LANG_OTHER)) r.langsOther = '';
  }
  const m = missingFor(s);
  if (m.length) return showMissing(m);
  if (s === 2 && +r.age < 18) return toast(T('age18'));
  if (s === 3 && (r.eduList || []).some(e => !e.now && +e.to < +e.from)) return toast(T('eduYears'));
  if (s === 5 && optIdx('commO', r.commYes) !== 0) r.community = '';
  if (s === 6) {
    const ny = new Date().getFullYear(); let a = +r.pYearFrom || 0, b = +r.pYearTo || 0;
    if (a && b && a > b) { [a, b] = [b, a]; r.pYearFrom = String(a); r.pYearTo = String(b); }
    r.pAgeMax = a ? String(ny - a) : ''; r.pAgeMin = b ? String(ny - b) : '';
  }
  miss = new Set();
  regStep++; saveDraft(true); render(); window.scrollTo(0, 0);
}
async function submitReg() {
  clearTimeout(draftTimer);
  const r = reg, c = S.cand;
  { const ny = new Date().getFullYear(); let a = +r.pYearFrom || 0, b = +r.pYearTo || 0;
    if (a && b && a > b) { [a, b] = [b, a]; r.pYearFrom = String(a); r.pYearTo = String(b); }
    r.pAgeMax = a ? String(ny - a) : ''; r.pAgeMin = b ? String(ny - b) : ''; }
  for (let st = 1; st <= NSTEP; st++) { const m = missingFor(st); if (m.length) { if (st !== regStep) { regStep = st; } return showMissing(m, m.length === 1 && m[0] === 'agree' ? T('agreeReq') : T('reqRed')); } }
  miss = new Set();
  r.agreedAt = new Date().toISOString();
  const j = a => (a || []).join(', ');
  const ans = [
    ['Согласие с условиями', r.agreedAt ? 'Да, ' + r.agreedAt.slice(0, 10).split('-').reverse().join('.') : ''], ['Дата рождения', r.birth ? r.birth.split('-').reverse().join('.') : ''], ['Страна рождения', [r.bRegion, r.bCountry].filter(Boolean).join(', ')], ['Где живёт (регион)', r.region], ['Переезд', r.move], ['Лицей «Сапат»', optIdx('sapatO', r.sapat) === 0 ? r.sapatName + (optIdx('sapatDoneO', r.sapatDone) === 0 ? ' (закончил(а)' + (r.schoolYear ? ', ' + r.schoolYear : '') + ')' : ' (учился(ась), не закончил(а))') : r.sapat], ['Школа', optIdx('sapatO', r.sapat) === 0 && optIdx('sapatDoneO', r.sapatDone) === 0 ? '' : [r.school, r.schoolYear].filter(Boolean).join(', ')],
    ['Учёба после школы', (r.eduList || []).map(eduLine).join('; ')], ['Где работает', r.workPlace], ['Рост', r.height ? r.height + ' см' : ''], ['Вес', r.weight ? r.weight + ' кг' : ''], ['Национальность', r.nation], ['Языки', [j((r.langs || []).filter(x => optIdx('langsO', x) !== LANG_OTHER)), r.langsOther].filter(Boolean).join(', ')],
    ['Другая национальность', r.interNat], ['Дети', r.kids], ['О детях', r.kidsInfo],
    ['Вера в жизни', r.faithDaily], ['Религиозные ценности', r.faithValues], ['Намаз в мечети', r.g === 'm' ? r.mosque : ''], ['Сохбет / талим, лекции, книги', r.sohbet], ['Джамаат / община', r.community || r.commYes],
    ['Хобби', r.hobbies], ['Свободное время', r.freeTime], ['Курит / алкоголь', r.g === 'm' ? r.smoke : ''], ['Компьютерные игры', r.g === 'm' ? r.games : ''], ['Здоровье', r.health],
    ['Был(а) в браке / с детьми — рассмотрит?', r.pPrev], ['Неприемлемо', r.pNo], ['Поведение', r.pBehav], ['Ожидания от семьи', r.familyExp],
    ['Год рождения супруга(и)', (r.pYearFrom || r.pYearTo) ? `${r.pYearFrom || '?'}–${r.pYearTo || '?'} (возраст ${r.pAgeMin || '?'}–${r.pAgeMax || '?'})` : ''], ['Где жить', r.loc], ['Образование супруга(и)', r.pEdu],
    ['Важно', j(r.imp)], ['Когда никах', r.when], ['Хиджаб у будущей жены', r.g === 'm' ? r.pHijab : ''], ['Может ли жена работать', r.g === 'm' ? r.wifeWork : ''], ['Вторая жена в будущем', r.g === 'm' ? r.secondWife : ''], ['Работа после замужества', r.g === 'f' ? r.workAfter : ''], ['Язык анкеты', LANG.toUpperCase()]
  ].filter(x => x[1]).map(([k, v]) => ({ k, v: String(v) }));
  const form = JSON.parse(JSON.stringify(r)); delete form.g;
  const data = {
    form, ans, age: +r.age, country: r.country, city: r.city, contact: r.contact,
    edu: [r.eduLevel, (r.eduList || []).length ? [r.eduList[r.eduList.length - 1].name, r.eduList[r.eduList.length - 1].major].filter(Boolean).join(', ') : r.school].filter(Boolean).join(' · '), work: [r.job, r.workPlace, r.workSt].filter(Boolean).join(' · '),
    marital: r.marital, practice: [r.prayer, r.g === 'm' && r.mosque ? 'в мечети: ' + r.mosque : '', r.quran, r.hijab, r.sohbet].filter(Boolean).join(', '),
    about: r.about || '', want: r.want || '',
    ref: r.refs || [], refName: (r.refs || []).includes('other') ? (r.refName || '') : '', refPhone: (r.refs || []).includes('other') ? (r.refPhone || '') : '',
    lang: LANG, updatedAt: fb.now()
  };
  const first = c.status === 'draft';
  if (first) { data.status = 'new'; data.submittedAt = fb.now(); }
  const b = $('#reg_send'); if (b) b.disabled = true;
  try { await fb.update('candidates/' + c.uid, data); }
  catch (e) { console.error(e); toast(T('netErr')); if (b) b.disabled = false; return; }
  if (first) { regStep = NSTEP + 1; render(); } else { toast(T('appSent')); cabTab = 'app'; go('cab'); }
}

// ================= Семинары (публично) =================
function artsV() {
  return `<div class="card"><button class="back" onclick="A.go('home')">← ${T('back')}</button><h2>${T('artT')}</h2></div>
    ${S.articles.map(a => `<div class="card"><b style="font-size:17px">${esc(artTitle(a))}</b>
      <p class="sem-desc">${esc(artPreview(a))}</p>
      <button class="btn small" onclick="A.openArt('${a.id}')">${T('read')}</button></div>`).join('') || `<p class="muted center">${T('soon')}</p>`}`;
}
function semV() {
  const cities = [...new Set(S.seminars.map(s => s.city || ''))];
  const speakers = [...new Set(S.seminars.map(s => s.speaker).filter(Boolean))];
  const short = t => t.length > 160 ? t.slice(0, 160).replace(/\s+\S*$/, '') + '…' : t;
  return `<div class="card"><button class="back" onclick="A.go('home')">← ${T('back')}</button>
    <h2>${T('semT')}</h2><p class="muted">${T('semP')}</p>
    ${speakers.length ? `<p class="mini" style="margin:0"><b>${T('speakers')}:</b> ${speakers.map(esc).join(' · ')}</p>` : ''}</div>
  ${S.seminars.length ? '' : `<p class="muted center">${T('soon')}</p>`}
  ${cities.map(city => `<h3 style="margin:18px 4px 8px">${esc(city || T('placeTBA'))}</h3>` + S.seminars.filter(s => (s.city || '') === city).map(s => {
    const open = semDet === s.id, d = s.desc || '';
    return `<div class="card">
    <b style="font-size:17px">${esc(s.title)}</b><p class="sem-desc">${esc(open ? d : short(d)).replace(/\n/g, '<br>')}</p>
    ${open ? `<dl class="kv" style="margin:0 0 10px"><dt>📍 ${T('semWhere')}</dt><dd>${esc(s.city || T('placeTBA'))}</dd><dt>🗓 ${T('semWhen')}</dt><dd>${esc(s.when || T('dateTBA'))}</dd><dt>🎤 ${T('speakers')}</dt><dd>${esc(s.speaker || T('speakerTBA'))}</dd>${s.who ? `<dt>👥</dt><dd>${esc(s.who)}</dd>` : ''}</dl>`
      : `<p class="mini" style="margin:0 0 8px">🎤 ${esc(s.speaker || T('speakerTBA'))} · 🗓 ${esc(s.when || T('dateTBA'))}</p>`}
    <div class="row">${open ? '' : `<button class="btn small" onclick="A.semDet('${s.id}')">${T('more')}</button>`}
    ${semOpen === s.id ? '' : `<button class="btn small ghost" onclick="A.semOpen('${s.id}')">${T('semSign')}</button>`}</div>
    ${semOpen === s.id ? `<div class="grid2" style="margin-top:10px"><div><input id="sn" maxlength="80" placeholder="${T('semName')}"></div><div><input id="sp" maxlength="80" placeholder="${T('semContact')}"></div></div>
      <div class="row" style="margin-top:8px"><button class="btn small" onclick="A.semSignup('${s.id}')">${T('semSign')}</button><button class="btn small ghost" onclick="A.semOpen(null)">${T('cancel')}</button></div>` : ''}</div>`; }).join('')).join('')}`;
}
const artTitle = a => a.title || '';
const artBody = a => a.body || '';
const artPreview = a => { const p = artBody(a).split(/\n\s*\n/).find(x => !/^(>|##)/.test(x.trim())) || ''; return p.length > 220 ? p.slice(0, 220).replace(/\s+\S*$/, '') + '…' : p; };
function artV() {
  const a = S.articles.find(x => x.id === artId);
  if (!a) return artsV();
  const html = artBody(a).split(/\n\s*\n/).map(x => x.trim()).filter(Boolean).map(x =>
    x.startsWith('## ') ? `<h3 style="margin:20px 0 8px">${esc(x.slice(3))}</h3>`
    : x.startsWith('> ') ? `<blockquote class="art-q">${esc(x.slice(2))}</blockquote>`
    : `<p>${esc(x)}</p>`).join('');
  return `<div class="card art"><button class="back" onclick="A.go('arts')">← ${T('artTab')}</button>
    <h2>${esc(artTitle(a))}</h2>${html}</div>`;
}
async function semSignup(id) {
  const n = $('#sn').value.trim(), ph = $('#sp').value.trim();
  if (!n || !ph) return toast(T('req'));
  await safe(() => fb.add('seminarSignups', { seminarId: id, name: n.slice(0, 80), contact: ph.slice(0, 80), at: fb.now() }));
  semOpen = null; toast(T('semDone')); render();
}

// ================= Книги =================
const BOOK_FOR = () => ({ pre: T('pre'), married: T('married'), all: T('forAll') });
function coverHTML(b, edit) {
  const src = b.img || b.cover;
  const inner = src ? `<img src="${esc(src)}" alt="${esc(b.title)}" loading="lazy">` : `<div class="ph" style="background:${esc(b.color || '#1f4d43')}"><span>${esc(b.title)}</span><small>${esc(b.author)}</small></div>`;
  return `<div class="cwrap"><div class="cover">${inner}</div>${edit ? `<label class="upl">${src ? 'Сменить' : 'Загрузить'} фото<input type="file" accept="image/*" style="display:none" onchange="A.setCover('${b.id}',this)"></label>` : ''}</div>`;
}
function bookRow(b, edit) {
  const bf = BOOK_FOR();
  return `<div class="card book">${coverHTML(b, edit)}<div>
    <b>${esc(b.title)}</b>${b.sub ? `<div class="mini" style="font-style:italic">${esc(b.sub)}</div>` : ''}
    <div class="mini muted">${esc(b.author)}${b.lang ? ' · ' + esc(b.lang) : ''}${b.pub ? ' · ' + esc(b.pub) : ''}</div>
    <span class="pill p-ok" style="margin:4px 0 2px">${bf[b.for] || bf.all}</span>
    <p class="mini note-t" style="margin:2px 0 0">${esc(b.note || '')}</p>
    ${b.url && /^https?:\/\//.test(b.url) ? `<a class="mini" href="${esc(b.url)}" target="_blank" rel="noopener">${T('buy')}</a>` : ''}
    ${edit ? `<div><button class="btn small ghost" style="margin-top:8px" onclick="A.delBook('${b.id}')">Удалить</button></div>` : ''}</div></div>`;
}
const sortBooks = l => [...l].sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || (ts(a.createdAt) || 0) - (ts(b.createdAt) || 0));
function booksV() {
  const list = sortBooks(S.books).filter(b => bookFilter === 'all' || b.for === bookFilter || b.for === 'all');
  return `<div class="card"><button class="back" onclick="A.go('home')">← ${T('back')}</button><h2>${T('booksT')}</h2><p class="muted" style="margin:0">${T('booksP')}</p></div>
  <div class="tabs">${[['all', T('all')], ['pre', T('pre')], ['married', T('married')]].map(([k, t]) => `<button class="tab ${bookFilter === k ? 'on' : ''}" onclick="A.bookFilter('${k}')">${t}</button>`).join('')}</div>
  <div class="books">${list.map(b => bookRow(b, false)).join('') || `<p class="muted">${T('soon')}</p>`}</div>`;
}

// ================= Панель команды =================
function teamV() {
  if (S.role !== 'team') return loginV('team');
  const tabs = [['cands', 'Анкеты'], ['pros', 'Будущие кандидаты'], ['match', '🤖 Подбор'], ['pairs', 'Пары'], ['refs', 'Рекомендатели'], ['sem', 'Семинары'], ['arts', 'Статьи'], ['books', 'Книги'], ['invite', 'Пригласить'], ...(S.me.admin ? [['admin', '⚙️ Админ']] : [])];
  if (tab === 'admin' && !S.me.admin) tab = 'cands';
  const bar = `<div class="tabs">${tabs.map(([k, t]) => `<button class="tab ${tab === k ? 'on' : ''}" onclick="A.tab('${k}')">${t}</button>`).join('')}</div>`;
  const seedNote = (!S.books.length && !S.seminars.length) ? `<div class="card note">База пока пустая. <button class="btn small" onclick="A.seed()">Заполнить стартовыми данными</button><br><span class="mini">Добавит книги, семинары и список «Будущие кандидаты». Это нужно сделать один раз.</span></div>` : '';
  const body = { cands: candsTV, pros: prosV, match: matchV, pairs: pairsV, refs: refsV, sem: semTeamV, arts: artsTeamV, books: booksTeamV, invite: inviteV, admin: adminV }[tab]();
  return seedNote + bar + body;
}
// Доступ по полу: полную анкету (фамилия, контакты, фото, место учёбы/работы) видят админ и члены команды того же пола
const myG = () => ((S.refsPriv || {}).teamG || {})[S.me && S.me.uid] || '';
const canFull = c => !!(S.me && (S.me.admin || (myG() && myG() === c.g)));
const sur = c => canFull(c) ? (c.surname || '') : '';
const HIDE_ANS = ['Дата рождения', 'Школа', 'Учёба после школы', 'Где работает', 'Здоровье', 'Лицей «Сапат»'];
let gFilter = 'f';
function candsTV() {
  const teamIds = new Set(S.team.map(t => t.id));
  const all0 = S.cands.filter(c => c.status !== 'draft' && !teamIds.has(c.id)).sort(byNewest);
  const hid = filter === 'hidden' && S.me.admin;
  const all = all0.filter(c => hid ? c.hidden : !c.hidden);
  if (openId) { const c = S.cands.find(x => x.id === openId); if (c) return candV(c); openId = null; }
  const gAll = all.filter(c => c.g === gFilter);
  const cnt = s => gAll.filter(c => c.status === s).length;
  const shown = gAll.filter(c => hid || filter === 'all' || c.status === filter);
  const nHid = all0.filter(c => c.hidden && c.g === gFilter).length;
  const gn = g => all.filter(c => c.g === g).length;
  const drafts = S.cands.filter(c => c.status === 'draft' && !teamIds.has(c.id)).length;
  const reqs = all0.filter(c => c.delReq);
  return `${S.me.admin && reqs.length ? `<div class="card" style="border-color:#e6b7b2;background:#fdf3f1"><b>🗑 Просят удалить анкету (${reqs.length})</b>${reqs.map(c => `<div class="item" onclick="A.open('${c.id}')"><div><b>${esc(c.name)} ${esc(c.surname || '')}</b><div class="mini muted">${esc((c.delReq.reason || '').slice(0, 90))}</div></div><span class="mini">→</span></div>`).join('')}</div>` : ''}<div class="gseg">${[['f', 'Женщины'], ['m', 'Мужчины']].map(([g, l]) => `<button class="${gFilter === g ? 'on' : ''}" onclick="A.gFilter('${g}')">${l} <span>${gn(g)}</span></button>`).join('')}</div>
    <div class="row stats">
      <div class="stat"><b>${cnt('new')}</b><span>новые</span></div><div class="stat"><b>${cnt('check')}</b><span>на проверке</span></div>
      <div class="stat"><b>${cnt('ok')}</b><span>одобрены</span></div><div class="stat"><b>${cnt('pause')}</b><span>в паре</span></div></div>
    <div class="tabs">${['all', 'new', 'check', 'ok', 'pause', 'no'].map(s => `<button class="tab ${filter === s ? 'on' : ''}" onclick="A.filter('${s}')">${s === 'all' ? 'Все' : ST_RU[s]}</button>`).join('')}${S.me.admin ? `<button class="tab ${hid ? 'on' : ''}" onclick="A.filter('hidden')">🙈 Скрытые${nHid ? ' (' + nHid + ')' : ''}</button>` : ''}</div>
    ${S.me.admin && shown.length ? `<p class="mini muted" style="margin:0 4px 6px">${hid ? 'Скрытые анкеты не видны ни вам, ни команде в общем списке и подборе. Чтобы вернуть анкету, проведите по ней влево.' : 'Чтобы скрыть анкету, проведите по ней влево. Скрытые можно вернуть во вкладке «Скрытые».'}</p>` : ''}
    <div class="card list">${shown.length ? shown.map(c => `${S.me.admin ? `<div class="sw"><button class="sw-del${hid ? ' sw-ret' : ''}" onclick="A.hideCand('${c.id}', ${!hid})">${hid ? 'Вернуть' : 'Скрыть'}</button>` : ''}<div class="item${S.me.admin ? ' sw-fg' : ''}" onclick="A.open('${c.id}')">
      <div><b>${esc(c.name)} ${esc(sur(c))}, ${esc(c.age)}</b> <span class="mini muted">${c.g === 'm' ? 'брат' : 'сестра'}</span>${canFull(c) ? '' : ' <span class="mini muted">· кратко</span>'}${c.delReq && S.me.admin ? ' <span class="mini" style="color:#b3261e">🗑 просит удалить</span>' : ''}
      <div class="mini muted">${esc(c.city)}, ${esc(c.country)} · от ${esc(refName(c) || '—')} · ${fmtDate(c.submittedAt || c.createdAt)}</div></div><span class="pill ${STC[c.status]}">${ST_RU[c.status]}</span></div>${S.me.admin ? '</div>' : ''}`).join('') : '<p class="muted">Пусто</p>'}</div>
    ${drafts ? `<p class="mini muted">Ещё ${drafts} чел. зарегистрировались, но пока не заполнили анкету.</p>` : ''}`;
}
// ---------- Скрыть / вернуть анкету (только админ) ----------
async function hideCand(id, on) {
  if (!S.me.admin) return;
  try { await safe(() => fb.update('candidates/' + id, { hidden: !!on }), 'Не удалось сохранить'); toast(on ? 'Анкета скрыта' : 'Анкета возвращена'); }
  catch (e) { swClose(); }
}
// ---------- Удаление анкеты (только админ) ----------
async function delCand(id) {
  const c = S.cands.find(x => x.id === id); if (!c || !S.me.admin) return;
  if (!confirm(`Удалить анкету «${c.name} ${c.surname || ''}»?\n\nАнкета, фото, заметки команды и все пары с этим кандидатом будут удалены. Это нельзя отменить.`)) { swClose(); return; }
  let ok = false;
  try { ok = await safe(async () => {
    const [notes] = await Promise.all([fb.listCol(`candidates/${id}/notes`)]);
    const ops = [...notes.map(n => ({ op: 'delete', path: `candidates/${id}/notes/${n.id}` })),
      ...['full', 'face'].map(k => ({ op: 'delete', path: `candidates/${id}/photos/${k}` })),
      ...S.pairs.filter(p => p.m === id || p.f === id).flatMap(p => [{ op: 'delete', path: 'pairs/' + p.id }, { op: 'delete', path: 'pairContacts/' + p.id }]),
      { op: 'delete', path: 'candidates/' + id }];
    await fb.batch(ops);
    return true;
  }, 'Не удалось удалить анкету'); } catch (e) { swClose(); }
  if (ok) { delete S.photos[id]; if (openId === id) openId = null; toast('Анкета удалена'); render(); }
}
// Свайп влево по строке списка открывает кнопку «Удалить»
const SW_W = 96;
let sw = null, swBlockClick = false;
function swClose(except) { document.querySelectorAll('.sw-fg.open').forEach(el => { if (el !== except) { el.classList.remove('open'); el.style.transform = ''; } }); }
document.addEventListener('touchstart', e => {
  const fg = e.target.closest && e.target.closest('.sw-fg'); if (!fg) { if (!e.target.closest || !e.target.closest('.sw-del')) swClose(); return; }
  sw = { fg, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, base: fg.classList.contains('open') ? -SW_W : 0, dir: null };
  fg.style.transition = 'none';
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!sw) return;
  const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
  if (!sw.dir && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) sw.dir = Math.abs(dx) > Math.abs(dy) ? 'h' : 'v';
  if (sw.dir !== 'h') return;
  sw.dx = dx; const x = Math.max(-SW_W - 20, Math.min(0, sw.base + dx));
  sw.fg.style.transform = `translateX(${x}px)`;
}, { passive: true });
document.addEventListener('touchend', () => {
  if (!sw) return; const { fg, dir, dx, base } = sw; sw = null; fg.style.transition = '';
  if (dir !== 'h') return;
  swBlockClick = true; setTimeout(() => swBlockClick = false, 350);
  const open = base + dx < -SW_W / 2;
  swClose(fg); fg.classList.toggle('open', open); fg.style.transform = open ? `translateX(-${SW_W}px)` : '';
});
document.addEventListener('click', e => {
  if (swBlockClick && e.target.closest && e.target.closest('.sw-fg')) { e.stopPropagation(); e.preventDefault(); return; }
  const fg = e.target.closest && e.target.closest('.sw-fg.open');
  if (fg) { e.stopPropagation(); e.preventDefault(); swClose(); }
}, true);
function openCand(id) {
  openId = id; if (noteUnsub) noteUnsub();
  noteUnsub = fb.watchCol(`candidates/${id}/notes`, d => { S.notes[id] = d.sort((a, b) => (ts(a.at) || 0) - (ts(b.at) || 0)); softRender(); }, e => console.error(e));
  render(); window.scrollTo(0, 0);
  const oc = S.cands.find(x => x.id === id);
  if (id && oc && canFull(oc) && !S.photos[id]) { S.photos[id] = {}; ['full', 'face'].forEach(k => fb.get(`candidates/${id}/photos/${k}`).then(d => { if (d && d.data) { S.photos[id][k] = d.data; softRender(); } }).catch(() => {})); }
}
function candV(c) {
  const refLines = refIds(c).map(id => id === 'other'
    ? `<b>${esc(c.refName || '—')}</b> <span class="mini muted">(не из списка)</span><br><span class="muted">${esc(c.refPhone || 'телефон не указан')}</span>`
    : `<b>${esc(([...S.refs.m, ...S.refs.f].find(x => x.id === id) || {}).name || '—')}</b><br><span class="muted">${esc([(S.refsPriv.phones || {})[id], (S.refsPriv.emails || {})[id]].filter(Boolean).join(' · ') || 'телефон не указан')}</span>`);
  const acts = {
    new: `<button class="btn" onclick="A.setSt('${c.id}','check')">Связались с рекомендателем</button>`,
    check: `<button class="btn" onclick="A.setSt('${c.id}','ok')">Одобрить</button><button class="btn red" onclick="A.setSt('${c.id}','no')">Отклонить</button>`,
    ok: `<button class="btn ghost" onclick="A.setSt('${c.id}','check')">Вернуть на проверку</button>`,
    no: `<button class="btn ghost" onclick="A.setSt('${c.id}','check')">Пересмотреть</button>`,
    pause: `<button class="btn ghost" onclick="A.setSt('${c.id}','ok')">Снять с паузы</button>`
  }[c.status] || '';
  const notes = S.notes[c.id] || [];
  const row = (k, v) => v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '';
  const full = canFull(c), f = c.form || {};
  const lim = full ? '' : `<p class="mini muted" style="margin:8px 0 0">${myG() || S.me.admin ? 'Это анкета ' + (c.g === 'm' ? 'брата' : 'сестры') + ': вы видите общие сведения. Фамилию, контакты, фото и места учёбы/работы видят члены команды того же пола.' : 'Админ ещё не указал ваш пол в команде, поэтому вы видите только общие сведения.'}</p>`;
  return `<div class="card"><button class="back" onclick="A.open(null)">← Все анкеты</button>
    <div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">${esc(c.name)} ${esc(sur(c))}, ${esc(c.age)}</h2><span class="pill ${STC[c.status]}">${ST_RU[c.status]}</span></div>
    <dl class="kv" style="margin-top:12px">
      ${row('Пол', c.g === 'm' ? 'Брат' : 'Сестра')}${row('Где живёт', [...new Set([c.city, (c.form || {}).region, c.country].filter(Boolean))].join(', '))}${full ? row('Телефон', c.contact) + row('Email', c.email) : ''}
      ${row('Образование', full ? c.edu : f.eduLevel)}${row('Работа', full ? c.work : f.workSt)}${row('Положение', c.marital)}${row('Практика', c.practice)}${row('О себе', c.about)}${row('Ищет', c.want)}
      ${(c.ans || []).filter(a => full || !HIDE_ANS.includes(a.k)).map(a => row(a.k, a.v)).join('')}${row('Анкета подана', fmtDate(c.submittedAt))}
    </dl>${lim}${S.me.admin && c.delReq ? `<div class="card" style="margin:12px 0 0;border-color:#e6b7b2;background:#fdf3f1"><b>🗑 Кандидат просит удалить анкету</b> <span class="mini muted">${fmtDate(c.delReq.at)}</span><p style="margin:6px 0">Причина: ${esc(c.delReq.reason || '')}</p><button class="btn small" style="background:#b3261e" onclick="A.delCand('${c.id}')">Удалить навсегда</button></div>` : ''}${S.me.admin ? `<div class="row" style="margin-top:12px">${c.hidden ? `<span class="pill">🙈 скрыта</span><button class="btn small" onclick="A.hideCand('${c.id}', false)">Вернуть анкету</button><button class="btn small ghost" style="color:#b3261e;border-color:#e6b7b2" onclick="A.delCand('${c.id}')">Удалить навсегда</button>` : `<button class="btn small ghost" onclick="A.hideCand('${c.id}', true)">🙈 Скрыть анкету</button>`}</div>` : ''}</div>
  ${(() => { const ph = full ? (S.photos[c.id] || {}) : {}; return (ph.full || ph.face) ? `<div class="card"><h3>Фото</h3><div class="ph-team">${['full', 'face'].filter(k => ph[k]).map(k => `<a href="${ph[k]}" target="_blank"><img src="${ph[k]}" alt=""></a>`).join('')}</div></div>` : ''; })()}
  <div class="card"><h3>Рекомендатель</h3>
    ${refLines.length ? refLines.map(l => `<p style="margin:0 0 8px">${l}</p>`).join('') : '<p class="muted">—</p>'}
    <h3 style="margin-top:14px">Заметки команды</h3>
    ${notes.length ? notes.map(n => `<div class="note"><b>${esc(n.by)}:</b> ${esc(n.text)} <span class="mini muted">${fmtDate(n.at)}</span></div>`).join('') : '<p class="muted mini">Пока нет. Запишите, что сказал рекомендатель.</p>'}
    <textarea id="newnote" maxlength="2000" placeholder="Например: говорил(а) с рекомендателем, знает его 3 года..."></textarea>
    <div class="row" style="margin-top:8px"><button class="btn small ghost" onclick="A.addNote('${c.id}')">Добавить заметку</button></div>
    <div class="row" style="margin-top:16px">${acts}</div></div>`;
}
async function setSt(id, s) { await safe(() => fb.update('candidates/' + id, { status: s, statusBy: S.me.name, statusAt: fb.now() }), 'Не удалось сохранить'); toast('Статус: ' + ST_RU[s]); }
async function addNote(id) {
  const t = $('#newnote').value.trim(); if (!t) return;
  await safe(() => fb.add(`candidates/${id}/notes`, { text: t, by: S.me.name, at: fb.now() }), 'Не удалось сохранить');
  $('#newnote').value = '';
}

// ---------- Пары ----------
const prof = c => ({ name: c.name || '', age: c.age || '', city: c.city || '', country: c.country || '', edu: c.edu || '', work: c.work || '', practice: c.practice || '', about: c.about || '', want: c.want || '' });
const contactOf = c => ({ name: c.name || '', surname: c.surname || '', phone: c.contact || '', email: c.email || '' });
// ================= Подбор пар (автоматический) =================
// Сравнивает анкеты братьев и сестёр и считает совместимость от 0 до 100.
// Всё считается прямо в браузере команды — анкеты никуда не отправляются.
const MATCH_ST = ['new', 'check', 'ok'];
const low = v => String(v || '').trim().toLowerCase();
function scorePair(m, f) {
  const a = m.form || {}, b = f.form || {}, why = [], warn = [];
  let sc = 0;
  // Языки: нужен хотя бы один общий
  const langSet = x => [...(x.langs || []).map(v => optIdx('langsO', v)).filter(i => i >= 0 && i !== LANG_OTHER).map(i => I.ru.langsO[i]),
    ...String(x.langsOther || '').split(/[,;]/).map(v => v.trim()).filter(Boolean)];
  const la = langSet(a), lb = langSet(b);
  if (la.length && lb.length) {
    const common = la.filter(v => lb.some(w => low(w) === low(v)));
    if (!common.length) return null;
    sc += common.length >= 3 ? 10 : common.length === 2 ? 8 : 4;
    why.push((common.length > 1 ? 'Общие языки: ' : 'Общий язык: ') + common.join(', '));
    // «Общий язык» отмечен как важный, а общий язык только один
    const impLang = x => (x.imp || []).some(v => optIdx('impO', v) === 5);
    if (common.length === 1 && (impLang(a) || impLang(b))) { sc -= 4; warn.push('Для кого-то важен общий язык, а общий только один'); }
    if (common.length >= 2 && (impLang(a) || impLang(b))) sc += 2;
  } else warn.push('Не указаны языки');
  // Национальность
  const nIdx = v => { const i = optIdx('nationO', v); return i >= 0 && i < 8 ? 'n' + i : low(v); };
  const na = nIdx(a.nation), nb = nIdx(b.nation);
  if (na && nb && na !== nb) {
    const ia = optIdx('interNatO', a.interNat), ib = optIdx('interNatO', b.interNat);
    if (ia === 1 || ib === 1) return null;
    if (ia === 2 || ib === 2) warn.push('Разные национальности, кто-то ответил «возможно»');
    else why.push('Разные национальности — оба готовы');
  } else if (na && na === nb) { sc += 5; why.push('Одна национальность'); }
  else sc += 3;
  // Возраст: каждый в желаемом диапазоне другого
  const ageFit = (who, pref) => {
    const min = +pref.pAgeMin || 0, max = +pref.pAgeMax || 99, x = +who.age || 0;
    if (!x) return 7;
    if (x >= min && x <= max) return 15;
    if (x >= min - 2 && x <= max + 2) return 6;
    return -1;
  };
  const fa = ageFit(f, a), fb2 = ageFit(m, b);
  if (fa < 0 || fb2 < 0) return null;
  sc += fa + fb2;
  if (fa === 15 && fb2 === 15) why.push('Возраст подходит обоим'); else warn.push('Возраст чуть вне желаемого');
  // Где жить
  const sameCountry = a.cCode && b.cCode ? a.cCode === b.cCode : (optIdx('countryO', m.country) >= 0 ? optIdx('countryO', m.country) === optIdx('countryO', f.country) : low(m.country) === low(f.country));
  const sameCity = sameCountry && low(m.city) === low(f.city) && !!m.city;
  const locFit = pref => { const i = optIdx('locO', pref.loc); if (i === 2 || i === 3 || i < 0) return 10; if (i === 1) return sameCountry ? 10 : 0; return sameCity ? 10 : (sameCountry ? 4 : 0); };
  const l1 = locFit(a), l2 = locFit(b); sc += l1 + l2;
  if (sameCity) why.push('Один город: ' + (m.city || '')); else if (sameCountry) why.push('Одна страна: ' + (m.country || ''));
  if (l1 === 0 || l2 === 0) warn.push('Кто-то хочет супруга из своего города/страны');
  const mv1 = optIdx('moveO', a.move), mv2 = optIdx('moveO', b.move);
  if (!sameCity) {
    if (mv1 === 1 && mv2 === 1) { sc -= 15; warn.push('Живут в разных местах, и оба не хотят переезжать'); }
    else if (mv1 === 0 || mv2 === 0) why.push((mv1 === 0 && mv2 === 0 ? 'Оба' : (mv1 === 0 ? 'Брат' : 'Сестра')) + ' готов(а) к переезду');
  }
  // Религиозная практика
  const pa = optIdx('prayerO', a.prayer), pb = optIdx('prayerO', b.prayer);
  if (pa >= 0 && pb >= 0) { const d = Math.abs(pa - pb); sc += d === 0 ? 15 : d === 1 ? 8 : 0; if (d === 0) why.push('Одинаково читают намаз'); if (d >= 2) warn.push('Разный уровень практики (намаз)'); }
  else sc += 7;
  const qa = optIdx('quranO', a.quran), qb = optIdx('quranO', b.quran); if (qa >= 0 && qa === qb) sc += 5;
  // Образование
  const eduOk = (pref, other) => { const i = optIdx('pEduO', pref.pEdu); const e = optIdx('edu', other.eduLevel); if (i === 2) return e >= 3 && e <= 5 ? 5 : 0; return 5; };
  const e1 = eduOk(a, b), e2 = eduOk(b, a); sc += e1 + e2; if (!e1 || !e2) warn.push('Не совпадает желаемое образование');
  // Когда никах
  const wa = optIdx('whenO', a.when), wb = optIdx('whenO', b.when);
  if (wa >= 0 && wb >= 0) { const d = Math.abs(wa - wb); sc += d === 0 ? 10 : d === 1 ? 5 : 0; if (d === 0) why.push('Одинаковые планы по срокам никаха'); if (d === 2) warn.push('Разные сроки никаха'); }
  else sc += 5;
  // Хиджаб: пожелание брата и ответ сестры
  const ph = optIdx('pHijabO', a.pHijab), hj = optIdx('hijabO', b.hijab);
  if (ph === 0 && hj === 2) { sc -= 10; warn.push('Он хочет жену в хиджабе, она не собирается носить'); }
  else if (ph === 1 && hj === 0) { sc -= 10; warn.push('Он хочет жену без хиджаба, она носит хиджаб'); }
  else if (ph === 0 && hj === 0) why.push('Он хочет жену в хиджабе — она носит');
  // Работа жены после никаха
  const ww = optIdx('wifeWorkO', a.wifeWork), wf = optIdx('workAfterO', b.workAfter);
  if ((ww === 1 && wf === 0) || (ww === 2 && wf === 1)) { sc -= 10; warn.push(ww === 1 ? 'Он хочет, чтобы жена была дома, она хочет работать' : 'Он хочет, чтобы жена работала, она не хочет'); }
  else if (ww >= 0 && wf >= 0 && (ww === 0 || (ww === 1 && wf === 1) || (ww === 2 && wf === 0))) why.push('Совпадают взгляды на работу жены');
  // Курение / алкоголь
  const sa = optIdx('smokeO', a.smoke), sb = optIdx('smokeO', b.smoke);
  if (sa >= 0 && sb >= 0 && sa !== sb && (sa === 0 || sb === 0)) { sc -= 10; warn.push('Один не курит и не пьёт, другой — да или иногда'); }
  else if (sa === 0 && sb === 0) why.push('Оба не курят и не пьют');
  // Был в браке / есть дети — готов ли другой
  const prevOf = (c, f2) => { const mi = Math.max(optIdx('maritalM', f2.marital), optIdx('maritalF', f2.marital)); return mi > 0 || optIdx('yesno', f2.kids) === 1; };
  if ((prevOf(m, a) && optIdx('pPrevO', b.pPrev) === 1) || (prevOf(f, b) && optIdx('pPrevO', a.pPrev) === 1)) return null;
  if ((prevOf(m, a) && optIdx('pPrevO', b.pPrev) === 2) || (prevOf(f, b) && optIdx('pPrevO', a.pPrev) === 2)) warn.push('Был(а) в браке или есть дети — другой ответил «возможно»');
  // Семейное положение
  const ma = optIdx('maritalM', a.marital) >= 0 ? optIdx('maritalM', a.marital) : optIdx('maritalF', a.marital);
  const mb = optIdx('maritalF', b.marital) >= 0 ? optIdx('maritalF', b.marital) : optIdx('maritalM', b.marital);
  if (ma >= 0 && mb >= 0 && (ma === 0) === (mb === 0)) sc += 5; else if (ma >= 0 && mb >= 0) warn.push('Разное семейное положение');
  return { score: Math.max(0, Math.min(100, Math.round(sc))), why, warn };
}
let matchShowAll = false;
function matchV() {
  const teamIds = new Set(S.team.map(t => t.id));
  const pool = S.cands.filter(c => MATCH_ST.includes(c.status) && !teamIds.has(c.id) && !c.hidden);
  const men = pool.filter(c => c.g === 'm'), women = pool.filter(c => c.g === 'f');
  const paired = new Set(S.pairs.map(p => p.m + '|' + p.f));
  const res = [];
  for (const m of men) for (const f of women) { if (paired.has(m.id + '|' + f.id)) continue; const r = scorePair(m, f); if (r) res.push({ m, f, ...r }); }
  res.sort((x, y) => y.score - x.score);
  const list = matchShowAll ? res : res.filter(r => r.score >= 50).slice(0, 30);
  const who = c => `<b>${esc((c.name + ' ' + sur(c)).trim())}</b>, ${esc(c.age)} · ${esc([c.city, c.country].filter(Boolean).join(', '))} <span class="pill ${STC[c.status]}">${ST_RU[c.status]}</span>
    <button class="btn small ghost" style="margin-left:6px" onclick="A.matchOpen('${c.id}')">Анкета</button>`;
  return `<div class="card"><h3>🤖 Подбор пар</h3>
    <p class="mini muted">Система сравнивает анкеты (возраст, город, намаз, языки, национальность, образование, сроки) и показывает самые подходящие пары. Чем больше общих языков, тем выше совместимость; без общего языка пару не предложит. Это только подсказка: откройте анкеты, обсудите с командой и решите сами. Анкеты никуда не отправляются — всё считается на этой странице.</p>
    <p class="mini">Братьев: <b>${men.length}</b> · Сестёр: <b>${women.length}</b> · Подходящих вариантов: <b>${res.length}</b></p>
    <label class="mini" style="display:flex;gap:8px;align-items:center;font-weight:400;cursor:pointer"><input type="checkbox" style="width:auto;margin:0" ${matchShowAll ? 'checked' : ''} onchange="A.matchAll(this.checked)"> Показать все варианты, даже слабые</label></div>
  ${list.length ? list.map(r => `<div class="card">
    <div class="row" style="justify-content:space-between;align-items:center"><span class="pill ${r.score >= 75 ? 'p-ok' : r.score >= 55 ? 'p-check' : 'p-new'}" style="font-size:15px">${r.score}% совместимость</span></div>
    <div style="margin-top:10px">👨 ${who(r.m)}</div><div style="margin-top:6px">🧕 ${who(r.f)}</div>
    ${r.why.length ? `<p class="mini" style="margin:10px 0 0;color:var(--green,#4a7a4a)">✓ ${r.why.map(esc).join(' · ')}</p>` : ''}
    ${r.warn.length ? `<p class="mini" style="margin:4px 0 0;color:var(--red)">! ${r.warn.map(esc).join(' · ')}</p>` : ''}
    <div class="row" style="margin-top:12px">${r.m.status === 'ok' && r.f.status === 'ok' ? `<button class="btn small gold" onclick="A.matchPair('${r.m.id}','${r.f.id}')">Предложить эту пару</button>` : '<span class="mini muted">Чтобы предложить пару, сначала одобрите обе анкеты.</span>'}</div>
  </div>`).join('') : `<div class="card"><p class="muted">${pool.length ? 'Пока нет подходящих пар. Попробуйте «Показать все варианты».' : 'Пока нет анкет для подбора.'}</p></div>`}`;
}

function pairsV() {
  const okM = S.cands.filter(c => c.g === 'm' && c.status === 'ok' && !c.hidden), okF = S.cands.filter(c => c.g === 'f' && c.status === 'ok' && !c.hidden);
  const opt = (arr, k) => `<option value="">— выбрать —</option>` + arr.map(c => `<option value="${c.id}" ${pairDraft[k] === c.id ? 'selected' : ''}>${esc(c.name)} ${esc(sur(c))}, ${esc(c.age)} · ${esc(c.city)}</option>`).join('');
  const preview = id => { const c = S.cands.find(x => x.id === id); return c ? `<div class="mini muted" style="margin-top:6px">${esc(c.edu)} · ${esc(c.work)}<br>${esc(c.practice)}<br><i>Ищет:</i> ${esc(c.want)}</div>` : ''; };
  return `<div class="card"><h3>Предложить пару</h3>
    <p class="muted mini">Здесь только одобренные анкеты. После «Предложить» оба кандидата увидят друг друга в кабинете (без фамилии и контактов) и смогут ответить.</p>
    <div class="grid2">
      <div><label>Брат</label><select onchange="A.pairDraft('m',this.value)">${opt(okM, 'm')}</select>${preview(pairDraft.m)}</div>
      <div><label>Сестра</label><select onchange="A.pairDraft('f',this.value)">${opt(okF, 'f')}</select>${preview(pairDraft.f)}</div>
    </div>
    <div class="row" style="margin-top:14px"><button class="btn gold" ${pairDraft.m && pairDraft.f ? '' : 'disabled'} onclick="A.makePair()">Предложить пару</button></div></div>
  ${[...S.pairs].sort(byNewest).map(pairCard).join('') || '<p class="muted">Пар пока нет</p>'}`;
}
async function makePair() {
  const m = S.cands.find(c => c.id === pairDraft.m), f = S.cands.find(c => c.id === pairDraft.f);
  if (!m || !f) return;
  const id = fb.newId('pairs');
  await safe(() => fb.batch([
    { op: 'set', path: 'pairs/' + id, data: { m: m.id, f: f.id, profM: prof(m), profF: prof(f), askM: null, askF: null, stage: 'asking', result: null, by: S.me.name, createdAt: fb.now() } },
    { op: 'set', path: 'pairContacts/' + id, data: { m: contactOf(m), f: contactOf(f) } }
  ]), 'Не удалось создать пару');
  pairDraft = { m: '', f: '' }; toast('Пара предложена'); render();
}
function pairCard(p) {
  const mn = (p.profM || {}).name, fn = (p.profF || {}).name;
  const both = p.askM === 'yes' && p.askF === 'yes', refused = p.askM === 'no' || p.askF === 'no';
  const ans = v => v === 'yes' ? 'согласен(на)' : v === 'no' ? 'отказ' : 'ждём ответа';
  const steps = [
    ['Пара предложена', true], [`${esc(mn)}: ${ans(p.askM)}`, !!p.askM], [`${esc(fn)}: ${ans(p.askF)}`, !!p.askF],
    ['Познакомили', p.stage === 'introduced' || p.stage === 'done'], ['Итог' + (p.result ? ' — ' + esc(p.result) : ''), p.stage === 'done']
  ];
  let act = '';
  if (p.stage === 'done') act = '';
  else if (refused) act = `<button class="btn small ghost" onclick="A.closePair('${p.id}','отказ')">Закрыть пару</button>`;
  else if (!both) act = [['askM', mn], ['askF', fn]].filter(([k]) => !p[k]).map(([k, n]) => `<button class="btn small ghost" onclick="A.teamAsk('${p.id}','${k}','yes')">${esc(n)}: да</button><button class="btn small ghost" onclick="A.teamAsk('${p.id}','${k}','no')">${esc(n)}: нет</button>`).join('');
  else if (p.stage === 'asking') act = `<button class="btn small" onclick="A.introduce('${p.id}')">Познакомили (анкеты на паузу)</button>`;
  else act = `<button class="btn small" onclick="A.closePair('${p.id}','никах 🎉')">Решили пожениться</button><button class="btn small ghost" onclick="A.closePair('${p.id}','не подошли')">Не подошли</button>`;
  return `<div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">${esc(mn)} & ${esc(fn)}</h3><span class="mini muted">предложил(а): ${esc(p.by)} · ${fmtDate(p.createdAt)}</span></div>
    <ul class="timeline">${steps.map(([t, d]) => `<li class="${d ? 'done' : ''}">${t}</li>`).join('')}</ul>
    ${both && p.stage === 'asking' ? '<div class="lock" style="margin:8px 0">Оба согласны — контакты уже открылись им в кабинете. Свяжитесь с обоими и познакомьте.</div>' : ''}
    ${refused && p.stage !== 'done' ? '<div class="note" style="margin:8px 0">Одна сторона отказалась. Второй стороне сообщите мягко.</div>' : ''}
    <div class="row" style="margin-top:8px">${act}</div></div>`;
}
async function teamAsk(id, k, v) { await safe(() => fb.update('pairs/' + id, { [k]: v }), 'Не удалось сохранить'); }
async function introduce(id) {
  const p = S.pairs.find(x => x.id === id);
  await safe(() => fb.batch([
    { op: 'update', path: 'pairs/' + id, data: { stage: 'introduced' } },
    { op: 'update', path: 'candidates/' + p.m, data: { status: 'pause', statusBy: S.me.name, statusAt: fb.now() } },
    { op: 'update', path: 'candidates/' + p.f, data: { status: 'pause', statusBy: S.me.name, statusAt: fb.now() } }
  ]), 'Не удалось сохранить');
}
async function closePair(id, result) {
  const p = S.pairs.find(x => x.id === id);
  const ops = [{ op: 'update', path: 'pairs/' + id, data: { stage: 'done', result } }];
  if (result !== 'никах 🎉' && p.stage === 'introduced') {
    ops.push({ op: 'update', path: 'candidates/' + p.m, data: { status: 'ok' } }, { op: 'update', path: 'candidates/' + p.f, data: { status: 'ok' } });
  }
  await safe(() => fb.batch(ops), 'Не удалось сохранить');
}

// ---------- Рекомендатели ----------
function refsV() {
  const col = g => `<div class="card"><h3>${g === 'm' ? 'Для братьев' : 'Для сестёр'}</h3>
    ${(S.refs[g] || []).map(r => `<div class="row" style="justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding:8px 0">
      <div><b>${esc(r.name)}</b> <span class="mini muted">${esc(r.city || '')}</span><div class="mini">${esc([(S.refsPriv.phones || {})[r.id], (S.refsPriv.emails || {})[r.id]].filter(Boolean).join(' · '))}</div></div>
      <button class="btn small ghost" onclick="A.delRef('${g}','${r.id}')">Удалить</button></div>`).join('') || '<p class="muted mini">Пока никого</p>'}</div>`;
  return `<div class="card"><h3>Добавить рекомендателя</h3>
    <p class="mini muted">Кандидаты видят только имя. Телефон и email видит только команда. На email приходит уведомление, когда кандидат выбирает этого рекомендателя.</p>
    <div class="grid2"><div><label>Имя</label><input id="rf_name" maxlength="80" placeholder="Например: Азамат ага"></div><div><label>Город</label><input id="rf_city" maxlength="60"></div></div>
    <div class="grid2"><div><label>Email (для уведомлений)</label><input id="rf_email" type="email" maxlength="80"></div><div></div></div>
    <div class="grid2"><div><label>Телефон</label><input id="rf_phone" maxlength="30"></div><div><label>Для кого</label><select id="rf_g"><option value="m">Для братьев</option><option value="f">Для сестёр</option></select></div></div>
    <div class="row" style="margin-top:12px"><button class="btn" onclick="A.addRef()">Добавить</button></div></div>
    <div class="grid2">${col('m')}${col('f')}</div>`;
}
async function addRef() {
  const name = $('#rf_name').value.trim(); if (!name) return toast('Укажите имя');
  const g = $('#rf_g').value, id = 'r' + Date.now().toString(36);
  const refs = { m: [...S.refs.m], f: [...S.refs.f] }; refs[g].push({ id, name, city: $('#rf_city').value.trim() });
  const phones = { ...(S.refsPriv.phones || {}), [id]: $('#rf_phone').value.trim() };
  const emails = { ...(S.refsPriv.emails || {}), [id]: $('#rf_email').value.trim().toLowerCase() };
  await safe(() => fb.batch([{ op: 'set', path: 'settings/referrers', data: refs }, { op: 'set', path: 'settings/referrersPrivate', data: { ...privData(), phones, emails } }]), 'Не удалось сохранить');
  toast('Добавлено');
}
async function delRef(g, id) {
  if (!confirm('Удалить рекомендателя?')) return;
  const refs = { m: S.refs.m.filter(r => r.id !== id), f: S.refs.f.filter(r => r.id !== id) };
  const phones = { ...(S.refsPriv.phones || {}) }; delete phones[id];
  const emails = { ...(S.refsPriv.emails || {}) }; delete emails[id];
  await safe(() => fb.batch([{ op: 'set', path: 'settings/referrers', data: refs }, { op: 'set', path: 'settings/referrersPrivate', data: { ...privData(), phones, emails } }]), 'Не удалось сохранить');
}

// ---------- Будущие кандидаты ----------
const PROS_ST = { idea: 'Ещё не говорили', talked: 'Поговорили — ждём анкету', filled: 'Анкета заполнена', no: 'Пока не готов(а)' };
function prosV() {
  const all = [...S.prospects].sort(byNewest), list = all.filter(x => prosFilter === 'all' || x.g === prosFilter);
  const cnt = s => all.filter(x => x.st === s).length;
  const teamOpts = '<option>—</option>' + S.team.map(t => `<option ${t.name === S.me.name ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  return `<p class="muted mini" style="margin:0 4px 10px">Люди, которые, как мы знаем, хотят создать семью, но ещё не заполнили анкету. Список видит вся команда.</p>
  <div class="row stats"><div class="stat"><b>${cnt('idea')}</b><span>ещё не говорили</span></div><div class="stat"><b>${cnt('talked')}</b><span>ждём анкету</span></div><div class="stat"><b>${cnt('filled')}</b><span>заполнили</span></div></div>
  ${prosForm ? `<div class="card"><h3>Добавить человека</h3>
    <div class="grid2"><div><label>Имя</label><input id="pr_name" maxlength="80"></div><div><label>Брат или сестра</label><select id="pr_g"><option value="f">Сестра</option><option value="m">Брат</option></select></div></div>
    <div class="grid2"><div><label>Город</label><input id="pr_city" maxlength="60"></div><div><label>Кто поговорит</label><select id="pr_who">${teamOpts}</select></div></div>
    <label>Заметка</label><input id="pr_note" maxlength="300" placeholder="Например: учится, семья не против">
    <div class="row" style="margin-top:12px"><button class="btn" onclick="A.addPros()">Добавить</button><button class="btn ghost" onclick="A.prosForm(false)">Отмена</button></div></div>`
    : `<div class="row" style="margin-bottom:10px"><button class="btn" onclick="A.prosForm(true)">+ Добавить человека</button></div>`}
  <div class="tabs">${[['all', 'Все'], ['f', 'Сёстры'], ['m', 'Братья']].map(([k, t]) => `<button class="tab ${prosFilter === k ? 'on' : ''}" onclick="A.prosFilter('${k}')">${t}</button>`).join('')}</div>
  <div class="card list">${list.length ? list.map(x => `<div class="item" style="cursor:default;align-items:flex-start"><div style="flex:1;min-width:0">
    <b>${esc(x.name)}</b> <span class="mini muted">· ${x.g === 'm' ? 'брат' : 'сестра'}${x.city ? ' · ' + esc(x.city) : ''}</span>
    <div class="mini muted">Поговорит: ${esc(x.who || '—')}</div>${x.note ? `<div class="mini">${esc(x.note)}</div>` : ''}
    <div class="row" style="margin-top:6px"><select style="width:auto;flex:1;padding:4px 8px;font-size:13px" onchange="A.setPros('${x.id}',this.value)">${Object.entries(PROS_ST).map(([k, v]) => `<option value="${k}" ${x.st === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
    <button class="btn small ghost" onclick="A.delPros('${x.id}')">Удалить</button></div></div></div>`).join('') : '<p class="muted">Пока никого</p>'}</div>`;
}
async function addPros() {
  const n = $('#pr_name').value.trim(); if (!n) return toast('Укажите имя');
  await safe(() => fb.add('prospects', { name: n, g: $('#pr_g').value, city: $('#pr_city').value.trim(), who: $('#pr_who').value, st: 'idea', note: $('#pr_note').value.trim(), createdAt: fb.now() }), 'Не удалось сохранить');
  prosForm = false; render();
}
const setPros = (id, s) => safe(() => fb.update('prospects/' + id, { st: s }), 'Не удалось сохранить');
const delPros = id => confirm('Удалить из списка?') && safe(() => fb.remove('prospects/' + id), 'Не удалось удалить');

// ---------- Семинары (команда) ----------
function semTeamV() {
  return `<div class="card"><h3>Добавить семинар</h3>
    <div class="grid2"><div><label>Тема</label><input id="s_title" maxlength="120"></div><div><label>Спикер</label><input id="s_speaker" maxlength="80"></div></div>
    <div class="grid2"><div><label>Город</label><input id="s_city" maxlength="60" placeholder="Бишкек / Чикаго / Онлайн"></div><div><label>Когда</label><input id="s_when" maxlength="60" placeholder="Например: 15 января, 18:00"></div></div>
    <label>Для кого</label><input id="s_who" maxlength="80" placeholder="Например: отдельно для братьев и сестёр">
    <label>Описание</label><input id="s_desc" maxlength="300">
    <div class="row" style="margin-top:12px"><button class="btn" onclick="A.addSem()">Добавить</button></div></div>` +
    S.seminars.map(s => { const l = S.signups.filter(x => x.seminarId === s.id); return `<div class="card"><div class="row" style="justify-content:space-between"><b>${esc(s.title)}</b><span class="pill p-check">${esc(s.city || '')}</span></div>
      <p class="mini muted" style="margin:4px 0">🎤 ${esc(s.speaker || '')} · ${esc(s.when || 'дата уточняется')} · записалось: ${l.length}</p>
      ${l.map(x => `<div class="mini">• ${esc(x.name)} — ${esc(x.contact)}</div>`).join('')}
      <button class="btn small ghost" style="margin-top:8px" onclick="A.delSem('${s.id}')">Удалить семинар</button></div>`; }).join('');
}
async function addSem() {
  const v = id => $('#' + id).value.trim(), title = v('s_title');
  if (!title) return toast('Укажите тему');
  await safe(() => fb.add('seminars', { title, speaker: v('s_speaker'), city: v('s_city'), when: v('s_when'), who: v('s_who'), desc: v('s_desc'), createdAt: fb.now() }), 'Не удалось сохранить');
  toast('Семинар добавлен');
}
const delSem = id => confirm('Удалить семинар?') && safe(() => fb.remove('seminars/' + id), 'Не удалось удалить');

// ---------- Статьи (команда) ----------
function artsTeamV() {
  return `<div class="card"><h3>Опубликовать статью</h3>
    <p class="mini muted">Статья сразу появится на сайте в разделе «Статьи». Абзацы разделяйте пустой строкой. Подзаголовок — строка, начинающаяся с «## ». Цитата (аят, хадис) — строка, начинающаяся с «> ».</p>
    <label>Заголовок</label><input id="a_title" maxlength="150">
    <label>Текст</label><textarea id="a_body" maxlength="40000" style="min-height:260px"></textarea>
    <div class="row" style="margin-top:12px"><button class="btn" onclick="A.addArt()">Опубликовать</button></div></div>` +
    S.articles.map(a => `<div class="card"><b>${esc(a.title)}</b><p class="mini muted" style="margin:4px 0">${fmtDate(a.createdAt)} · ${esc(a.by || '')}</p>
      <div class="row"><button class="btn small ghost" onclick="A.openArt('${a.id}')">Открыть на сайте</button><button class="btn small ghost" onclick="A.delArt('${a.id}')">Удалить</button></div></div>`).join('');
}
async function addArt() {
  const title = $('#a_title').value.trim(), body = $('#a_body').value.trim();
  if (!title || !body) return toast('Укажите заголовок и текст');
  await safe(() => fb.add('articles', { title, body, by: S.me.name, createdAt: fb.now() }), 'Не удалось опубликовать');
  toast('Статья опубликована');
}
const delArt = id => confirm('Удалить статью?') && safe(() => fb.remove('articles/' + id), 'Не удалось удалить');

// ---------- Книги (команда) ----------
function booksTeamV() {
  return `<div class="card"><h3>Добавить книгу</h3>
    <div class="grid2"><div><label>Название</label><input id="b_title" maxlength="120"></div><div><label>Автор</label><input id="b_author" maxlength="120"></div></div>
    <div class="grid2"><div><label>Для кого</label><select id="b_for"><option value="all">Для всех</option><option value="pre">Перед никахом</option><option value="married">Уже в браке</option></select></div>
    <div><label>Язык</label><input id="b_lang" maxlength="40" placeholder="Турецкий / русский / кыргызский"></div></div>
    <label>Пара слов о книге</label><input id="b_note" maxlength="300">
    <label>Ссылка, где купить (необязательно)</label><input id="b_url" maxlength="300" placeholder="https://...">
    <div class="row" style="margin-top:12px"><button class="btn" onclick="A.addBook()">Добавить</button></div>
    <p class="mini muted" style="margin:10px 0 0">Обложку можно загрузить фото с телефона — кнопка под каждой книгой.</p></div>
  <div class="books">${sortBooks(S.books).map(b => bookRow(b, true)).join('')}</div>`;
}
const COLORS = ['#1f4d43', '#8a5a2b', '#7a5c42', '#7a4a3a', '#6b6a3a'];
async function addBook() {
  const v = id => $('#' + id).value.trim(), title = v('b_title'), author = v('b_author');
  if (!title || !author) return toast('Укажите название и автора');
  await safe(() => fb.add('books', { title, author, for: $('#b_for').value, lang: v('b_lang'), note: v('b_note'), url: v('b_url'), color: COLORS[S.books.length % COLORS.length], order: 50 + S.books.length, createdAt: fb.now() }), 'Не удалось сохранить');
  toast('Книга добавлена');
}
const delBook = id => confirm('Удалить книгу?') && safe(() => fb.remove('books/' + id), 'Не удалось удалить');
function setCover(id, input) {
  const f = input.files && input.files[0]; if (!f) return;
  const img = new Image(), rd = new FileReader();
  rd.onload = () => {
    img.onload = async () => {
      const c = document.createElement('canvas'), w = 300, h = Math.round(img.height * w / img.width);
      c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
      await safe(() => fb.update('books/' + id, { img: c.toDataURL('image/jpeg', 0.78) }), 'Не удалось загрузить');
      toast('Обложка загружена');
    };
    img.src = rd.result;
  };
  rd.readAsDataURL(f);
}

// ---------- Админ: команда ----------
let adminBusy = false;
function adminV() {
  const members = [...S.team].sort((a, b) => (b.admin === true) - (a.admin === true) || String(a.name).localeCompare(String(b.name)));
  return `<div class="card"><h3>Команда (${members.length})</h3>
    <p class="mini muted">Эту вкладку видите только вы. Укажите пол каждого члена команды: полную анкету (фамилия, контакты, фото, места учёбы и работы) он увидит только у кандидатов своего пола, у остальных — общие сведения. Вы как админ видите всё.</p>
    ${members.map(m => `<div class="row" style="justify-content:space-between;align-items:center;border-top:1px solid var(--line);padding:10px 0">
      <div><b>${esc(m.name)}</b> ${m.admin ? '<span class="pill p-ok">админ</span>' : ''}
        <select class="g-sel" onchange="A.setTeamG('${m.id}', this.value)" style="width:auto;display:inline-block;padding:4px 8px;margin-left:6px"><option value="" ${!((S.refsPriv.teamG || {})[m.id]) ? 'selected' : ''}>пол?</option><option value="m" ${(S.refsPriv.teamG || {})[m.id] === 'm' ? 'selected' : ''}>брат</option><option value="f" ${(S.refsPriv.teamG || {})[m.id] === 'f' ? 'selected' : ''}>сестра</option></select><div class="mini muted">${esc(m.email || '')}${m.addedBy ? ' · добавил(а) ' + esc(m.addedBy) : ''}${m.addedAt ? ' · ' + fmtDate(m.addedAt) : ''}</div></div>
      ${m.id === S.me.uid || m.admin ? '' : `<button class="btn small ghost" onclick="A.removeMember('${m.id}')">Убрать из команды</button>`}</div>`).join('')}</div>
  <div class="card"><h3>Зарегистрировать члена команды</h3>
    <p class="mini muted">Введите имя и email. Человеку придёт письмо со ссылкой — по ней он сам задаст пароль, а потом войдёт через «Вход для команды». Анкету кандидата заполнять не нужно.</p>
    <label>Имя</label><input id="adm_name" maxlength="60" placeholder="Например: Айдай эже">
    <label>Email</label><input id="adm_email" type="email" placeholder="name@gmail.com">
    <label>Пол</label><select id="adm_g"><option value="">— выбрать —</option><option value="f">Сестра</option><option value="m">Брат</option></select>
    <div class="row" style="margin-top:12px"><button class="btn" ${adminBusy ? 'disabled' : ''} onclick="A.addMember()">${adminBusy ? 'Создаём…' : 'Зарегистрировать'}</button></div>
  </div>`;
}
async function addMember() {
  if (adminBusy) return;
  const name = ($('#adm_name').value || '').trim();
  const email = ($('#adm_email').value || '').trim().toLowerCase();
  if (!name) return toast('Укажите имя');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast('Проверьте email');
  const g = $('#adm_g').value; if (!g) return toast('Укажите пол');
  if (S.team.some(m => (m.email || '').toLowerCase() === email)) return toast('Этот человек уже в команде');
  const data = { name, email, addedBy: S.me.name, addedAt: fb.now() };
  // Если человек уже зарегистрировался сам как кандидат — просто переводим его в команду
  const cand = S.cands.find(c => (c.email || '').toLowerCase() === email);
  if (cand) {
    if (cand.status !== 'draft' && !confirm(`${email} уже заполнил(а) анкету кандидата. Перевести в команду? Анкета перестанет показываться в списке.`)) return;
    const ops = [{ op: 'set', path: 'team/' + cand.id, data }];
    if (cand.status === 'draft') ops.push({ op: 'delete', path: 'candidates/' + cand.id });
    await safe(() => fb.batch(ops), 'Не удалось добавить');
    await setTeamG(cand.id, g, true);
    toast(name + ' теперь в команде'); render(); return;
  }
  adminBusy = true; render();
  try {
    const uid = await fb.createAccountFor(email, LANG === 'tr' ? 'tr' : 'ru');
    await fb.set('team/' + uid, data);
    await setTeamG(uid, g, true);
    toast(`Готово! ${name} получит письмо на ${email}, чтобы задать пароль.`);
  } catch (e) {
    console.error(e);
    const c = e && e.code;
    toast(c === 'auth/email-already-in-use' ? 'Этот email уже зарегистрирован на сайте. Попросите человека написать вам — добавим вручную.'
      : c === 'auth/invalid-email' ? 'Неверный email' : 'Не удалось зарегистрировать: ' + (c || e.message));
  } finally { adminBusy = false; render(); }
}
const privData = () => { const { id, ...r } = S.refsPriv || {}; return r; };
async function setTeamG(id, g, quiet) {
  const teamG = { ...((S.refsPriv || {}).teamG || {}) }; if (g) teamG[id] = g; else delete teamG[id];
  S.refsPriv = { ...S.refsPriv, teamG };
  await safe(() => fb.set('settings/referrersPrivate', privData()), 'Не удалось сохранить');
  if (!quiet) toast('Сохранено');
}
async function removeMember(id) {
  const m = S.team.find(x => x.id === id); if (!m) return;
  if (!confirm(`Убрать ${m.name} из команды? Аккаунт останется, но доступа к панели команды больше не будет.`)) return;
  await safe(() => fb.remove('team/' + id), 'Не удалось убрать');
  toast('Убрано из команды');
}

// ---------- Пригласить ----------
function inviteV() {
  const msg = `Ассаламу алейкум! Мы запустили «Nasibim» — платформу для никаха среди практикующих мусульман. Анкеты никто не видит, пары подбирает команда, и каждый приходит по рекомендации знакомого. Если вы ищете спутника жизни — заполните анкету: ${location.origin}`;
  return `<div class="card"><h3>Пригласить неженатых знакомых</h3>
    <p class="muted mini">Скопируйте сообщение и отправьте в WhatsApp или Telegram.</p>
    <textarea id="inv" style="min-height:140px">${esc(msg)}</textarea>
    <div class="row" style="margin-top:8px"><button class="btn" onclick="A.copyText(document.getElementById('inv').value)">Скопировать</button></div></div>`;
}

// ---------- Стартовые данные ----------
async function seed() {
  if (!confirm('Добавить стартовые книги, семинары и список будущих кандидатов?')) return;
  const books = [
    { title: 'Evlilik Ahlakı', sub: 'Muhteşem Ahlak 1', author: 'Muhammed Emin Yıldırım', pub: 'Siyer Yayınları · 180 стр.', for: 'all', lang: 'Турецкий', note: 'Как построить брак и сберечь семью: помолвка, первые месяцы, отношения с родственниками, качества хорошего супруга.', url: 'https://www.siyerkitap.com/urun/evlilik-ahlaki-muhtesem-ahlak-1-muhammed-emin-yildirim-9786057558527', cover: 'covers/b1.jpg', order: 1 },
    { title: 'Alaylısından Evlilik Rehberi', sub: 'MÖ — Mürüvvetten Önce', author: 'Kerime ve Abdullah Sak', pub: 'Hayat', for: 'pre', lang: 'Турецкий', note: 'Часть 1 — для тех, кто готовится к никаху.', url: 'https://www.kitapyurdu.com/kitap/alaylisindan-evlilik-rehberi--mo-muruvvetten-once/737806.html', cover: 'covers/b2.jpg', order: 2 },
    { title: 'Alaylısından Evlilik Rehberi', sub: 'MS — Mürüvvetten Sonra', author: 'Kerime ve Abdullah Sak', pub: 'Hayat', for: 'married', lang: 'Турецкий', note: 'Часть 2 — для тех, кто уже в браке.', url: 'https://www.kitapyurdu.com/kitap/alaylisindan-evlilik-rehberi--ms-muruvvetten-sonra/737807.html', cover: 'covers/b3.jpg', order: 3 },
    { title: 'Самые счастливые супруги в мире', author: 'Абдуррахман ибн Атауллах аль-Мухаммади', pub: 'ИД Hikma', for: 'all', lang: 'Русский', note: 'Книга о счастливой семейной жизни в Исламе — для тех, кто готовится к никаху, и для супругов.', cover: 'covers/b4.jpg', order: 4 },
    { title: 'Пять языков любви', author: 'Гэри Чепмен', for: 'all', lang: 'Русский', note: 'Как понять, на каком «языке» супруг выражает и чувствует любовь, и говорить с ним на одном языке.', color: '#a5503c', order: 5 }
  ];
  const sems = [
    { speaker: 'Адина устаза', city: 'Бишкек', title: 'Никах: значение и сунна', desc: 'Почему брак — половина религии, условия никаха, махр, роль родителей.', who: 'Отдельно для братьев и сестёр' },
    { speaker: 'Идрис Айтбаев', city: 'Бишкек', title: 'Права и обязанности супругов', desc: 'Нафака, взаимное уважение, отношения с семьёй мужа и жены.', who: 'Отдельно для братьев и сестёр' },
    { speaker: 'Отец Айжаным аблы', city: 'Чикаго', title: 'Создание семьи на чужбине', desc: 'Брак в США: вера, учёба, работа, документы, родители далеко.', who: 'Отдельно для братьев и сестёр' },
    { speaker: 'Женишбек акын', city: 'Чикаго', title: 'Общение и решение конфликтов', desc: 'Как говорить о трудном, прощать, когда звать посредника.', who: 'Для кандидатов и молодых пар' },
    { speaker: 'Адина устаза', city: 'Онлайн', title: 'Для родителей', desc: 'Как поддержать сына или дочь в выборе, без давления.', who: 'Для родителей кандидатов' }
  ];
  const pros = ['Жылдыз', 'Айдай', 'Адель', 'Бема', 'Аминат', 'Адина устаза', 'Саадат хожам', 'Зейнеп', 'Айдай Мирлан кызы'];
  const ops = [
    ...books.map(b => ({ op: 'set', path: 'books/' + fb.newId('books'), data: { ...b, createdAt: fb.now() } })),
    ...sems.map(s => ({ op: 'set', path: 'seminars/' + fb.newId('seminars'), data: { ...s, when: '', createdAt: fb.now() } })),
    ...pros.map(n => ({ op: 'set', path: 'prospects/' + fb.newId('prospects'), data: { name: n, g: 'f', city: '', who: '—', st: 'idea', note: '', createdAt: fb.now() } }))
  ];
  await safe(() => fb.batch(ops), 'Не удалось заполнить');
  toast('Готово');
}

// ================= Экран настройки =================
function setupNotice() {
  return `<div class="card" style="max-width:560px;margin:40px auto"><h2>Сайт ещё не подключён к Firebase</h2>
    <p>Откройте файл <b>firebase-config.js</b> и вставьте туда настройки своего проекта Firebase. Подробно — в инструкции <b>ИНСТРУКЦИЯ.md</b>.</p></div>`;
}

// ================= Кнопки из HTML =================
window.go = go;
window.A = {
  go, setLang, logout, apply, copyText, doLogin, forgot, doSignup, su: setSu, startReg, reg: setReg, pick, prevStep, nextStep, submitReg,
  answer, cabTab: t => { cabTab = t; render(); }, semOpen: id => { semOpen = id; render(); }, semTab: k => { semTab = k; semDet = null; render(); }, semDet: id => { semDet = id; render(); }, openArt: id => { artId = id; go('art'); }, semSignup, bookFilter: k => { bookFilter = k; render(); },
  tab: k => { tab = k; openId = null; render(); }, filter: s => { filter = s; render(); }, gFilter: g => { gFilter = g; render(); }, open: id => id ? openCand(id) : (openId = null, render()),
  refT: refToggle, refsOpen: v => { refsOpen = v; }, photo: uploadPhoto, eduSet, eduAdd, eduDel, langPick, a2hsClose, a2hsInstall, phone: setPhone, bSet, bDay, bEdit: () => { reg.bOpen = true; render(); }, country: pickCountry, nat: i => { reg.nPick = i; if (i != null) unmiss('nation'); render(); }, lang: toggleLang, langsOpen: v => { langsOpen = v; }, bCountry: c => { if (c) unmiss('bCountry'); if (c !== reg.bcCode) reg.bRegion = ''; reg.bcCode = c || null; render(); }, matchAll: v => { matchShowAll = v; render(); }, matchOpen: (id) => { tab = 'cands'; openCand(id); }, matchPair: (m, f) => { pairDraft = { m, f }; tab = 'pairs'; openId = null; render(); window.scrollTo(0, 0); },
  setSt, addNote, pairDraft: (k, v) => { pairDraft[k] = v; render(); }, makePair, teamAsk, introduce, closePair,
  addRef, delRef, addPros, setPros, delPros, prosForm: v => { prosForm = v; render(); }, prosFilter: k => { prosFilter = k; render(); },
  addSem, delSem, addBook, delBook, setCover, seed,
  addMember, removeMember, setTeamG, addArt, delArt, delCand, hideCand, delReqSend, delReqCancel, delOpen: v => { delOpen = v; render(); }
};
// ---------- «Добавить на главный экран» ----------
let installEvt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
// Полоска «Нет интернета»
function netState() {
  const off = !navigator.onLine, el = $('#offline');
  el.textContent = off ? T('offlineMsg') : ''; el.classList.toggle('show', off);
}
addEventListener('offline', netState);
addEventListener('online', () => { netState(); toast(T('onlineMsg')); });
netState();
function a2hsShow() {
  const ua = navigator.userAgent, ios = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /android/i.test(ua);
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  let last = 0; try { last = +localStorage.getItem('a2hs_hide') || 0; } catch (e) {}
  if (standalone || (!ios && !android) || Date.now() - last < 7 * 864e5) return;
  const steps = ios ? T('a2hsIos') : T('a2hsAndroid');
  $('#a2hs').innerHTML = `<div class="a2hs-back" onclick="A.a2hsClose()"></div><div class="a2hs-box">
    <div class="a2hs-head"><img src="icons/icon-192.png" alt=""><div><b>${T('a2hsT')}</b><p>${T('a2hsP')}</p></div></div>
    <ol>${steps.map(x => `<li>${x}</li>`).join('')}</ol>
    <div class="row" style="justify-content:flex-end;gap:8px;margin-top:10px">
      <button class="btn ghost small" onclick="A.a2hsClose()">${T('a2hsLater')}</button>
      ${android && installEvt ? `<button class="btn small" onclick="A.a2hsInstall()">${T('a2hsInstall')}</button>` : `<button class="btn small" onclick="A.a2hsClose()">${T('a2hsOk')}</button>`}
    </div></div>`;
}
function a2hsClose() { $('#a2hs').innerHTML = ''; try { localStorage.setItem('a2hs_hide', Date.now()); } catch (e) {} }
async function a2hsInstall() { if (!installEvt) return a2hsClose(); installEvt.prompt(); try { await installEvt.userChoice; } catch (e) {} installEvt = null; a2hsClose(); }
// ---------- Первый визит: сначала выбор языка, потом «на главный экран» ----------
let firstVisit = false; try { firstVisit = !localStorage.getItem('nasibim_lang'); } catch (e) {}
function langPickShow() {
  $('#a2hs').innerHTML = `<div class="a2hs-back"></div><div class="a2hs-box lang-box">
    <div class="a2hs-head" style="justify-content:center"><img src="icons/icon-192.png" alt=""></div>
    <h3 class="center" style="margin:10px 0 4px;line-height:1.35">Тилди тандаңыз<br>Выберите язык<br>Dil seçin</h3>
    <div class="lang-btns">
      <button class="btn" onclick="A.langPick('ky')">Кыргызча</button>
      <button class="btn" onclick="A.langPick('ru')">Русский</button>
      <button class="btn" onclick="A.langPick('tr')">Türkçe</button>
    </div>
    <p class="mini muted center" style="margin:10px 0 0">Тилди каалаган убакта жогорку оң бурчтан алмаштырсаңыз болот.<br>Язык можно поменять в любое время справа вверху.<br>Dili istediğiniz zaman sağ üst köşeden değiştirebilirsiniz.</p>
  </div>`;
}
function langPick(l) {
  $('#a2hs').innerHTML = ''; setLang(l);
  const lb = $('#langbox'); if (lb) { lb.classList.add('pulse'); setTimeout(() => lb.classList.remove('pulse'), 2600); }
  setTimeout(a2hsShow, 3000);
}
if (firstVisit) setTimeout(langPickShow, 600); else setTimeout(a2hsShow, 3000);
$('#menuBtn').onclick = () => $('#nav').classList.toggle('open');

render();
boot();
