// 截五个项目的真实运行截图，供桌面报告内嵌（base64，报告要能离线打开）。
//
// 用法：node verify/shots.mjs [输出目录]
// 前提：五个服务都在跑（8080 nebula / 8083 gallery / 8092 shortlink / 8099 hypernova / 官网用文件）
//
// 三个必须记住的坑：
//   1. 整页截图前必须真滚动一遍 —— 靠 IntersectionObserver 进场的元素在视口外永远
//      opacity:0，直接 captureBeyondViewport 截出来是一片空白。
//   2. Page.navigate 到只差 #hash 的 URL 不会重载文档，页面 state 还是初始化时的旧值。
//      要「登录后」的样子，URL 必须带上别的查询参数强制真重载。
//   3. captureScreenshot 可能在 reload 还没生效时拍到旧帧 —— 连续两次出现同一 sha256
//      的截图就该怀疑这个，而不是怀疑浏览器缓存。所以每张都先等目标元素出现再截。

import { spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const HERE = fileURLToPath(new URL('.', import.meta.url));
const OUT = process.argv[2] || join(HERE, '..', '.shots');
const DIRS_TO_CLEAN = [];  // 临时 user-data-dir，脚本结束统一删
mkdirSync(OUT, { recursive: true });

async function withChrome(windowSize, fn) {
  // 别再随机挑端口：9300+random(600) 在连着跑几轮之后会撞上 TIME_WAIT 里的旧端口，
  // 表现就是「CDP 端点没起来」——而进程其实好好活着，只是绑不上那个端口。
  // 让 Chrome 自己挑（--remote-debugging-port=0），启动后把它选的端口写进
  // <user-data-dir>/DevToolsActivePort（第一行端口、第二行路径），读它就永远不会撞。
  const udd = mkdtempSync(join(tmpdir(), 'hub-shot-'));
  const p = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0',
    `--user-data-dir=${udd}`, '--no-first-run', '--disable-gpu', '--hide-scrollbars',
    '--autoplay-policy=no-user-gesture-required', `--window-size=${windowSize}`, 'about:blank'],
  { stdio: 'ignore' });

  const portFile = join(udd, 'DevToolsActivePort');
  let PORT = 0;
  for (let i = 0; i < 120 && !PORT; i++) {
    if (existsSync(portFile)) {
      const line = String(readFileSync(portFile, 'utf8')).split('\n')[0].trim();
      if (/^\d+$/.test(line)) PORT = Number(line);
    }
    if (!PORT) await sleep(250);
  }
  if (!PORT) { p.kill(); throw new Error(`Chrome 没写出 DevToolsActivePort（user-data-dir=${udd}）`); }

  let ws;
  for (let i = 0; i < 80; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const t = list.find((x) => x.type === 'page');
      if (t) { ws = new WebSocket(t.webSocketDebuggerUrl); break; }
    } catch {}
    await sleep(250);
  }
  if (!ws) { p.kill(); throw new Error('CDP 端点没起来'); }
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let seq = 0; const pend = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) {
      const { resolve, reject } = pend.get(m.id); pend.delete(m.id);
      m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq; pend.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result?.value;
  };
  await send('Page.enable'); await send('Runtime.enable');
  try { return await fn({ send, ev }); }
  finally {
    try { ws.close(); } catch {}
    p.kill('SIGKILL');
    // 每轮都会建一个临时 profile（几十 MB），不清会在 Temp 里越堆越多。
    // 不能在这里 setTimeout 延迟删：那个定时器如果 unref 了，脚本一结束就永远不执行；
    // 不 unref 又会把进程吊住 1.5 秒。所以只登记，最后统一同步清（见文件末尾）。
    DIRS_TO_CLEAN.push(udd);
  }
}

/** 等到某个条件为真，超时就返回 false（不抛，让截图照常进行但日志里看得见） */
async function waitFor(ev, expr, timeoutMs = 15000) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (await ev(expr).catch(() => false)) return true;
    await sleep(250);
  }
  return false;
}

