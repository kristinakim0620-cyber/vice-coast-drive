# VICE COAST DRIVE — Bilingual 3D Coastal Driving Demo

An unofficial, fan-made 3D海滨驾驶 demo that runs entirely in the browser. One single HTML file contains **four combinations**: Chinese / English × the original timed-lap game / the **SEND 'EM FLYING** sandbox page.

> Unofficial fan-made project. Not affiliated with Rockstar Games or its affiliates. No official game screenshots, audio, models or in-game assets are included. All scenery, vehicles, characters, textures and UI are generated in code.

## Play Online

GitHub Pages:

- English (original timed lap): https://kristinakim0620-cyber.github.io/vice-coast-drive/?lang=en
- 中文（原版计时赛）：https://kristinakim0620-cyber.github.io/vice-coast-drive/?lang=zh
- SEND 'EM FLYING sandbox (English): https://kristinakim0620-cyber.github.io/vice-coast-drive/?mode=smash&lang=en
- 把你们都创飞（中文沙盒）：https://kristinakim0620-cyber.github.io/vice-coast-drive/?mode=smash&lang=zh

If the links are not live yet, enable **Settings → Pages → Deploy from a branch → main / (root)** in this repository. The root `index.html` is the complete single-file build.

You can also download `index.html` from this repository and double-click it locally. No Node.js, server or internet connection is required; a desktop browser with WebGL 2 is needed (Chrome or Edge with hardware acceleration recommended).

## What Is In The Single HTML

- **Normal mode** (original): coastal loop, 6 checkpoints, lap timing, local best, autopilot demo, pause and results panels, dynamic sea and shore foam, 72 roadside spectators, beachgoers and beach-ball players.
- **SEND 'EM FLYING sandbox**: roadside fences and race gates are removed, 180 pedestrians cheer for the car, scream and flee when the car heads toward them, and are launched with projectile physics on impact. HUD shows Launched / Farthest Flight / Total Flight.
- **Chinese / English**: switch at any time with the language chip/button (or `L`), or force it with `?lang=zh` / `?lang=en`. The page auto-detects browser language on first visit and remembers your choice in `localStorage`.

## Controls

| Key | Action |
| --- | --- |
| `W` / `Up Arrow` | Accelerate |
| `S` / `Down Arrow` | Brake; keep holding at low speed to reverse |
| `A` `D` / `Left` `Right` Arrow | Steer |
| `Space` | Handbrake |
| `T` | Toggle Autopilot Demo (normal mode only) |
| `L` | Switch Chinese / English |
| `R` | Reset to checkpoint (`+3 s` penalty in normal mode; reset to start in sandbox) |
| `C` | Toggle chase / cockpit camera |
| `N` | Toggle dusk / night |
| `Esc` | Pause / resume |
| `Enter` / `Space` | Start from the main menu |

## Feature Highlights

- About 1648.73 m closed coastal loop with three zones: Ocean Boulevard, Neon District, Bayway Return.
- Procedural 80s wedge sports car with pop-up headlights, hood/deck stripes, rear louvers, wing, quad exhausts, detailed wheels/brakes, cockpit and live digital dash.
- Procedural characters built from body lofts, IK limbs and a sculpted head with 16 painted face-texture variants; layered clothes, skirts, open overshirts, jewelry, sunglasses, hats and four hairstyles.
- Sandbox crowd: 180 pedestrians batched with instanced meshes; 8-12 m panic run with speech bubbles; measured launch distances of about 22 m at 79-94 km/h and 35.8 m at 108-125 km/h with gravity `9.81 m/s^2`, ground bounce, friction and tumbling.
- Dynamic environment: vertex-displaced sea with travelling whitecaps, three animated shore-foam layers, 72 cheering roadside spectators (normal mode), 23 sunbathers and 18 beach-ball players with parabolic ball passes.
- Adaptive resolution steps `1 / 0.86 / 0.74 / 0.62`, max DPR 1.5.

## Run From Source

```bash
cd source
npm install
npm run dev       # http://localhost:5178/
npm run build     # builds source/dist
```

Rebuild the single-file root `index.html` after changes:

```bash
cd source && npm install && npm run build
cd ..
node scripts/inline-single.mjs
```

## Repository Structure

