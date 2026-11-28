# FZL 工作室 · 官网

工作室作品集门户。单文件 HTML，零外部依赖 —— 没有构建步骤，没有 CDN，没有外链字体和图片，双击 `index.html` 就能看。

**在线预览**：`index.html`（单文件 15.9 KB）

## 为什么是单文件

官网这种东西，改一次要跑一次构建、装一堆依赖，是白白消耗注意力。这里的选择：

- **零依赖**：所有样式、脚本、图形都内联。断网也能完整打开，部署就是复制一个文件。
- **真正的动态背景**：Canvas 粒子星场 + 近邻连线，不是贴一张会动的 GIF。
- **渐进增强**：进场动画靠 IntersectionObserver，JS 不可用时内容照常显示 —— 不会因为脚本报错变白屏。

## 内容

- **Hero**：FZL 工作室 / 把想法做成能跑的东西，Canvas 粒子背景
- **作品**：四张卡片，悬停上浮 + 发光描边

  | 项目 | 说明 |
  | --- | --- |
  | [Hypernova](https://github.com/Fzl-Code-Repository/hypernova) | 零依赖未来感 UI 组件集 |
  | [Nebula Music](https://github.com/Fzl-Code-Repository/nebula-music) | 音乐流媒体平台（Spring Boot 后端 + 自建用户中心） |
  | [Cloud Gallery](https://github.com/Fzl-Code-Repository/cloud-gallery) | 云图库（相册、缩略图、短链分享） |
  | [Shortlink](https://github.com/Fzl-Code-Repository/shortlink) | 短链接服务（跳转与访问统计） |

- **关于**：四个数字块（开源项目 4 / 外部依赖 0 / 可自部署 100% / 迭代中 ∞）
- **footer**：2026 · Built with DSH

## 响应式

窄屏（≤ 700px）下作品卡片自动改为单列。已在 390×844 视口实测：四张卡片左边距一致、无横向溢出。

## 本地查看

```bash
# 直接打开
start index.html

# 或者起个静态服务
python -m http.server 8099
```

## 验收记录

这份页面本身是**用 DSH 插件指挥桌面 Qoder CN 做出来的**，随后做了独立验收：

- 文件存在，15923 B
- 除四个 GitHub 链接外，无任何 `http(s)` 外链资源
- 无头 Chrome 真滚动整页截图确认视觉正常（1440×900，scrollHeight 2656）
- 移动端 390×844 视口确认单列、无溢出

## 全线验收脚本（`verify/verify-all.mjs`）

这个仓库同时放了**跨项目的验收脚本** —— 官网是几个项目的门面，所以把「所有项目还活着吗」这件事也放在这里。

它对着**真在跑的进程**发真请求，不 mock、不读代码推断、失败不允许算通过：

```bash
node verify/verify-all.mjs        # 48 项，全过退出 0，否则退出 1
```

覆盖范围：

| 项目 | 端口的服务 | 断言数 |
| --- | --- | --- |
| Nebula Music | :8080 | 15 |
| Shortlink | :8092 | 8 |
| Cloud Gallery | :8083 | 17 |
| Hypernova | :8099 | 5 |
| FZL Hub | 本地文件 | 3 |

> 注：云端图库与短链服务现在都**自带前端**，所以两个项目的断言里各多了两条 —— 页面能打开、
> 静态脚本真的能加载且不是空壳。「接口 200」不等于「用户能用」，这两条就是那道防线。

几个**「能证伪」才叫验收**的例子：

- 封面不是「接口 200 就算过」，而是查字节魔数是不是 `89504e47`（真 PNG）
- 音频不是「有 URL 就行」，而是发 `Range: bytes=0-999` 看**是不是真的返回 206 + 1000 字节**
- 采集来的真歌不是「库里有记录」，而是拿它那个 archive.org 地址**真的取回字节**
- 图库上传后不是「返回了 id」，而是**把三种尺寸的图都取回来**、验 JPEG 魔数、删掉后再验 404
- 短链不是「创建成功」，而是**跟着 302 走一遍**，再查统计是不是真的记了这次点击
- 图库的分享链接不是「302 且 Location 不为空」就算过 —— 而是**匿名跟进去**，验 `200 + image/*` 且 body 非空。
  这条是被真事故逼出来的：分享目标一度指向 `/api/images/{id}`（需要登录），别人点开只看到 401，
  而当时那两个「302 / Location 不为空」的断言照样全绿。附带一条「目标不能是 `/api/` 私人接口」，回归立刻红

跑之前需要四个服务都起着（README 各自有启动方式）。脚本输出的 `verify/verify-report.json` 是原始数据，已 gitignore。

### 出桌面报告（`verify/shots.mjs` + `verify/make-report.mjs`）

验收脚本只产出 JSON，人看着累。这两个脚本把它变成一份能双击打开的离线 HTML：

```bash
node verify/shots.mjs             # 真无头 Chrome 截五个项目的真实截图 → .shots/
node verify/make-report.mjs       # 拼成单文件 HTML → 桌面
```

报告里图片是 base64 内嵌的，断网也能开；每个项目一节，断言明细可折叠，还有一张「哪些没做完」的清单。

写这两个脚本踩出来的三个坑，都写在脚本注释里：

1. **整页截图前必须真滚动一遍** —— 靠 IntersectionObserver 进场的元素在视口外永远 `opacity:0`，
   直接 `captureBeyondViewport` 截出来是一片空白。
2. **`Page.navigate` 到只差 `#hash` 的 URL 不会重载文档** —— 页面 state 还是初始化时的旧值。
   要截「登录后」的样子，URL 必须带别的查询参数强制真重载，否则截出来永远是未登录空态。
3. **`captureScreenshot` 可能拍到重载前的旧帧** —— 连续两次出现同一 sha256 的截图就该怀疑这个，
   而不是怀疑浏览器缓存（我为此白改了三轮代码）。所以每张都先等目标元素出现再截。

## License

MIT