// Game Night · lokaler Quiz-Server ohne Abhängigkeiten.
// Start: node server.js   (optional: PORT=4000 node server.js)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const qrcode = require('./lib/qrcode.js');
const { createPersistence } = require('./lib/persistence.js');

const ROOT = __dirname;
const PUB = path.join(ROOT, 'public');
const DATA = process.env.GAME_NIGHT_DATA_DIR || path.join(ROOT, 'spielstand');
const PORT = parseInt(process.env.PORT || '3000', 10);

fs.mkdirSync(DATA, { recursive: true });

// ---------- Quiz laden ----------
function loadQuiz() {
  const p = require.resolve('./quiz.js');
  delete require.cache[p];
  return require('./quiz.js');
}
let QUIZ = loadQuiz();
// Das Finale wird erst angehängt, wenn die Moderation es startet (Überraschung!)
const ROUNDS = () => (S && S.finaleOn && QUIZ.finale) ? QUIZ.rounds.concat([Object.assign({ type: 'finale', title: 'ΤΟ ΜΕΓΑΛΟ ΦΙΝΑΛΕ' }, QUIZ.finale, { type: 'finale' })]) : QUIZ.rounds;

// ---------- Netzwerk ----------
function lanIP() {
  const nets = os.networkInterfaces();
  const cands = [];
  for (const name of Object.keys(nets)) {
    for (const n of nets[name] || []) {
      if (n.family !== 'IPv4' && n.family !== 4) continue;
      if (n.internal) continue;
      let score = 0;
      if (/^192\.168\./.test(n.address)) score = 3;
      else if (/^10\./.test(n.address)) score = 2;
      else if (/^172\.(1[6-9]|2\d|3[01])\./.test(n.address)) score = 1;
      if (/vEthernet|VirtualBox|VMware|docker|utun|bridge|vbox/i.test(name)) score -= 5;
      cands.push({ ip: n.address, score });
    }
  }
  cands.sort((a, b) => b.score - a.score);
  return cands.length ? cands[0].ip : 'localhost';
}
const IP = process.env.HOST_IP || lanIP();
// Online (z. B. Replit): öffentliche Adresse statt WLAN-Adresse
const PUBLIC = (process.env.PUBLIC_URL || (process.env.REPLIT_DEV_DOMAIN ? 'https://' + process.env.REPLIT_DEV_DOMAIN : '') ||
  (process.env.REPLIT_DOMAINS ? 'https://' + process.env.REPLIT_DOMAINS.split(',')[0] : '')).replace(/\/$/, '');
let BASE = PUBLIC || `http://${IP}:${PORT}`;
let ONLINE = !!PUBLIC;
function reqBase(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (!host || /^(localhost|127\.|\[?::1)/.test(host) || !/[a-z]/i.test(host.split(':')[0])) return BASE;
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  return `${proto}://${host}`;
}
function learnBase(req) {
  if (PUBLIC) return;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (!host || /^(localhost|127\.|\[?::1|\d+\.\d+\.\d+\.\d+)/.test(host) || !/[a-z]/i.test(host.split(':')[0])) return;
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const nb = `${proto}://${host}`;
  if (nb !== BASE) { BASE = nb; ONLINE = true; console.log(`  Online-Adresse erkannt: ${BASE}`); }
}

// ---------- PIN ----------
let PIN;
let persistence;

// ---------- Spielzustand ----------
const AVATARS = ['santa', 'reindeer', 'snowman', 'elf', 'ginger', 'melo', 'tree', 'gift', 'penguin', 'star'];
const COLORS = ['#e8452c', '#1f9e95', '#f2b134', '#8e5bd6', '#3a86ff', '#e85d9c', '#5fb544', '#ff8a2a', '#5ef0ff', '#d8e0ff'];

function freshState() {
  return {
    phase: 'lobby', r: 0, i: 0, cell: null,
    revealed: false, clue: 0,
    teams: [],
    ledger: {},      // teamId -> { key: punkte }
    answers: {},     // itemKey -> teamId -> { v, clue, t }
    marks: {},       // itemKey -> teamId -> true/false (Korrektur durch Moderation)
    buzz: { open: false, queue: [], out: [], winner: null, wrong: null },
    used: {},        // Kouizerolas: benutzte Felder
    cycle: { r: -1, used: [] }, // Buzzer-Durchgang: wer schon dran war
    stats: { first: {}, wrongBuzz: {} },
    awardStep: 0,
    lastJoker: null, lastPeek: null,
    timer: null,     // { end, sec }
    overlay: false,
    audio: null,     // { src, cmd, n }
    fx: null,        // { kind, n } Soundeffekt-Auslöser für die Bühne
    seq: 0
  };
}
let S = freshState();

function validSavedState(state) {
  return !!state && typeof state === 'object' && !Array.isArray(state) &&
    Number.isInteger(state.r) && state.r >= 0 &&
    Array.isArray(state.teams) &&
    !!state.ledger && typeof state.ledger === 'object' && !Array.isArray(state.ledger);
}

let saveTimer = null;
let saveQueue = Promise.resolve();
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persistCurrent().catch(e => console.error('Spielstand konnte nicht gespeichert werden:', e));
  }, 300);
}
function persistCurrent() {
  const snapshot = { pin: PIN, state: S };
  saveQueue = saveQueue.catch(() => {}).then(() => persistence.save(snapshot));
  return saveQueue;
}
async function flushSave() {
  clearTimeout(saveTimer);
  saveTimer = null;
  await persistCurrent();
}

