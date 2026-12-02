/* =====================================================
   app.js - everything the wedding page does
   1. settings   2. frame maker   3. camera
   4. album / upload / download / delete
   ===================================================== */

/* ======== EDIT THESE ======== */
const CONFIG = {
  couple: "Alvin & Joan",
  date: "Wedding Day, 2026",
  supabaseUrl: "https://vexbggnzehguwcmibprr.supabase.co",      // e.g. https://abcd1234.supabase.co
  supabaseKey: "sb_publishable_URkGoMOlEyBM5v251bteNQ_wuLMyli0",      // the "anon public" key
  bucket: "wedding-photos",
  maxMB: 50,
  adminPin: ""          // optional: set e.g. "7391", then open your link with ?admin=7391 to delete anything
};
/* ============================ */
/* ---------- Small helpers & connection settings ---------- */
/* $('x') is a shortcut for document.getElementById('x') */
const $ = id => document.getElementById(id);
$('date').textContent = CONFIG.date;
/* 'live' is true once the Supabase URL and key above are filled in */
const live = CONFIG.supabaseUrl && CONFIG.supabaseKey;
if (!live) $('demo').hidden = false;
/* Every Supabase Storage request starts from this address */
const base = CONFIG.supabaseUrl + '/storage/v1/object/';
/* Request headers that prove to Supabase who we are (the public key). New 'sb_' keys only need apikey. */
const H = CONFIG.supabaseKey.startsWith('sb_') ? { apikey: CONFIG.supabaseKey }   /* new publishable key */
  : { apikey: CONFIG.supabaseKey, Authorization: 'Bearer ' + CONFIG.supabaseKey };
/* True when a file name looks like a video */
const isVideo = n => /\.(mp4|mov|webm|m4v)$/i.test(n);

/* ---- frame templates (fy = which height of the photo stays visible) ---- */
const TPL = [
  { src: "images/frame-1.jpg", fy: .42 }, { src: "images/frame-2.jpg", fy: .55 },
  { src: "images/frame-3.jpg", fy: .5 },  { src: "images/hero.jpg", fy: .62 }
].map(t => { const i = new Image(); i.src = t.src; return { ...t, img: i }; });

/* Draws a picture so it fills a box completely (cropping the edges). fy = which part of the height to keep: 0 top, .5 middle, 1 bottom */
function cover(ctx, s, sw, sh, x, y, w, h, fy = .5) {
  const k = Math.max(w / sw, h / sh), dw = sw * k, dh = sh * k;
  ctx.drawImage(s, x - (dw - w) / 2, y - (dh - h) * fy, dw, dh);
}
/* Rounded-rectangle path (falls back to a plain rectangle on old browsers) */
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
/* THE FRAME MAKER. Paints the guest's picture + the chosen template onto canvas 'cv'.
   ti = template number (-1 = no frame), scale = 1 for preview / 3 for final 4K-class photo, mirror = flip the guest's picture left-right */
function compose(cv, src, sw, sh, ti, scale, mirror) {
  const c = cv.getContext('2d'), W = 1080, H2 = 1350, k = scale || 1;
  if (cv.width !== W * k) { cv.width = W * k; cv.height = H2 * k; }
  c.setTransform(k, 0, 0, k, 0, 0); c.imageSmoothingQuality = 'high';
  const drawG = (x, y, w, h) => {          /* guest picture, flipped like a mirror when asked */
    if (!mirror) return cover(c, src, sw, sh, x, y, w, h);
    c.save(); c.translate(x + w, 0); c.scale(-1, 1); cover(c, src, sw, sh, 0, y, w, h); c.restore();
  };
  if (ti < 0) { drawG(0, 0, W, H2); return; }
  const t = TPL[ti];
  c.fillStyle = '#f7fafd'; c.fillRect(0, 0, W, H2);
  c.save(); rr(c, 50, 50, 980, 860, 34); c.clip(); drawG(50, 50, 980, 860); c.restore();
  c.save(); rr(c, 50, 940, 980, 360, 34); c.clip();
  if (t.img.naturalWidth) cover(c, t.img, t.img.naturalWidth, t.img.naturalHeight, 50, 940, 980, 360, t.fy);
  const g = c.createLinearGradient(0, 940, 0, 1300); g.addColorStop(.3, 'rgba(20,40,70,0)'); g.addColorStop(1, 'rgba(20,40,70,.6)');
  c.fillStyle = g; c.fillRect(50, 940, 980, 360); c.restore();
  c.textAlign = 'center'; c.fillStyle = '#fff'; c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 14;
  c.font = 'italic 500 84px "Cormorant Garamond",Georgia,serif'; c.fillText(CONFIG.couple, W / 2, 1210);
  c.font = '400 30px Jost,sans-serif'; c.fillText(CONFIG.date.toUpperCase(), W / 2, 1262); c.shadowBlur = 0;
}