/** 真滚动一遍再回顶，唤醒所有 IntersectionObserver 进场元素 */
async function revealAll(ev, viewH) {
  const h = (await ev('document.documentElement.scrollHeight')) || viewH;
  for (let y = 0; y < h; y += Math.floor(viewH * 0.7)) {
    await ev(`window.scrollTo(0, ${y})`);
    await sleep(180);
  }
  await ev('window.scrollTo(0, 0)');
  await sleep(650);
}

async function capture({ send, ev }, name, { full = false, viewH = 900 } = {}) {
  await revealAll(ev, viewH);
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full });
  const file = join(OUT, `${name}.png`);
  writeFileSync(file, Buffer.from(shot.data, 'base64'));
  const title = await ev('document.title');
  const h = await ev('document.documentElement.scrollHeight');
  console.log(`${name.padEnd(20)} 高${String(h).padStart(5)}  title="${title}"`);
  return file;
}

// ── 1. nebula-music：桌面整页 + 移动端首屏 ────────────────────────────
await withChrome('1440,900', async (c) => {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url: 'http://127.0.0.1:8080/' });
  await waitFor(c.ev, `document.querySelectorAll('#hot .tr').length > 0`, 20000);
  await capture(c, 'nebula-desktop', { full: true, viewH: 900 });

  await c.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await c.send('Page.navigate', { url: 'http://127.0.0.1:8080/' });
  await waitFor(c.ev, `document.querySelectorAll('#hot .tr').length > 0`, 20000);
  await capture(c, 'nebula-mobile', { full: false, viewH: 844 });
});