// ---------- Helfer ----------
const round = () => {
  const rd = ROUNDS()[S.r];
  if (!rd || rd.type !== 'finale') return rd;
  const it = (rd.items || [])[S.i] || {}; const kind = it.kind === 'estimate' ? 'estimate' : 'text';
  return Object.assign({}, rd, { type: kind, isFinale: true, points: kind === 'estimate' ? (rd.estimatePoints || 2) : (rd.points || 1) });
};
function itemKey() {
  const rd = round();
  if (!rd) return 'x';
  if (rd.type === 'board') return S.cell ? `${S.r}:${S.cell.c}-${S.cell.v}` : `${S.r}:board`;
  return `${S.r}:${S.i}`;
}
function curItem() {
  const rd = round();
  if (!rd) return null;
  if (rd.type === 'board') {
    if (!S.cell) return null;
    const cat = rd.categories[S.cell.c];
    return cat && cat.items[S.cell.v];
  }
  if (rd.pick) { const k = pickOrder()[S.i]; return k === undefined ? null : rd.items[k]; }
  return rd.items[S.i];
}
// ---------- Kategorie wählen (Runde mit pick: true) ----------
function pickOrder() { S.order = S.order || {}; return (S.order[S.r] = S.order[S.r] || []); }
function pickRemaining() { const rd = round(); const o = pickOrder(); return rd.items.map((x, k) => k).filter(k => !o.includes(k)); }
function chooser() {
  const tv = teamsView(); if (!tv.length) return null;
  S.pickCount = S.pickCount || {};
  const min = Math.min(...tv.map(t => t.score));
  const low = tv.filter(t => t.score === min).sort((a, b) => (S.pickCount[a.id] || 0) - (S.pickCount[b.id] || 0));
  return low[0].id;
}
function goItem(i) { // in Wahl-Runden erst wählen lassen
  const rd = round();
  if (!rd || !rd.pick) return enter('item', S.r, i);
  const o = pickOrder();
  if (o[i] !== undefined) return enter('item', S.r, i);
  const rest = pickRemaining();
  if (rest.length <= 1) { o[i] = rest[0]; return enter('item', S.r, i); }
  S.i = i; S.picker = chooser(); enter('catpick', S.r, i); fx('whoosh');
}
function doPick(k, byTeam) {
  const rd = round(); if (S.phase !== 'catpick' || !rd || !rd.pick) return false;
  const rest = pickRemaining(); if (k === undefined || k === null) k = rest[Math.floor(Math.random() * rest.length)];
  if (!rest.includes(k)) return false;
  pickOrder()[S.i] = k;
  if (byTeam) { S.pickCount = S.pickCount || {}; S.pickCount[byTeam] = (S.pickCount[byTeam] || 0) + 1; }
  S.lastPick = { team: byTeam || null, name: rd.items[k].name, n: Date.now() };
  enter('item', S.r, S.i); return true;
}
function teamById(id) { return S.teams.find(t => t.id === id); }
// Faktor für einen Ledger-Eintrag: Joker ×2, "Letzte Chance"-Runde (double: true) ×2
function mult(t, k) {
  const r = parseInt(k, 10); let f = 1;
  if (t && t.joker !== undefined && t.joker !== null && r === t.joker) f *= 2;
  if (Number.isFinite(r) && QUIZ.rounds[r] && QUIZ.rounds[r].double && !(S.finaleOn && r >= QUIZ.rounds.length)) f *= 2;
  return f;
}
function scoreOf(id) {
  const l = S.ledger[id] || {}; const t = teamById(id);
  let sum = 0;
  for (const [k, v] of Object.entries(l)) sum += (Number(v) || 0) * mult(t, k);
  return sum;
}
function roundPoints(id, pred) {
  const l = S.ledger[id] || {}; const t = teamById(id);
  let sum = 0;
  for (const [k, v] of Object.entries(l)) { if (k === 'manual') continue; const r = parseInt(k, 10); if (!pred(r)) continue; sum += (Number(v) || 0) * mult(t, k); }
  return sum;
}
// ---------- Auszeichnungen ----------
function computeAwards() {
  if (S.finaleOn && S.main) return S.main.awards;
  const R = ROUNDS(); const out = [];
  const best = (fn, min = 1) => {
    const vals = S.teams.map(t => ({ id: t.id, v: fn(t) }));
    const max = Math.max(-Infinity, ...vals.map(x => x.v));
    if (!(max >= min)) return null;
    return { ids: vals.filter(x => x.v === max).map(x => x.id), v: max };
  };
  const add = (id, title, de, unit, res) => { if (res) out.push({ id, title, de, unit: Array.isArray(unit) ? (res.v === 1 ? unit[0] : unit[1]) : unit, teams: res.ids, value: res.v }); };
  add('fast', 'Το ταχύτερο δάχτυλο', 'Schnellster Buzzer', ['φορά πρώτοι στον buzzer', 'φορές πρώτοι στον buzzer'], best(t => S.stats.first[t.id] || 0));
  add('brave', 'Θαρραλέοι ντετέκτιβ', 'Mutigste Rater', ['σωστό με το 1ο ή 2ο στοιχείο', 'σωστά με το 1ο ή 2ο στοιχείο'], best(t => {
    let n = 0;
    for (const [key, byTeam] of Object.entries(S.answers)) {
      const r = parseInt(key, 10); if (!R[r] || R[r].type !== 'clues') continue;
      const a = byTeam[t.id]; const m = (S.marks[key] || {})[t.id];
      if (a && m === true && a.clue <= 1) n++;
    }
    return n + ((S.stats.early || {})[t.id] || 0);
  }));
  add('ear', 'Χρυσό αυτί', 'Musikalischste', ['πόντος στους μουσικούς γύρους', 'πόντοι στους μουσικούς γύρους'], best(t => roundPoints(t.id, r => R[r] && (R[r].type === 'mashup' || (R[r].type === 'buzz' && R[r].items.some(x => x.audio))))));
  add('wise', 'Εγκυκλοπαίδεια', 'Wissensriesen', ['πόντος στον Κουιζερόλα', 'πόντοι στον Κουιζερόλα'], best(t => roundPoints(t.id, r => R[r] && R[r].type === 'confidence')));
  add('joker', 'Μάγοι του Τζόκερ', 'Joker-Profis', ['πόντος μπόνους από τον Τζόκερ', 'πόντοι μπόνους από τον Τζόκερ'], best(t => {
    if (t.joker === undefined || t.joker === null) return 0;
    const l = S.ledger[t.id] || {}; let s2 = 0; for (const [k, v] of Object.entries(l)) if (k.startsWith(t.joker + ':')) s2 += Number(v) || 0; return s2;
  }));
  add('unlucky', 'Γκαντέμηδες της βραδιάς', 'Pechvögel', ['λάθος', 'λάθη'], best(t => {
    let n = S.stats.wrongBuzz[t.id] || 0;
    for (const byTeam of Object.values(S.marks)) { const m = byTeam[t.id]; if (m === false) n++; else if (m && typeof m === 'object') n += Object.values(m).filter(x => x === false).length; }
    return n;
  }));
  return out;
}
function setPts(teamId, key, pts) {
  S.ledger[teamId] = S.ledger[teamId] || {};
  if (pts === null || pts === undefined) delete S.ledger[teamId][key];
  else S.ledger[teamId][key] = pts;
}
function fx(kind) { S.fx = { kind, n: Date.now() + Math.random() }; }
function hash(str) { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function shuffledIdx(n, seed) {
  const a = [...Array(n).keys()];
  let s = seed || 1;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  for (let k = n - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
  if (a.every((v, k) => v === k) && n > 1) [a[0], a[1]] = [a[1], a[0]];
  return a;
}
function mediaOk(rel) {
  if (!rel) return false;
  const p = path.join(PUB, 'media', rel);
  if (!p.startsWith(path.join(PUB, 'media'))) return false;
  try { return fs.statSync(p).isFile(); } catch (e) { return false; }
}

// Antwortvergleich: Akzente weg, Griechisch in lateinische Umschrift, kleine Tippfehler erlaubt.
const GR = [['ου', 'u'], ['μπ', 'b'], ['ντ', 'd'], ['γκ', 'g'], ['γγ', 'g'], ['τσ', 'ts'], ['τζ', 'tz'], ['ει', 'i'], ['οι', 'i'], ['αι', 'e'], ['αυ', 'av'], ['ευ', 'ev'],
  ['α', 'a'], ['β', 'v'], ['γ', 'g'], ['δ', 'd'], ['ε', 'e'], ['ζ', 'z'], ['η', 'i'], ['θ', 'th'], ['ι', 'i'], ['κ', 'k'], ['λ', 'l'], ['μ', 'm'], ['ν', 'n'], ['ξ', 'x'], ['ο', 'o'], ['π', 'p'], ['ρ', 'r'], ['σ', 's'], ['ς', 's'], ['τ', 't'], ['υ', 'i'], ['φ', 'f'], ['χ', 'ch'], ['ψ', 'ps'], ['ω', 'o']];
function norm(s) {
  s = String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  s = s.replace(/ß/g, 'ss');
  s = s.replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^(ο|η|το|οι|τα|του|της|στη|στο|στην|the|der|die|das|den|la|le|el|il) /, '');
  for (const [g, l] of GR) s = s.split(g).join(l);
  s = s.replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/c/g, 'k').replace(/y/g, 'i').replace(/w/g, 'v').replace(/oo|ou/g, 'u').replace(/ee/g, 'i').replace(/j/g, 'g').replace(/ae/g, 'e').replace(/oe/g, 'e').replace(/ue/g, 'u').replace(/h(?!$)/g, (m, o, str) => (o > 0 && /[tcsp]/.test(str[o - 1])) ? m : '');
  s = s.replace(/(.)\1+/g, '$1').replace(/ /g, '');
  return s;
}
function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = [...Array(n + 1).keys()];
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
function autoCorrect(given, item) {
  if (given === undefined || given === null || String(given).trim() === '') return false;
  const g = norm(given);
  if (!g) return false;
  const options = [item.a, ...(item.accept || [])].filter(Boolean);
  for (const o of options) {
    const t = norm(o);
    if (!t) continue;
    if (/^\d+$/.test(t) || /^\d+$/.test(g)) { if (t.replace(/\D/g, '') === g.replace(/\D/g, '')) return true; continue; }
    if (g === t) return true;
    const tol = t.length <= 6 ? 0 : t.length <= 10 ? 1 : 2;
    if (lev(g, t) <= tol) return true;
    if (t.length >= 5 && g.length >= 4 && (t.includes(g) && g.length >= t.length * 0.6)) return true;
    if (g.length >= 5 && g.includes(t) && t.length >= 5) return true;
  }
  return false;
}

