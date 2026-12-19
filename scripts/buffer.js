#!/usr/bin/env node
// Jarvis × Buffer: plant die Videos einer Woche auf Instagram, TikTok und YouTube.
//
//   node scripts/buffer.js check                         Verbindung + Kanäle prüfen
//   node scripts/buffer.js plan     woche-01 --start 2026-12-18   Zeitplan zeigen (sendet nichts)
//   node scripts/buffer.js test                          Entwurf je Kanal anlegen, prüfen, löschen
//   node scripts/buffer.js schedule woche-01 --start 2026-12-18   alles einplanen
//   node scripts/buffer.js status   woche-01             was ist geplant / gepostet / fehlerhaft
//   node scripts/buffer.js delete   woche-01             geplante Posts der Woche wieder löschen
//   node scripts/buffer.js stats    woche-01             echte Zahlen je Post → content/woche-01/zahlen.json
//   node scripts/buffer.js kommentare [--tage 7] [--json] offene Kommentare unter unseren Videos zeigen
//   node scripts/buffer.js antworten datei.json [--dry-run] Antworten senden: [{"id": "...", "text": "..."}]
//                                                        (max. 20 pro 24 h, keine Links, kein Text 3× in 7 Tagen)
//
// Optionen für schedule/delete:
//   --only 1,3          nur diese Tage (Feld "tag" in posting.json)
//   --plattform ig,tt   nur diese Plattformen (instagram|ig, tiktok|tt, youtube|yt)
//   --uhrzeit 21:00     nur Posts zu dieser Uhrzeit (z. B. nur die Bau-Videos eines Tages ersetzen)
//   --media auto        auto (Standard): Upload zu Buffer, sonst öffentliche GitHub-URL
//           upload|url  erzwingt einen der beiden Wege
//   --dry-run           alles prüfen, nichts senden
//
// Der API-Schlüssel steht NICHT im Code und nicht im Repo. In der Cloud-Sitzung
// setzt der Netzwerk-Proxy ihn für api.buffer.com / uploads.buffer.com ein.
// Lokal: BUFFER_API_KEY=... node scripts/buffer.js check
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');

// Node-fetch nutzt den Proxy nur mit NODE_USE_ENV_PROXY=1 (Node >= 22.21).
if (require.main === module && (process.env.HTTPS_PROXY || process.env.https_proxy) && !process.env.NODE_USE_ENV_PROXY) {
  const r = spawnSync(process.execPath, process.argv.slice(1), {
    stdio: 'inherit',
    env: { ...process.env, NODE_USE_ENV_PROXY: '1', NODE_NO_WARNINGS: '1' },
  });
  process.exit(r.status ?? 1);
}

const ROOT = path.resolve(__dirname, '..');
const API = process.env.BUFFER_API_URL || 'https://api.buffer.com';
const UPLOAD = process.env.BUFFER_UPLOAD_URL || 'https://uploads.buffer.com/uploads';
const KEY = process.env.BUFFER_API_KEY || 'proxy-injected';
const CONFIG = path.join(ROOT, 'config', 'buffer.json');
const SERVICES = ['instagram', 'tiktok', 'youtube'];
const ALIAS = { ig: 'instagram', insta: 'instagram', instagram: 'instagram', tt: 'tiktok', tiktok: 'tiktok', yt: 'youtube', youtube: 'youtube' };
const QUEUE_LIMIT = Number(process.env.BUFFER_QUEUE_LIMIT || 10); // Free-Plan: 10 geplante Posts pro Kanal
const ACTIVE = ['scheduled', 'sending', 'needs_approval'];
const MIN_LEAD_MS = 10 * 60 * 1000; // nichts einplanen, was in < 10 min fällig ist
const NAMES = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube' };

class Stop extends Error {}

// ---------------------------------------------------------------- Hilfen
function args(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      if (v !== undefined) o[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) o[k] = argv[++i];
      else o[k] = true;
    } else o._.push(a);
  }
  return o;
}
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJson = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d, null, 2) + '\n'); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const short = (s, n = 60) => String(s || '').replace(/\s+/g, ' ').slice(0, n);

function berlin(iso, tz = 'Europe/Berlin') {
  return new Intl.DateTimeFormat('de-DE', { timeZone: tz, weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}

// Ortszeit (z. B. Europe/Berlin) -> UTC, sommerzeitfest über Intl.
function tzOffsetMs(ts, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(ts)).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ts;
}
function zonedToUtc(dateStr, timeStr, tz) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let ts = guess - tzOffsetMs(guess, tz);
  ts = guess - tzOffsetMs(ts, tz);
  return new Date(ts);
}
function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- Buffer-API
function networkHint(host, err) {
  const msg = String(err?.cause?.message || err?.cause?.code || err?.message || err);
  return new Stop(
    `Keine Verbindung zu ${host} (${msg}).\n` +
    `  → Meist heißt das: Der Host ist in den Netzwerkeinstellungen dieser Cloud-Umgebung nicht freigegeben\n` +
    `    oder für ${host} ist noch kein API-Schlüssel hinterlegt. Claude fragt dafür per Freigabe-Karte nach.`);
}

