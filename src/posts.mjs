// Постуудыг унших, шалгах. Гадны сан ашиглахгүй.
import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';

const IMG = new Set(['.jpg', '.jpeg', '.png']);
const MB = 1024 * 1024;
export const MIN_LEAD = 15 * 60e3; // Meta 10 минут шаарддаг, 5 минутын нөөцтэй
export const MAX_LEAD = 29 * 86400e3; // Meta 30 хоног хүртэл

export async function loadPrices(root) {
  const dir = path.join(root, 'data');
  const files = (await readdir(dir)).filter((f) => /^une-\d{4}\.json$/.test(f)).sort();
  if (!files.length) throw new Error('data/une-ЖИЛ.json алга');
  return JSON.parse(await readFile(path.join(dir, files.at(-1)), 'utf8'));
}

const numbers = (v) =>
  typeof v === 'number' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(numbers) : [];

export function checkCaption(text, prices, stats = []) {
  const e = [];
  if (!text.trim()) return ['Тайлбар бичвэр хоосон'];
  const phones = text.match(/(?<!\d)\d{4}[ -]?\d{4}(?!\d)/g)?.map((p) => p.replace(/\D/g, '')) ?? [];
  if (!phones.length) e.push('Утасны дугаар алга');
  for (const p of phones) if (!prices.phones.includes(p)) e.push(`Зөвшөөрөөгүй утас: ${p}`);
  const { on, phones: _, ...only } = prices;
  const ok = new Set(numbers(only));
  const cited = new Set(stats.map((s) => s.value));
  for (const m of text.matchAll(/\d{1,3}(?:[,.' ]\d{3})+(?!\d)/g)) {
    const n = Number(m[0].replace(/\D/g, ''));
    if (n < 100000 || ok.has(n)) continue;
    // Статистик тоо эх сурвалжтай байна; ₮-тэй дүнд энэ зөвшөөрөл үйлчлэхгүй
    const money = /^\s*(₮|төг)/i.test(text.slice(m.index + m[0].length));
    if (money || !cited.has(n)) e.push(`Үнийн файлд байхгүй дүн: ${m[0]}`);
  }
  if (/\d\s*(сая|мянга)/i.test(text)) e.push('Үнийг бүтнээр бич: «10 сая» биш «10,000,000»');
  if (/\d{6,}\s*(₮|төг)/i.test(text)) e.push('Үнийг таслалтай бич: 10,000,000');
  if (/уушг/i.test(text)) e.push('Эрүүл мэндийн баталгаагүй амлалт («уушги») бичихгүй');
  if (/үнэгүй/i.test(text) && !/нэмэлт зардал/i.test(text))
    e.push('«Үнэгүй» гэвэл холын аймагт нэмэлт зардал гарахыг хамт бич');
  return e;
}

export async function loadPosts(root) {
  const base = path.join(root, 'posts');
  const out = [];
  for (const d of (await readdir(base, { withFileTypes: true })).filter((x) => x.isDirectory())) {
    const dir = path.join(base, d.name);
    const p = { id: d.name, dir, errors: [] };
    try {
      p.meta = JSON.parse(await readFile(path.join(dir, 'post.json'), 'utf8'));
      p.caption = (await readFile(path.join(dir, 'caption.txt'), 'utf8')).trim();
    } catch (err) {
      p.errors.push(`Файл унших алдаа: ${err.message}`);
    }
    try {
      p.result = JSON.parse(await readFile(path.join(dir, 'result.json'), 'utf8'));
    } catch (err) {
      if (err.code !== 'ENOENT') p.errors.push(`result.json гэмтсэн: ${err.message}`);
    }
    out.push(p);
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

export async function validate(p, prices, now = Date.now(), { future = true } = {}) {
  const e = [...p.errors];
  if (!p.meta || p.caption === undefined) return e;
  const { status, publish_at: at, type, media, stats = [] } = p.meta;
  if (!['draft', 'ready'].includes(status)) e.push('status нь draft эсвэл ready байна');
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?[+-]\d\d:\d\d$/.test(at ?? '') || Number.isNaN(Date.parse(at)))
    e.push('publish_at жишээ: 2027-01-05T20:00:00+08:00');
  else if (future && status === 'ready' && !p.result && Date.parse(at) < now + MIN_LEAD)
    e.push(`Товлосон цаг өнгөрсөн эсвэл хэт ойрхон: ${at}`);
  if (!['photos', 'video'].includes(type)) e.push('type нь photos эсвэл video байна');
  if (!Array.isArray(media) || !media.length) e.push('media хоосон');
  else {
    if (type === 'photos' && media.length > 10) e.push('10-аас олон зураг болохгүй');
    if (type === 'video' && media.length !== 1) e.push('Видео нэг байна');
    for (const f of media) {
      if (typeof f !== 'string' || path.basename(f) !== f) { e.push(`Файлын нэр буруу: ${f}`); continue; }
      const ext = path.extname(f).toLowerCase();
      if (type === 'photos' ? !IMG.has(ext) : ext !== '.mp4') e.push(`Файлын төрөл буруу: ${f}`);
      try {
        const { size } = await stat(path.join(p.dir, f));
        if (!size) e.push(`Хоосон файл: ${f}`);
        if (type === 'photos' && size > 10 * MB) e.push(`10MB-аас том зураг: ${f}`);
        if (type === 'video' && size > 90 * MB) e.push(`90MB-аас том видео: ${f}`);
      } catch { e.push(`Файл алга: ${f}`); }
    }
  }
  const okStats = Array.isArray(stats) && stats.every((s) => Number.isInteger(s?.value) && typeof s.source === 'string' && s.source.trim());
  if (!okStats) e.push('stats жишээ: [{"value": 216841, "source": "ҮСХ, 2019"}]');
  return [...e, ...checkCaption(p.caption, prices, okStats ? stats : [])];
}