// Automatische Vorschläge (nur Hilfe für die Moderation)
function songMatch(given, songs, field) {
  return songs.some(sg => autoCorrect(given, { a: sg[field], accept: sg[field + 'Accept'] || [] }));
}
function suggestion(rd, it, a) {
  if (!a) return null;
  switch (rd.type) {
    case 'text': case 'clues': return autoCorrect(a.v, it);
    case 'confidence': return it.items.map((q, k) => autoCorrect((a.v.answers || [])[k], q));
    case 'mashup': return (a.v.songs || []).map(x => ({ t: !!(x.t && songMatch(x.t, it.songs, 't')), i: !!(x.i && songMatch(x.i, it.songs, 'i')) }));
    case 'ab': return a.v === it.correct;
    case 'tf': return a.v === (it.a ? 'T' : 'F');
    case 'order': return orderCorrectCount(a.v);
    case 'estimate': { const best = bestDiff(it); return best !== null && Math.abs(a.v - Number(it.a)) === best; }
  }
  return null;
}
function bestDiff(it) {
  const ans = S.answers[itemKey()] || {}; let best = null;
  for (const t of S.teams) { const a = ans[t.id]; if (a && Number.isFinite(a.v)) { const d = Math.abs(a.v - Number(it.a)); if (best === null || d < best) best = d; } }
  return best;
}
function orderPoints(rd, n, cnt) {
  if (rd.scoring === 'all') return cnt === n ? (rd.points || 3) : 0;
  if (rd.scoring === 'tiers') { for (const [min, p] of (rd.tiers || [[n, 3]])) if (cnt >= min) return p; return 0; }
  return cnt * (rd.points || 1);
}
// Punkte für die aktuelle Frage neu berechnen (nach Auflösen oder Korrektur).
function scoreItem() {
  const rd = round(); const it = curItem(); const key = itemKey();
  if (!rd || !it) return;
  const ans = S.answers[key] || {}; const marks = S.marks[key] || {};
  const pts = rd.points || 1;
  for (const t of S.teams) {
    const a = ans[t.id]; const m = marks[t.id];
    if (rd.type === 'estimate') {
      if (!a && m === undefined) { setPts(t.id, key, null); continue; }
      const best = bestDiff(it);
      const ok = m !== undefined ? m : (a && best !== null && Math.abs(a.v - Number(it.a)) === best);
      setPts(t.id, key, ok ? pts : 0); continue;
    }
    if (rd.type === 'text' || rd.type === 'clues') {
      // Getippte Antworten wertet nur die Moderation (✓). Ohne Haken: 0 Punkte.
      if (!a && m === undefined) { setPts(t.id, key, null); continue; }
      const ok = m === true;
      if (rd.type === 'clues') {
        const scale = rd.clueScale || [5, 4, 3, 2, 1];
        const c = a ? a.clue : (it.clues.length - 1);
        setPts(t.id, key, ok ? (scale[c] !== undefined ? scale[c] : 1) : (m === false && a ? (Number(rd.wrong) || 0) : 0));
      } else setPts(t.id, key, ok ? pts : 0);
    } else if (rd.type === 'confidence') {
      if (!a) { setPts(t.id, key, null); continue; }
      const mm = (m && typeof m === 'object') ? m : {};
      setPts(t.id, key, (a.v.pts || []).reduce((sum, v, k) => sum + (mm[k] === true ? v : 0), 0));
    } else if (rd.type === 'mashup') {
      const mm = (m && typeof m === 'object') ? m : {};
      if (!a && !Object.keys(mm).length) { setPts(t.id, key, null); continue; }
      setPts(t.id, key, Object.values(mm).filter(x => x === true).length * pts);
    } else if (rd.type === 'ab' || rd.type === 'tf') {
      const right = rd.type === 'ab' ? it.correct : (it.a ? 'T' : 'F');
      const ok = m !== undefined ? m : (a ? a.v === right : false);
      if (!a && m === undefined) { setPts(t.id, key, null); continue; }
      setPts(t.id, key, ok ? pts : 0);
    } else if (rd.type === 'order') {
      const n = it.list.length;
      if (!a || !Array.isArray(a.v)) { setPts(t.id, key, m === true ? orderPoints(rd, n, n) : null); continue; }
      let p = orderPoints(rd, n, orderCorrectCount(a.v));
      if (m === true) p = orderPoints(rd, n, n);
      if (m === false) p = 0;
      setPts(t.id, key, p);
    }
  }
}
function orderCorrectCount(a) { return Array.isArray(a) ? a.reduce((s, v, k) => s + (v === k ? 1 : 0), 0) : 0; }

// ---------- Ablauf ----------
const isBuzz = (rd) => !!rd && (rd.type === 'buzz' || rd.type === 'board' || (rd.type === 'clues' && !!rd.buzz));
function resetItemRuntime() {
  S.revealed = false; S.clue = 0; S.timer = null; S.audio = null;
  S.buzz = { open: false, queue: [], out: [], winner: null, wrong: null };
  const rd = round();
  if (isBuzz(rd) && S.phase === 'item') S.buzz.open = true;
}
function enter(phase, r, i) {
  S.phase = phase; if (r !== undefined) S.r = r; if (i !== undefined) S.i = i;
  if (phase !== 'item') S.cell = phase === 'board' ? null : S.cell;
  resetItemRuntime();
  if (phase === 'item') {
    const rdc = round();
    if (rdc && rdc.buzzCycle) {
      if (S.cycle.r !== S.r) S.cycle = { r: S.r, used: [] };
      if (S.teams.length && S.teams.every(t => S.cycle.used.includes(t.id))) S.cycle.used = [];
    }
    const key = itemKey();
    if (S.answers[key] || S.marks[key]) { // Frage wurde schon gespielt: Zustand behalten
      const rd = round();
      if (!isBuzz(rd) && S.answers[key] && Object.keys(S.answers[key]).length && S.marksRevealed && S.marksRevealed[key]) S.revealed = true;
    }
    fx('whoosh');
  }
  if (phase === 'intro') fx('jingle');
  if (phase === 'scores' || phase === 'final' || phase === 'awards') fx('fanfare');
  if (phase === 'champion') fx('drumroll');
  if (phase === 'lobby') S.cell = null;
}
function next() {
  const rd = round(); const n = ROUNDS().length;
  switch (S.phase) {
    case 'lobby': return enter('intro', 0, 0);
    case 'intro': return rd.type === 'board' ? enter('board') : goItem(0);
    case 'item':
      if (rd.type === 'board') { if (S.cell) S.used[`${S.r}:${S.cell.c}-${S.cell.v}`] = true; return enter('board'); }
      if (S.i < rd.items.length - 1) return goItem(S.i + 1);
      if (rd.isFinale) return enter('champion');
      return enter('scores');
    case 'board': return enter('scores');
    case 'scores': if (S.r < n - 1) return enter('intro', S.r + 1, 0); S.awardStep = 0; return enter('awards');
    case 'awards': { const nA = computeAwards().length; if (S.awardStep < nA) { S.awardStep++; fx('reveal'); return; } return enter('final'); }
    case 'final': return;
    case 'champion': return;
    case 'catpick': doPick(null, null); return;
  }
}
function prev() {
  const rd = round(); const n = ROUNDS().length;
  switch (S.phase) {
    case 'lobby': return;
    case 'intro': if (S.r === 0) return enter('lobby'); { const pr = ROUNDS()[S.r - 1]; S.r -= 1; return enter('scores'); }
    case 'item':
      if (rd.type === 'board') return enter('board');
      if (S.i > 0) return enter('item', S.r, S.i - 1);
      return enter('intro');
    case 'board': return enter('intro');
    case 'scores': return rd.type === 'board' ? enter('board') : enter('item', S.r, rd.items.length - 1);
    case 'awards': if (S.awardStep > 0) { S.awardStep--; return; } S.r = n - 1; return enter('scores');
    case 'final': S.awardStep = computeAwards().length; return enter('awards');
    case 'champion': return enter('item', S.r, rd.items.length - 1);
    case 'catpick': return S.i === 0 ? enter('intro') : enter('item', S.r, S.i - 1);
  }
}