// Buffer-API (kostenloser Plan): höchstens 150 Anfragen pro 15 Minuten und 600 pro 24 Stunden.
// Darum: kleiner Abstand zwischen allen Aufrufen, Listen-Abfragen statt einzelner Abfragen pro Post,
// bei HTTP 429 im 15-Minuten-Fenster geduldig warten, beim Tageslimit sofort mit klarer Meldung aufhören.
const MIN_GAP_MS = 300;
let lastCall = 0;
async function pace() {
  const w = lastCall + MIN_GAP_MS - Date.now();
  if (w > 0) await sleep(w);
  lastCall = Date.now();
}
const API_USE = { n: 0, rest24: null, reset24: null, rest15: null };
// Header "ratelimit: "15m"; r=146; t=596, "24h"; r=0; t=54748" → { '15m': {r, t}, '24h': {r, t} }
function parseRate(res) {
  const out = {};
  const h = res?.headers?.get?.('ratelimit') || '';
  for (const m of h.matchAll(/"?(\w+)"?\s*;\s*r=(\d+)\s*;\s*t=(\d+)/g)) out[m[1]] = { r: +m[2], t: +m[3] };
  return out;
}
function noteRate(res) {
  const rl = parseRate(res);
  if (rl['24h']) { API_USE.rest24 = rl['24h'].r; API_USE.reset24 = Date.now() + rl['24h'].t * 1000; }
  if (rl['15m']) API_USE.rest15 = rl['15m'].r;
  return rl;
}
function berlinClock(ms) {
  return new Date(ms).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
function apiSummary() {
  if (!API_USE.n) return '';
  const rest = API_USE.rest24 != null ? ` · Tageskontingent: noch ${API_USE.rest24} von 600${API_USE.reset24 ? ` (voll wieder ab ${berlinClock(API_USE.reset24)})` : ''}` : '';
  return `Buffer-API: ${API_USE.n} Anfrage(n) in diesem Lauf${rest}`;
}
function rateWait(res, attempt) {
  const rl = parseRate(res);
  if (rl['15m'] && rl['15m'].r === 0) return Math.min(rl['15m'].t + 2, 900) * 1000;
  const ra = parseFloat(res?.headers?.get?.('retry-after'));
  return Number.isFinite(ra) && ra > 0 ? Math.min(ra, 120) * 1000 : Math.min(15000 * 2 ** attempt, 90000);
}
const RATE_TRIES = 4;
function dailyLimitHit(res) {
  const rl = parseRate(res);
  if (rl['24h'] && rl['24h'].r === 0) return Date.now() + rl['24h'].t * 1000;
  const ra = parseFloat(res?.headers?.get?.('retry-after'));
  return Number.isFinite(ra) && ra > 900 ? Date.now() + ra * 1000 : null;
}

async function gql(query, variables = {}, { retries = 0 } = {}) {
  for (let attempt = 0; ; attempt++) {
    let res, text;
    await pace();
    try {
      res = await fetch(API, {
        method: 'POST',
        headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(60000),
      });
      text = await res.text();
      API_USE.n++;
      noteRate(res);
    } catch (e) {
      if (attempt < retries) { await sleep(1500 * (attempt + 1)); continue; }
      throw networkHint(new URL(API).host, e);
    }
    if (res.status === 401 || res.status === 403) {
      throw new Stop(`Buffer lehnt den API-Schlüssel ab (HTTP ${res.status}). Schlüssel fehlt, ist falsch oder abgelaufen.\n` +
        `  → Neuen Schlüssel unter publish.buffer.com/settings/api erzeugen und über die Freigabe-Karte neu hinterlegen.`);
    }
    if (res.status === 429) {
      const until = dailyLimitHit(res);
      if (until) {
        throw new Stop(`Buffer-API-Tageslimit erreicht (600 Anfragen pro 24 Stunden im kostenlosen Plan). Wieder frei ab ${berlinClock(until)}.\n` +
          `  → Bereits geplante Posts veröffentlicht Buffer trotzdem. Diesen Befehl nach der genannten Zeit erneut ausführen, nichts erzwingen.`);
      }
      if (attempt < RATE_TRIES) {
        const w = rateWait(res, attempt);
        console.log(`  … Buffer bremst (HTTP 429), warte ${Math.round(w / 1000)} s`);
        await sleep(w); continue;
      }
      throw new Stop('Buffer antwortet auch nach mehreren Minuten mit HTTP 429 (zu viele Anfragen). Später erneut versuchen.');
    }
    if (res.status >= 500) {
      if (attempt < Math.max(retries, 2)) { await sleep(3000 * (attempt + 1)); continue; }
      throw new Stop(`Buffer antwortet mit HTTP ${res.status} (überlastet oder Störung). Später erneut versuchen.`);
    }
    let body;
    try { body = JSON.parse(text); } catch { throw new Stop(`Unerwartete Antwort von Buffer (HTTP ${res.status}): ${short(text, 200)}`); }
    if (body.errors?.length) {
      const e = new Error(body.errors.map((x) => x.message).join('; '));
      e.gql = body.errors;
      const code = body.errors[0]?.extensions?.code;
      if (code === 'UNAUTHENTICATED' || /unauthori[sz]ed|authenticat/i.test(e.message)) {
        throw new Stop(`Buffer: nicht angemeldet (${e.message}).\n  → API-Schlüssel fehlt oder ist ungültig.`);
      }
      if (code === 'RATE_LIMIT_EXCEEDED' && dailyLimitHit(res)) {
        throw new Stop(`Buffer-API-Tageslimit erreicht (600 Anfragen pro 24 Stunden). Wieder frei ab ${berlinClock(dailyLimitHit(res))}. Bereits geplante Posts veröffentlicht Buffer trotzdem.`);
      }
      if (code === 'RATE_LIMIT_EXCEEDED' && attempt < RATE_TRIES) {
        const w = rateWait(res, attempt);
        console.log(`  … Buffer bremst (Rate-Limit), warte ${Math.round(w / 1000)} s`);
        await sleep(w); continue;
      }
      if (code === 'UNEXPECTED' && attempt < Math.max(retries, 2)) { await sleep(3000 * (attempt + 1)); continue; }
      throw e;
    }
    return body.data;
  }
}

async function discover() {
  const d = await gql('query { account { organizations { id name } } }', {}, { retries: 2 });
  const orgs = d?.account?.organizations || [];
  if (!orgs.length) throw new Stop('Im Buffer-Konto wurde keine Organisation gefunden.');
  const found = [];
  for (const org of orgs) {
    const c = await gql(
      'query($org: OrganizationId!) { channels(input:{organizationId:$org}) { id name displayName service isLocked isDisconnected isQueuePaused allowedActions } }',
      { org: org.id }, { retries: 2 });
    for (const ch of c.channels || []) found.push({ ...ch, org });
  }
  const cfg = { organizationId: null, organization: null, channels: {}, problems: [], geprueft: new Date().toISOString() };
  for (const s of SERVICES) {
    const list = found.filter((c) => c.service === s);
    const ok = list.find((c) => !c.isLocked && !c.isDisconnected) || list[0];
    if (!ok) { cfg.problems.push(`${NAMES[s]}: nicht mit Buffer verbunden`); continue; }
    if (cfg.organizationId && ok.org.id !== cfg.organizationId) cfg.problems.push(`${NAMES[s]} liegt in einer anderen Buffer-Organisation (${ok.org.name})`);
    cfg.organizationId = cfg.organizationId || ok.org.id;
    cfg.organization = cfg.organization || ok.org.name;
    cfg.channels[s] = { id: ok.id, name: ok.displayName || ok.name, organizationId: ok.org.id };
    if (ok.isDisconnected) cfg.problems.push(`${NAMES[s]}: Verbindung getrennt – in Buffer neu verbinden`);
    if (ok.isLocked) cfg.problems.push(`${NAMES[s]}: Kanal gesperrt (Free-Plan-Limit von 3 Kanälen?)`);
    if (ok.isQueuePaused) cfg.problems.push(`${NAMES[s]}: Warteschlange pausiert – in Buffer fortsetzen`);
    if (Array.isArray(ok.allowedActions) && ok.allowedActions.length && !ok.allowedActions.includes('scheduleUpdates')) {
      cfg.problems.push(`${NAMES[s]}: Buffer erlaubt hier kein Planen (allowedActions: ${ok.allowedActions.join(', ')})`);
    }
  }
  if (!cfg.organizationId) cfg.organizationId = orgs[0].id;
  cfg.andereKanaele = found.filter((c) => !SERVICES.includes(c.service)).map((c) => `${c.service}:${c.displayName || c.name}`);
  return cfg;
}

async function loadConfig({ fresh = false } = {}) {
  if (!fresh && fs.existsSync(CONFIG)) {
    const c = readJson(CONFIG);
    if (Date.now() - Date.parse(c.geprueft || 0) < 12 * 3600 * 1000) return c;
  }
  const c = await discover();
  writeJson(CONFIG, c);
  return c;
}

const POST_FIELDS = 'id channelId status text dueAt sentAt';
const LIVE_FIELDS = 'id channelId status text dueAt sentAt externalLink error { message }';
// Eine Listen-Abfrage liefert bis zu 100 Posts auf einmal (statt einer Anfrage pro Post).
// stop(node) → true beendet das Blättern vorzeitig.
async function listPosts(cfg, statuses, channelIds, { fields = POST_FIELDS, stop = null, maxPages = 20 } = {}) {
  const out = [];
  let after = null;
  for (let page = 0; page < maxPages; page++) {
    const d = await gql(
      `query($org: OrganizationId!, $ids: [ChannelId!], $after: String) {
        posts(first: 100, after: $after, input: { organizationId: $org, filter: { channelIds: $ids, status: [${statuses.join(',')}] } }) {
          edges { node { ${fields} } } pageInfo { hasNextPage endCursor }
        } }`,
      { org: cfg.organizationId, ids: channelIds, after }, { retries: 2 });
    let done = false;
    for (const e of d.posts.edges) { out.push(e.node); if (stop && stop(e.node)) done = true; }
    if (done || !d.posts.pageInfo.hasNextPage) break;
    after = d.posts.pageInfo.endCursor;
  }
  return out;
}
const channelIdsOf = (cfg) => SERVICES.filter((x) => cfg.channels[x]).map((x) => cfg.channels[x].id);
// Viele Posts per ID holen, sparsam: erst Listen je Status-Gruppe (bricht ab, sobald alle gefunden sind),
// nur der Rest einzeln (z. B. gelöschte Posts → null). Ergebnis: { id: post | null }
async function fetchPosts(cfg, ids, { fields = LIVE_FIELDS, groups = [['scheduled', 'sending'], ['error'], ['sent']], known = {} } = {}) {
  const want = [...new Set(ids.filter(Boolean))];
  const found = {};
  for (const id of want) if (known[id]) found[id] = known[id];
  const missing = () => want.filter((id) => !(id in found));
  for (const g of groups) {
    if (!missing().length) break;
    const set = new Set(missing());
    try {
      await listPosts(cfg, g, channelIdsOf(cfg), { fields, maxPages: 30, stop: (n) => { if (set.has(n.id)) { found[n.id] = n; set.delete(n.id); } return set.size === 0; } });
    } catch (e) {
      if (e instanceof Stop) throw e; // Netz, Schlüssel, Tageslimit
      // Status-Gruppe kennt dieser Plan nicht → weiter mit der nächsten bzw. einzeln
    }
  }
  for (const id of missing()) {
    try {
      const d = await gql(`query($input: PostInput!) { post(input: $input) { ${fields} } }`, { input: { id } }, { retries: 2 });
      found[id] = d.post || null;
    } catch (e) {
      if (e instanceof Stop) throw e;
      if (/not.?found/i.test(e.message)) found[id] = null; else throw e;
    }
  }
  return found;
}
// "needs_approval" getrennt abfragen: kombiniert mit "scheduled" verschluckt die API sonst geplante Posts.
async function queueSnapshot(cfg, channelIds) {
  const a = await listPosts(cfg, ['scheduled', 'sending'], channelIds);
  let b = [];
  try { b = await listPosts(cfg, ['needs_approval'], channelIds); } catch { /* nicht jeder Plan kennt Freigaben */ }
  return [...a, ...b];
}

async function readPost(id) {
  try {
    const d = await gql('query($input: PostInput!) { post(input: $input) { id channelId status dueAt sentAt externalLink error { message } } }', { input: { id } }, { retries: 2 });
    return d.post;
  } catch (e) {
    if (e instanceof Stop) throw e;
    if (/not.?found/i.test(e.message)) return null;
    throw e;
  }
}

async function deletePost(id) {
  const d = await gql(`mutation($input: DeletePostInput!) { deletePost(input: $input) {
      __typename ... on DeletePostSuccess { id } ... on VoidMutationError { message } } }`, { input: { id } });
  if (d.deletePost?.message) throw new Error(d.deletePost.message);
  return true;
}

const CREATE = `mutation($input: CreatePostInput!) { createPost(input: $input) {
  __typename
  ... on PostActionSuccess { post { ${POST_FIELDS} } }
  ... on MutationError { message }
} }`;

// Probiert Varianten (volle Metadaten → minimal), bis Buffer annimmt.
// Lehnt Buffer nur ein einzelnes Feld ab ("Field "x" is not defined" / unbekannter Enum-Wert),
// wird genau dieses Feld entfernt und gemerkt – der Rest (Vorschaubild, madeForKids …) bleibt.
// Wiederholt NUR bei ausdrücklicher Ablehnung, nie nach Netzwerkfehlern (sonst Dubletten).
const STRIPPED = new Set();
function stripKey(obj, key, value) {
  if (!obj || typeof obj !== 'object') return false;
  let hit = false;
  for (const k of Object.keys(obj)) {
    if ((value === undefined && k === key) || (value !== undefined && obj[k] === value)) { delete obj[k]; hit = true; }
    else if (typeof obj[k] === 'object') hit = stripKey(obj[k], key, value) || hit;
  }
  return hit;
}
function applyStrips(input) {
  const c = JSON.parse(JSON.stringify(input));
  for (const s of STRIPPED) {
    const [kind, name] = s.split(':');
    for (const part of [c.metadata, c.assets]) kind === 'field' ? stripKey(part, name) : stripKey(part, undefined, name);
  }
  return c;
}
function fieldToStrip(msg) {
  let m = /Field "(\w+)" is not defined by type/.exec(msg || '');
  if (m && !['channelId', 'text', 'dueAt', 'mode', 'schedulingType', 'assets', 'metadata'].includes(m[1])) return `field:${m[1]}`;
  m = /Value "([^"]+)" does not exist in "\w+" enum/.exec(msg || '');
  if (m) return `value:${m[1]}`;
  return null;
}
async function createWithFallbacks(variants) {
  const errors = [];
  for (const v of variants) {
    for (let fix = 0; fix < 6; fix++) {
      const input = applyStrips(v.input);
      try {
        const d = await gql(CREATE, { input });
        const r = d.createPost;
        if (r?.post?.id) return { post: r.post, variant: v.name + (STRIPPED.size ? ` ohne ${[...STRIPPED].map((x) => x.split(':')[1]).join(',')}` : ''), errors };
        const strip = fieldToStrip(r?.message);
        if (strip && !STRIPPED.has(strip)) { STRIPPED.add(strip); continue; }
        errors.push(`${v.name}: ${r?.message || r?.__typename || 'unbekannter Fehler'}`);
        if (!isValidation(r?.message)) { const e = new Error(errors.join(' | ')); e.attempts = errors; throw e; }
      } catch (e) {
        if (e instanceof Stop || e.attempts) throw e;
        const strip = fieldToStrip(e.message);
        if (e.gql && strip && !STRIPPED.has(strip)) { STRIPPED.add(strip); continue; }
        errors.push(`${v.name}: ${e.message}`);
        if (!e.gql) { const x = new Error(errors.join(' | ')); x.attempts = null; throw x; }
      }
      break;
    }
  }
  const err = new Error(errors.join(' | '));
  err.attempts = errors;
  throw err;
}
function isValidation(msg) {
  if (!msg) return true;
  return !/limit|quota|maximum|upgrade|plan|paused|disconnected|reconnect|permission|not allowed|allows/i.test(msg);
}

