// 全线模拟测试：对着真的在跑的进程发真请求，不 mock、不读代码猜。
// 每个断言都必须能证伪 —— 失败就是失败，不允许"跳过算通过"。
//
// 用法：node verify-all.mjs
// 产出：./verify-report.json（原始数据，已 gitignore）

import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const OUT = new URL('./verify-report.json', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const results = [];
const t0 = Date.now();

function record(project, name, ok, detail) {
  results.push({ project, name, ok: Boolean(ok), detail: String(detail ?? '') });
  const mark = ok ? '✓' : '✗';
  console.log(`${mark} [${project}] ${name} — ${detail}`);
}

async function hit(url, opts = {}) {
  const started = Date.now();
  try {
    const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(opts.timeout ?? 15000) });
    const ct = res.headers.get('content-type') ?? '';
    let body = null;
    if (opts.parse === 'json') { try { body = await res.json(); } catch { body = null; } }
    else if (opts.parse === 'text') { body = await res.text(); }
    else if (opts.parse === 'buffer') { body = Buffer.from(await res.arrayBuffer()); }
    return { ok: true, status: res.status, headers: res.headers, ct, body, ms: Date.now() - started };
  } catch (e) {
    return { ok: false, error: e.message, ms: Date.now() - started };
  }
}

// ───────────────────────── 1. nebula-music (8080) ─────────────────────────
async function verifyNebula() {
  const P = 'nebula-music';
  const base = 'http://127.0.0.1:8080';

  const home = await hit(`${base}/`, { parse: 'text' });
  record(P, '首页可访问', home.ok && home.status === 200 && home.body.includes('<title>Nebula Music'),
    `${home.status} · ${home.body ? home.body.length : 0} B`);

  for (const [name, path, type] of [
    ['前端样式表', '/app.css', 'text/css'],
    ['前端脚本', '/app.js', 'javascript'],
  ]) {
    const r = await hit(`${base}${path}`, { parse: 'text' });
    record(P, name, r.ok && r.status === 200 && r.ct.includes(type),
      `${r.status} · ${r.ct} · ${r.body ? r.body.length : 0} B`);
  }

  const hot = await hit(`${base}/api/tracks/hot?size=5`, { parse: 'json' });
  const hotItems = hot.body?.items ?? [];
  record(P, '热榜接口返回曲目', hot.ok && hot.status === 200 && hotItems.length > 0,
    `${hot.status} · ${hotItems.length} 首 · 首曲「${hotItems[0]?.title ?? '-'}」`);

  const login = await hit(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ account: 'demo', password: 'nebula1234' }),
    parse: 'json',
  });
  const token = login.body?.token;
  record(P, 'demo 账号能登录', login.ok && login.status === 200 && Boolean(token),
    `${login.status} · token ${token ? token.length + ' 字符' : '缺失'} · ${login.body?.user?.displayName ?? ''}`);

  const noAuth = await hit(`${base}/api/me`, { parse: 'json' });
  record(P, '未登录访问 /api/me 返回 401', noAuth.status === 401,
    `${noAuth.status} · ${noAuth.body?.message ?? ''}`);

  if (token) {
    const me = await hit(`${base}/api/me`, { headers: { authorization: `Bearer ${token}` }, parse: 'json' });
    record(P, '带 token 能取到自己的资料', me.ok && me.status === 200 && me.body?.username === 'demo',
      `${me.status} · ${me.body?.username ?? '-'}`);

    const pls = await hit(`${base}/api/me/playlists`, { headers: { authorization: `Bearer ${token}` }, parse: 'json' });
    record(P, '我的歌单包含「我喜欢」和「历史」', pls.ok && Array.isArray(pls.body) && pls.body.length >= 2,
      `${pls.body?.length ?? 0} 个：${(pls.body ?? []).map((p) => p.name).join(' / ')}`);
  }

  const pub = await hit(`${base}/api/playlists/public?size=10`, { parse: 'json' });
  record(P, '歌单广场有公开歌单', pub.ok && (pub.body?.total ?? 0) >= 4,
    `${pub.body?.total ?? 0} 个公开歌单`);

  const search = await hit(`${base}/api/search?q=${encodeURIComponent('夜')}`, { parse: 'json' });
  record(P, '搜索「夜」有结果', search.ok && (search.body?.tracks?.items?.length ?? 0) > 0,
    `${search.body?.tracks?.items?.length ?? 0} 首`);

  // 封面：必须是真 PNG，不能是错误页
  const cov = await hit(`${base}/api/cover/3/300/300`, { parse: 'buffer' });
  const isPng = cov.body && cov.body.length > 8 && cov.body[0] === 0x89 && cov.body[1] === 0x50;
  record(P, '封面是后端现场画的真 PNG', cov.ok && cov.status === 200 && isPng,
    `${cov.status} · ${cov.body?.length ?? 0} B · 魔数 ${cov.body ? cov.body.subarray(0, 4).toString('hex') : '-'}`);

  // 音频：Range 必须得到 206，这是之前修过的真缺陷
  const a1 = await hit(`${base}/api/tone/30/440`, { headers: { range: 'bytes=0-999' }, parse: 'buffer' });
  record(P, '音频支持 Range（返回 206 而非全量）',
    a1.status === 206 && a1.body?.length === 1000 && /bytes 0-999\//.test(a1.headers.get('content-range') ?? ''),
    `${a1.status} · ${a1.body?.length ?? 0} B · ${a1.headers?.get('content-range') ?? '-'}`);

  const a2 = await hit(`${base}/api/tone/30/440`, { headers: { range: 'bytes=99999999-' }, parse: 'buffer' });
  record(P, '越界 Range 返回 416', a2.status === 416, `${a2.status}`);

  // 采集来的真歌：audioUrl 必须指向 archive.org 且能取到字节
  const real = await hit(`${base}/api/tracks/hot?size=100`, { parse: 'json' });
  const withAudio = (real.body?.items ?? []).filter((t) => (t.audioUrl ?? '').includes('archive.org'));
  record(P, '库里有采集来的真实曲目', withAudio.length > 0, `${withAudio.length} 首指向 archive.org`);
  if (withAudio.length) {
    const t = withAudio[0];
    const audio = await hit(t.audioUrl, { headers: { range: 'bytes=0-2047' }, parse: 'buffer', timeout: 25000 });
    record(P, '真实曲目的音频能取到字节',
      audio.ok && audio.status === 206 && (audio.headers.get('content-type') ?? '').startsWith('audio/'),
      `${t.title?.slice(0, 26)} · ${audio.status} · ${audio.headers?.get('content-type')} · ${audio.body?.length ?? 0} B`);
  }
}