// ---------- Aktionen ----------
function restoreMain() {
  if (!S.finaleOn || !S.main) return;
  S.teams = S.main.teams; S.ledger = S.main.ledger; S.stats = S.main.stats; S.r = S.main.r;
  S.finaleOn = false; S.main = null; S.finaleFor = null;
}
function hostAction(b) {
  const rd = round(); const key = itemKey();
  // Wer während des Finales zurück ins Hauptspiel springt, bekommt den alten Spielstand zurück
  if (S.finaleOn && (['lobby', 'final', 'awards'].includes(b.action) || (b.action === 'jump' && (b.r | 0) < QUIZ.rounds.length))) restoreMain();
  switch (b.action) {
    case 'next': next(); break;
    case 'prev': prev(); break;
    case 'jump': {
      const r = Math.max(0, Math.min(ROUNDS().length - 1, b.r | 0));
      S.r = r; S.cell = null; enter('intro', r, 0); break;
    }
    case 'item': { // direkt zu einer Frage der aktuellen Runde
      if (rd && rd.items) goItem(Math.max(0, Math.min(rd.items.length - 1, b.i | 0))); break;
    }
    case 'lobby': enter('lobby'); break;
    case 'final': enter('final'); break;
    case 'awards': S.awardStep = 0; enter('awards'); break;
    case 'jokerSet': { const t = teamById(b.team); if (t) { if (b.r === null || b.r === undefined) delete t.joker; else t.joker = b.r | 0; } break; }
    case 'peekReset': { const t = teamById(b.team); if (t) delete t.peek; break; }
    case 'pick': { // Kouizerolas-Feld
      if (!rd || rd.type !== 'board') break;
      const c = b.c | 0, v = b.v | 0;
      if (!rd.categories[c] || !rd.categories[c].items[v]) break;
      S.cell = { c, v }; S.phase = 'item'; resetItemRuntime(); S.buzz.open = true; fx('whoosh'); break;
    }
    case 'unuse': delete S.used[b.cell]; break;
    case 'reveal': {
      S.revealed = true; S.timer = null; S.marksRevealed = S.marksRevealed || {}; S.marksRevealed[key] = true;
      if (rd && rd.type === 'clues') { const it = curItem(); S.clue = it.clues.length - 1; }
      if (!isBuzz(rd)) scoreItem();
      fx('reveal');
      if (isBuzz(rd)) S.buzz.open = false;
      break;
    }
    case 'hide': S.revealed = false; break;
    case 'clue': {
      const it = curItem(); if (!it || !it.clues) break;
      S.clue = Math.max(0, Math.min(it.clues.length - 1, S.clue + (b.dir === -1 ? -1 : 1))); fx('ding'); break;
    }
    case 'mark': {
      S.marks[key] = S.marks[key] || {};
      if (b.part !== undefined && b.part !== null) {
        const o = (S.marks[key][b.team] && typeof S.marks[key][b.team] === 'object') ? S.marks[key][b.team] : {};
        if (b.ok === null) delete o[b.part]; else o[b.part] = !!b.ok;
        S.marks[key][b.team] = o;
      } else if (b.ok === null) delete S.marks[key][b.team]; else S.marks[key][b.team] = !!b.ok;
      if (S.revealed) scoreItem();
      break;
    }
    case 'markAuto': {
      const it = curItem(); if (!it || !rd) break;
      const ans = S.answers[key] || {}; S.marks[key] = S.marks[key] || {};
      for (const t of S.teams) {
        const a = ans[t.id]; if (!a) continue;
        const sug = suggestion(rd, it, a); const cur = S.marks[key][t.id];
        if (rd.type === 'confidence') { const o = (cur && typeof cur === 'object') ? cur : {}; sug.forEach((v, k) => { if (o[k] === undefined) o[k] = v; }); S.marks[key][t.id] = o; }
        else if (rd.type === 'mashup') { const o = (cur && typeof cur === 'object') ? cur : {}; sug.forEach((v, k) => { if (o[k + 't'] === undefined && a.v.songs[k].t) o[k + 't'] = v.t; if (o[k + 'i'] === undefined && a.v.songs[k].i) o[k + 'i'] = v.i; }); S.marks[key][t.id] = o; }
        else if (cur === undefined && typeof sug === 'boolean') S.marks[key][t.id] = sug;
      }
      if (S.revealed) scoreItem();
      break;
    }
    case 'cycleReset': S.cycle = { r: S.r, used: [] }; break;
    case 'buzzRight': {
      const cur = S.buzz.queue.find(id => !S.buzz.out.includes(id));
      if (!cur) break;
      let pts = rd.type === 'board' ? (rd.values[S.cell ? S.cell.v : 0]) : (rd.points || 1);
      if (rd.type === 'clues') {
        const scale = rd.clueScale || [5, 4, 3, 2, 1]; pts = scale[S.clue] !== undefined ? scale[S.clue] : 1;
        if (S.clue <= 1) { S.stats.early = S.stats.early || {}; S.stats.early[cur] = (S.stats.early[cur] || 0) + 1; }
        const it = curItem(); if (it && it.clues) S.clue = it.clues.length - 1;
      }
      setPts(cur, key, pts);
      if (rd.buzzCycle && !S.cycle.used.includes(cur)) S.cycle.used.push(cur);
      S.buzz.winner = cur; S.buzz.open = false; S.revealed = true; S.timer = null; fx('right');
      break;
    }
    case 'buzzWords': {
      const cur = S.buzz.queue.find(id => !S.buzz.out.includes(id));
      if (!cur) break;
      const pts = Math.max(0, Math.min(200, parseInt(b.pts, 10) || 0));
      setPts(cur, key, pts);
      S.buzz.winner = cur; S.buzz.open = false; S.revealed = true; S.timer = null; S.audio = null; fx(pts > 0 ? 'right' : 'wrong');
      break;
    }
    case 'buzzWrong': {
      const cur = S.buzz.queue.find(id => !S.buzz.out.includes(id));
      if (!cur) break;
      S.buzz.out.push(cur); S.buzz.wrong = cur; S.stats.wrongBuzz[cur] = (S.stats.wrongBuzz[cur] || 0) + 1;
      if (rd.buzzCycle && !S.cycle.used.includes(cur)) S.cycle.used.push(cur);
      const pen = rd.penalty || 0;
      if (pen) setPts(cur, key, -(rd.type === 'board' ? Math.round(rd.values[S.cell.v] * pen) : pen));
      S.buzz.open = true; fx('wrong');
      break;
    }
    case 'buzzReset': {
      for (const t of S.teams) if (S.ledger[t.id]) delete S.ledger[t.id][key];
      if (rd.buzzCycle) S.cycle.used = S.cycle.used.filter(id => !S.buzz.queue.includes(id));
      S.buzz = { open: true, queue: [], out: [], winner: null, wrong: null }; S.revealed = false; break;
    }
    case 'buzzLock': S.buzz.open = !S.buzz.open; break;
    case 'adjust': {
      const t = teamById(b.team); if (!t) break;
      S.ledger[t.id] = S.ledger[t.id] || {};
      S.ledger[t.id].manual = (S.ledger[t.id].manual || 0) + (Number(b.delta) || 0); break;
    }
    case 'rename': { const t = teamById(b.team); if (t && b.name) t.name = String(b.name).slice(0, 24); break; }
    case 'remove': { S.teams = S.teams.filter(t => t.id !== b.team); delete S.ledger[b.team]; break; }
    case 'timer': S.timer = b.sec ? { end: Date.now() + b.sec * 1000, sec: b.sec } : null; break;
    case 'overlay': S.overlay = !S.overlay; break;
    case 'audio': {
      const it = curItem(); if (!it || !it.audio) break;
      S.audio = { src: '/media/' + it.audio, cmd: b.cmd === 'stop' ? 'stop' : 'play', n: Date.now(), from: Number(it.from) || 0, to: Number(it.to) || 0 }; break;
    }
    case 'sound': fx(String(b.kind || 'ding')); break;
    case 'reload': QUIZ = loadQuiz(); break;
    case 'botsAdd': {
      const names = ['Bot Ρούντολφ', 'Bot Τζίνγκλ', 'Bot Χιονούλα'];
      for (const nm of names) {
        if (S.teams.length >= 10 || S.teams.some(x => x.name === nm)) continue;
        const usedAv = S.teams.map(x => x.avatar); const av = AVATARS.find(a => !usedAv.includes(a)) || null;
        const usedC = S.teams.map(x => x.color); const color = COLORS.find(c => !usedC.includes(c)) || COLORS[0];
        S.teams.push({ id: crypto.randomBytes(4).toString('hex'), name: nm, color, avatar: av, token: crypto.randomBytes(8).toString('hex'), bot: true });
      }
      fx('join'); break;
    }
    case 'catPick': doPick(b.k === undefined || b.k === null ? null : b.k | 0, null); break;
    case 'finaleStart': {
      if (!QUIZ.finale || S.finaleOn) break;
      const tv = teamsView(); const max = Math.max(...tv.map(t => t.score));
      S.main = { teams: JSON.parse(JSON.stringify(S.teams)), view: tv, awards: computeAwards(), ledger: S.ledger, stats: S.stats, r: S.r };
      S.finaleFor = tv.filter(t => t.score === max).map(t => t.name);
      S.finaleOn = true; S.teams = []; S.ledger = {}; S.stats = { first: {}, wrongBuzz: {} };
      const fp = QUIZ.rounds.length + ':'; // Reste eines früheren Finales löschen
      for (const o of [S.answers, S.marks, S.marksRevealed || {}]) for (const k of Object.keys(o)) if (k.startsWith(fp)) delete o[k];
      S.r = QUIZ.rounds.length; S.i = 0; enter('intro'); fx('shatter');
      break;
    }
    case 'finaleAbort': {
      if (!S.finaleOn || !S.main) break;
      restoreMain(); enter('final'); break;
    }
    case 'botsRemove': { const ids = S.teams.filter(t => t.bot).map(t => t.id); S.teams = S.teams.filter(t => !t.bot); ids.forEach(id => delete S.ledger[id]); break; }
    case 'newgame': {
      const keepTeams = !!b.keepTeams; const teams = (S.finaleOn && S.main) ? S.main.teams : S.teams;
      S = freshState(); if (keepTeams) S.teams = teams; break;
    }
    default: return false;
  }
  return true;
}

