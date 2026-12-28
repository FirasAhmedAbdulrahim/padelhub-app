import { MatchLog } from './log.js';
import { pack, unpack } from './signal.js';

const $ = (id) => document.getElementById(id);
const KEY = 'padelhub-spike-1';
const t0 = Date.now();
const notes = [];
const note = (s) => { notes.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`); $('notes').textContent = notes.slice(-60).join('\n'); };
let saved = null;
try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* first run */ }
const me = saved?.me ?? crypto.randomUUID().slice(0, 6);
const m = new MatchLog(me, saved?.state);
const peers = new Map();
let nextPeer = 1;
let offerPeer = null;
let stream = null;
let lastBurst = null;
const waiting = new Map();

const show = (id) => { for (const s of document.querySelectorAll('section')) s.hidden = s.id !== id; };
const alive = (p) => p.dc?.readyState === 'open' && Date.now() - p.heard < 4000;

function render() {
  const s = m.score;
  $('a').textContent = s.A;
  $('b').textContent = s.B;
  const live = [...peers.values()].filter(alive).length;
  $('role').textContent = m.match ? (m.isHost ? 'This device keeps the score' : 'Following the host') : 'No match';
  $('link').textContent = live ? `${live} connected` : 'Not connected';
  $('link').className = live ? 'ok' : 'bad';
  $('pend').textContent = m.pending.length ? `${m.pending.length} points waiting to sync` : '';
  $('take').hidden = !m.match || m.isHost || live > 0;
  $('burst').disabled = !live || m.isHost;
  $('add').hidden = !m.isHost;
}
m.onChange = () => { localStorage.setItem(KEY, JSON.stringify({ me, state: m.save() })); render(); };
m.onEvent = (ev) => { const w = waiting.get(ev.id); if (w) { waiting.delete(ev.id); w(); } };

function peer() {
  const p = { id: nextPeer++, pc: new RTCPeerConnection({ iceServers: [] }), dc: null, heard: 0, silent: 0 };
  peers.set(p.id, p);
  p.pc.onconnectionstatechange = () => { note(`peer ${p.id}: ${p.pc.connectionState}`); p.onstate?.(p.pc.connectionState); render(); };
  return p;
}
function wire(p, dc) {
  p.dc = dc;
  const send = (msg) => { if (dc.readyState === 'open') dc.send(JSON.stringify(msg)); };
  dc.onopen = async () => {
    p.heard = Date.now();
    m.peers.add(send);
    send(m.hello());
    note(`peer ${p.id}: open, ${p.from ? Date.now() - p.from : '?'} ms after the last scan`);
    show('match');
    render();
    const stats = await p.pc.getStats();
    stats.forEach((r) => { if (r.type === 'candidate-pair' && r.nominated) note(`peer ${p.id}: path ${stats.get(r.localCandidateId)?.candidateType} to ${stats.get(r.remoteCandidateId)?.candidateType}`); });
  };
  dc.onclose = () => { m.peers.delete(send); note(`peer ${p.id}: closed`); peers.delete(p.id); render(); };
  dc.onmessage = (e) => { p.heard = Date.now(); m.receive(JSON.parse(e.data), send); };
}
const gathered = (pc) => new Promise((done) => {
  if (pc.iceGatheringState === 'complete') return done();
  pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState === 'complete' && done());
  setTimeout(done, 3000);
});

function drawQr(text) {
  const q = qrcode(0, 'L');
  q.addData(text);
  q.make();
  const n = q.getModuleCount(), c = $('qr'), k = 8, x = c.getContext('2d');
  c.width = c.height = (n + 8) * k;
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#000';
  for (let r = 0; r < n; r++) for (let i = 0; i < n; i++) if (q.isDark(r, i)) x.fillRect((i + 4) * k, (r + 4) * k, k, k);
  $('code').value = text;
}

async function invite() {
  if (!m.match || !m.isHost) m.start(crypto.randomUUID().slice(0, 8));
  const p = (offerPeer = peer());
  wire(p, p.pc.createDataChannel('match'));
  await p.pc.setLocalDescription(await p.pc.createOffer());
  await gathered(p.pc);
  drawQr(pack(p.pc.localDescription));
  $('qrtitle').textContent = '1. On the other device: tap Join, then scan this';
  $('scanreply').hidden = false;
  show('pair');
}
async function gotOffer(text) {
  const p = peer();
  p.from = Date.now();
  p.pc.ondatachannel = (e) => wire(p, e.channel);
  p.onstate = (s) => { if (s === 'failed' && !p.dc) { $('qrtitle').textContent = 'This code timed out. Go back and join again.'; } };
  await p.pc.setRemoteDescription(unpack(text));
  await p.pc.setLocalDescription(await p.pc.createAnswer());
  await gathered(p.pc);
  drawQr(pack(p.pc.localDescription));
  $('qrtitle').textContent = '2. Show this to the first device';
  $('scanreply').hidden = true;
  show('pair');
}
async function gotAnswer(text) {
  offerPeer.from = Date.now();
  await offerPeer.pc.setRemoteDescription(unpack(text));
}

let facing = 'environment';
let onScan = null;
async function scan(cb) {
  onScan = cb;
  show('scan');
  try { await camera(); } catch (e) { note(`camera: ${e.name}`); $('scanmsg').textContent = `Camera not available (${e.name})`; }
}
async function camera() {
  stopCamera();
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } } });
  const v = $('video');
  v.srcObject = stream;
  await v.play();
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  const mine = stream;
  const tick = () => {
    if (stream !== mine) return;
    if (v.videoWidth) {
      const k = Math.min(1, 720 / v.videoWidth);
      c.width = v.videoWidth * k; c.height = v.videoHeight * k;
      x.drawImage(v, 0, 0, c.width, c.height);
      const hit = jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
      if (hit?.data.startsWith('PH1|')) return void scanned(hit.data);
    }
    setTimeout(tick, 100);
  };
  tick();
}
function stopCamera() { stream?.getTracks().forEach((t) => t.stop()); stream = null; }
async function scanned(text) {
  stopCamera();
  try { await onScan(text); } catch (e) { note(`scan: ${e.message}`); $('scanmsg').textContent = e.message; }
}

async function burst() {
  const before = m.log.length, rtt = [];
  $('burst').disabled = true;
  await Promise.all(Array.from({ length: 100 }, (_, i) => new Promise((ok) => {
    setTimeout(() => {
      const at = performance.now();
      const giveUp = setTimeout(ok, 15000);
      const id = m.point(i % 2 ? 'B' : 'A');
      waiting.set(id, () => { clearTimeout(giveUp); rtt.push(performance.now() - at); ok(); });
    }, i * 50);
  })));
  rtt.sort((a, b) => a - b);
  const ids = new Set(m.log.map((e) => e.id));
  lastBurst = { sent: 100, back: rtt.length, added: m.log.length - before, doubled: m.log.length - ids.size, median: +rtt[rtt.length >> 1]?.toFixed(1), p95: +rtt[Math.floor(rtt.length * 0.95)]?.toFixed(1) };
  note(`100 points: ${lastBurst.back} back, ${lastBurst.doubled} doubled, round trip median ${lastBurst.median} ms, p95 ${lastBurst.p95} ms`);
  $('result').textContent = notes.at(-1).replace(/^\S+ /, '');
  render();
}

setInterval(() => {
  m.beat();
  for (const p of peers.values()) {
    if (p.dc?.readyState !== 'open') continue;
    const gap = Date.now() - p.heard;
    if (gap > 4000 && !p.silent) { p.silent = p.heard; note(`peer ${p.id}: silent`); }
    if (gap < 2000 && p.silent) { note(`peer ${p.id}: back after ${Math.round((p.heard - p.silent) / 1000)} s`); p.silent = 0; }
  }
  render();
}, 1000);

let hiddenAt = 0;
const wake = () => navigator.wakeLock?.request('screen').catch(() => {});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); note('screen locked or app hidden'); }
  else { note(`screen back after ${Math.round((Date.now() - hiddenAt) / 1000)} s`); wake(); }
});
document.addEventListener('click', wake, { once: true });

$('host').onclick = invite;
$('join').onclick = () => scan(gotOffer);
$('scanreply').onclick = () => scan(gotAnswer);
$('add').onclick = invite;
$('rejoin').onclick = () => scan(gotOffer);
$('flip').onclick = () => { facing = facing === 'environment' ? 'user' : 'environment'; camera().catch((e) => note(e.name)); };
for (const b of document.querySelectorAll('.back')) b.onclick = () => { stopCamera(); show(m.match ? 'match' : 'home'); };
$('pa').onclick = () => m.point('A');
$('pb').onclick = () => m.point('B');
$('take').onclick = () => { m.takeOver(); note('took over as host'); };
$('burst').onclick = burst;
$('reset').onclick = () => { localStorage.removeItem(KEY); location.reload(); };
$('copy').onclick = async () => {
  const text = [navigator.userAgent, `installed: ${matchMedia('(display-mode: standalone)').matches}`, `score ${m.score.A}-${m.score.B}, log ${m.log.length}, waiting ${m.pending.length}, term ${m.term}, host: ${m.isHost}`, ...notes].join('\n');
  try { await navigator.share({ text }); } catch { try { await navigator.clipboard.writeText(text); $('copy').textContent = 'Copied'; } catch { /* the log is on screen */ } }
};
window.spike = { m, peers, gotOffer, gotAnswer, invite, notes, burst: () => burst().then(() => lastBurst), code: () => $('code').value,
  readQr: () => { const c = $('qr'); return jsQR(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height)?.data; } };
show(m.match ? 'match' : 'home');
render();
navigator.serviceWorker?.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => { $('offline').textContent = 'Ready to open offline'; });