/* ---- live camera with frame ----
   The preview is the phone's own <video> shown directly, so it stays smooth and steady.
   The frame around it is plain CSS (see #stage in style.css). The canvas is only used
   once, at the very end, to make the final high-resolution photo. */
let snap, stream, facing = 'user', mirror = true, tsel = 0, busy = false;
const vid = $('vid');

/* Updates the frame around the live preview (picture strip, names, mirror) to match the current choices */
function applyTpl() {
  const t = TPL[tsel];
  $('stage').classList.toggle('plain', tsel < 0);
  if (t) { $('strip').style.backgroundImage = 'url(' + t.src + ')'; $('strip').style.backgroundPosition = 'center ' + (t.fy * 100) + '%'; }
  $('cName').textContent = CONFIG.couple; $('cDate').textContent = CONFIG.date.toUpperCase();
  vid.style.transform = mirror ? 'scaleX(-1)' : 'none';
}
/* Draws the row of small round frame choices at the bottom of the camera */
function chips() {
  $('chips').replaceChildren();
  [...TPL.map((t, i) => [i, t.src]), [-1, null]].forEach(([i, s]) => {
    const b = document.createElement('button'); b.className = 'chip' + (i === tsel ? ' sel' : '');
    if (s) b.style.backgroundImage = 'url(' + s + ')'; else b.textContent = 'None';
    b.onclick = () => { tsel = i; chips(); applyTpl(); }; $('chips').append(b);
  });
}
/* Draws the buttons under the camera. shot=false: close / shutter / flip / mirror. shot=true: retake / use photo */
function controls(shot) {
  const k = $('ctl'); k.replaceChildren();
  const mk = (txt, cls, fn) => { const b = document.createElement('button'); b.className = cls; b.textContent = txt; b.onclick = fn; k.append(b); return b; };
  if (!shot) { mk('✕', 'ic', closeCam); mk('', 'shut', snapNow).setAttribute('aria-label', 'Take photo'); mk('⟲', 'ic', flip).setAttribute('aria-label', 'Flip camera');
    const m = mk('🪞 ' + (mirror ? 'On' : 'Off'), 'ic', () => { mirror = !mirror; m.textContent = '🪞 ' + (mirror ? 'On' : 'Off'); applyTpl(); }); }
  else { mk('Retake', 'ic', () => { vid.play(); controls(false); }); mk('Use this photo ♥', 'ic go', useShot); }
}
/* Starts (or restarts) the phone camera.
   If the browser can take full-sensor stills (ImageCapture), the live preview runs at smooth 1080p
   and the photo itself is taken at full resolution. Otherwise it asks for 4K video and uses a frame from it. */
async function startStream() {
  stream && stream.getTracks().forEach(t => t.stop());
  const hq = 'ImageCapture' in window;
  stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
    facingMode: facing, width: { ideal: hq ? 1920 : 3840 }, height: { ideal: hq ? 1080 : 2160 }, frameRate: { ideal: 30, max: 30 } } });
  try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); } catch (e) {}  /* keep focus steady where supported */
  vid.srcObject = stream; await vid.play();
}
/* Opens the camera screen. If the camera is blocked, falls back to the phone's normal camera picker */
async function openCam() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return $('camPhoto').click();
  try { await startStream(); } catch (e) { return $('camPhoto').click(); }
  chips(); controls(false); applyTpl(); $('cam').classList.add('on');
  try { await document.fonts.load('italic 500 80px "Cormorant Garamond"'); } catch (e) {}
}
/* Turns the camera off and hides the camera screen */
function closeCam() { stream && stream.getTracks().forEach(t => t.stop()); vid.srcObject = null; $('cam').classList.remove('on'); }
/* Switches between front and back camera. The front camera is mirrored, the back one is not */
async function flip() { facing = facing === 'environment' ? 'user' : 'environment'; mirror = facing === 'user'; controls(false); try { await startStream(); applyTpl(); } catch (e) {} }
/* Shutter pressed: take the best still the phone can give (full sensor if possible, else a full-size video frame), then freeze */
async function snapNow() {
  if (busy || !vid.videoWidth) return; busy = true; snap = null;
  if ('ImageCapture' in window) {
    try {
      const blob = await Promise.race([new ImageCapture(stream.getVideoTracks()[0]).takePhoto(), new Promise((_, no) => setTimeout(no, 2500))]);
      snap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    } catch (e) { snap = null; }
  }
  if (!snap) { snap = document.createElement('canvas'); snap.width = vid.videoWidth; snap.height = vid.videoHeight; snap.getContext('2d').drawImage(vid, 0, 0); }
  vid.pause(); busy = false; controls(true);
}
/* "Use this photo": builds the final 3240 x 4050 px (13 MP) framed picture and uploads it */
function useShot() {
  const o = document.createElement('canvas'); compose(o, snap, snap.width, snap.height, tsel, 3, mirror);
  o.toBlob(b => { closeCam(); uploadAll([b]); }, 'image/jpeg', .95);
}
/* Used only when the live camera is blocked: puts the chosen frame on a photo from the normal camera */
async function framedFile(f) {            /* fallback when the live camera is blocked */
  try {
    const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }), o = document.createElement('canvas');
    o.width = 1080; o.height = 1350; await document.fonts.load('italic 500 80px "Cormorant Garamond"').catch(() => {});
    compose(o, bmp, bmp.width, bmp.height, tsel, 3, false);
    return await new Promise(r => o.toBlob(r, 'image/jpeg', .95));
  } catch (e) { return f; }
}