// ---------- Ansichten ----------
function itemView(forHost) {
  const rd = round(); const it = curItem(); const R = S.revealed || forHost;
  if (!rd || !it) return null;
  const v = { type: rd.type };
  switch (rd.type) {
    case 'text':
      v.q = it.q || rd.prompt || ''; v.img = it.img ? '/media/' + it.img : null; v.imgOk = mediaOk(it.img); v.imgName = it.img || null;
      if (R) { v.a = it.a; v.info = it.info || null; }
      break;
    case 'ab':
      v.q = it.q || rd.prompt || ''; v.A = { label: it.A }; v.B = { label: it.B };
      if (R) { v.correct = it.correct; v.A.info = it.Ainfo; v.B.info = it.Binfo; v.info = it.info || null; }
      break;
    case 'tf':
      v.q = it.q; if (R) { v.a = !!it.a; v.why = it.why || null; }
      break;
    case 'order': {
      const order = shuffledIdx(it.list.length, hash(itemKey()));
      v.q = it.q; v.items = order.map(k => ({ id: k, label: it.list[k][0] }));
      if (R) v.solution = it.list.map(x => ({ label: x[0], info: x[1] || '' }));
      break;
    }
    case 'clues':
      v.total = it.clues.length; v.clue = S.clue; v.buzzMode = !!rd.buzz;
      v.clues = it.clues.slice(0, (forHost ? it.clues.length : S.clue + 1));
      v.scale = rd.clueScale || [5, 4, 3, 2, 1];
      if (R) { v.a = it.a; v.img = it.img ? '/media/' + it.img : null; v.imgOk = mediaOk(it.img); v.imgName = it.img || null; }
      break;
    case 'estimate':
      v.q = it.q || ''; v.unit = it.unit || '';
      if (R) { v.a = Number(it.a); v.info = it.info || null; }
      break;
    case 'confidence':
      v.cat = it.name; v.qs = it.items.map(x => x.q); v.values = rd.values || [1, 2, 3, 4];
      if (R) v.as = it.items.map(x => x.a);
      break;
    case 'mashup':
      v.q = it.q || ''; v.n = it.songs.length; v.hasAudio = !!it.audio; v.audioOk = mediaOk(it.audio); v.audioName = it.audio || null;
      if (R) v.songs = it.songs.map(x => ({ t: x.t, i: x.i }));
      break;
    case 'buzz':
      v.q = it.q || rd.prompt || ''; v.hasAudio = !!it.audio; v.words = !!rd.words; v.audioOk = mediaOk(it.audio); v.audioName = it.audio || null;
      v.img = it.img ? '/media/' + it.img : null; v.imgOk = mediaOk(it.img); v.imgName = it.img || null;
      if (R) { v.a = it.a; v.info = it.info || null; if (rd.words) v.lyrics = it.lyrics || ''; }
      break;
    case 'board': {
      const cat = rd.categories[S.cell.c];
      v.cat = cat.name; v.value = rd.values[S.cell.v]; v.q = it.q;
      if (R) { v.a = it.a; v.info = it.info || null; }
      break;
    }
  }
  return v;
}
function boardView() {
  const rd = round(); if (!rd || rd.type !== 'board') return null;
  return {
    cats: rd.categories.map(c => c.name), values: rd.values,
    used: Object.keys(S.used).filter(k => k.startsWith(S.r + ':')).map(k => k.split(':')[1])
  };
}
function teamsView() {
  return S.teams.map(t => ({ id: t.id, bot: !!t.bot, name: t.name, color: t.color, avatar: t.avatar || null, score: scoreOf(t.id), joker: (t.joker === undefined ? null : t.joker), peek: !!t.peek }));
}
function baseView() {
  const rd = round(); const key = itemKey();
  const ans = S.answers[key] || {};
  const v = {
    seq: S.seq, now: Date.now(),
    title: QUIZ.title, subtitle: QUIZ.subtitle, joinUrl: BASE + '/play',
    phase: S.phase, r: S.r, i: S.i, nRounds: ROUNDS().length,
    round: rd ? { double: !!rd.double, pick: !!rd.pick, finale: !!rd.isFinale, title: rd.title, type: rd.type, rules: rd.rules || '', n: rd.items ? rd.items.length : (rd.categories ? rd.categories.length * rd.values.length : 0) } : null,
    revealed: S.revealed, teams: teamsView(), answered: Object.keys(ans),
    buzz: { open: S.buzz.open, queue: S.buzz.queue, out: S.buzz.out, winner: S.buzz.winner, wrong: S.buzz.wrong },
    timer: S.timer, overlay: S.overlay, audio: S.audio, fx: S.fx,
    cycleUsed: (rd && rd.buzzCycle && S.cycle.r === S.r) ? S.cycle.used : [],
    lastJoker: S.lastJoker, lastPeek: S.lastPeek,
    finale: S.finaleOn ? { for: S.finaleFor || [] } : null, hasFinale: !!QUIZ.finale,
    catpick: (S.phase === 'catpick' && rd && rd.pick) ? { picker: S.picker, pos: S.i, n: rd.items.length,
      options: rd.items.map((x, k) => ({ k, name: x.name, used: pickOrder().includes(k) })) } : null,
    lastPick: S.lastPick || null,
    awards: (S.phase === 'awards' || S.phase === 'final') ? computeAwards() : null, awardStep: S.awardStep,
    item: S.phase === 'item' ? itemView(false) : null,
    board: (S.phase === 'board' || (S.phase === 'item' && rd && rd.type === 'board')) ? boardView() : null
  };
  if (S.revealed && S.phase === 'item') {
    const marks = S.marks[key] || {};
    v.results = {};
    for (const t of S.teams) {
      const a = ans[t.id]; const pts = (S.ledger[t.id] || {})[key];
      v.results[t.id] = { v: a ? a.v : null, clue: a ? a.clue : null, pts: pts === undefined ? null : pts };
    }
  }
  return v;
}
function playView(teamId) {
  const v = baseView();
  const t = teamById(teamId);
  v.me = t ? { id: t.id, name: t.name, color: t.color, score: scoreOf(t.id) } : null;
  if (t) {
    const a = (S.answers[itemKey()] || {})[t.id];
    v.mine = a ? { v: a.v, clue: a.clue } : null;
  }
  delete v.results; // eigene Ergebnisse separat
  if (t && S.revealed && S.phase === 'item') {
    const pts = (S.ledger[t.id] || {})[itemKey()];
    v.myResult = { pts: pts === undefined ? null : pts };
  }
  return v;
}
function hostView() {
  const v = baseView();
  v.item = S.phase === 'item' ? itemView(true) : null;
  v.pin = PIN;
  const key = itemKey(); const ans = S.answers[key] || {}; const marks = S.marks[key] || {};
  const it = curItem(); const rd = round();
  v.hostAnswers = S.teams.map(t => {
    const a = ans[t.id];
    const auto = (a && it && rd) ? suggestion(rd, it, a) : null;
    const pts = (S.ledger[t.id] || {})[key];
    return { id: t.id, v: a ? a.v : null, clue: a ? a.clue : null, auto, mark: marks[t.id] === undefined ? null : marks[t.id], pts: pts === undefined ? null : pts };
  });
  v.rounds = ROUNDS().map((r, k) => ({ k, title: r.title, type: r.type, n: r.items ? r.items.length : null }));
  if (rd && rd.items) v.itemTitles = rd.pick
    ? rd.items.map((x, k) => { const j = pickOrder()[k]; return j === undefined ? '(noch nicht gewählt)' : rd.items[j].name; })
    : rd.items.map((x, k) => (x.q || x.name || x.A || x.a || ('#' + (k + 1))).toString().slice(0, 60));
  v.played = Object.keys(S.answers).concat(Object.keys(S.marks));
  return v;
}