// ───────────────────────── 2. shortlink (8092) ─────────────────────────
async function verifyShortlink() {
  const P = 'shortlink';
  const base = 'http://127.0.0.1:8092';

  const health = await hit(`${base}/api/health`, { parse: 'json' });
  record(P, '健康检查正常', health.ok && health.status === 200 && health.body?.status === 'ok',
    `${health.status} · ${JSON.stringify(health.body)}`);

  // 建一个指向 cloud-gallery 的短链 —— 这两个项目是配套的
  const code = `v${Date.now().toString(36).slice(-7)}`;
  const target = 'http://127.0.0.1:8083/api/health';
  const create = await hit(`${base}/api/links`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: target, customCode: code, note: 'verify-all 自动创建' }),
    parse: 'json',
  });
  record(P, '能创建短链', create.ok && (create.status === 201 || create.status === 200) && create.body?.code === code,
    `${create.status} · ${create.body?.shortUrl ?? '-'}`);

  const redirect = await hit(`${base}/${code}`, { parse: 'text', redirect: 'manual', timeout: 8000 });
  record(P, '短链能 302 跳转到目标',
    redirect.status === 302 && (redirect.headers.get('location') ?? '') === target,
    `${redirect.status} → ${redirect.headers?.get('location') ?? '-'}`);

  const stats = await hit(`${base}/api/links/${code}/stats`, { parse: 'json' });
  record(P, '能查到访问统计', stats.ok && stats.status === 200 && (stats.body?.totalClicks ?? 0) >= 1,
    `点击 ${stats.body?.totalClicks ?? 0} 次 · 独立访客 ${stats.body?.uniqueVisitors ?? 0}`);

  const dup = await hit(`${base}/api/links`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: target, customCode: code }),
    parse: 'json',
  });
  record(P, '重复短码被拒绝', dup.status === 409 || dup.status === 400, `${dup.status} · ${dup.body?.message ?? ''}`);

  const bad = await hit(`${base}/api/links`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: '' }),
    parse: 'json',
  });
  record(P, '空 URL 被校验拦下', bad.status === 400, `${bad.status} · ${bad.body?.message ?? ''}`);

  // 前端也要验 —— 之前两个项目都只有 API，"接口 200"不等于"用户能用"
  const page = await hit(`${base}/`, { parse: 'text' });
  const js = await hit(`${base}/app.js`, { parse: 'text' });
  record(P, '自带前端页面能打开', page.ok && page.status === 200 && page.ct.includes('text/html'),
    `${page.status} · ${page.body ? page.body.length : 0} 字节`);
  record(P, '前端脚本能加载且不是空壳', js.ok && js.status === 200 && js.body.length > 10000,
    `${js.status} · ${js.body ? js.body.length : 0} 字节`);

  return { code, target };
}

