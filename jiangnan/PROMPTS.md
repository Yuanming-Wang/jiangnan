# 江南 · 烟雨 — GPT Image 前景剪影提示词（alpha cutouts）

## 要不要再生成图？要 —— 但只生成「前景剪影」，不要整幅画面。
整幅生成的 plate 会和实时镜头打架（视角/透视/雨势都对不上）。
kage 的震撼感来自**最近一层 photographed alpha cutout**：固定在画面底边、随章节 staggered 入场、
被统一调色（saturate .88 / brightness .86）压在 vignette+grain 之下。我们已用程序化水墨 SVG 占位；
你生成的真实剪影会通过 `plates/manifest.json` 直接替换/叠加进去，**零代码改动**。

## 全局规格（每张都必须满足）
- 背景：**纯白 #FFFFFF 实心**，无渐变、无投影、无地面、无天空。主体孤立居中偏一侧。
  （主体是深墨色，白底便于 white→alpha 抠图；黑底会把主体一起抠掉。）
- 主体色阶（墨分五色）：焦 #1c2124 / 浓 #2f3a40 / 重 #4c5c64；最多到 淡 #8496a0。
  不要纯黑 #000，不要高饱和，不要金/红宫殿色，不要灯笼墙、鸟居、樱花。
- 质感：梅雨阴天漫射光，无硬阴影、无可见光源；湿润发亮但低调；边缘带一点雨雾溶化。
- 构图：主体只露**一部分**（藏露）——飞檐只出一角、船身半隐、荷叶丛压低在底边。
- 输出 PNG，≥1024px 宽，主体占画面 60–80%，四周留白便于裁切。

## 六张剪影提示词
1. 飞檐角 `plates/eave.webp`（章节 0/3，左下）
   > A single upswept Chinese Jiangnan roof corner (flying eave) with dark blue-black tiles and a curled tip, isolated on a pure solid white background, ink-wash silhouette in near-black teal #1c2124 to #2f3a40, overcast diffuse plum-rain light, wet sheen, no shadow, no ground, no sky, only the eave corner entering from lower left, misty soft edge, PNG.
2. 带雨叶枝 `plates/branch.webp`（章节 1/3/4，右下）
   > A slender rain-wet tree branch with a few glossy leaves and hanging water droplets, arcing in from the right, isolated on pure solid white background, deep ink green-black #1c2124 / #2f3a40 foliage, saturated wet green accents #2f8f4e kept subtle, overcast diffuse light, no shadow, no ground, misty edge, PNG.
3. 荷叶丛 `plates/lotus.webp`（章节 5，左下）
   > A low cluster of lotus leaves and one bud at the water edge, rain beads on the leaves, isolated on pure solid white background, ink-dark green #1d5c3a to #2f8f4e, overcast diffuse plum-rain light, wet sheen, no water surface, no shadow, cluster hugging the bottom edge, misty soft edge, PNG.
4. 石与草 `plates/stone.webp`（章节 2，左下）
   > A wet Taihu-style stone with a few grass blades beside it, isolated on pure solid white background, ink grey-black #2f3a40 to #4c5c64, moss grey-green at the base, overcast diffuse light, rain-wet sheen, no ground plane, no shadow, low bottom-edge composition, PNG.
5. 黛瓦墙 fragment `plates/wall.webp`（章节 1/4，左下）
   > A fragment of a Jiangnan white plaster wall topped with a stepped horse-head gable (matou qiang) and dark tile cap, weathered rain streaks and moss at the base, isolated on pure solid white background, wall warm-grey #e6e2d8, tiles blue-black #20292e, overcast diffuse light, no shadow, only the wall fragment entering from left, PNG.
6. 乌篷船 `plates/boat.webp`（章节 2/5，右下）
   > A half-hidden Wupeng boat (black-awning boat) on calm water, dark hull and bamboo half-cylinder canopy, isolated on pure solid white background, ink black-teal #1c2124 hull, canopy #2b2620, overcast diffuse plum-rain light, wet sheen, no reflection, no shadow, boat low at the bottom edge partly cropped, misty edge, PNG.

## 抠图与投放 workflow
1. 生成 PNG（白底）。用任意工具把**白色→alpha**（ Photoshop 色彩范围 / remove.bg / `magick in.png -fuzz 8% -transparent white out.png` ），再转 webp：`magick out.png plates/xxx.webp`。
2. 检查 alpha：主体不透明、背景全透明、边缘无白边。
3. 在 `plates/manifest.json` 的 items 里加一条（无需改代码）：
   ```json
   { "src": "plates/eave.webp", "chapter": 0, "side": "left", "width": "min(30vw,400px)", "bottom": -2, "flip": false }
   ```
   字段：chapter 0–6（序/壹/贰/叁/肆/伍/尾），side left|right，width CSS 值，bottom px，flip 水平镜像。
4. 刷新即见；剪影自动获得 staggered 入场 + sway + 统一调色，并压在 vignette/grain 之下。

## 验收 checklist
- [ ] 白底已全透明，无白边/无残底。
- [ ] 主体色阶落在 焦→淡 之间，无纯黑/无高饱和/无金红。
- [ ] 漫射光、无硬阴影、无可见光源。
- [ ] 只露局部（藏露），贴底边，不顶天。
- [ ] 与程序化场景同框时不抢戏：opacity 由 .fg-stage 统一 .92 + saturate(.88)/brightness(.86)。
