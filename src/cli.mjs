import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPosts, loadPrices, validate } from './posts.mjs';
import { Facebook } from './facebook.mjs';
import { publishAll } from './publish.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cmd = process.argv[2];
const env = process.env;
const fb = () => new Facebook({ pageId: env.FB_PAGE_ID, token: env.FB_PAGE_TOKEN, version: env.FB_API_VERSION || undefined });

function save(message) {
  if (!env.GITHUB_ACTIONS) return;
  const git = (...a) => execFileSync('git', a, { cwd: root, stdio: 'inherit' });
  git('add', 'posts');
  git('commit', '-m', message);
  git('pull', '--rebase', 'origin', 'main');
  git('push', 'origin', 'HEAD:main');
}

try {
  if (cmd === 'check' || cmd === 'preview') {
    const prices = await loadPrices(root);
    let bad = 0;
    for (const p of await loadPosts(root)) {
      const e = await validate(p, prices, Date.now());
      bad += e.length;
      console.log(`${e.length ? '✗' : '✓'} ${p.id} [${p.result?.status ?? p.meta?.status}] ${p.meta?.publish_at ?? ''}`);
      e.forEach((x) => console.log(`    ${x}`));
      if (cmd === 'preview') console.log(`    ${p.meta?.media?.join(', ')}\n\n${p.caption}\n`);
    }
    process.exitCode = bad ? 1 : 0;
  } else if (cmd === 'token') {
    console.log(`✓ Токен зөв. Хуудас: ${(await fb().verify()).name}`);
  } else if (cmd === 'publish') {
    if (!env.FB_PAGE_TOKEN || !env.FB_PAGE_ID) {
      console.log('FB_PAGE_TOKEN, FB_PAGE_ID тохируулаагүй тул юу ч илгээсэнгүй.');
    } else {
      const f = fb();
      await f.verify();
      const { failed } = await publishAll({ root, fb: f, save });
      process.exitCode = failed ? 1 : 0;
    }
  } else {
    console.log('Команд: check | preview | token | publish');
    process.exitCode = 1;
  }
} catch (err) {
  console.error(`✗ ${err.message}`);
  process.exitCode = 1;
}