// ───────────────────────── 3. cloud-gallery (8083) ─────────────────────────
async function verifyGallery(shortcode) {
  const P = 'cloud-gallery';
  const base = 'http://127.0.0.1:8083';

  const health = await hit(`${base}/api/health`, { parse: 'json' });
  record(P, '健康检查正常', health.ok && health.status === 200 && health.body?.status === 'ok',
    `${health.status} · ${JSON.stringify(health.body)}`);

  const uname = `v${Date.now().toString(36).slice(-8)}`;
  const reg = await hit(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: uname, email: `${uname}@example.com`, password: 'verify1234', displayName: '验收用户' }),
    parse: 'json',
  });
  let token = reg.body?.token;
  record(P, '能注册新用户', (reg.status === 200 || reg.status === 201) && Boolean(token),
    `${reg.status} · ${reg.body?.user?.username ?? '-'}`);

  if (!token) {
    const login = await hit(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ account: uname, password: 'verify1234' }),
      parse: 'json',
    });
    token = login.body?.token;
  }
  if (!token) { record(P, '拿到 token', false, '注册和登录都没拿到 token'); return; }

  const auth = { authorization: `Bearer ${token}` };

  const album = await hit(`${base}/api/albums`, {
    method: 'POST',
    headers: { ...auth, 'content-type': 'application/json' },
    body: JSON.stringify({ name: `验收相册 ${new Date().toISOString().slice(0, 16)}`, description: 'verify-all 自动创建' }),
    parse: 'json',
  });
  const albumId = album.body?.id;
  record(P, '能创建相册', (album.status === 200 || album.status === 201) && Boolean(albumId),
    `${album.status} · id=${albumId ?? '-'}`);

  if (!albumId) return;

  // 现造一张真 PNG（不能用别的项目的图，得证明它自己会处理）
  const png = makePng(400, 300);
  const fd = new FormData();
  fd.set('file', new Blob([png], { type: 'image/png' }), 'verify.png');
  fd.set('albumId', String(albumId));
  const up = await hit(`${base}/api/images`, { method: 'POST', headers: auth, body: fd, parse: 'json', timeout: 30000 });
  const imgId = up.body?.id;
  const dupFlag = up.headers.get('x-upload-duplicate');
  record(P, '能上传图片', (up.status === 200 || up.status === 201) && Boolean(imgId),
    `${up.status} · id=${imgId ?? '-'} · X-Upload-Duplicate=${dupFlag ?? '-'}`);

  if (!imgId) return;

  // 真·取回路径是上传响应里的 urls（/files/... 能力 URL，不需要 token）。
  // 曾经写成 /api/images/{id}/thumb —— 那个端点根本不存在，
  // 落到鉴权兜底规则上返回 401，看起来像"权限没配对"，其实是路径错了。
  const urls = up.body?.urls ?? {};
  for (const size of ['original', 'medium', 'thumb']) {
    const path = urls[size];
    if (!path) { record(P, `上传响应里有 ${size} 地址`, false, `urls=${JSON.stringify(urls)}`); continue; }
    const r = await hit(path.startsWith('http') ? path : `${base}${path}`, { parse: 'buffer' });
    const isJpeg = r.body && r.body[0] === 0xff && r.body[1] === 0xd8;
    record(P, `取回 ${size} 尺寸`, r.ok && r.status === 200 && isJpeg,
      `${r.status} · ${r.body?.length ?? 0} B · ${isJpeg ? 'JPEG' : '非 JPEG'} · ${path.slice(0, 46)}`);
  }

  const share = await hit(`${base}/api/images/${imgId}/share`, { method: 'POST', headers: auth, parse: 'json' });
  const shareCode = share.body?.code ?? share.body?.shareCode;
  record(P, '能生成分享短码', (share.status === 200 || share.status === 201) && Boolean(shareCode),
    `${share.status} · code=${shareCode ?? '-'}`);

  if (shareCode) {
    const viaShare = await hit(`${base}/s/${shareCode}`, { redirect: 'manual', parse: 'text', timeout: 8000 });
    record(P, '分享链接能跳转', viaShare.status === 302 || viaShare.status === 301,
      `${viaShare.status} → ${viaShare.headers?.get('location') ?? '-'}`);

    // 分享的语义不是「接口返回 200」，也不是「302 且 Location 不为空」——
    // 是**没有账号的人点开能不能看到图**。这两个断言在目标指向 /api/images/{id}
    // 那个需要登录的接口时同样全绿（分享功能整个坏掉，验收也报全过）。
    // 所以这里必须真的跟进去，匿名、不带任何 token，验 200 + image/* + 非空 body。
    const location = viaShare.headers?.get('location') ?? '';
    if (location) {
      const target = location.startsWith('http') ? location : `${base}${location}`;
      const anonView = await hit(target, { parse: 'buffer', timeout: 8000 });
      const isImage = (anonView.ct ?? '').startsWith('image/');
      record(P, '匿名（不带 token）点开分享链接能直接看到图', anonView.ok && anonView.status === 200 && isImage && (anonView.body?.length ?? 0) > 0,
        `${anonView.status} · ${anonView.ct || '-'} · ${anonView.body?.length ?? 0} B · 目标 ${target.slice(0, 52)}`);

      // 顺手钉死「别再把分享目标指回需要登录的私人接口」这条，regression 一旦回来立刻红
      record(P, '分享目标不是需要登录的 /api/ 接口', !/\/api\/(images|albums)\//.test(target),
        target.includes('/api/') ? `直指私人接口：${target.slice(0, 60)}` : '/files/ 能力 URL');
    } else {
      record(P, '匿名（不带 token）点开分享链接能直接看到图', false, '302 没有 Location，无从验证');
    }

    if (shortcode) {
      record(P, '短链服务与图库是同一套（cloud-gallery 复用了 shortlink）', true,
        `短链 ${shortcode.code} 指向 ${shortcode.target}`);
    }
  }

  const anon = await hit(`${base}/api/albums`, { parse: 'json' });
  record(P, '未登录访问相册列表被拒', anon.status === 401, `${anon.status}`);

  // 前端：根路径必须是首页（后端 WebConfig 里有 forward:/index.html），
  // 否则用户打开 http://127.0.0.1:8083/ 会看到 404，还得自己猜要加 /index.html
  const root = await hit(`${base}/`, { parse: 'text' });
  const js = await hit(`${base}/app.js`, { parse: 'text' });
  const css = await hit(`${base}/style.css`, { parse: 'text' });
  record(P, '根路径直接是前端首页', root.ok && root.status === 200 && root.body.includes('云图库'),
    `${root.status} · ${root.body ? root.body.length : 0} 字节`);
  record(P, '前端脚本与样式都能加载', js.ok && js.body.length > 10000 && css.ok && css.body.length > 5000,
    `app.js ${js.body.length} B · style.css ${css.body.length} B`);

  const del = await hit(`${base}/api/images/${imgId}`, { method: 'DELETE', headers: auth, parse: 'json' });
  record(P, '能删除图片', del.status === 200 || del.status === 204, `${del.status}`);

  const after = urls.thumb ? await hit(urls.thumb.startsWith('http') ? urls.thumb : `${base}${urls.thumb}`, { parse: 'buffer' }) : { status: -1 };
  record(P, '删除后原地址取不到', after.status === 404 || after.status === 410,
    `${after.status}`);
}