/* ---- gallery + upload ---- */
/* ---------- Who may delete? ---------- */
/* Guests can delete only their own uploads (remembered on their phone). Opening the page with ?admin=PIN lets you delete anything. */
const adminMode = !!CONFIG.adminPin && new URLSearchParams(location.search).get('admin') === CONFIG.adminPin;
let mine = new Set(); try { mine = new Set(JSON.parse(localStorage.getItem('mine') || '[]')); } catch (e) {}
const keep = n => { mine.add(n); try { localStorage.setItem('mine', JSON.stringify([...mine])); } catch (e) {} };
const canDel = n => adminMode || mine.has(n);
/* seen = names already on screen, items = list for 'Download all', tiles = name -> tile element */
const seen = new Set(), items = [], tiles = new Map();
/* Adds one photo or video to the album (top=true puts newest first, with a pop-in animation) */
function addTile(src, name, top) {
  if (seen.has(name)) return; seen.add(name); items.push({ name, src });
  const w = document.createElement('div'); w.className = 'tile' + (top ? ' new' : '');
  const el = document.createElement(isVideo(name) ? 'video' : 'img'); el.src = src;
  if (el.tagName === 'VIDEO') { el.controls = true; el.preload = 'metadata'; el.playsInline = true; }
  else { el.loading = 'lazy'; el.alt = 'Wedding memory'; el.onclick = () => openLb(src, name); }
  const d = document.createElement('button'); d.className = 'dl'; d.textContent = '⬇'; d.setAttribute('aria-label', 'Download');
  d.onclick = ev => { ev.stopPropagation(); download(src, name); };
  w.append(el, d);
  if (canDel(name)) {
    const x = document.createElement('button'); x.className = 'dl del'; x.textContent = '🗑'; x.setAttribute('aria-label', 'Delete');
    x.onclick = ev => { ev.stopPropagation(); del(name); }; w.append(x);
  }
  tiles.set(name, w); top ? $('grid').prepend(w) : $('grid').append(w);
}
/* Opens the full-screen viewer for one photo */
function openLb(src, name) {
  $('lbImg').src = src; $('lbDl').onclick = () => download(src, name);
  $('lbDel').style.display = canDel(name) ? '' : 'none'; $('lbDel').onclick = () => del(name);
  $('lb').classList.add('on');
}
/* Deletes a photo from Supabase (after asking), then removes it from the screen */
async function del(name) {
  if (!confirm('Delete this memory? This removes it for everyone and cannot be undone.')) return;
  try {
    if (live) {
      const r = await fetch(base + CONFIG.bucket + '/' + encodeURIComponent(name), { method: 'DELETE', headers: H });
      if (!r.ok) throw new Error(await r.text());
    }
    const w = tiles.get(name); w && w.remove(); tiles.delete(name);
    const i = items.findIndex(x => x.name === name); if (i > -1) items.splice(i, 1);
    $('lb').classList.remove('on'); $('status').textContent = 'Deleted.';
  } catch (e) { console.error(e); $('status').textContent = 'Could not delete. Please try again.'; }
}
$('lbX').onclick = () => $('lb').classList.remove('on');
/* Saves the ORIGINAL file. On phones it opens the share sheet so guests can 'Save Image' to Photos */
async function download(src, name) {      /* always the original file, never a resized copy */
  try {
    const b = await (await fetch(src)).blob(), f = new File([b], name, { type: b.type });
    if (navigator.canShare && navigator.canShare({ files: [f] }) && matchMedia('(pointer:coarse)').matches) { await navigator.share({ files: [f] }); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (e) { if (e.name !== 'AbortError') window.open(src, '_blank'); }
}
/* 'Download all' - packs every photo into one zip using the JSZip library, loaded only when needed */
$('zipBtn').onclick = async () => {
  if (!items.length) return;
  $('status').textContent = 'Preparing your zip…';
  try {
    if (!window.JSZip) await new Promise((ok, no) => { const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'; sc.onload = ok; sc.onerror = no; document.head.append(sc); });
    const z = new JSZip(); let n = 0;
    for (const it of items) { z.file(it.name, await (await fetch(it.src)).blob()); $('status').textContent = 'Packing ' + (++n) + ' of ' + items.length + '…'; }
    const blob = await z.generateAsync({ type: 'blob', compression: 'STORE' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'wedding-memories.zip'; a.click();
    $('status').textContent = 'Zip ready ♥';
  } catch (e) { console.error(e); $('status').textContent = 'Could not make the zip. Try again.'; }
};
/* Asks Supabase for the list of files and shows new ones. Also removes tiles that were deleted. Runs every 8 seconds */
async function loadGallery() {
  if (!live) return;
  try {
    const r = await fetch(base + 'list/' + CONFIG.bucket, { method: 'POST',
      headers: { ...H, 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefix: '', limit: 500, sortBy: { column: 'created_at', order: 'desc' } }) });
    const j = await r.json();
    if (!r.ok || !Array.isArray(j)) throw new Error(j.message || ('error ' + r.status));
    $('demo').hidden = true;
    const files = j.filter(f => f.name && f.id);
    if (files.length < 500) tiles.forEach((w, n) => { if (!files.some(f => f.name === n)) { w.remove(); tiles.delete(n); const i = items.findIndex(x => x.name === n); if (i > -1) items.splice(i, 1); } });
    const fresh = files.filter(f => !seen.has(f.name)), first = seen.size === 0;
    (first ? fresh : fresh.reverse()).forEach(f => addTile(base + 'public/' + CONFIG.bucket + '/' + encodeURIComponent(f.name), f.name, !first));
  } catch (e) { console.error(e); $('demo').hidden = false; $('demo').textContent = 'The album could not load (' + e.message + '). Check the Supabase URL, key and SQL policies.'; }
}
/* Uploads ONE file to Supabase and moves the progress bar */
function send(file, name) {
  return new Promise((ok, fail) => {
    if (!live) return ok();
    const x = new XMLHttpRequest();
    x.open('POST', base + CONFIG.bucket + '/' + name);
    Object.entries(H).forEach(([k, v]) => x.setRequestHeader(k, v));
    x.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    x.upload.onprogress = e => { if (e.lengthComputable) $('bar').firstElementChild.style.width = (e.loaded / e.total * 100) + '%'; };
    x.onload = () => x.status < 300 ? ok() : fail(new Error(x.responseText));
    x.onerror = () => fail(new Error('network'));
    x.send(file);
  });
}
/* Uploads a list of files one by one, then shows a thank-you message */
async function uploadAll(files) {
  document.querySelectorAll('.btn').forEach(b => b.disabled = true); $('bar').style.display = 'block';
  let done = 0, bad = 0;
  for (const f of files) {
    $('status').textContent = 'Uploading ' + (done + bad + 1) + ' of ' + files.length + '…';
    $('bar').firstElementChild.style.width = '0';
    if (f.size > CONFIG.maxMB * 1048576) { bad++; continue; }
    const ext = ((f.name || 'x.jpg').split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
    const name = Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
    try { await send(f, name); done++; keep(name); addTile(URL.createObjectURL(f), name, true); }
    catch (err) { console.error(err); bad++; }
  }
  $('bar').style.display = 'none'; document.querySelectorAll('.btn').forEach(b => b.disabled = false);
  $('status').textContent = bad ? done + ' uploaded, ' + bad + ' failed. Please try again.' : 'Thank you! ' + done + ' memory saved ♥';
}
/* ---------- Wire the buttons to the code above and start the live album ---------- */
$('liveBtn').onclick = openCam;
$('vidBtn').onclick = () => $('camVideo').click();
$('upBtn').onclick = () => $('pick').click();
$('camPhoto').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) uploadAll([await framedFile(f[0])]); };
['pick', 'camVideo'].forEach(id => $(id).onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) uploadAll(f); });
loadGallery(); setInterval(loadGallery, 8000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) loadGallery(); });