async function uploadVideo(file, cfg) {
  const data = fs.readFileSync(file);
  if (data.length > 100 * 1024 * 1024) throw new Error('Video größer als 100 MB');
  const b64 = (s) => Buffer.from(s).toString('base64');
  let res, text;
  try {
    res = await fetch(UPLOAD, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        Authorization: `Bearer ${KEY}`,
        'Tus-Resumable': '1.0.0',
        'Content-Type': 'application/offset+octet-stream',
        'Upload-Length': String(data.length),
        'Upload-Metadata': `filename ${b64(path.basename(file))},organizationId ${b64(cfg.organizationId)}`,
      },
      body: data,
      signal: AbortSignal.timeout(180000),
    });
    text = await res.text();
  } catch (e) {
    const s = networkHint(new URL(UPLOAD).host, e);
    s.upload = true;
    throw s;
  }
  if (res.status === 401 || res.status === 403) {
    const e = new Error(`Upload abgelehnt (HTTP ${res.status}) – für ${new URL(UPLOAD).host} ist kein gültiger Schlüssel hinterlegt`);
    e.upload = true;
    throw e;
  }
  let j = {};
  try { j = JSON.parse(text); } catch { /* unten */ }
  if (!(res.status >= 200 && res.status < 300) || !j.id) {
    const e = new Error(`Upload fehlgeschlagen (HTTP ${res.status}): ${short(text, 160)}`);
    e.upload = true;
    throw e;
  }
  if (j.status && j.status !== 'ready') console.log(`  Hinweis: Buffer meldet Video-Status "${j.status}" für ${path.basename(file)}`);
  return j.id;
}