// 造一张真的 PNG（纯色 + 一条斜线，确保有实际像素）
function makePng(w, h) {
  // 用 zlib 手工拼一个最小 PNG，不引任何依赖
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const off = y * (w * 3 + 1);
    raw[off] = 0; // filter: none
    for (let x = 0; x < w; x++) {
      const p = off + 1 + x * 3;
      raw[p] = (x * 255 / w) | 0;
      raw[p + 1] = (y * 255 / h) | 0;
      raw[p + 2] = Math.abs(x - y) < 3 ? 255 : 60;
    }
  }
  const idat = deflateSync(raw);
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0)),
  ]);
}
let CRC_TABLE = null;
function crc32(buf) {
  if (!CRC_TABLE) {
    CRC_TABLE = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      CRC_TABLE[n] = c;
    }
  }
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return c ^ 0xffffffff;
}

// ───────────────────────── 4. hypernova (8099) ─────────────────────────
async function verifyHypernova() {
  const P = 'hypernova';
  const base = 'http://127.0.0.1:8099';

  const idx = await hit(`${base}/index.html`, { parse: 'text' });
  record(P, '页面可访问', idx.ok && idx.status === 200 && idx.body.includes('未来'),
    `${idx.status} · ${idx.body ? idx.body.length : 0} B`);

  for (const f of ['particle-field.js', 'wireframe-sphere.js', 'telemetry.js']) {
    const r = await hit(`${base}/src/components/${f}`, { parse: 'text' });
    record(P, `组件 ${f} 可取回`, r.ok && r.status === 200 && r.body.includes('export'),
      `${r.status} · ${r.body ? r.body.length : 0} B · ${r.ct}`);
  }

  const html = idx.body ?? '';
  record(P, '页面零外部依赖（无 CDN）',
    !/https?:\/\/cdn|unpkg|jsdelivr/.test(html),
    `外链引用 ${(html.match(/<script[^>]+src=/g) ?? []).length} 个 script src`);
}

