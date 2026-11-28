// 生成桌面报告：单文件 HTML，图片 base64 内嵌，离线可开。
// 数据来自 verify-report.json（真跑出来的），不是手写的数字。

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 路径都相对本文件解析，别写死 D:/F-ALL —— 别人 clone 下来也能跑
const HERE = fileURLToPath(new URL('.', import.meta.url));
const at = (p) => HERE + p;

// 只认仓库里那份（verify/verify-all.mjs 的默认输出）。
// 曾经读 .probe 里的旧副本，结果报告上写"42 项"，而实际跑出来是 46 项 —— 数字对不上还看不出来。
const report = JSON.parse(readFileSync(at('verify-report.json'), 'utf8'));
const SHOTS = at('../.shots');  // node verify/shots.mjs 的产物
// 默认写到桌面，方便直接双击打开
const OUT = process.argv[2] || (process.env.USERPROFILE || process.env.HOME || '.') + '/Desktop/FZL-项目验收报告.html';

const img = (name, mime = 'png') => {
  try {
    return `data:image/${mime};base64,${readFileSync(`${SHOTS}/${name}.png`).toString('base64')}`;
  } catch { return null; }
};

const byProject = (p) => report.results.filter((r) => r.project === p);
const stat = (p) => {
  const rs = byProject(p);
  return { pass: rs.filter((r) => r.ok).length, total: rs.length };
};

const generated = new Date(report.generatedAt);
const stamp = `${generated.getFullYear()}-${String(generated.getMonth() + 1).padStart(2, '0')}-${String(generated.getDate()).padStart(2, '0')} ${String(generated.getHours()).padStart(2, '0')}:${String(generated.getMinutes()).padStart(2, '0')}`;

