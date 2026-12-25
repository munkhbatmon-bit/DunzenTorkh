import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, mkdir, writeFile, readFile, cp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { checkCaption, loadPrices, validate } from '../src/posts.mjs';
import { Facebook } from '../src/facebook.mjs';
import { publishAll } from '../src/publish.mjs';

const root = path.resolve(import.meta.dirname, '..');
const prices = await loadPrices(root);
const NOW = Date.parse('2027-01-01T00:00:00+08:00');
const good = 'Шовгорын торх 4:4 үнэ 4,000,000₮\nУтас: 98110837';

test('үнэ, утас, амлалтыг шалгана', () => {
  assert.deepEqual(checkCaption(good, prices), []);
  assert.match(checkCaption('8,500,000₮ 98110837', prices)[0], /байхгүй дүн/);
  assert.match(checkCaption('Утас 98286600', prices)[0], /Зөвшөөрөөгүй/);
  assert.match(checkCaption('сайн байна уу', prices)[0], /алга/);
  assert.equal(checkCaption('10 сая, уушги, үнэгүй 9811-0837', prices).length, 3);
});

test('статистик тоог зөвхөн эх сурвалжтай нь зөвшөөрнө', async () => {
  const st = [{ value: 216841, source: 'ҮСХ, 2019' }];
  assert.deepEqual(checkCaption('216,841 байшин 98110837', prices, st), []);
  assert.match(checkCaption('216,841 байшин 98110837', prices)[0], /байхгүй дүн/);
  assert.match(checkCaption('216,841₮ 98110837', prices, st)[0], /байхгүй дүн/);
  const p = { dir: '.', errors: [], caption: '216,841 байшин 98110837', meta: { status: 'draft', type: 'photos', publish_at: '2027-01-05T20:00:00+08:00', media: [], stats: [{ value: 216841 }] } };
  assert.ok((await validate(p, prices)).some((x) => /^stats/.test(x)));
});

async function repo(meta = {}, caption = good, media = ['a.jpg', 'b.jpg']) {
  const r = await mkdtemp(path.join(os.tmpdir(), 'dt-'));
  await cp(path.join(root, 'data'), path.join(r, 'data'), { recursive: true });
  const d = path.join(r, 'posts', 'p1');
  await mkdir(d, { recursive: true });
  for (const f of media) await writeFile(path.join(d, f), 'x');
  await writeFile(path.join(d, 'caption.txt'), caption);
  await writeFile(path.join(d, 'post.json'), JSON.stringify({ status: 'ready', type: 'photos', publish_at: '2027-01-05T20:00:00+08:00', media, ...meta }));
  return { r, result: async () => JSON.parse(await readFile(path.join(d, 'result.json'), 'utf8')) };
}

async function server(t, fail) {
  const calls = [];
  const s = createServer(async (q, a) => {
    let b = ''; for await (const c of q) b += c;
    calls.push({ url: q.url, auth: q.headers.authorization, body: b });
    a.setHeader('content-type', 'application/json');
    if (fail && q.url.includes(fail)) { a.statusCode = 400; return a.end('{"error":{"message":"bad","code":100}}'); }
    a.end(JSON.stringify({ id: q.url.includes('/me') ? '1' : `id${calls.length}`, name: 'DT' }));
  }).listen(0);
  await new Promise((r) => s.once('listening', r));
  t.after(() => { s.closeAllConnections(); s.close(); });
  return { calls, fb: new Facebook({ pageId: '1', token: 'SECRET', base: `http://127.0.0.1:${s.address().port}` }) };
}
const run = (x, fb, saves = [], save = (m) => saves.push(m)) => publishAll({ root: x.r, fb, save, now: NOW, log: () => {} });

test('олон зурагтай постыг нэг удаа товлоно', async (t) => {
  const { calls, fb } = await server(t); const x = await repo(); const saves = [];
  assert.deepEqual(await run(x, fb, saves), { done: 1, failed: 0 });
  assert.equal(calls.length, 3);
  assert.match(calls[0].body, /name="temporary"/);
  const feed = calls[2];
  assert.equal(feed.url, '/v27.0/1/feed');
  assert.equal(feed.auth, 'Bearer SECRET');
  assert.ok(feed.body.includes(String(Date.parse('2027-01-05T12:00:00Z') / 1000)));
  assert.ok(feed.body.includes('attached_media[1]') && feed.body.includes('{"media_fbid":"id2"}') && feed.body.includes('SCHEDULED'));
  assert.equal(saves.length, 2);
  assert.equal((await x.result()).status, 'scheduled');
  await run(x, fb);
  assert.equal(calls.length, 3, 'дахин ажиллахад давхар илгээхгүй');
});

test('видео', async (t) => {
  const { calls, fb } = await server(t); const x = await repo({ type: 'video' }, good, ['r.mp4']);
  assert.equal((await run(x, fb)).done, 1);
  assert.equal(calls[0].url, '/v27.0/1/videos');
});

test('draft, хол хугацаатай, хугацаа өнгөрсөн, буруу үнэтэй постыг илгээхгүй', async (t) => {
  const { calls, fb } = await server(t);
  assert.deepEqual(await run(await repo({ status: 'draft' }), fb), { done: 0, failed: 0 });
  assert.deepEqual(await run(await repo({ publish_at: '2027-03-05T20:00:00+08:00' }), fb), { done: 0, failed: 0 });
  assert.deepEqual(await run(await repo({ publish_at: '2026-12-05T20:00:00+08:00' }), fb), { done: 0, failed: 1 });
  assert.deepEqual(await run(await repo({}, '9,900,000₮ 98110837'), fb), { done: 0, failed: 1 });
  assert.equal(calls.length, 0);
});

test('Facebook алдаа өгвөл claimed үлдэж, дахин оролдохгүй', async (t) => {
  const { calls, fb } = await server(t, '/feed'); const x = await repo();
  assert.equal((await run(x, fb)).failed, 1);
  assert.equal((await x.result()).status, 'claimed');
  const n = calls.length;
  assert.equal((await run(x, fb)).failed, 1);
  assert.equal(calls.length, n);
});

test('тэмдэглэгээ хадгалагдахгүй бол юу ч илгээхгүй', async (t) => {
  const { calls, fb } = await server(t); const x = await repo();
  await assert.rejects(run(x, fb, [], () => { throw new Error('push'); }));
  assert.equal(calls.length, 0);
  await assert.rejects(x.result());
});

test('өөр хуудасны токеныг зөвшөөрөхгүй, токен алдаанд харагдахгүй', async (t) => {
  const { fb } = await server(t);
  assert.equal((await fb.verify()).name, 'DT');
  const other = new Facebook({ pageId: '2', token: 'SECRET', base: fb.base });
  await assert.rejects(other.verify(), (e) => /биш/.test(e.message) && !e.message.includes('SECRET'));
});