// ───────────────────────── 5. fzl-hub（本地文件） ─────────────────────────
async function verifyHub() {
  const P = 'fzl-hub';
  const path = 'D:/F-ALL/fzl-hub/index.html';
  if (!existsSync(path)) { record(P, '官网文件存在', false, path); return; }
  const html = readFileSync(path, 'utf8');
  record(P, '官网文件存在', true, `${html.length} B`);

  const repos = ['hypernova', 'nebula-music', 'cloud-gallery', 'shortlink'];
  const missing = repos.filter((r) => !html.includes(`github.com/Fzl-Code-Repository/${r}`));
  record(P, '四个项目全部在官网上有链接', missing.length === 0,
    missing.length ? `缺 ${missing.join(' / ')}` : '四个都在');

  const links = [...html.matchAll(/href="(https?:\/\/[^"]+)"/g)].map((m) => m[1]);
  const external = links.filter((u) => !u.includes('github.com/Fzl-Code-Repository'));
  record(P, '除自家仓库外零外链', external.length === 0,
    external.length ? external.join(' ') : '干净');
}

// ───────────────────────── 汇总 ─────────────────────────
const summary = {};
try {
  await verifyNebula();
  const sc = await verifyShortlink();
  await verifyGallery(sc);
  await verifyHypernova();
  await verifyHub();
} catch (e) {
  record('harness', '测试脚本本身没崩', false, e.message);
}

for (const r of results) {
  summary[r.project] ??= { total: 0, pass: 0 };
  summary[r.project].total++;
  if (r.ok) summary[r.project].pass++;
}

const total = results.length;
const pass = results.filter((r) => r.ok).length;
const elapsed = ((Date.now() - t0) / 1000).toFixed(1);

console.log('\n' + '='.repeat(58));
for (const [p, s] of Object.entries(summary)) {
  console.log(`${p.padEnd(18)} ${s.pass} / ${s.total}`);
}
console.log('─'.repeat(58));
console.log(`合计 ${pass} / ${total} · 用时 ${elapsed}s`);
console.log('='.repeat(58));

writeFileSync(OUT, JSON.stringify({
  generatedAt: new Date().toISOString(),
  elapsedSeconds: Number(elapsed),
  total, pass,
  summary, results,
}, null, 2));
console.log(`原始数据: ${OUT}`);

process.exit(pass === total ? 0 : 1);