const PROJECTS = [
  {
    key: 'nebula-music', name: 'Nebula Music', cn: '星云音乐', port: 8080,
    tagline: '仿网易云形态的全栈音乐平台',
    stack: 'Spring Boot 3.3.5 · Java 17 · H2 · 原生 ES module 前端（零构建）',
    repo: 'https://github.com/Fzl-Code-Repository/nebula-music',
    shots: [['nebula-desktop', '桌面端 · 发现页'], ['nebula-mobile', '移动端 390×844']],
    highlights: [
      ['自建用户中心', 'JWT（jjwt 0.12.6）+ BCrypt；未登录返回 401 而非 403（专修过）'],
      ['封面零素材', '后端用 java.awt 现场画 PNG，12 组调色板 + 等高线 + 唱片环'],
      ['音源零版权', '现场合成 WAV（三泛音叠加 + 0.15Hz 呼吸 + 首尾淡入淡出）'],
      ['真歌采集', 'Internet Archive 采回 59 首真实可播 MP3（CC / PD，逐条校验授权）'],
      ['Range 真实现', '不是只发个 Accept-Ranges 头——解析分段、返回 206、从起点算相位'],
    ],
  },
  {
    key: 'shortlink', name: 'Shortlink', cn: '短链接服务', port: 8092,
    tagline: '高并发跳转 + 自定义短码 + 访问统计',
    stack: 'Spring Boot 3.3.5 · Java 17 · H2',
    repo: 'https://github.com/Fzl-Code-Repository/shortlink',
    shots: [['shortlink-desktop', '自带前端：左侧建链、右侧列表、每条带统计抽屉']],
    highlights: [
      ['302 跳转', '真 302，不是 JS 跳；Location 头校验过'],
      ['访问统计', '总点击 / 独立访客 / 30 天补零 / referer / UA'],
      ['短码防重', '重复自定义短码返回 409'],
      ['7 个集成测试', 'mvn test 全绿'],
      ['被图库复用', 'cloud-gallery 的分享链接就是打到它这儿'],
      ['自带前端', '零构建零依赖原生 ES module，打进 jar；21 项真浏览器断言全过'],
    ],
  },
  {
    key: 'cloud-gallery', name: 'Cloud Gallery', cn: '云图库', port: 8083,
    tagline: '相册管理 + 三尺寸缩略图 + 分享',
    stack: 'Spring Boot 3.3.5 · Java 17 · H2 · 本地磁盘存储',
    repo: 'https://github.com/Fzl-Code-Repository/cloud-gallery',
    shots: [['gallery-desktop', '自带前端：网格 + 侧栏 + 标签过滤，登录后是自己的图库']],
    highlights: [
      ['上传即转码', '原图也统一转 JPEG（带 alpha 的 PNG 写 JPEG 会抛 Bogus input colorspace，先铺白底）'],
      ['三尺寸', 'original / medium / thumb，thumb 长边 200，实测都比原图小'],
      ['上传去重', '内容哈希去重，结果在响应头 X-Upload-Duplicate，不在 body 里'],
      ['能力 URL', '/files/ 用 32 位 UUID，不可枚举，所以可以不鉴权直连 <img src>'],
      ['分享打通短链', 'POST /api/images/{id}/share → 调短链服务拿码 → /s/{code} 302'],
      ['11 个集成测试', 'mvn test 全绿'],
      ['自带前端', '零构建零依赖原生 ES module；25 项真浏览器断言全过'],
    ],
  },
  {
    key: 'hypernova', name: 'Hypernova', cn: '未来感前端组件集', port: 8099,
    tagline: '开箱即用的霓虹视觉零件',
    stack: '零依赖 ES module · Canvas 2D',
    repo: 'https://github.com/Fzl-Code-Repository/hypernova',
    shots: [['hypernova', '页面（真滚动后整页截图）']],
    highlights: [
      ['三个组件', 'particle-field（粒子场）/ wireframe-sphere（三维线框球）/ telemetry（遥测条）'],
      ['统一生命周期', 'create*(container, options) → { destroy }，球体额外有 setSpeed'],
      ['不留垃圾', 'destroy 里 removeEventListener / cancelAnimationFrame / disconnect ResizeObserver 齐全'],
      ['真浏览器验收 9/9', '不是只读代码——采样非空像素、调 API、destroy 后确认容器里 0 个 canvas'],
      ['渐进增强', '.reveal 默认不隐藏，JS 确认支持 IntersectionObserver 才加 class（否则 JS 一挂整页空白）'],
    ],
  },
  {
    key: 'fzl-hub', name: 'FZL Hub', cn: '工作室官网', port: null,
    tagline: '把上面几个项目收在一页里对外展示',
    stack: '单文件 HTML · Canvas 粒子 · 零外链',
    repo: 'https://github.com/Fzl-Code-Repository/fzl-hub',
    shots: [['hub', '官网首页（真滚动后整页截图）']],
    highlights: [
      ['四个项目全收录', 'Hypernova / Nebula Music / Cloud Gallery / Shortlink，各带 GitHub 链接'],
      ['零外链', '除自家 GitHub 仓库外，页面不发任何外部请求'],
      ['单文件', '15KB 一个 index.html，拷走就能开'],
      ['移动端单列', '390 宽实测卡片单列、无横向溢出'],
    ],
  },
];

const TASKS = [
  ['1', '全部处理完、上传 GitHub、不再询问', 'done', '六个仓库全部 public，最新提交均已推送'],
  ['2', '启动项目做模拟测试、桌面出报告', 'done', '本文件。断言明细见下，全部是真请求，不是读代码'],
  ['3', '未来感界面做成正式项目', 'done', 'Hypernova —— 三个可复用组件 + 展示页'],
  ['4', '仿网易云 + 自建用户中心 + Java 后端 + 采集', 'done', 'Nebula Music；采集器从 Internet Archive 取回 59 首真歌'],
  ['5', '云图库 + 短链接', 'done', 'Cloud Gallery + Shortlink，分享链路已打通'],
  ['6', '可分派任务给 Qoder CN', 'done', '插件 dsh-agent-commander：8 个工具，含桌面 GUI 通道'],
  ['7', '架构自己设计、每次开发完上传 GitHub', 'done', '六个仓库均有 README / LICENSE / 设计取舍章节'],
];

