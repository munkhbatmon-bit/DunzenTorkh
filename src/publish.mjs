import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadPosts, loadPrices, validate, MIN_LEAD, MAX_LEAD } from './posts.mjs';

// Давхар пост гаргахгүйн тулд ЭХЛЭЭД «claimed» гэж тэмдэглэж хадгална (save), ДАРАА нь Facebook руу илгээнэ.
// Дундуур нь тасарвал дахин оролдохгүй, хүн шалгана.
export async function publishAll({ root, fb, save, now = Date.now(), log = console.log }) {
  const prices = await loadPrices(root);
  let failed = 0;
  let done = 0;
  for (const p of await loadPosts(root)) {
    if (p.errors.length) { failed++; log(`✗ ${p.id}: ${p.errors.join('; ')}`); continue; }
    if (p.meta.status !== 'ready') continue;
    if (p.result) {
      if (p.result.status === 'claimed') {
        failed++;
        log(`✗ ${p.id}: өмнөх оролдлого дутуу тасарсан. Planner дээр байгаа эсэхийг шалгаад result.json-ийг засна уу.`);
      }
      continue;
    }
    const errors = await validate(p, prices, now);
    if (errors.length) { failed++; log(`✗ ${p.id}: ${errors.join('; ')}`); continue; }
    const at = Date.parse(p.meta.publish_at);
    if (at > now + MAX_LEAD) { log(`· ${p.id}: 29 хоногоос хол, хүлээж байна`); continue; }
    const file = path.join(p.dir, 'result.json');
    const put = (x) => writeFile(file, JSON.stringify(x, null, 2) + '\n');
    await put({ status: 'claimed', claimed_at: new Date(now).toISOString() });
    try { await save(`${p.id}: товлож эхлэв`); } catch (err) {
      await rm(file, { force: true });
      throw err; // тэмдэглэж чадаагүй бол Facebook руу юу ч илгээхгүй
    }
    try {
      const id = await fb.schedule({ ...p.meta, files: p.meta.media.map((f) => path.join(p.dir, f)), caption: p.caption, at });
      await put({ status: 'scheduled', facebook_id: id, publish_at: p.meta.publish_at });
      await save(`${p.id}: товлогдлоо`);
      done++;
      log(`✓ ${p.id}: ${p.meta.publish_at} цагт товлогдлоо (${id})`);
    } catch (err) { failed++; log(`✗ ${p.id}: ${err.message}`); }
  }
  log(`Товлосон: ${done}, алдаатай: ${failed}`);
  return { done, failed };
}
export { MIN_LEAD };
