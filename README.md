# 江南 · 烟雨

一场下了千年的雨，此刻落在你的屏幕上。

《江南 · 烟雨》是一个打开即走的 3D 互动叙事网页：无需安装、无需登录，沿着一场雨走过江南水乡的五个章节。白墙黛瓦、石拱桥、飞檐水亭在雾中层层展开；雨丝、涟漪、灯晕与水面倒影随场景流动。滚动即运镜，诗句逐行浮现，声音与风景一起变化。

**在线体验**：<https://jiangnan-rain-alley-lsudkun6vst.qoder.website>（手机、电脑浏览器均可，建议戴耳机——雨声与琵琶是这场雨的一部分）

![江南 · 烟雨开篇](submission/images/desktop-hero-featured.png)

## 五章可游

巷口雨起 → 石桥渡 → 水亭丁香 → 堂前梦 → 雨歇巷尽，约三分钟走完。自动漫游默认开启（约 110 秒）；点「自动 · 停」后，滚动滚轮或滑动手指即可自己运镜。

![水亭 · 丁香](submission/images/desktop-ch3.png)

![梅雨白昼](submission/images/desktop-day.png)

## 一场雨可调

打开调雨台（桌面在右侧，手机点右上角齿轮）：

- 雨势、雾气、风、水纹、灯晕实时联动
- 暮色 / 梅雨白昼一键切换，四种滤镜色调
- 琵琶与环境雨声独立调节音量
- 「换一场雨」：在同一座江南里重掷叶色、雨脚与雾的位置
- 「存此雨」：把当前画面导出为 PNG 明信片

![手机 · 调雨台](submission/images/mobile-console.png)

![存此雨 · 明信片](submission/images/export-postcard.png)

走到终章「雨歇巷尽」，雨声渐弱，雨丝与水纹一同歇下，留一座雨后的江南。

## 本地运行

纯静态站点，无后端、无外部 CDN 依赖。用任意静态服务器跑起来即可：

```bash
npx serve jiangnan
# 或
python -m http.server -d jiangnan 8000
```

然后浏览器打开 `http://localhost:8000`。模型、贴图与音频按需加载，建议走 http 服务而不是直接双击 `index.html`（file 协议下部分资源加载会受浏览器限制）。

`jiangnan/dist/` 是已部署线上的发布产物，与源码一致。

## 实现要点

- **Three.js 实时渲染**（`vendor/three.min.js` 本地内置），程序化生成雨、涟漪、雾与水面倒影
- `js/world.js` 场景与章节编排 · `js/fx.js` 雨雾水纹等特效 · `js/app.js` 运镜与调雨台交互
- `plates/manifest.json` 前景水墨剪影系统：剪影贴底边、随章节入场、统一调色压在暗角与颗粒之下；替换素材零代码改动（生成规格见 [jiangnan/PROMPTS.md](jiangnan/PROMPTS.md)）
- 桌面 1440×900 与 iPhone 390×844 双视口适配，移动端画质分档
- 场景与交互为原创设计；雨声与琵琶使用已标注授权的录音

## 目录结构

```text
├── jiangnan/            # 作品源码
│   ├── index.html       # 入口
│   ├── js/              # world.js 场景 / fx.js 特效 / app.js 交互
│   ├── dist/            # 发布产物（与线上逐字节一致）
│   ├── plates/          # 前景水墨剪影 + manifest.json
│   ├── textures/  models/  audio/  vendor/
│   └── PROMPTS.md       # 剪影生成提示词与投放流程
├── submission/          # 天池作品帖、提交清单与参赛截图
└── vibe_images/         # 设计参考图
```

## 关于

2026 Qoder 高校创造力大赛（天池）**LifeHack 生活娱乐**赛道参赛作品，使用 Qoder 完成从场景设计、交互实现到公网部署的全流程。作品帖全文见 [submission/作品帖.md](submission/作品帖.md)。

作者：[Yuanming-Wang](https://github.com/Yuanming-Wang)

诗句引自戴望舒《雨巷》、韦庄《菩萨蛮》。