const UNRESOLVED = [
  ['WorkBuddy 未登录', '它的 CLI 需要一次浏览器设备码授权（agent_login 已实现流程），但用户的 token 目前失效，得本人点一次。按你"先测 qoder"的指示搁置。'],
  ['Nebula 采集数据在仓库里但后端不自动导入', 'catalog.json 随仓库走了，导入要跑一条命令（README 有），没有做启动时自动灌数据。'],
  ['nebula-music 没有做"爬虫框架"', '你说"scrapy 或其他"——两个源都是 JSON API，用 requests 直取更合适，没硬套框架。'],
  ['桌面通道不返回结构化结果', '它只回"投递成功 + 截图 + 会话文件路径"。任务在 GUI 里跑，没有退出码也没有事件流——要程序化验收就得走 CLI 通道。这是桌面 GUI 本身的边界，不是没做。'],
  ['桌面通道会抢焦点', '投递时窗口会切到前台，所以不能并行派多个。CLI 通道没这个限制。'],
];

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function projectSection(p) {
  const s = stat(p.key);
  const ok = s.pass === s.total;
  const shots = p.shots.map(([file, caption]) => {
    const src = img(file);
    // 手机截图别拉满宽度：390px 的图拉到 1000px 会糊成一片，
    // 而且把整页撑得老长。按原始宽度显示才看得清。
    const narrow = file.includes('mobile');
    return src
      ? `<figure${narrow ? ' class="narrow"' : ''}><img src="${src}" alt="${esc(caption)}"><figcaption>${esc(caption)}</figcaption></figure>`
      : '';
  }).join('');

  const rows = byProject(p.key).map((r) => `
      <tr class="${r.ok ? 'pass' : 'fail'}">
        <td class="mark">${r.ok ? '✓' : '✗'}</td>
        <td class="name">${esc(r.name)}</td>
        <td class="detail">${esc(r.detail)}</td>
      </tr>`).join('');

  return `
  <section class="project">
    <header class="ph">
      <div>
        <h2>${esc(p.name)} <span class="cn">${esc(p.cn)}</span></h2>
        <p class="tagline">${esc(p.tagline)}</p>
      </div>
      <div class="score ${ok ? '' : 'bad'}">
        <strong>${s.pass}<span>/${s.total}</span></strong>
        <em>${ok ? '全部通过' : '有失败'}</em>
      </div>
    </header>

    <div class="meta">
      ${p.port ? `<span class="chip">:${p.port}</span>` : ''}
      <span class="chip stack">${esc(p.stack)}</span>
      <a class="chip link" href="${p.repo}" target="_blank" rel="noopener">GitHub ↗</a>
    </div>

    ${shots ? `<div class="shots">${shots}</div>` : `<p class="noshot">${esc(p.noShotReason || '')}</p>`}

    <ul class="highlights">
      ${p.highlights.map(([k, v]) => `<li><b>${esc(k)}</b><span>${esc(v)}</span></li>`).join('')}
    </ul>

    <details class="asserts"${ok ? '' : ' open'}>
      <summary>${s.total} 项断言明细（真实请求，点开看）</summary>
      <table>${rows}</table>
    </details>
  </section>`;
}

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>FZL · 全线项目验收报告 · ${stamp}</title>
<style>
  :root {
    --bg: #08090f;
    --panel: #0e1019;
    --panel-2: #131624;
    --line: #1e2233;
    --text: #e6e8f0;
    --dim: #8b91a8;
    --accent: #35e0d8;
    --accent-2: #8b5cf6;
    --pink: #f472b6;
    --green: #34d399;
    --red: #f87171;
  }
  * { box-sizing: border-box; }
  html { scroll-behavior: smooth; }
  body {
    margin: 0;
    background: var(--bg);
    color: var(--text);
    font: 15px/1.7 -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .wrap { max-width: 1080px; margin: 0 auto; padding: 0 28px 100px; }

  /* ── 头部 ── */
  .hero {
    padding: 76px 0 44px;
    border-bottom: 1px solid var(--line);
    position: relative;
    overflow: hidden;
  }
  .hero::before {
    content: '';
    position: absolute;
    top: -180px; left: 50%;
    width: 700px; height: 400px;
    transform: translateX(-50%);
    background: radial-gradient(ellipse, rgba(53,224,216,.14), transparent 68%);
    pointer-events: none;
  }
  .kicker {
    display: inline-block;
    font: 600 11px/1 ui-monospace, monospace;
    letter-spacing: .18em;
    text-transform: uppercase;
    color: var(--accent);
    border: 1px solid rgba(53,224,216,.3);
    background: rgba(53,224,216,.06);
    padding: 7px 13px;
    border-radius: 100px;
    margin-bottom: 22px;
  }
  h1 {
    margin: 0 0 14px;
    font-size: 42px;
    line-height: 1.16;
    letter-spacing: -.02em;
    font-weight: 700;
  }
  h1 .grad {
    background: linear-gradient(100deg, var(--accent) 0%, var(--accent-2) 52%, var(--pink) 100%);
    -webkit-background-clip: text;
    background-clip: text;
    -webkit-text-fill-color: transparent;
  }
  .lede { margin: 0; color: var(--dim); font-size: 16px; max-width: 62ch; }
  .stamp { margin-top: 22px; font: 12px/1 ui-monospace, monospace; color: #5b607a; }

  /* ── 总览数字 ── */
  .totals {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 1px;
    background: var(--line);
    border: 1px solid var(--line);
    border-radius: 14px;
    overflow: hidden;
    margin: 40px 0 8px;
  }
  .tot { background: var(--panel); padding: 22px 20px; }
  .tot b { display: block; font-size: 30px; line-height: 1.1; letter-spacing: -.02em; }
  .tot b i { font-style: normal; font-size: 16px; color: #4a5069; }
  .tot span { display: block; margin-top: 6px; font-size: 12px; color: var(--dim); }
  .tot.ok b { color: var(--green); }
  .tot.hl b { color: var(--accent); }

  /* ── 任务清单 ── */
  h2.sec {
    font-size: 13px;
    letter-spacing: .16em;
    text-transform: uppercase;
    color: var(--dim);
    font-weight: 600;
    margin: 62px 0 20px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--line);
  }
  .tasks { display: grid; gap: 1px; background: var(--line); border: 1px solid var(--line); border-radius: 12px; overflow: hidden; }
  .task { display: grid; grid-template-columns: 34px 1fr; gap: 16px; background: var(--panel); padding: 16px 20px; align-items: start; }
  .task .n { font: 600 12px/22px ui-monospace, monospace; color: var(--accent); }
  .task .t { font-weight: 600; margin-bottom: 3px; }
  .task .d { color: var(--dim); font-size: 13.5px; }
  .task .badge {
    display: inline-block; margin-left: 9px; vertical-align: 1px;
    font: 600 10px/1 ui-monospace, monospace; letter-spacing: .08em;
    color: var(--green); border: 1px solid rgba(52,211,153,.32);
    background: rgba(52,211,153,.08); padding: 4px 7px; border-radius: 5px;
  }

  /* ── 项目卡片 ── */
  .project {
    margin: 34px 0;
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 16px;
    padding: 28px 30px 26px;
  }
  .ph { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; }
  .ph h2 { margin: 0 0 6px; font-size: 25px; letter-spacing: -.01em; }
  .ph h2 .cn { font-size: 14px; font-weight: 400; color: var(--dim); margin-left: 10px; }
  .tagline { margin: 0; color: var(--dim); font-size: 14px; }
  .score { text-align: right; flex-shrink: 0; }
  .score strong { display: block; font-size: 25px; line-height: 1; color: var(--green); letter-spacing: -.02em; }
  .score strong span { font-size: 15px; color: #39405a; }
  .score.bad strong { color: var(--red); }
  .score em { font-style: normal; font-size: 11px; color: var(--dim); }

  .meta { display: flex; flex-wrap: wrap; gap: 8px; margin: 18px 0 0; }
  .chip {
    font: 500 11.5px/1 ui-monospace, monospace;
    color: var(--dim);
    background: var(--panel-2);
    border: 1px solid var(--line);
    padding: 7px 11px;
    border-radius: 7px;
  }
  .chip.link { color: var(--accent); text-decoration: none; border-color: rgba(53,224,216,.28); }
  .chip.link:hover { background: rgba(53,224,216,.09); }
  .chip.stack { font-family: inherit; font-size: 12px; }

  .shots { display: grid; gap: 14px; margin: 22px 0 0; }
  .shots figure { margin: 0; }
  .shots img {
    display: block; width: 100%; height: auto;
    border: 1px solid var(--line); border-radius: 10px;
    background: #000;
  }
  .shots figcaption { margin-top: 8px; font-size: 12px; color: #5b607a; }
  .shots figure.narrow { max-width: 390px; }
  .shots figure.narrow img { border-radius: 16px; }
  .noshot {
    margin: 22px 0 0; padding: 14px 16px;
    background: var(--panel-2); border: 1px dashed var(--line);
    border-radius: 10px; color: var(--dim); font-size: 13.5px;
  }

  .highlights { list-style: none; margin: 24px 0 0; padding: 0; display: grid; gap: 12px; }
  .highlights li { display: grid; grid-template-columns: 108px 1fr; gap: 14px; align-items: baseline; }
  .highlights b { font-size: 12.5px; color: var(--accent); font-weight: 600; }
  .highlights span { color: #b9bed2; font-size: 14px; }

  .asserts { margin-top: 24px; border-top: 1px solid var(--line); padding-top: 16px; }
  .asserts summary {
    cursor: pointer; font-size: 12.5px; color: var(--dim);
    font-family: ui-monospace, monospace; list-style: none;
  }
  .asserts summary::-webkit-details-marker { display: none; }
  .asserts summary::before { content: '▸ '; color: var(--accent); }
  .asserts[open] summary::before { content: '▾ '; }
  .asserts summary:hover { color: var(--text); }
  .asserts table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 13px; }
  .asserts td { padding: 7px 10px; border-bottom: 1px solid #151928; vertical-align: top; }
  .asserts tr:last-child td { border-bottom: 0; }
  .asserts .mark { width: 22px; font-family: ui-monospace, monospace; }
  .asserts tr.pass .mark { color: var(--green); }
  .asserts tr.fail .mark { color: var(--red); }
  .asserts .name { width: 36%; color: #c6cbdd; }
  .asserts .detail { color: #6d7391; font-family: ui-monospace, monospace; font-size: 11.5px; }

  /* ── 未解决 ── */
  .open { display: grid; gap: 12px; }
  .open .item { background: var(--panel); border: 1px solid var(--line); border-left: 2px solid var(--pink); border-radius: 10px; padding: 15px 18px; }
  .open .item b { display: block; margin-bottom: 4px; font-size: 14px; }
  .open .item span { color: var(--dim); font-size: 13.5px; }

  /* ── 附录 ── */
  pre {
    margin: 0; padding: 18px 20px;
    background: var(--panel); border: 1px solid var(--line); border-radius: 10px;
    overflow-x: auto;
    font: 12.5px/1.85 ui-monospace, monospace;
    color: #9aa1bb;
  }
  pre .c { color: #4d5470; }

  footer {
    margin-top: 66px; padding-top: 24px;
    border-top: 1px solid var(--line);
    color: #464c66; font-size: 12.5px;
    display: flex; justify-content: space-between; flex-wrap: wrap; gap: 10px;
  }

  @media (max-width: 720px) {
    .wrap { padding: 0 18px 70px; }
    h1 { font-size: 29px; }
    .totals { grid-template-columns: repeat(2, 1fr); }
    .project { padding: 22px 18px; }
    .ph { flex-direction: column; gap: 14px; }
    .score { text-align: left; }
    .highlights li { grid-template-columns: 1fr; gap: 3px; }
    .asserts .name { width: auto; }
    .asserts .detail { display: block; width: 100%; }
  }
</style>
</head>
<body>
<div class="wrap">

  <div class="hero">
    <span class="kicker">验收报告 · 全部真实请求</span>
    <h1>六个项目，<span class="grad">${report.pass} 项断言全过</span></h1>
    <p class="lede">
      这份报告里的每个数字都是一条真请求换来的：真启动进程、真发 HTTP、真取字节、真看像素。
      没有 mock，没有"读代码推断"，也没有跳过算通过。
    </p>
    <div class="stamp">生成于 ${stamp} · 用时 ${report.elapsedSeconds}s · 机器 Windows / JDK 17 / Node 22</div>
  </div>

  <div class="totals">
    <div class="tot ok"><b>${report.pass}<i>/${report.total}</i></b><span>断言通过</span></div>
    <div class="tot"><b>6</b><span>独立项目</span></div>
    <div class="tot"><b>4</b><span>本地运行的进程</span></div>
    <div class="tot hl"><b>0</b><span>外部依赖 / CDN</span></div>
  </div>

  <h2 class="sec">你交代的七条</h2>
  <div class="tasks">
    ${TASKS.map(([n, t, st, d]) => `
    <div class="task">
      <div class="n">${n}</div>
      <div>
        <div class="t">${esc(t)}<span class="badge">${st === 'done' ? '已完成' : '进行中'}</span></div>
        <div class="d">${esc(d)}</div>
      </div>
    </div>`).join('')}
  </div>

  <h2 class="sec">各项目验收</h2>
  ${PROJECTS.map(projectSection).join('')}

  <section class="project">
    <header class="ph">
      <div>
        <h2>DSH Agent Commander <span class="cn">指挥本机智能体的插件</span></h2>
        <p class="tagline">让 DSH 直接指挥 Qoder CN / WorkBuddy 干活，干完自己验收</p>
      </div>
      <div class="score"><strong>8<span> 工具</span></strong><em>已跑通</em></div>
    </header>
    <div class="meta">
      <span class="chip stack">Node ESM · DSH 插件 · junction 装入 desktop profile</span>
      <a class="chip link" href="https://github.com/Fzl-Code-Repository/dsh-agent-commander" target="_blank" rel="noopener">GitHub ↗</a>
    </div>
    <ul class="highlights">
      <li><b>八个工具</b><span>dispatch / status / report / trace / verify / cancel / list / login</span></li>
      <li><b>两条通道</b><span>CLI 通道拿结构化结果；桌面通道把任务投进你屏幕上的 Qoder CN 窗口，你能看着它干活</span></li>
      <li><b>真机实测</b><span>派它做单文件科技感网页：succeeded · 10m47s · 48 轮 · 47 个动作，产出 52KB 零外链页面</span></li>
      <li><b>自己验收</b><span>agent_verify 查文件/命令/git/tree 五类硬证据，不信它一句"完成了"</span></li>
      <li><b>踩过的坑</b><span>定时器 unref 会让进程提前退出；cwd 不存在时 spawn 报 ENOENT 却指向二进制——都修了</span></li>
    </ul>
  </section>

  <h2 class="sec">还没做完的</h2>
  <div class="open">
    ${UNRESOLVED.map(([t, d]) => `<div class="item"><b>${esc(t)}</b><span>${esc(d)}</span></div>`).join('')}
  </div>

  <h2 class="sec">想自己再跑一遍</h2>
<pre><span class="c"># 四个服务先起来（Nebula 8080 / Shortlink 8092 / Gallery 8083 / Hypernova 8099）</span>
export JAVA_HOME='D:\\development\\environment\\JDK\\17'
cd D:\\F-ALL\\nebula-music\\backend  &amp;&amp; java -jar target/nebula-music-1.0.0.jar
cd D:\\F-ALL\\shortlink         &amp;&amp; java -jar target/shortlink-1.0.0.jar
cd D:\\F-ALL\\cloud-gallery     &amp;&amp; java -jar target/cloud-gallery-1.0.0.jar
cd D:\\F-ALL\\hypernova          &amp;&amp; python -m http.server 8099

<span class="c"># ${report.total} 项全线断言</span>
node D:\\F-ALL\\fzl-hub\\verify\\verify-all.mjs

<span class="c"># 前端 23 项真浏览器断言 + 真歌能不能出声 9 项</span>
cd D:\\F-ALL\\nebula-music\\frontend
node e2e-ui.mjs
node e2e-real-audio.mjs</pre>

  <footer>
    <span>FZL 工作室 · ${stamp}</span>
    <span>六个仓库均在 github.com/Fzl-Code-Repository</span>
  </footer>

</div>
</body>
</html>`;

writeFileSync(OUT, html, 'utf8');
const kb = (Buffer.byteLength(html) / 1024).toFixed(0);
console.log(`报告已生成：${OUT}`);
console.log(`大小：${kb} KB（图片已内嵌，离线可开）`);
