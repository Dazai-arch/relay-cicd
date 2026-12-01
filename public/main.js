const $ = (id) => document.getElementById(id);
const samples = [];
let info = null, fetchedAt = 0;

const fmtDur = (s) => {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  return [h && `${h}h`, (h || m) && `${m}m`, `${sec}s`].filter(Boolean).join(' ');
};

async function loadInfo() {
  try {
    info = await (await fetch('/api/info')).json();
    fetchedAt = Date.now();
    $('version').textContent = 'v' + info.version;
    $('build').textContent = '#' + info.build;
    $('commit').textContent = info.commit;
    $('branch').textContent = info.branch;
    $('env').textContent = info.environment;
    $('started').textContent = new Date(info.startedAt).toLocaleString();
    $('node').textContent = 'Node ' + info.node;
    $('pipeline').textContent = info.pipeline;
    $('built').textContent = info.builtAt ? new Date(info.builtAt).toLocaleString() : 'not built by CI';
  } catch (e) { /* health check will report the outage */ }
}

function tickUptime() {
  if (info) $('uptime').textContent = fmtDur(info.uptimeSeconds + Math.round((Date.now() - fetchedAt) / 1000));
}

function draw() {
  const w = 300, h = 90, max = Math.max(20, ...samples);
  const pts = samples.map((v, i) => [(i / Math.max(samples.length - 1, 1)) * w, h - 6 - (v / max) * (h - 16)]);
  if (pts.length < 2) return;
  const line = pts.map((p) => p.join(',')).join(' ');
  $('spark').innerHTML = `<polygon points="0,${h} ${line} ${w},${h}"/><polyline points="${line}"/>`;
}

async function check() {
  const t0 = performance.now();
  const box = $('health');
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    if (!r.ok) throw new Error(r.status);
    const ms = Math.round(performance.now() - t0);
    samples.push(ms); if (samples.length > 30) samples.shift();
    $('latency').textContent = ms; draw();
    box.className = 'health up'; $('healthText').textContent = 'Healthy';
  } catch (e) {
    box.className = 'health'; $('healthText').textContent = 'Unreachable';
  }
}

loadInfo(); check();
setInterval(check, 3000);
setInterval(tickUptime, 1000);
setInterval(loadInfo, 30000);