```text
.
├─ index.html                 # Combined single-file bilingual build; served by GitHub Pages
├─ scripts/inline-single.mjs  # Inlines built JS/CSS into the combined root index.html
├─ source/
│  ├─ index.html              # Source HTML template
│  ├─ src/
│  │  ├─ main.js              # State machine, input, race logic, camera, HUD, language switch
│  │  ├─ i18n.js              # Chinese / English dictionary and static DOM localization
│  │  ├─ peopleModel.js       # Procedural characters, face textures, outfits and IK
│  │  ├─ crowd.js             # Crowd, scream bubbles and launch physics
│  │  ├─ beach.js             # Sunbathers, beach-ball players and towels
│  │  ├─ track.js             # Route, checkpoints, zones, projection
│  │  ├─ car.js               # Car model, cockpit, lights, physics and collision
│  │  ├─ world.js             # Coast, buildings, signs, barriers, props, day/night
│  │  ├─ sky.js               # Sky / sea shaders and environment maps
│  │  ├─ textures.js          # Canvas textures
│  │  └─ style.css            # UI styles and responsive layout
│  ├─ package.json
│  └─ package-lock.json
├─ LICENSE                    # MIT
└─ README.md
```

## Verification Snapshot

- Both languages and both pages load and switch correctly in Chrome automation; English mode contains no visible Chinese apart from the intentional language-switch control.
- The two page links carry the active language (`?mode=smash&lang=en` / `zh`) and return to the matching language.
- Pause → Restart Lap / New Smash Run starts a fresh countdown and resets the run.
- Autopilot completes a lap in about 52 s at up to about 135 km/h.
- Single-file offline build was tested from `file://` with both languages, both pages, toggle, pause and restart; no console errors.

## Limitations

- Single-player fan demo; no AI opponents, traffic, deformation, audio, touch or gamepad support.
- Sandbox physics is a deterministic projectile approximation, not a full articulated rigid-body simulation; no gore.
- Characters are 100% procedural stylized geometry with painted face textures, not scanned or commercial 3D character assets.
- On the sandbox page the car has an invisible boundary at `+/-10.35 m` before the sidewalks' outer edge to prevent clipping into buildings.
- Actual frame rate depends on the device, browser and window size.

## License

MIT — see [LICENSE](LICENSE). Fan-made project; GTA and all related trademarks belong to their respective owners.

---

# VICE COAST DRIVE — 中英双语 3D 海滨驾驶演示

一个可直接在浏览器游玩的非官方同人 3D 海滨驾驶 demo。**一个 HTML 文件包含四种组合**：中文 / English × 原版计时赛 / 「把你们都创飞」自由沙盒页面。

> 非官方同人作品，与 Rockstar Games 及其关联公司无关。项目不包含任何官方游戏截图、音频、模型或游戏内素材；全部场景、车辆、人物、贴图与界面均由代码生成。

## 在线试玩

GitHub Pages 地址：

- 中文原版：https://kristinakim0620-cyber.github.io/vice-coast-drive/?lang=zh
- English original：https://kristinakim0620-cyber.github.io/vice-coast-drive/?lang=en
- 中文「把你们都创飞」：https://kristinakim0620-cyber.github.io/vice-coast-drive/?mode=smash&lang=zh
- English "SEND 'EM FLYING"：https://kristinakim0620-cyber.github.io/vice-coast-drive/?mode=smash&lang=en

如果链接暂时无法访问，请在仓库 **Settings → Pages → Deploy from a branch → main / (root)** 中开启 GitHub Pages；根目录的 `index.html` 就是完整单文件版本。

也可以直接下载本仓库的 `index.html` 双击打开，无需安装 Node、无需服务器或联网；需要支持 WebGL 2 的桌面浏览器（推荐开启硬件加速的 Chrome / Edge）。

## 单文件里有什么

- **普通模式**：闭合海岸环线、6 个检查点、单圈计时、本地最佳、自动驾驶演示、暂停/结算面板、动态海浪与岸边浪花、72 名路边观众、沙滩日光浴者与沙滩球玩家。
- **「把你们都创飞」沙盒模式**：移除路边围栏与赛道门架，180 名路边路人欢呼、尖叫逃跑，被撞后按抛射物理飞出；HUD 显示已创飞 / 最远飞行 / 累计飞行。
- **中英文切换**：点击语言按钮或按 `L` 随时切换，也可以用 `?lang=zh` / `?lang=en` 固定语言。首次访问按浏览器语言自动选择，并记住你的选择。

## 操作

`W/↑` 加速，`S/↓` 刹车/倒车，`A D / ← →` 转向，`Space` 手刹，`T` 切换自动驾驶（仅普通模式），`L` 切换中英文，`R` 复位（普通模式罚时 +3 秒，沙盒复位回起点），`C` 切换视角，`N` 黄昏/夜晚，`Esc` 暂停，`Enter/Space` 主菜单开始。

## 从源码运行 / 重新打包

```bash
cd source
npm install
npm run dev       # http://localhost:5178/
npm run build     # 生成 source/dist

cd ..
node scripts/inline-single.mjs   # 把构建产物内联到根目录 index.html
```

## 许可

MIT，详见 [LICENSE](LICENSE)。非官方同人项目；GTA 及相关商标归其各自权利人所有。