// ---------------------------------------------------------------- Repo / Woche
function weekDir(woche) {
  const d = path.join(ROOT, 'content', woche);
  if (!fs.existsSync(path.join(d, 'posting.json'))) throw new Stop(`content/${woche}/posting.json fehlt.`);
  return d;
}
function statusFile(woche) { return path.join(ROOT, 'content', woche, 'buffer-status.json'); }
function loadStatus(woche) {
  const f = statusFile(woche);
  return fs.existsSync(f) ? readJson(f) : { woche, posts: {} };
}

function repoSlug() {
  if (process.env.JARVIS_REPO) return process.env.JARVIS_REPO;
  const url = execFileSync('git', ['-C', ROOT, 'remote', 'get-url', 'origin'], { encoding: 'utf8' }).trim();
  const m = url.replace(/\.git$/, '').match(/([^/:]+)\/([^/]+)$/);
  if (!m) throw new Error(`Repo-Name aus "${url}" nicht lesbar`);
  return `${m[1]}/${m[2]}`;
}
// URL einer Datei, festgenagelt auf einen gepushten Commit (ändert sich nie wieder).
function rawUrl(rel) {
  const git = (...a) => execFileSync('git', ['-C', ROOT, ...a], { encoding: 'utf8' }).trim();
  const sha = git('log', '-1', '--format=%H', '--', rel);
  if (!sha) throw new Error(`${rel} ist nicht committet`);
  const dirty = git('status', '--porcelain', '--', rel);
  if (dirty) throw new Error(`${rel} hat ungespeicherte Änderungen – erst committen und pushen`);
  const remote = git('branch', '-r', '--contains', sha);
  if (!remote) throw new Error(`${rel} ist committet, aber noch nicht gepusht`);
  return `https://raw.githubusercontent.com/${repoSlug()}/${sha}/${rel}`;
}

function buildSchedule(woche, start) {
  const dir = weekDir(woche);
  const p = readJson(path.join(dir, 'posting.json'));
  const tz = p.zeitzone || 'Europe/Berlin';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start || '')) throw new Stop('Bitte Startdatum angeben: --start JJJJ-MM-TT (Tag 1 der Woche).');
  const plattformen = p.plattformen || SERVICES;
  return {
    tz, plattformen, meta: p,
    items: [...p.posts].map((post) => {
      const date = addDays(start, post.tag - 1);
      const time = post.uhrzeit || (p.feiertage || {})[date.slice(5)] || p.uhrzeit || '18:00';
      const due = zonedToUtc(date, time, tz);
      const specFile = path.join(dir, post.video.replace(/\.mp4$/, '.json'));
      const spec = fs.existsSync(specFile) ? readJson(specFile) : {};
      // Studio-Videos: Vorschaubild-Zeit aus der Begleitdatei des Renderers (Ende der Hook-Szene)
      const infoFile = path.join(ROOT, 'output', woche, post.video.replace(/\.mp4$/, '.info.json'));
      const info = fs.existsSync(infoFile) ? JSON.parse(fs.readFileSync(infoFile, 'utf8')) : {};
      return { ...post, date, time, dueAt: due.toISOString(), cover: spec.cover ?? info.cover ?? 2.2, videoRel: `output/${woche}/${post.video}`, coverRel: `output/${woche}/${post.video.replace(/\.mp4$/, '.jpg')}` };
    }).sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt)),
  };
}

// Eindeutiger Schlüssel je Post in buffer-status.json. Posts ohne eigenes Feld "uhrzeit" behalten
// den alten Schlüssel (nur der Tag), damit schon geplante Wochen gültig bleiben.
function postKey(it) {
  return it.uhrzeit ? `${it.tag}@${String(it.uhrzeit).replace(':', '')}` : String(it.tag);
}