// ── 2. cloud-gallery：注册 + 传三张图，截「登录后自己的图库」 ──────────
await withChrome('1440,900', async (c) => {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url: 'http://127.0.0.1:8083/' });
  await sleep(1200);

  // 优先用 showcase 账号登录：它库里有六张真实项目截图（截图橱窗相册），
  // 截出来是「这个东西真在用」，而不是一个新注册账号的三张占位渐变图。
  // 账号不存在就退回现注册一个 —— 脚本不能依赖「上一次跑过」。
  const uniq = 'shot' + Date.now().toString(36);
  const setup = await c.ev(`(async () => {
    const H = { 'Content-Type': 'application/json' };
    let rj = await (await fetch('/api/auth/login', { method: 'POST', headers: H,
      body: JSON.stringify({ identifier: 'showcase', password: 'showcase1234' }) })).json();
    if (!rj || !rj.token) {
      const reg = await fetch('/api/auth/register', { method: 'POST', headers: H,
        body: JSON.stringify({ username: '${uniq}', email: '${uniq}@example.com',
          password: 'uitest12345', displayName: '截图账号' }) });
      rj = await reg.json();
    }
    if (!rj.token) return 'login-and-register-failed: ' + JSON.stringify(rj).slice(0, 160);
    localStorage.setItem('gallery.token', rj.token);
    localStorage.setItem('gallery.user', JSON.stringify(rj.user));
    const T = { Authorization: 'Bearer ' + rj.token };

    // 已有内容就别再往里灌：showcase 库里的六张是真实项目截图，新传的渐变图
    // 反而把首屏挤满，截出来看不出这是什么。
    const existing = await (await fetch('/api/images?size=10', { headers: T })).json();
    if ((existing.items || []).length >= 3) {
      return JSON.stringify({ reused: true, count: (existing.items || []).length,
        user: rj.user?.displayName || '' });
    }

    // 现画三张渐变图上传 —— 不依赖任何外部素材
    const mk = async (label, c1, c2) => {
      const cv = document.createElement('canvas'); cv.width = 900; cv.height = 675;
      const g = cv.getContext('2d');
      const lg = g.createLinearGradient(0, 0, 900, 675);
      lg.addColorStop(0, c1); lg.addColorStop(1, c2);
      g.fillStyle = lg; g.fillRect(0, 0, 900, 675);
      for (let i = 0; i < 120; i++) {
        g.beginPath();
        g.arc(Math.random() * 900, Math.random() * 675, Math.random() * 90 + 10, 0, Math.PI * 2);
        g.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.11).toFixed(3) + ')';
        g.fill();
      }
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.font = 'bold 64px sans-serif';
      g.fillText(label, 60, 620);
      const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
      const fd = new FormData();
      fd.append('file', new File([blob], label + '.png', { type: 'image/png' }));
      fd.append('title', label);
      fd.append('tags', '截图,演示');
      const r = await fetch('/api/images', { method: 'POST', headers: T, body: fd });
      return r.status;
    };
    const codes = [
      await mk('霓虹夜色', '#1b2a4a', '#7b3fa0'),
      await mk('山间清晨', '#0f3d3e', '#3fa08a'),
      await mk('城市黄昏', '#3a1f2b', '#d1724a'),
    ];

    const ar = await fetch('/api/albums', { method: 'POST', headers: { ...H, ...T },
      body: JSON.stringify({ name: '演示相册', description: '截图用', isPublic: true }) });
    const aj = await ar.json();
    if (aj.id) {
      const lr = await fetch('/api/images?size=10', { headers: T });
      const lj = await lr.json();
      const ids = (lj.items || []).slice(0, 2).map((x) => x.id);
      if (ids.length) {
        await fetch('/api/albums/' + aj.id + '/images', { method: 'POST',
          headers: { ...H, ...T }, body: JSON.stringify({ imageIds: ids }) });
      }
    }
    return JSON.stringify({ uploads: codes, album: aj.id || null });
  })()`);
  console.log('  gallery setup:', setup);

  // 坑 2：带 ?t= 强制真重载，否则 #/gallery 是纯 hash 跳转，state 还是未登录的旧值
  await c.send('Page.navigate', { url: 'http://127.0.0.1:8083/?t=' + Date.now() + '#/gallery' });
  const ready = await waitFor(c.ev, `document.querySelectorAll('.grid .card').length > 0`, 20000);
  if (!ready) console.log('  ⚠ 卡片没出来，截到的可能还是空态');
  await sleep(900);
  await capture(c, 'gallery-desktop', { full: false, viewH: 900 });
});

// ── 3. shortlink：列表页（库里已有历史数据，直接截） ──────────────────
await withChrome('1440,900', async (c) => {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url: 'http://127.0.0.1:8092/' });
  const ready = await waitFor(c.ev, `document.querySelectorAll('#list .link-row').length > 0`, 20000);
  if (!ready) console.log('  ⚠ 列表没出来');
  await sleep(700);
  await capture(c, 'shortlink-desktop', { full: false, viewH: 900 });
});

// ── 4. hypernova：整页 ───────────────────────────────────────────────
await withChrome('1440,900', async (c) => {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url: 'http://127.0.0.1:8099/index.html' });
  await sleep(2500);
  await capture(c, 'hypernova', { full: true, viewH: 900 });
});

// ── 5. fzl-hub 官网：整页 ────────────────────────────────────────────
await withChrome('1440,900', async (c) => {
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await c.send('Page.navigate', { url: 'http://127.0.0.1:8098/index.html' });
  await sleep(2500);
  await capture(c, 'hub', { full: true, viewH: 900 });
});

console.log('\n截图目录:', OUT);

// 统一清临时 profile。Chrome 收到 SIGKILL 后还要一小会儿收尾子进程，
// 所以带重试；删不掉也不影响截图结果，只是 Temp 里多个目录。
for (const dir of DIRS_TO_CLEAN) {
  for (let i = 0; i < 6; i++) {
    try { rmSync(dir, { recursive: true, force: true }); break; }
    catch { await sleep(300); }
  }
}
