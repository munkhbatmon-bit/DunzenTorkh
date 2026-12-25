// Facebook Pages API. Токеныг зөвхөн Authorization толгойд явуулна, хэзээ ч хэвлэхгүй.
import { openAsBlob } from 'node:fs';
import path from 'node:path';

export class Facebook {
  constructor({ pageId, token, version = 'v27.0', base = 'https://graph.facebook.com' }) {
    if (!/^\d+$/.test(pageId ?? '')) throw new Error('FB_PAGE_ID тоо байх ёстой');
    if (!token) throw new Error('FB_PAGE_TOKEN алга');
    Object.assign(this, { pageId, version, base });
    this.#token = token;
  }
  #token;

  async #call(method, edge, body) {
    const res = await fetch(`${this.base}/${this.version}/${edge}`, {
      method, body, headers: { Authorization: `Bearer ${this.#token}` }, signal: AbortSignal.timeout(600e3),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || j.error) {
      const x = j.error ?? {};
      throw new Error(`Facebook ${res.status}: ${x.message ?? 'тодорхойгүй алдаа'} (code ${x.code ?? '-'}/${x.error_subcode ?? '-'})`);
    }
    return j;
  }

  // Токен яг энэ хуудсынх мөн эсэхийг шалгана
  async verify() {
    const me = await this.#call('GET', 'me?fields=id,name');
    if (me.id !== this.pageId)
      throw new Error(`Токен энэ хуудсынх биш («${me.name}»). Хэрэглэгчийн биш, хуудасны токен хэрэгтэй.`);
    return me;
  }

  async uploadPhoto(file) {
    const f = new FormData();
    f.set('source', await openAsBlob(file), path.basename(file));
    f.set('published', 'false');
    f.set('temporary', 'true');
    return (await this.#call('POST', `${this.pageId}/photos`, f)).id;
  }

  async schedule({ type, files, caption, at }) {
    const f = new FormData();
    f.set('published', 'false');
    f.set('scheduled_publish_time', String(Math.floor(at / 1000)));
    f.set('unpublished_content_type', 'SCHEDULED');
    if (type === 'video') {
      f.set('description', caption);
      f.set('source', await openAsBlob(files[0], { type: 'video/mp4' }), path.basename(files[0]));
      return (await this.#call('POST', `${this.pageId}/videos`, f)).id;
    }
    const ids = [];
    for (const x of files) ids.push(await this.uploadPhoto(x));
    f.set('message', caption);
    ids.forEach((id, i) => f.set(`attached_media[${i}]`, JSON.stringify({ media_fbid: id })));
    return (await this.#call('POST', `${this.pageId}/feed`, f)).id;
  }
}