function caption(item, service) {
  const tags = (item.hashtags || []).join(' ');
  if (service === 'youtube') {
    const t = [item.text, '', tags, tags.includes('#shorts') ? '' : '#shorts'].join('\n').trim();
    return t.slice(0, 4900);
  }
  return [item.text, '', tags].join('\n').trim().slice(0, 2150);
}
function ytTitle(item) {
  let t = (item.youtube_titel || short(item.text, 90)).replace(/[<>]/g, '');
  if (t.length > 100) t = t.replace(/\s*#shorts\s*$/i, '');
  return t.slice(0, 100);
}

function variantsFor(service, base, asset, item) {
  const v = [];
  const withThumb = { ...asset, video: { ...asset.video, metadata: { thumbnailOffset: Math.round(item.cover * 1000) } } };
  // Hinweis: "firstComment" (erster Kommentar) gibt es bei Buffer nur im Bezahl-Tarif – nicht senden,
  // sonst lehnt Buffer den ganzen Post ab. Die Frage zum Mitmachen steht deshalb im Text.
  const ig = { type: 'reel', shouldShareToFeed: true };
  const full = {
    instagram: { instagram: ig },
    tiktok: { tiktok: { title: ytTitle(item).replace(/\s*#shorts\s*$/i, '') } },
    youtube: { youtube: { title: ytTitle(item), type: 'short', categoryId: '27', privacy: 'public', madeForKids: false, embeddable: true, license: 'youtube', notifySubscribers: true } },
  }[service];
  const minimal = {
    instagram: { instagram: ig },
    tiktok: null,
    youtube: { youtube: { title: ytTitle(item), categoryId: '27' } },
  }[service];
  v.push({ name: 'voll', input: { ...base, assets: [withThumb], metadata: full } });
  v.push({ name: 'ohne-Vorschaubild', input: { ...base, assets: [asset], metadata: full } });
  v.push({ name: 'minimal', input: { ...base, assets: [asset], ...(minimal ? { metadata: minimal } : {}) } });
  return v;
}

function pickServices(opt, plattformen) {
  if (!opt.plattform) return plattformen.filter((s) => SERVICES.includes(s));
  const want = String(opt.plattform).split(',').map((s) => ALIAS[s.trim().toLowerCase()]).filter(Boolean);
  return plattformen.filter((s) => want.includes(s));
}
function pickDays(opt) {
  return opt.only ? String(opt.only).split(',').map(Number) : null;
}

// ---------------------------------------------------------------- Befehle
async function cmdCheck() {
  const cfg = await loadConfig({ fresh: true });
  console.log(`Buffer-Organisation: ${cfg.organization}`);
  for (const s of SERVICES) {
    const c = cfg.channels[s];
    console.log(`  ${c ? '✓' : '✗'} ${NAMES[s].padEnd(9)} ${c ? c.name : 'nicht verbunden'}`);
  }
  if (cfg.andereKanaele.length) console.log(`  (weitere Kanäle, werden ignoriert: ${cfg.andereKanaele.join(', ')})`);
  if (cfg.problems.length) {
    console.log('\nProbleme:');
    for (const p of cfg.problems) console.log('  ! ' + p);
    process.exitCode = 2;
  } else console.log('\nAlles verbunden. ✓');
  console.log(`(gespeichert in ${path.relative(ROOT, CONFIG)})`);
}

async function cmdPlan(woche, opt) {
  const s = buildSchedule(woche, opt.start);
  const services = pickServices(opt, s.plattformen);
  const days = pickDays(opt);
  console.log(`Zeitplan ${woche} (${s.tz}), Plattformen: ${services.map((x) => NAMES[x]).join(', ')}\n`);
  for (const it of s.items) {
    if (days && !days.includes(it.tag)) continue;
    const f = path.join(ROOT, it.videoRel);
    const ok = fs.existsSync(f);
    const past = Date.parse(it.dueAt) < Date.now() + MIN_LEAD_MS;
    console.log(`  Tag ${it.tag}  ${berlin(it.dueAt, s.tz)} Uhr  ${it.video.padEnd(22)} ${it.bereich || ''}` +
      `${ok ? '' : '   ✗ VIDEO FEHLT'}${past ? '   ✗ LIEGT IN DER VERGANGENHEIT' : ''}`);
    console.log(`         YouTube: ${ytTitle(it)}`);
  }
  return s;
}

async function cmdTest() {
  const cfg = await loadConfig({ fresh: true });
  if (cfg.problems.length) { for (const p of cfg.problems) console.log('  ! ' + p); }
  const services = SERVICES.filter((s) => cfg.channels[s]);
  if (!services.length) throw new Stop('Keine Kanäle verbunden – erst Instagram, TikTok und YouTube in Buffer verbinden.');
  // Testvideo: das erste vorhandene Video der jüngsten Woche, die noch Videos hat (fertige Wochen werden aufgeräumt)
  const weeks = fs.readdirSync(path.join(ROOT, 'output')).filter((d) => d.startsWith('woche-')).sort().reverse();
  const wk = weeks.find((w) => fs.readdirSync(path.join(ROOT, 'output', w)).some((f) => f.endsWith('.mp4')));
  if (!wk) throw new Stop('Kein Video im Ordner output/ gefunden – für den Test wird ein fertiges MP4 gebraucht.');
  const vid = fs.readdirSync(path.join(ROOT, 'output', wk)).find((f) => f.endsWith('.mp4'));
  const file = path.join(ROOT, 'output', wk, vid);
  let asset, how;
  try { asset = { video: { id: await uploadVideo(file, cfg) } }; how = 'Upload zu Buffer'; console.log(`✓ Video-Upload zu Buffer klappt (${vid})`); } catch (e) {
    console.log(`! Upload nicht möglich: ${e.message.split('\n')[0]}\n  → Test nutzt stattdessen die öffentliche GitHub-URL`);
    asset = { video: { url: rawUrl(`output/${wk}/${vid}`) } }; how = 'GitHub-URL';
  }
  // Entwurf weit in der Zukunft: selbst wenn Buffer "Entwurf" ignorieren würde, wird nichts veröffentlicht – er wird sofort gelöscht.
  const due = new Date(Date.now() + 30 * 86400000).toISOString();
  let failed = 0;
  for (const s of services) {
    const item = { text: 'Jarvis Verbindungstest – wird sofort wieder gelöscht.', hashtags: [], youtube_titel: 'Jarvis Verbindungstest', cover: 2.2 };
    const base = { channelId: cfg.channels[s].id, text: item.text, schedulingType: 'automatic', mode: 'customScheduled', dueAt: due, saveToDraft: true };
    try {
      const r = await createWithFallbacks(variantsFor(s, base, asset, item));
      const back = await readPost(r.post.id);
      await deletePost(r.post.id);
      const gone = !(await readPost(r.post.id).catch(() => null));
      console.log(`✓ ${NAMES[s].padEnd(9)} Entwurf angelegt (${back?.status || r.post.status}, Variante "${r.variant}"), gelesen, gelöscht${gone ? '' : ' (Löschung noch nicht bestätigt)'}`);
    } catch (e) {
      failed++;
      console.log(`✗ ${NAMES[s].padEnd(9)} ${e.message}`);
    }
  }
  console.log(`\nMedienweg: ${how}`);
  if (failed) { process.exitCode = 2; console.log(`${failed} Kanal/Kanäle mit Fehler – siehe oben.`); } else console.log('Test bestanden. ✓ Es wurde nichts veröffentlicht.');
}

async function cmdSchedule(woche, opt) {
  const s = buildSchedule(woche, opt.start);
  const dry = !!opt['dry-run'];
  const services = pickServices(opt, s.plattformen);
  const days = pickDays(opt);
  const cfg = await loadConfig({ fresh: true });
  const missing = services.filter((x) => !cfg.channels[x]);
  if (missing.length) console.log(`! Nicht verbunden, wird übersprungen: ${missing.map((x) => NAMES[x]).join(', ')}`);
  for (const p of cfg.problems) console.log('! ' + p);
  const active = services.filter((x) => cfg.channels[x]);
  const st = loadStatus(woche);
  st.start = opt.start;
  const snapshot = await queueSnapshot(cfg, active.map((x) => cfg.channels[x].id));
  const inQueue = Object.fromEntries(active.map((x) => [x, snapshot.filter((p) => p.channelId === cfg.channels[x].id && ACTIVE.includes(p.status))]));
  // Zustand unserer schon angelegten, noch kommenden Posts: aus der Warteschlange, Rest per Fehler-Liste bzw. einzeln
  const future = Object.values(st.posts).filter((r) => r.id && Date.parse(r.dueAt) >= Date.now() + MIN_LEAD_MS);
  const known = Object.fromEntries([...future.filter((r) => r.status === 'sent').map((r) => [r.id, { id: r.id, status: 'sent' }]), ...snapshot.map((p) => [p.id, p])]);
  const liveMap = dry ? {} : await fetchPosts(cfg, future.map((r) => r.id), { groups: [['error']], known });
  let mediaMode = opt.media || 'auto';
  const assets = {}; // video -> {upload id | url}
  const summary = { neu: 0, schon: 0, uebersprungen: 0, fehler: 0 };
  const save = () => { if (!dry) writeJson(statusFile(woche), st); };

  async function assetFor(it) {
    if (assets[it.video]) return assets[it.video];
    if (mediaMode !== 'url') {
      try {
        if (dry) { assets[it.video] = { video: { id: '(dry-run)' } }; return assets[it.video]; }
        const id = await uploadVideo(path.join(ROOT, it.videoRel), cfg);
        console.log(`  ↑ ${it.video} zu Buffer hochgeladen`);
        return (assets[it.video] = { video: { id } });
      } catch (e) {
        if (mediaMode === 'upload') throw e;
        console.log(`  ! Upload nicht möglich (${e.message.split('\n')[0]}) → ab jetzt öffentliche GitHub-URLs`);
        mediaMode = 'url';
      }
    }
    const url = rawUrl(it.videoRel);
    if (!dry) {
      const h = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(30000) }).catch(() => null);
      if (!h || !h.ok) throw new Error(`Video unter ${url} nicht erreichbar (HTTP ${h?.status ?? 'keine Verbindung'})`);
    }
    return (assets[it.video] = { video: { url } });
  }

  console.log(`${dry ? '[Probelauf] ' : ''}Plane ${woche} ab ${opt.start} für ${active.map((x) => NAMES[x]).join(', ')}\n`);
  for (const it of s.items) {
    if (days && !days.includes(it.tag)) continue;
    const label = `Tag ${it.tag} ${berlin(it.dueAt, s.tz)} ${it.video}`;
    if (Date.parse(it.dueAt) < Date.now() + MIN_LEAD_MS) { console.log(`– ${label}: Zeitpunkt ist vorbei, übersprungen`); summary.uebersprungen++; continue; }
    if (!fs.existsSync(path.join(ROOT, it.videoRel))) { console.log(`✗ ${label}: Video fehlt (${it.videoRel})`); summary.fehler++; continue; }
    for (const svc of active) {
      if (Array.isArray(it.plattformen) && !it.plattformen.map((x) => ALIAS[x] || x).includes(svc)) continue;
      const key = `${postKey(it)}:${svc}`;
      const chId = cfg.channels[svc].id;
      const rec = st.posts[key];
      // 1) schon von uns angelegt und noch da?
      if (rec?.id && !dry) {
        const live = rec.id in liveMap ? liveMap[rec.id] : await readPost(rec.id).catch(() => null);
        if (live && rec.dueAt === it.dueAt && live.status !== 'error') { console.log(`= ${NAMES[svc].padEnd(9)} ${label}: schon geplant (${live.status})`); summary.schon++; continue; }
        if (live && rec.dueAt !== it.dueAt && ACTIVE.includes(live.status)) {
          // Neues Startdatum → alten Termin dieses Posts entfernen, damit nichts doppelt läuft.
          await deletePost(rec.id);
          inQueue[svc] = inQueue[svc].filter((p) => p.id !== rec.id);
          console.log(`↻ ${NAMES[svc].padEnd(9)} Tag ${it.tag}: alter Termin ${berlin(rec.dueAt)} entfernt`);
        }
        if (live && live.status === 'error') {
          await deletePost(rec.id).catch(() => {});
          inQueue[svc] = inQueue[svc].filter((p) => p.id !== rec.id);
        }
      }
      // 2) passender Post schon in der Warteschlange (gleicher Kanal, ±60 s, gleicher Textanfang)?
      const head = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      const sameTime = inQueue[svc].filter((p) => p.dueAt && Math.abs(Date.parse(p.dueAt) - Date.parse(it.dueAt)) <= 60000);
      const dup = sameTime.find((p) => p.text === undefined || head(p.text) === head(caption(it, svc)));
      if (dup) {
        console.log(`= ${NAMES[svc].padEnd(9)} ${label}: liegt schon in der Buffer-Warteschlange`);
        if (dup.id) st.posts[key] = { id: dup.id, tag: it.tag, channel: svc, dueAt: it.dueAt, video: it.video, status: dup.status, uebernommen: true };
        summary.schon++; continue;
      }
      if (sameTime.length) console.log(`  ! ${NAMES[svc]}: Zur selben Zeit liegt schon ein anderer Post in Buffer (${short(sameTime[0].text, 40)}…) – unserer kommt trotzdem dazu`);
      // 3) Free-Plan-Limit
      if (inQueue[svc].length >= QUEUE_LIMIT) {
        console.log(`– ${NAMES[svc].padEnd(9)} ${label}: Warteschlange voll (${QUEUE_LIMIT}), wird später nachgeplant`);
        summary.uebersprungen++; continue;
      }
      const base = { channelId: chId, text: caption(it, svc), schedulingType: 'automatic', mode: 'customScheduled', dueAt: it.dueAt };
      if (dry) {
        console.log(`✓ ${NAMES[svc].padEnd(9)} ${label}: würde geplant (${base.text.length} Zeichen${svc === 'youtube' ? `, Titel "${ytTitle(it)}"` : ''})`);
        inQueue[svc].push({ dueAt: it.dueAt, text: base.text });
        summary.neu++; continue;
      }
      try {
        const asset = await assetFor(it);
        const r = await createWithFallbacks(variantsFor(svc, base, asset, it));
        st.posts[key] = { id: r.post.id, tag: it.tag, channel: svc, dueAt: it.dueAt, video: it.video, status: r.post.status, variante: r.variant, medien: asset.video.id ? 'upload' : 'url', angelegt: new Date().toISOString() };
        inQueue[svc].push(r.post);
        save();
        const drift = r.post.dueAt ? Math.abs(Date.parse(r.post.dueAt) - Date.parse(it.dueAt)) : 0;
        console.log(`✓ ${NAMES[svc].padEnd(9)} ${label}: geplant${r.variant !== 'voll' ? ` (Variante "${r.variant}")` : ''}${drift > 60000 ? `  ! Buffer meldet ${berlin(r.post.dueAt)}` : ''}`);
        summary.neu++;
      } catch (e) {
        if (e instanceof Stop) { save(); throw e; }
        console.log(`✗ ${NAMES[svc].padEnd(9)} ${label}: ${e.message}`);
        st.posts[key] = { ...(st.posts[key] || {}), tag: it.tag, channel: svc, dueAt: it.dueAt, video: it.video, fehler: e.message, zeit: new Date().toISOString() };
        save();
        summary.fehler++;
        if (!e.attempts && !e.upload) {
          // Unklarer Zustand (z. B. Zeitüberschreitung) → Warteschlange neu lesen, bevor es weitergeht.
          const snap = await queueSnapshot(cfg, [chId]).catch(() => []);
          inQueue[svc] = snap.filter((p) => ACTIVE.includes(p.status));
        }
      }
    }
  }
  save();
  console.log(`\nErgebnis: ${summary.neu} neu${dry ? ' (Probelauf)' : ''}, ${summary.schon} schon geplant, ${summary.uebersprungen} übersprungen, ${summary.fehler} Fehler.`);
  if (summary.fehler) process.exitCode = 2;
}

async function cmdStatus(woche) {
  const st = loadStatus(woche);
  const order = ['instagram', 'tiktok', 'youtube'];
  const keys = Object.keys(st.posts).sort((a, b) => (Date.parse(st.posts[a].dueAt) || 0) - (Date.parse(st.posts[b].dueAt) || 0)
    || order.indexOf(st.posts[a].channel) - order.indexOf(st.posts[b].channel));
  if (!keys.length) { console.log(`Für ${woche} ist noch nichts über Buffer geplant.`); return; }
  const counts = {};
  let changed = false;
  // Gesendete Posts mit Link ändern sich nicht mehr → nicht erneut abfragen (spart API-Anfragen)
  const final = (r) => r.status === 'sent' && r.link;
  const cfg = await loadConfig();
  const live = await fetchPosts(cfg, keys.map((k) => st.posts[k]).filter((r) => r.id && !final(r)).map((r) => r.id));
  for (const k of keys) {
    const rec = st.posts[k];
    const svc = rec.channel;
    const tagLabel = `Tag ${rec.tag ?? parseInt(k)}`;
    if (!rec.id) { console.log(`✗ ${tagLabel} ${NAMES[svc].padEnd(9)} nie angelegt: ${short(rec.fehler, 120)}`); counts.fehlt = (counts.fehlt || 0) + 1; continue; }
    const p = final(rec) ? { status: 'sent', sentAt: rec.sentAt, externalLink: rec.link } : live[rec.id];
    const status = p ? p.status : 'gelöscht';
    counts[status] = (counts[status] || 0) + 1;
    const icon = { sent: '✓', scheduled: '·', sending: '…', error: '✗', needs_approval: '?', draft: '~' }[status] || '✗';
    const when = p?.sentAt ? `gepostet ${berlin(p.sentAt)}` : `geplant ${berlin(rec.dueAt)}`;
    console.log(`${icon} ${tagLabel} ${NAMES[svc].padEnd(9)} ${status.padEnd(10)} ${when}${p?.externalLink ? '  ' + p.externalLink : ''}${p?.error?.message ? '  FEHLER: ' + p.error.message : ''}`);
    if (rec.status !== status || (p?.externalLink && rec.link !== p.externalLink)) {
      Object.assign(rec, { status, ...(p?.externalLink ? { link: p.externalLink } : {}), ...(p?.sentAt ? { sentAt: p.sentAt } : {}), ...(p?.error?.message ? { fehler: p.error.message } : {}) });
      changed = true;
    }
  }
  if (changed) writeJson(statusFile(woche), st);
  console.log('\n' + Object.entries(counts).map(([k, v]) => `${v}× ${k}`).join(', '));
  if (counts.error || counts.fehlt || counts['gelöscht']) process.exitCode = 2;
}

async function cmdDelete(woche, opt) {
  const st = loadStatus(woche);
  const days = pickDays(opt);
  const services = opt.plattform ? pickServices(opt, SERVICES) : SERVICES;
  let n = 0;
  // Uhrzeit eines Posts: steht im Schlüssel ("3@2100:instagram"), sonst die Standard-Uhrzeit der Woche
  const hhmm = opt.uhrzeit ? String(opt.uhrzeit).replace(':', '').padStart(4, '0') : null;
  const std = hhmm ? String(readJson(path.join(weekDir(woche), 'posting.json')).uhrzeit || '18:00').replace(':', '').padStart(4, '0') : null;
  const timeOf = (k) => (k.match(/^\d+@(\d{4}):/) || [])[1] || std;
  const pick = Object.entries(st.posts).filter(([k, rec]) => rec.id && (!days || days.includes(parseInt(k))) && services.includes(rec.channel) && (!hhmm || timeOf(k) === hhmm));
  const live = pick.length ? await fetchPosts(await loadConfig(), pick.map(([, r]) => r.id), { groups: [['scheduled', 'sending'], ['error'], ['sent']] }) : {};
  for (const [k, rec] of pick) {
    const tag = parseInt(k);
    const p = live[rec.id];
    if (!p) { delete st.posts[k]; continue; }
    if (p.status === 'sent') { console.log(`– Tag ${tag} ${NAMES[rec.channel]}: schon gepostet, bleibt`); continue; }
    if (opt['dry-run']) { console.log(`würde löschen: Tag ${tag} ${NAMES[rec.channel]} (${p.status})`); continue; }
    await deletePost(rec.id);
    delete st.posts[k];
    n++;
    console.log(`✓ gelöscht: Tag ${tag} ${NAMES[rec.channel]}`);
  }
  if (!opt['dry-run']) writeJson(statusFile(woche), st);
  console.log(`${n} Post(s) gelöscht.`);
}

// ---------------------------------------------------------------- Zahlen, erster Kommentar, Kommentare
// Buffer liefert pro gesendetem Post echte Kennzahlen (kostenlos). Umrechnung ins Format von scripts/auswertung.py.
// Buffer nennt Likes "reactions" (Stand Dezember 2026); "likes" bleibt für den Fall, dass sich das ändert
const METRIC_KEYS = { views: 'aufrufe', likes: 'likes', reactions: 'likes', comments: 'kommentare', shares: 'geteilt', saves: 'gespeichert', follows: 'neue_follower', reach: 'reichweite', impressions: 'impressionen' };

function itemsByKey(woche, st) {
  if (!st.start) throw new Stop(`In content/${woche}/buffer-status.json fehlt das Startdatum – erst "schedule" ausführen.`);
  const s = buildSchedule(woche, st.start);
  const map = {};
  for (const it of s.items) for (const svc of SERVICES) map[`${postKey(it)}:${svc}`] = it;
  return { s, map };
}

async function cmdStats(woche) {
  const st = loadStatus(woche);
  const { map } = itemsByKey(woche, st);
  const videos = {};
  let gesendet = 0, offen = 0;
  // Nur Posts, deren Termin vorbei ist; alle per Listen-Abfrage auf einmal (statt einer Anfrage pro Post)
  const due = Object.entries(st.posts).filter(([k, rec]) => rec.id && map[k] && (Date.parse(rec.dueAt) <= Date.now() || rec.status === 'sent'));
  offen += Object.entries(st.posts).filter(([k, rec]) => rec.id && map[k]).length - due.length;
  const live = due.length ? await fetchPosts(await loadConfig(), due.map(([, r]) => r.id), {
    fields: 'id status sentAt externalLink metricsUpdatedAt metrics { type value unit }', groups: [['sent'], ['error']] }) : {};
  for (const [k, rec] of due) {
    const it = map[k];
    const p = live[rec.id];
    if (!p || p.status !== 'sent') { offen++; continue; }
    gesendet++;
    const name = it.video.replace(/\.mp4$/, '');
    const infoFile = path.join(ROOT, 'output', woche, `${name}.info.json`);
    const info = fs.existsSync(infoFile) ? readJson(infoFile) : {};
    const v = (videos[name] ||= { video: name, bereich: it.bereich || null, gepostet: p.sentAt || it.dueAt, uhrzeit: it.time, dauer_s: info.duration ?? null, plattformen: {} });
    const m = {};
    for (const x of p.metrics || []) m[x.type] = x.value;
    const plat = { link: p.externalLink || null, stand: p.metricsUpdatedAt || null };
    for (const [from, to] of Object.entries(METRIC_KEYS)) if (m[from] != null) plat[to] = m[from];
    // TikTok meldet Reichweite 0, obwohl es Aufrufe gibt: Das ist ein fehlender Wert, keine echte 0
    if (plat.reichweite === 0 && plat.aufrufe > 0) delete plat.reichweite;
    // Ø Wiedergabe: Buffer gibt sie als Zahl ohne Einheit; Millisekunden erkennen (größer als 5× Videolänge)
    if (m.averageTimeWatched != null) {
      let w = m.averageTimeWatched;
      if (v.dauer_s && w > v.dauer_s * 5) w /= 1000;
      if (!v.dauer_s || w <= v.dauer_s * 1.5) plat.wiedergabe_s = Math.round(w * 10) / 10;
    }
    if (m.engagementRate != null) plat.engagement_prozent = m.engagementRate;
    plat.roh = (p.metrics || []).map((x) => `${x.type}=${x.value}${x.unit === 'percentage' ? '%' : ''}`).join(' ');
    v.plattformen[rec.channel] = plat;
  }
  const out = { woche, abgerufen: new Date().toISOString(), quelle: 'Buffer-API', videos: Object.values(videos) };
  if (out.videos.length) writeJson(path.join(weekDir(woche), 'zahlen.json'), out);
  console.log(`Zahlen für ${woche}: ${gesendet} gesendete Posts (${offen} noch nicht gesendet) → content/${woche}/zahlen.json\n`);
  for (const v of out.videos) {
    const teile = SERVICES.filter((x) => v.plattformen[x]).map((x) => {
      const q = v.plattformen[x];
      return `${NAMES[x]} ${q.aufrufe ?? '–'} Aufrufe, ${q.likes ?? '–'} Likes, ${q.kommentare ?? '–'} Komm., ${(q.geteilt ?? 0) + (q.gespeichert ?? 0)} geteilt/gesp.`;
    });
    console.log(`${v.video.padEnd(18)} ${teile.join(' | ')}`);
  }
  if (!out.videos.length) console.log('Noch kein Post gesendet – nichts zu zählen.');
}

// Alle Posts aus allen Wochen (für die Zuordnung Kommentar → Video)
function allPostIds() {
  const out = {};
  for (const w of fs.readdirSync(path.join(ROOT, 'content')).filter((x) => /^woche-\d+$/.test(x))) {
    const st = loadStatus(w);
    for (const rec of Object.values(st.posts || {})) if (rec.id) out[rec.id] = { woche: w, video: rec.video, kanal: rec.channel };
  }
  return out;
}
const LOG_FILE = path.join(ROOT, 'content', 'kommentare-log.json');
const loadLog = () => (fs.existsSync(LOG_FILE) ? readJson(LOG_FILE) : { antworten: [] });

async function cmdKommentare(opt) {
  const cfg = await loadConfig();
  const ids = SERVICES.filter((x) => cfg.channels[x]).map((x) => cfg.channels[x].id);
  const byId = Object.fromEntries(SERVICES.filter((x) => cfg.channels[x]).map((x) => [cfg.channels[x].id, x]));
  const tage = Number(opt.tage || 7);
  const since = new Date(Date.now() - tage * 864e5).toISOString();
  const posts = allPostIds();
  const log = loadLog();
  const answered = new Set(log.antworten.map((a) => a.id));
  const list = [];
  let after = null;
  for (let page = 0; page < 10; page++) {
    const d = await gql(`query($input: EngagementInboxByChannelIdsInput!, $after: String) { engagementInboxByChannelIds(first: 50, after: $after, input: $input) {
        edges { node { id channelId text publishedAt isOwnEngagement repliedAt parentId publicUrl status author { name username } ... on Comment { postId isHidden isDeleted } } }
        pageInfo { hasNextPage endCursor } } }`,
      { input: { organizationId: cfg.organizationId, channelIds: ids, engagementType: 'comment', filters: { publishedAt: { from: since, to: new Date().toISOString() } } }, after }, { retries: 2 });
    const c = d.engagementInboxByChannelIds;
    for (const e of c.edges) list.push(e.node);
    if (!c.pageInfo.hasNextPage) break;
    after = c.pageInfo.endCursor;
  }
  const offen = list.filter((e) => !e.isOwnEngagement && !e.isHidden && !e.isDeleted && !e.repliedAt && e.status !== 'replied' && e.status !== 'dismissed' && !answered.has(e.id))
    .map((e) => ({ id: e.id, kanal: byId[e.channelId], autor: e.author?.username || e.author?.name || '?', text: e.text, video: posts[e.postId]?.video || null, woche: posts[e.postId]?.woche || null, zeit: e.publishedAt, antwort_auf: e.parentId || null, link: e.publicUrl || null }));
  if (opt.json) { console.log(JSON.stringify(offen, null, 2)); return; }
  console.log(`${list.length} Kommentare in den letzten ${tage} Tagen, davon ${offen.length} offen (unbeantwortet, nicht von uns):\n`);
  for (const e of offen) console.log(`[${e.id}] ${NAMES[e.kanal] || e.kanal} · ${e.video || 'unbekanntes Video'} · @${e.autor}: ${short(e.text, 200)}`);
}

async function cmdAntworten(file, opt) {
  if (!file || !fs.existsSync(file)) throw new Stop('Datei mit Antworten angeben: node scripts/buffer.js antworten antworten.json');
  const items = readJson(file);
  const log = loadLog();
  const done = new Set(log.antworten.map((a) => a.id));
  // Schutz vor Spam-Verdacht: höchstens MAX_PRO_TAG Antworten in 24 h, derselbe Text höchstens 2× in 7 Tagen
  const MAX_PRO_TAG = Number(opt.max || 20);
  const now = Date.now();
  const norm = (t) => t.toLowerCase().replace(/[^a-zäöüß0-9]+/g, ' ').trim();
  const letzte24 = () => log.antworten.filter((a) => now - Date.parse(a.zeit) < 864e5).length;
  const benutzt = (t) => log.antworten.filter((a) => now - Date.parse(a.zeit) < 7 * 864e5 && norm(a.text) === norm(t)).length;
  let n = 0;
  for (const a of items) {
    const text = String(a.text || '').trim();
    if (!a.id || !text) continue;
    if (done.has(a.id)) { console.log(`= ${a.id}: schon beantwortet`); continue; }
    if (text.length > 300) { console.log(`✗ ${a.id}: Antwort zu lang (${text.length} Zeichen, max. 300)`); continue; }
    if (/https?:\/\/|www\./i.test(text)) { console.log(`✗ ${a.id}: keine Links in Antworten`); continue; }
    if (benutzt(text) >= 2) { console.log(`✗ ${a.id}: dieser Text wurde in 7 Tagen schon 2× benutzt – bitte anders formulieren`); continue; }
    if (letzte24() >= MAX_PRO_TAG) { console.log(`– Tageslimit erreicht (${MAX_PRO_TAG} Antworten in 24 h). Rest morgen.`); break; }
    if (opt['dry-run']) { log.antworten.push({ id: a.id, text, zeit: new Date().toISOString() }); n++; console.log(`würde antworten auf ${a.id}: ${text}`); continue; } // nur im Speicher
    const r = await gql(`mutation($input: ReplyToEngagementInput!) { replyToEngagement(input: $input) { __typename
        ... on ReplyToEngagementSuccess { engagement { id } } ... on LimitReachedError { message } ... on VoidMutationError { message } } }`,
      { input: { engagementId: a.id, engagementType: 'comment', text } });
    const res = r.replyToEngagement;
    if (res.__typename === 'LimitReachedError') { console.log(`– Buffer-Limit für Antworten erreicht: ${res.message}`); break; }
    if (res.__typename !== 'ReplyToEngagementSuccess') { console.log(`✗ ${a.id}: ${res.message || res.__typename}`); continue; }
    log.antworten.push({ id: a.id, text, zeit: new Date().toISOString(), video: a.video || null });
    writeJson(LOG_FILE, log);
    n++;
    console.log(`✓ ${a.id}: beantwortet`);
  }
  console.log(opt['dry-run'] ? `${n} Antwort(en) würden gesendet (Probelauf).` : `${n} Antwort(en) gesendet.`);
}

// ---------------------------------------------------------------- main
async function main() {
  const opt = args(process.argv.slice(2));
  const [cmd, woche] = opt._;
  switch (cmd) {
    case 'check': return cmdCheck();
    case 'plan': return cmdPlan(woche, opt);
    case 'test': return cmdTest();
    case 'schedule': return cmdSchedule(woche, opt);
    case 'status': return cmdStatus(woche);
    case 'delete': return cmdDelete(woche, opt);
    case 'stats': return cmdStats(woche, opt);
    case 'kommentare': return cmdKommentare(opt);
    case 'antworten': return cmdAntworten(woche, opt);
    default:
      console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1).filter((l, i, a) => a.slice(0, i + 1).every((x) => x.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
      process.exitCode = cmd ? 1 : 0;
  }
}

module.exports = { zonedToUtc, addDays, buildSchedule, caption, ytTitle };

if (require.main === module) {
  main().then(() => { const a = apiSummary(); if (a) console.log(`\n${a}`); }).catch((e) => {
    console.error(e instanceof Stop ? `\n✗ ${e.message}` : `\n✗ Unerwarteter Fehler: ${e.stack || e}`);
    const a = apiSummary(); if (a) console.error(a);
    process.exit(e instanceof Stop ? 3 : 1);
  });
}