// ---------- SSE ----------
const clients = new Set();
let bcastPending = false;
function broadcast() {
  if (bcastPending) return;
  bcastPending = true;
  setImmediate(() => {
    bcastPending = false; S.seq++;
    for (const c of clients) send(c);
    save();
  });
}
function send(c) {
  let v;
  if (c.role === 'host') v = hostView();
  else if (c.role === 'play') v = playView(c.team);
  else v = baseView();
  if (c.base) v.joinUrl = c.base + '/play';
  try { c.res.write(`data: ${JSON.stringify(v)}\n\n`); } catch (e) { /* weg */ }
}
setInterval(() => { for (const c of clients) { try { c.res.write(': ping\n\n'); } catch (e) {} } }, 15000);

// ---------- Test-Bots ----------
const WRONG = ['Δεν ξέρω', 'Παρίσι', 'Μαδρίτη', 'Μόνα Λίζα', 'Ροζ', 'Μπετόβεν', 'Kartoffel', 'Νεύτωνας'];
const rnd = (a) => a[Math.floor(Math.random() * a.length)];
async function botPost(path, data) {
  try { await fetch(`http://127.0.0.1:${PORT}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); } catch (e) { }
}
setInterval(() => {
  const bots = S.teams.filter(t => t.bot); if (!bots.length) return;
  const rd = round(); const it = curItem(); const key = itemKey();
  for (const t of bots) {
    const auth = { team: t.id, token: t.token };
    if (S.phase === 'intro' && (t.joker === undefined || t.joker === null) && Math.random() < .03) { botPost('/api/joker', auth); continue; }
    if (S.phase === 'catpick' && S.picker === t.id && Math.random() < .15) { const rest = pickRemaining(); botPost('/api/catpick', Object.assign({ k: rnd(rest) }, auth)); continue; }
    if (S.phase !== 'item' || !rd || !it || S.revealed) continue;
    if (isBuzz(rd)) {
      if (S.buzz.open && !S.buzz.queue.includes(t.id) && !S.buzz.out.includes(t.id) && !(rd.buzzCycle && S.cycle.used.includes(t.id)) && Math.random() < (rd.type === 'clues' ? .015 + .025 * S.clue : .08)) botPost('/api/buzz', auth);
      continue;
    }
    if ((S.answers[key] || {})[t.id]) continue;
    const good = Math.random() < .6; let v;
    switch (rd.type) {
      case 'text': if (Math.random() > .15) continue; v = good ? it.a : rnd(WRONG); break;
      case 'estimate': if (Math.random() > .15) continue; v = String(Math.round(Number(it.a) * (0.6 + Math.random() * 0.8))); break;
      case 'clues': if (Math.random() > .1) continue; v = good ? it.a : rnd(WRONG); break;
      case 'ab': if (Math.random() > .2) continue; v = good ? it.correct : (it.correct === 'A' ? 'B' : 'A'); break;
      case 'tf': if (Math.random() > .2) continue; v = (good === !!it.a) ? 'T' : 'F'; break;
      case 'order': { if (Math.random() > .12) continue; v = [...Array(it.list.length).keys()]; for (let k = 0; k < (good ? 0 : 2); k++) { const a = Math.floor(Math.random() * v.length), b = Math.floor(Math.random() * v.length); [v[a], v[b]] = [v[b], v[a]]; } break; }
      case 'confidence': { if (Math.random() > .1) continue; const pts = shuffledIdx(it.items.length, Math.floor(Math.random() * 1e9)).map(x => (rd.values || [1, 2, 3, 4])[x]); v = { answers: it.items.map(q => Math.random() < .6 ? q.a : ''), pts }; break; }
      case 'mashup': { if (Math.random() > .1) continue; v = { songs: it.songs.map(x => ({ t: Math.random() < .5 ? x.t : '', i: Math.random() < .4 ? x.i : '' })) }; break; }
      default: continue;
    }
    botPost('/api/answer', Object.assign({ value: v }, auth));
  }
}, 700);

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.mp4': 'video/mp4', '.ico': 'image/x-icon' };
function isLocal(req) {
  if (req.headers['x-forwarded-for'] || req.headers['x-forwarded-host'] || ONLINE) return false; // hinter Proxy / online: nur mit PIN
  const a = req.socket.remoteAddress || '';
  return a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
}
// Schutz gegen PIN-Raten: nach 15 Fehlversuchen 10 Minuten Pause pro Adresse
const pinFails = new Map();
function clientIp(req) { return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim(); }
function pinBlocked(req) { const f = pinFails.get(clientIp(req)); return f && f.n >= 15 && Date.now() - f.t < 600000; }
function pinOk(req, pin) {
  if (pinBlocked(req)) return false;
  if (String(pin) === PIN) return true;
  const ip = clientIp(req); const f = pinFails.get(ip) || { n: 0, t: 0 };
  if (Date.now() - f.t > 600000) f.n = 0;
  f.n++; f.t = Date.now(); pinFails.set(ip, f); return false;
}
function backupPinOk(req) {
  return pinOk(req, req.headers['x-host-pin']);
}
function hostAllowed(req, u) { return isLocal(req) || (u.searchParams.get('pin') && pinOk(req, u.searchParams.get('pin'))); }
function json(res, code, obj) { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); }
function body(req, maxBytes = 20000) {
  return new Promise((resolve) => {
    let d = '', tooLarge = false;
    req.on('data', ch => {
      if (tooLarge) return;
      if (d.length + ch.length > maxBytes) { tooLarge = true; d = ''; return; }
      d += ch;
    });
    req.on('end', () => { try { resolve(JSON.parse(tooLarge ? '{}' : (d || '{}'))); } catch (e) { resolve({}); } });
  });
}
function serveFile(res, file, req) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('Nicht gefunden'); }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;
    if (range && /^bytes=/.test(range)) { // für Audio-Spulen
      const [s, e] = range.replace('bytes=', '').split('-');
      const start = parseInt(s, 10) || 0; const end = e ? parseInt(e, 10) : st.size - 1;
      res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
      return fs.createReadStream(file, { start, end }).pipe(res);
    }
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Cache-Control': /\.(html|js|css)$/.test(file) ? 'no-cache' : 'max-age=600' });
    fs.createReadStream(file).pipe(res);
  });
}
function qrSvg(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#1b0f0a"/></svg>`;
}
const PAGES = { '/urkunde': 'urkunde.html', '/urkunden': 'urkunde.html', '/screen': 'screen.html', '/buehne': 'screen.html', '/play': 'play.html', '/host': 'host.html', '/moderation': 'host.html' };

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  learnBase(req);
  const p = decodeURIComponent(u.pathname);
  try {
    if (req.method === 'GET' && p === '/') {
      if (hostAllowed(req, u)) return serveFile(res, path.join(PUB, 'index.html'), req);
      res.writeHead(302, { Location: '/play' }); return res.end();
    }
    if (req.method === 'GET' && PAGES[p]) return serveFile(res, path.join(PUB, PAGES[p]), req);
    if (req.method === 'GET' && p === '/qr/play.svg') { res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' }); return res.end(qrSvg(reqBase(req) + '/play')); }
    if (req.method === 'GET' && p === '/qr/host.svg') {
      if (!hostAllowed(req, u)) { res.writeHead(403); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' }); return res.end(qrSvg(`${reqBase(req)}/host#pin=${PIN}`));
    }
    if (req.method === 'GET' && p === '/api/info') {
      if (!hostAllowed(req, u)) return json(res, 403, {});
      const rb = reqBase(req);
      return json(res, 200, { base: rb, play: rb + '/play', host: rb + '/host', pin: PIN, title: QUIZ.title, online: ONLINE });
    }
    if (req.method === 'GET' && p === '/api/backup') {
      if (!backupPinOk(req)) return json(res, 403, { error: pinBlocked(req) ? 'Zu viele Versuche, bitte 10 Minuten warten.' : 'PIN falsch' });
      await flushSave();
      const snapshot = { format: 'game-night-spielstand', version: 1, createdAt: new Date().toISOString(), pin: PIN, state: S };
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="spielstand-backup.json"',
        'Cache-Control': 'no-store'
      });
      return res.end(JSON.stringify(snapshot, null, 2));
    }
    if (req.method === 'POST' && p === '/api/restore') {
      const b = await body(req, 1000000);
      if (!backupPinOk(req)) return json(res, 403, { error: pinBlocked(req) ? 'Zu viele Versuche, bitte 10 Minuten warten.' : 'PIN falsch' });
      const snapshot = b.backup;
      const state = snapshot && snapshot.state;
      if (!snapshot || snapshot.format !== 'game-night-spielstand' || snapshot.version !== 1 ||
          !/^\d{4}$/.test(String(snapshot.pin || '')) || !state || typeof state !== 'object' ||
          Array.isArray(state) || !Number.isInteger(state.r) || state.r < 0 || state.r >= ROUNDS().length ||
          !Array.isArray(state.teams) || !state.ledger || typeof state.ledger !== 'object' ||
          Array.isArray(state.ledger)) {
        return json(res, 400, { error: 'Backup-Datei ist ungültig oder nicht kompatibel.' });
      }
      try {
        clearTimeout(saveTimer);
        saveTimer = null;
        await saveQueue;
        const restored = Object.assign(freshState(), state);
        await persistence.save({ pin: String(snapshot.pin), state: restored });
        PIN = String(snapshot.pin);
        S = restored;
      } catch (e) {
        console.error('Spielstand konnte nicht wiederhergestellt werden:', e);
        return json(res, 500, { error: 'Wiederherstellung fehlgeschlagen; aktueller Spielstand blieb aktiv.' });
      }
      broadcast();
      return json(res, 200, { ok: true, message: 'Spielstand und PIN wiederhergestellt.' });
    }
    if (req.method === 'GET' && p === '/events') {
      const role = u.searchParams.get('role');
      const c = { res, role: 'screen', base: reqBase(req) };
      if (role === 'host') {
        if (pinBlocked(req) || u.searchParams.get('pin') !== PIN) return json(res, 403, { error: 'pin' });
        c.role = 'host';
      } else if (role === 'play') {
        const t = S.teams.find(x => x.id === u.searchParams.get('team') && x.token === u.searchParams.get('token'));
        c.role = 'play'; c.team = t ? t.id : null;
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 1500\n\n');
      clients.add(c); send(c);
      req.on('close', () => clients.delete(c));
      return;
    }
    if (req.method === 'POST' && p === '/api/join') {
      const b = await body(req);
      const name = String(b.name || '').trim().replace(/\s+/g, ' ').slice(0, 24);
      if (!name) return json(res, 400, { error: 'Bitte einen Teamnamen eingeben.' });
      let t = S.teams.find(x => x.name.toLowerCase() === name.toLowerCase());
      const av = AVATARS.includes(b.avatar) ? b.avatar : null;
      if (av && S.teams.some(x => x.avatar === av && x !== t)) return json(res, 409, { error: 'taken' });
      if (t && av) t.avatar = av;
      if (!t) {
        if (S.teams.length >= 10) return json(res, 400, { error: 'Es sind schon 10 Teams im Spiel.' });
        const used = S.teams.map(x => x.color);
        const color = COLORS.find(c => !used.includes(c)) || COLORS[S.teams.length % COLORS.length];
        t = { id: crypto.randomBytes(4).toString('hex'), name, color, avatar: av, token: crypto.randomBytes(8).toString('hex') };
        S.teams.push(t); fx('join');
      }
      broadcast();
      return json(res, 200, { team: t.id, token: t.token, name: t.name, color: t.color });
    }
    if (req.method === 'POST' && p === '/api/catpick') {
      const b = await body(req);
      const t = S.teams.find(x => x.id === b.team && x.token === b.token);
      if (!t) return json(res, 401, { error: 'team' });
      if (S.phase !== 'catpick' || S.picker !== t.id) return json(res, 409, { error: 'Δεν είναι η σειρά σας.' });
      if (!doPick(b.k | 0, t.id)) return json(res, 409, { error: 'Αυτή η κατηγορία δεν είναι διαθέσιμη.' });
      broadcast(); return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && (p === '/api/joker' || p === '/api/peek')) {
      const b = await body(req);
      const t = S.teams.find(x => x.id === b.team && x.token === b.token);
      if (!t) return json(res, 401, { error: 'team' });
      const rd = round();
      if (p === '/api/joker') {
        if (rd && rd.isFinale) return json(res, 409, { error: 'Στο φινάλε δεν υπάρχει Τζόκερ.' });
        if (t.joker !== undefined && t.joker !== null) return json(res, 409, { error: 'used' });
        const ok = rd && (S.phase === 'intro' || (S.phase === 'item' && S.i === 0 && !S.revealed));
        if (!ok) return json(res, 409, { error: 'Τον Τζόκερ τον παίζετε στην αρχή ενός γύρου.' });
        t.joker = S.r; S.lastJoker = { team: t.id, r: S.r, n: Date.now() }; fx('joker'); S.fx.team = t.id;
        broadcast(); return json(res, 200, { ok: true });
      }
      // Spicken
      const PEEK = ['text', 'clues', 'ab', 'tf', 'order', 'confidence', 'mashup'];
      if (t.peek) return json(res, 409, { error: 'used' });
      if (S.phase !== 'item' || !rd || !PEEK.includes(rd.type) || isBuzz(rd) || rd.isFinale || S.revealed) return json(res, 409, { error: 'Τώρα δεν γίνεται.' });
      const target = teamById(b.target); const key = itemKey();
      const a = target && (S.answers[key] || {})[target.id];
      if (!target || target.id === t.id || !a) return json(res, 409, { error: 'Αυτή η ομάδα δεν έχει απαντήσει ακόμα.' });
      t.peek = { r: S.r, i: S.i, target: target.id }; S.lastPeek = { by: t.id, target: target.id, n: Date.now() }; fx('peek');
      const it = curItem(); let shown;
      switch (rd.type) {
        case 'ab': shown = (a.v === 'A' ? 'Α · ' + it.A : 'Β · ' + it.B); break;
        case 'tf': shown = a.v === 'T' ? 'ΑΛΗΘΕΙΑ' : 'ΨΕΜΑ'; break;
        case 'order': { const lab = a.v.map(k => it.list[k][0]); shown = lab.map((x, k) => (k + 1) + '. ' + x).join('\n'); break; }
        case 'confidence': shown = a.v.answers.map((x, k) => (k + 1) + '. ' + (x || '–') + ' (' + a.v.pts[k] + ')').join('\n'); break;
        case 'mashup': shown = a.v.songs.map((x, k) => (k + 1) + '. ' + (x.t || '–') + ' · ' + (x.i || '–')).join('\n'); break;
        default: shown = String(a.v);
      }
      broadcast(); return json(res, 200, { ok: true, target: target.name, shown });
    }
    if (req.method === 'GET' && p === '/api/results') {
      const base = (S.finaleOn && S.main) ? S.main.view : S.teams.map(t => ({ id: t.id, name: t.name, color: t.color, avatar: t.avatar || null, score: scoreOf(t.id) }));
      const ts = base.map(t => ({ id: t.id, name: t.name, color: t.color, avatar: t.avatar || null, score: t.score })).sort((a, b) => b.score - a.score);
      let champions = null;
      if (S.finaleOn && S.phase === 'champion') { const fv = teamsView(); const mx = Math.max(...fv.map(t => t.score)); champions = fv.filter(t => t.score === mx).map(t => ({ name: t.name, avatar: t.avatar, color: t.color, score: t.score })); }
      let place = 0, last = null; ts.forEach((t, k) => { if (t.score !== last) { place = k + 1; last = t.score; } t.place = place; });
      const aw = computeAwards();
      ts.forEach(t => t.awards = aw.filter(a => a.teams.includes(t.id)).map(a => ({ title: a.title, de: a.de })));
      return json(res, 200, { title: QUIZ.title, subtitle: QUIZ.subtitle, teams: ts, champions, date: new Date().toISOString() });
    }
    if (req.method === 'POST' && (p === '/api/answer' || p === '/api/buzz')) {
      const b = await body(req);
      const t = S.teams.find(x => x.id === b.team && x.token === b.token);
      if (!t) return json(res, 401, { error: 'team' });
      const rd = round(); const key = itemKey();
      if (S.phase !== 'item' || !rd) return json(res, 409, { error: 'Gerade keine Frage offen.' });
      if (p === '/api/buzz') {
        if (!isBuzz(rd)) return json(res, 409, { error: 'kein Buzzer' });
        if (!S.buzz.open) return json(res, 409, { error: 'Buzzer gesperrt' });
        if (rd.buzzCycle && S.cycle.r === S.r && S.cycle.used.includes(t.id)) return json(res, 409, { error: 'used' });
        if (S.buzz.queue.includes(t.id) || S.buzz.out.includes(t.id)) return json(res, 200, { ok: true, pos: S.buzz.queue.indexOf(t.id) });
        S.buzz.queue.push(t.id);
        const active = S.buzz.queue.filter(id => !S.buzz.out.includes(id));
        if (active[0] === t.id) { fx('buzz'); S.fx.team = t.id; S.timer = null; S.stats.first[t.id] = (S.stats.first[t.id] || 0) + 1; }
        broadcast();
        return json(res, 200, { ok: true, pos: active.indexOf(t.id) });
      }
      if (rd.type === 'buzz' && rd.words) {
        const active = S.buzz.queue.filter(id => !S.buzz.out.includes(id));
        if (S.revealed || S.buzz.winner || active[0] !== t.id) return json(res, 409, { error: 'Δεν είναι η σειρά σας.' });
        const txt = String(b.value || '').trim().slice(0, 400); if (!txt) return json(res, 400, { error: 'leer' });
        S.answers[key] = S.answers[key] || {}; S.answers[key][t.id] = { v: txt, t: Date.now() }; fx('tick');
        broadcast(); return json(res, 200, { ok: true });
      }
      if (S.revealed) return json(res, 409, { error: 'Schon aufgelöst.' });
      S.answers[key] = S.answers[key] || {};
      const prevA = S.answers[key][t.id];
      let val = b.value;
      if (rd.type === 'text' || rd.type === 'clues') { val = String(val || '').trim().slice(0, 80); if (!val) return json(res, 400, { error: 'leer' }); }
      if (rd.type === 'estimate') {
        let t2 = String(val || '').replace(/\s/g, '');
        if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t2)) t2 = t2.replace(/\./g, '').replace(',', '.'); else t2 = t2.replace(',', '.');
        val = parseFloat(t2); if (!Number.isFinite(val)) return json(res, 400, { error: 'Γράψτε έναν αριθμό.' });
      }
      if (rd.type === 'ab') { if (val !== 'A' && val !== 'B') return json(res, 400, {}); }
      if (rd.type === 'tf') { if (val !== 'T' && val !== 'F') return json(res, 400, {}); }
      if (rd.type === 'order') {
        const n = curItem().list.length;
        if (!Array.isArray(val) || val.length !== n || new Set(val).size !== n || val.some(x => !(x >= 0 && x < n))) return json(res, 400, {});
        val = val.map(Number);
      }
      if (rd.type === 'confidence') {
        const it = curItem(); const vals = (rd.values || [1, 2, 3, 4]).slice().sort((x, y) => x - y);
        if (!val || !Array.isArray(val.answers) || !Array.isArray(val.pts) || val.answers.length !== it.items.length || val.pts.length !== it.items.length) return json(res, 400, { error: 'unvollständig' });
        const pts = val.pts.map(Number); if (JSON.stringify(pts.slice().sort((x, y) => x - y)) !== JSON.stringify(vals)) return json(res, 400, { error: 'Jede Punktzahl nur einmal.' });
        val = { answers: val.answers.map(x => String(x || '').trim().slice(0, 80)), pts };
      }
      if (rd.type === 'mashup') {
        const it = curItem();
        if (!val || !Array.isArray(val.songs) || val.songs.length !== it.songs.length) return json(res, 400, {});
        val = { songs: val.songs.map(x => ({ t: String((x && x.t) || '').trim().slice(0, 60), i: String((x && x.i) || '').trim().slice(0, 60) })) };
        if (!val.songs.some(x => x.t || x.i)) return json(res, 400, { error: 'leer' });
      }
      if (rd.type === 'clues' && prevA) return json(res, 409, { error: 'Ihr habt schon getippt.' });
      if (isBuzz(rd)) return json(res, 409, {});
      S.answers[key][t.id] = { v: val, clue: S.clue, t: Date.now() };
      if (!prevA) fx('tick');
      broadcast();
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && p === '/api/host') {
      const b = await body(req);
      if (!pinOk(req, b.pin)) return json(res, 403, { error: pinBlocked(req) ? 'Zu viele Versuche, bitte 10 Minuten warten.' : 'PIN falsch' });
      if (b.action === 'check') return json(res, 200, { ok: true });
      if (b.action === 'newPin') {
        let np; do { np = String(crypto.randomInt(1000, 10000)); } while (np === PIN);
        PIN = np; pinFails.clear();
        await flushSave();
        console.log(`  Neue Moderations-PIN: ${PIN}`);
        return json(res, 200, { ok: true, pin: PIN });
      }
      const ok = hostAction(b);
      broadcast();
      return json(res, ok ? 200 : 400, { ok });
    }
    if (req.method === 'GET') {
      const file = path.normalize(path.join(PUB, p));
      if (!file.startsWith(PUB)) { res.writeHead(403); return res.end(); }
      return serveFile(res, file, req);
    }
    res.writeHead(405); res.end();
  } catch (e) {
    console.error(e);
    try { json(res, 500, { error: String(e.message || e) }); } catch (_) {}
  }
});

