---
title: 用精确距离场与 WebGL2 渲染连续液态玻璃书写
slug: webgl-glass-sdf
date: 2026-12-28
channel: tech
summary: 拆解本站开场动画背后的中心线距离场预处理、到达弧长显露机制、二次速度曲线以及三通道色散折射管线。
tldr: 直接在预处理阶段对笔画中心线折线求解精确最近距离与最早到达弧长，可以消除二值栅格带来的法线锯齿；运行期通过距离场、`bil4` 到达弧长、投影与开场 SDF 采样叠加三次 `bg()` 计算驱动连续书写与玻璃折射。
tags: [webgl2, glsl, sdf, animation]
featured: true
cover_motif: prism
cover_poster: posters/webgl-glass-sdf.svg
---

本站首页开场动画需要在浏览器里完成一段连续过程：先写出标准问号，再让笔画汇入底部圆点并形成玻璃珠，最后沿三次贝塞尔曲线切入 `h` 的起笔点，一口气连写出 `hzyyyyy`。整段效果不依赖外部渲染库，全部逻辑内嵌在单文件 `index.html` 中。

## 为什么放弃光栅化遮罩

早期尝试直接把字体轮廓光栅化为位图，再对 alpha 通道做卷积求梯度，结果细线交界和斜向笔锋处出现了明显的**串珠纹**。玻璃折射对法线连续性非常敏感，哪怕 1 个像素的阶梯抖动，经过折射率放大后都会变成高光边缘的锯齿。

改用**中心线折线距离场**后，预处理阶段对每个贴图像素遍历线段，解析求解两项连续量[^1]：

- **最短欧氏距离与指向法线**：决定覆盖率抗锯齿、倒角进度和玻璃表面朝向。
- **最早到达弧长 `ARR`**：记录笔尖半径扫过该像素的最小累计弧长，用于书写显露。

## 到达弧长与无停顿时间表

把 SVG 路径按固定间距 `DS = 10`（字体单位）打平为等距折线后，每一小段都可以直接解一元二次方程，算出像素中心距离线段不超过 `Rr = B + 1.5`（贴图像素单位，即半笔宽 `B` 外加 `1.5` 像素边缘余量）的最早参数 `t`：

```javascript
const bq = 2 * (wx * ex + wy * ey);
const cq = wx * wx + wy * wy - Rr * Rr;
const disc = bq * bq - 4 * L2 * cq;
if (disc >= 0) {
  const sq = Math.sqrt(disc);
  const tl = (-bq - sq) / (2 * L2);
  const th = (-bq + sq) / (2 * L2);
  if (th >= 0 && tl <= 1) {
    const s = (i + Math.max(0, tl)) * DS;
    if (s < ARR[p]) ARR[p] = s;
  }
}
```

书写时通过双线性采样 `bil4(uArr, uv).x` 与抗锯齿宽度 `uAA` 做软边显露（`clamp((uArc - bil4(uArr, uv).x) / uAA + 1., 0., 1.)`）。这种方式既不会在笔画交叉处重复提亮，也不会在折返或字母交界产生硬切。

### 端点速度衔接

为了避免问号滑行结束后突然停顿再起笔，滑行段和正文段共用了同一套三次位移函数 `schedule(distance, seconds, startSpeed, endSpeed)`。它的导数是一条二次速度曲线，把滑行末速设定为等于正文起笔速度 `nameMotion.speedAt(0)`，同时让滑行终点切线与 `h` 的起笔切线重合[^2]。

## 关键光学与节奏参数

下表列出了当前 `CFG` 中对观感影响最直接的几组配置：

| 参数名 | 当前值 | 单位或含义 | 调整现象 |
| :--- | :--- | :--- | :--- |
| `WRITE_SECONDS` | `6` | 秒 | 正文总书写时长 |
| `Q_WRITE` / `Q_MORPH` / `Q_TRAVEL` | `1.5` / `0.85` / `0.9` | 秒 | 问号书写、流入圆点、滑行至起笔点时长 |
| `U` | `4` | 字体单位/像素 | 贴图分辨率，越小越细腻，预处理耗时增加 |
| `IOR` | `1.5` | 折射率 | 控制模拟玻璃材质弯曲背景色团的幅度 |
| `REFRACT` | `1.4` | 倍率 | 折射位移整体强度 |
| `DISPERSION` | `0.2` | 通道差 | 红蓝通道偏移差，决定边缘彩边强弱 |
| `LIFT` / `SPEC` / `RIM` | `0.14` / `0.9` / `0.22` | 比例 | 字面掺白、左上定向高光、环绕边缘高光 |

## 三通道色散与降级策略

在片元着色器 `glass()` 中，背景由五个慢速漂移的莫兰迪色团加微弱褶皱构成。`bg(px)` 接收画布像素坐标 `px`，依据凸 squircle 剖面和斯涅尔定律算出朝内法线方向的位移 `d` 后，分别为红、绿、蓝通道乘以 `1 - DISPERSION`、`1`、`1 + DISPERSION`（当前为 `0.8` / `1.0` / `1.2`）：

```glsl
float x = clamp(u, .001, .999), k = 1. - x, s4 = 1. - k*k*k*k;
float t1 = atan(k*k*k * pow(s4, -.75)), t2 = asin(sin(t1) / ${f1(CFG.IOR)});
vec2 d = n * pow(s4, .25) * uB * tan(t1 - t2) * uDisp;
vec3 g = vec3(
  bg(px + d * ${f1(1 - CFG.DISPERSION)}).r,
  bg(px + d).g,
  bg(px + d * ${f1(1 + CFG.DISPERSION)}).b
);
```

对于不支持 WebGL2 或传入 `?gl=0` 的环境，页面会切换到 CSS 弥散色团加 SVG `stroke-dashoffset` 描边版本，复用完全相同的弧长表 `pathStart` 和 `pathLen`，保证两种渲染路径拥有一致的起止节奏。

[^1]: 预处理贴图分辨率由 `CFG.U` 控制，在 `U = 4` 下整行 `hzyyyyy` 的外框采样效率与桌面高分屏边缘锐度比较均衡。
[^2]: 启用 `prefers-reduced-motion: reduce` 时，开场动画跳过并直接呈现写完后的完整帧，背景停止流动以减少动态刺激。
