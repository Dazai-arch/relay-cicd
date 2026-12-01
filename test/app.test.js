const test = require('node:test');
const assert = require('node:assert');
const app = require('../app');

let server, base;
test.before(async () => {
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());

test('GET /api/health returns ok', async () => {
  const res = await fetch(`${base}/api/health`);
  assert.strictEqual(res.status, 200);
  assert.strictEqual((await res.json()).status, 'ok');
});

test('GET /api/info returns build metadata', async () => {
  const body = await (await fetch(`${base}/api/info`)).json();
  for (const k of ['version', 'build', 'commit', 'environment', 'uptimeSeconds']) {
    assert.ok(k in body, `missing ${k}`);
  }
});

test('GET / serves the dashboard', async () => {
  const res = await fetch(`${base}/`);
  assert.strictEqual(res.status, 200);
  assert.match(await res.text(), /Relay/);
});