async function start() {
  try {
    persistence = await createPersistence({
      dataDir: DATA,
      initialState: freshState,
      validateState: validSavedState
    });
    PIN = persistence.pin;
    S = Object.assign(freshState(), persistence.state);
    if (S.r >= ROUNDS().length) { S.r = 0; S.phase = 'lobby'; }
  } catch (e) {
    console.error('Dauerhafter Spielstand konnte nicht geladen werden:', e);
    process.exit(1);
    return;
  }

  server.listen(PORT, '0.0.0.0', () => {
  const q = qrcode(0, 'L'); q.addData(`${BASE}/host#pin=${PIN}`); q.make();
  const line = '─'.repeat(58);
  console.log(`\n${line}\n  GAME NIGHT läuft\n${line}`);
  if (ONLINE) {
    console.log(`  ONLINE-MODUS`);
    console.log(`  Startseite (nur für dich): ${BASE}/?pin=${PIN}`);
    console.log(`  Bühne:                     ${BASE}/screen`);
    console.log(`  Teams:                     ${BASE}/play`);
    console.log(`  Moderation:                ${BASE}/host   PIN ${PIN}`);
    console.log(`${line}\n`);
    return;
  }
  console.log(`  Auf diesem Laptop öffnen:  http://localhost:${PORT}`);
  console.log(`  Bühne (Fernseher):         ${BASE}/screen`);
  console.log(`  Teams (Handys):            ${BASE}/play`);
  console.log(`  Moderation (dein Handy):   ${BASE}/host   PIN ${PIN}`);
  console.log(`${line}\n  Moderations-QR für dein Handy:\n`);
  console.log(q.createASCII(1, 2).split('\n').map(l => '    ' + l).join('\n'));
  console.log(`\n  Fenster offen lassen. Beenden mit Strg+C.\n${line}\n`);
  });
}

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  clearTimeout(saveTimer);
  saveTimer = null;
  try {
    if (persistence) await flushSave();
  } catch (e) {
    console.error('Spielstand konnte beim Beenden nicht gespeichert werden:', e);
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

start();
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') console.error(`\nPort ${PORT} ist belegt. Läuft Game Night schon in einem anderen Fenster?\n`);
  else console.error(e);
  process.exit(1);
});
