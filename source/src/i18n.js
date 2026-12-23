export const LANG_KEY = 'vice-coast-drive.lang.v2';

const TEXT = {
  zh: {
    htmlLang: 'zh-CN',
    docTitleNormal: 'VICE COAST DRIVE — 非官方同人 3D 海滨驾驶 demo',
    docTitleSmash: '把你们都创飞 — VICE COAST DRIVE',
    brandSmash: '把你们都创飞',
    brandSubSmash: 'SMASH PAGE · NO FENCES',
    switchTo: 'EN',
    switchAria: 'Switch to English',
    metaDesc: 'VICE COAST DRIVE — 受热带海滨与日落霓虹启发的非官方同人 3D 驾驶 demo。',
    sceneAria: 'VICE COAST DRIVE 3D 游戏画面',
    loadingText: '正在铺设海岸线、点亮霓虹…',
    fanPillStart: '非官方同人演示',
    smashEntry: '新页面 · 把你们都创飞',
    tagline: '把黄昏甩进后视镜。',
    taglineSub: '一辆 80 年代楔形跑车，一条闭合海岸环线，三段日落之后亮起灯来的风景。',
    metaChips: ['<b>1</b> 辆跑车', '<b>3</b> 段环境', '<b>6</b> 个检查点', '<b>60–90</b> 秒单圈'],
    startLabel: '开始驾驶',
    startSub: '3 秒倒计时后发车',
    autoToggleTitle: '切换自动驾驶演示 (T)',
    autoDemo: '自动驾驶演示',
    startKeys: [
      '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 方向键 驾驶',
      '<kbd>Space</kbd> 手刹',
      '<kbd>C</kbd> 视角',
      '<kbd>R</kbd> 复位',
      '<kbd>Esc</kbd> 暂停',
    ],
    routeAria: '路线顺序',
    routeStops: [
      '海滨大道<em>OCEAN BOULEVARD</em>',
      '霓虹街区<em>NEON DISTRICT</em>',
      '滨水回程<em>BAYWAY RETURN</em>',
      '起终点<em>START / FINISH</em>',
    ],
    disclaimerStart: '非官方同人作品，与 Rockstar Games 及其关联公司无关。全部场景、车辆与招牌均由代码实时生成，未使用官方游戏截图或游戏内素材。',
    fanPillSmash: '创飞页面 · 非官方同人演示',
    noFences: '没有围栏',
    smashEyebrow: '公路狂飙 · 日落环线 · 100% 抛物线物理',
    smashTitle1: '把你们',
    smashTitle2: '都创飞',
    smashTagline: '围栏拆了，路边站满了给跑车欢呼的人。',
    smashTaglineSub: '踩下油门——他们会尖叫着四散逃跑；躲不掉的，就按重力、初速度和真实距离飞出去。',
    smashChips: [
      '<b>0</b> 路边围栏',
      '<b id="smash-ped-count">180</b> 路边群众',
      '<b>9.81</b> m/s² 重力',
      '<b>实时</b> 飞行距离',
    ],
    smashCta: '开 创',
    smashCtaSub: '3 秒倒计时 · 建议直接冲上人行道',
    backToOriginal: '返回 VICE COAST DRIVE',
    smashKeys: [
      '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / 方向键 驾驶',
      '<kbd>Space</kbd> 手刹',
      '<kbd>C</kbd> 视角',
      '<kbd>R</kbd> 复位',
      '<kbd>Esc</kbd> 暂停',
    ],
    disclaimerSmash: '非官方同人作品，与 Rockstar Games 及其关联公司无关。路人、车辆与场景均为代码生成的虚构内容，无血腥演出；飞行距离由碰撞速度、重力与地面摩擦实时计算。',
    smashScoreAria: '创飞统计',
    launched: '已创飞',
    ppl: '人',
    farthest: '最远飞行',
    totalFlight: '累计飞行',
    settingsAria: '游戏设置',
    toggleViewTitle: '切换视角 (C)',
    cameraLabel: '视角',
    toggleModeTitle: '切换黄昏 / 夜晚 (N)',
    lightLabel: '天色',
    toggleAutoTitle: '切换自动驾驶 (T)',
    driveLabel: '驾驶',
    pauseBtnTitle: '暂停 (Esc)',
    pauseBtnAria: '暂停游戏',
    normalHintAria: '操作提示',
    smashHintAria: '创飞模式操作提示',
    hintTitle: '操作',
    hintNormal: ['加速', '刹车 / 倒车', '转向', '手刹', '自动驾驶', '复位 <b>+3s</b>', '暂停 / 继续'],
    hintSmash: ['加速', '刹车 / 倒车', '转向', '手刹', '视角', '复位到起点', '暂停 / 继续'],
    smashHintNote: '路肩没有围栏：拐上去，别松油门。',
    wrongWay: '逆行 · WRONG WAY',
    minimapAria: '小地图：显示赛道、检查点与车辆位置',
    speedoAria: '车速',
    legend: ['<i class="dot dot-car"></i>车辆', '<i class="dot dot-next"></i>下一检查点', '<i class="dot dot-start"></i>起终点'],
    pauseTitle: '暂停',
    pauseDescNormal: '车辆模拟与单圈计时都已暂停。继续后从原地无缝出发。',
    pauseDescSmash: '路人、飞行物理与统计都已暂停。继续后接着开创。',
    labelTime: '当前用时',
    labelCheckpoint: '检查点',
    labelPenalty: '累计罚时',
    labelLaunched: '已创飞',
    labelFarthest: '最远飞行',
    labelSpeed: '当前车速',
    resumeLabel: '继续驾驶',
    restartLap: '重新开始本圈',
    newSmashRun: '重新开创',
    mainMenu: '返回主菜单',
    finishTitle: '单圈完成',
    finishDesc: '六个检查点全部按序通过，并沿正确方向越过了终点线。',
    localBest: '本地最佳',
    labelTimeShort: '用时',
    labelPenaltyShort: '罚时',
    labelFinalTime: '最终成绩',
    noResetsUsed: '未使用复位',
    runAgain: '再跑一圈',
    keepBest: '保留最佳成绩',
    bestChipResets: '含罚时 · 复位 {n} 次',
    bestChipNoResets: '含罚时 · 零复位',
    noBest: '尚无本地成绩',
    penaltyChip: '罚时 +{v}',
    viewCockpit: '车内',
    viewChase: '跟车',
    viewAriaCockpit: '切换视角，当前车内视角',
    viewAriaChase: '切换视角，当前第三人称跟车视角',
    modeNight: '夜晚',
    modeDusk: '黄昏',
    autoOn: '自动',
    autoOff: '手动',
    autoAriaOn: '切换自动驾驶，当前自动驾驶演示',
    autoAriaOff: '切换自动驾驶，当前手动驾驶',
    autoNoteOn: '已开启 · 发车后自动跑完一圈',
    autoNoteOff: '关闭 · 手动驾驶',
    toastAutoOn: '自动驾驶已开启 · 车辆会自动跑完一圈',
    toastAutoOff: '已切回手动驾驶 · 车辆交还给你',
    smashPopKmh: '创飞 +1 · {v} km/h',
    smashPopOne: '创飞 +1',
    toastModeNight: '夜幕降临 · 路灯、霓虹与车灯已点亮',
    toastModeDusk: '黄昏时分 · 海岸线回到日落金色',
    toastViewCockpit: '车内视角 · 简化仪表台',
    toastViewChase: '跟车视角 · 第三人称',
    pausePeople: '{n} 人',
    toastAllCps: '全部检查点完成 · 冲向终点线！',
    resultPenaltyResets: '复位 {n} 次 × 3 秒',
    toastResetSmash: '已复位到起点 · 继续开创',
    toastResetStart: '已复位至起点 · 罚时 +3.000 s',
    toastResetCheckpoint: '已复位至最近检查点 · 罚时 +3.000 s',
    toastEdge: '到路边了 · 别把车开进店里',
    toastGuardrail: '擦碰护栏 · 稳住方向',
    enteringZone: '进入 {zone}',
    checkpointToast: 'CHECKPOINT {i} / {n} · {zone}',
    zoneOcean: '海滨大道',
    zoneNeon: '霓虹街区',
    zoneBay: '滨水回程',
    fatal: 'VICE COAST DRIVE 启动失败\n{err}\n请刷新页面重试，或确认浏览器已启用 WebGL 2。',
  },
  en: {
    htmlLang: 'en',
    docTitleNormal: 'VICE COAST DRIVE — Unofficial fan-made demo',
    docTitleSmash: "SEND 'EM FLYING — VICE COAST DRIVE",
    brandSmash: "SEND 'EM FLYING",
    brandSubSmash: 'SMASH PAGE · NO FENCES',
    switchTo: 'ZH',
    switchAria: 'Switch to Chinese',
    metaDesc: 'VICE COAST DRIVE — an unofficial fan-made 3D driving demo inspired by tropical coastlines and neon sunsets.',
    sceneAria: 'VICE COAST DRIVE 3D game view',
    loadingText: 'Laying out the coastline and lighting up the neon...',
    fanPillStart: 'Unofficial fan-made demo',
    smashEntry: "NEW PAGE · SEND 'EM FLYING",
    tagline: 'Leave the sunset in your rear-view mirror.',
    taglineSub: "An '80s wedge sports car, one closed coastal loop, and three stretches of scenery that light up after sunset.",
    metaChips: ['<b>1</b> Sports Car', '<b>3</b> Zones', '<b>6</b> Checkpoints', '<b>60–90</b>s Lap'],
    startLabel: 'START DRIVING',
    startSub: '3-second countdown to launch',
    autoToggleTitle: 'Toggle autopilot demo (T)',
    autoDemo: 'Autopilot Demo',
    startKeys: [
      '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / Arrow Keys Drive',
      '<kbd>Space</kbd> Handbrake',
      '<kbd>C</kbd> Camera',
      '<kbd>R</kbd> Reset',
      '<kbd>Esc</kbd> Pause',
    ],
    routeAria: 'Route order',
    routeStops: [
      'Ocean Boulevard<em>OCEAN BOULEVARD</em>',
      'Neon District<em>NEON DISTRICT</em>',
      'Bayway Return<em>BAYWAY RETURN</em>',
      'Start / Finish<em>START / FINISH</em>',
    ],
    disclaimerStart: 'Unofficial fan-made demo. Not affiliated with Rockstar Games or its affiliates. All scenery, vehicles and signage are generated in real time in code; no official game screenshots or in-game assets are used.',
    fanPillSmash: 'SMASH PAGE · UNOFFICIAL FAN-MADE DEMO',
    noFences: 'NO FENCES',
    smashEyebrow: 'ROAD RAGE · SUNSET RUN · 100% PROJECTILE PHYSICS',
    smashTitle1: "SEND 'EM",
    smashTitle2: 'FLYING',
    smashTagline: 'No fences. The roadside is packed with people cheering for the sports car.',
    smashTaglineSub: "Step on the gas — they scream and scatter; anyone who can't get clear goes flying according to gravity, launch speed and real distance.",
    smashChips: [
      '<b>0</b> Roadside Fences',
      '<b id="smash-ped-count">180</b> Roadside Locals',
      '<b>9.81</b> m/s² Gravity',
      '<b>LIVE</b> Flight Distance',
    ],
    smashCta: 'START SMASHING',
    smashCtaSub: '3-second countdown · Aim straight for the sidewalk',
    backToOriginal: 'BACK TO VICE COAST DRIVE',
    smashKeys: [
      '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / Arrow Keys Drive',
      '<kbd>Space</kbd> Handbrake',
      '<kbd>C</kbd> Camera',
      '<kbd>R</kbd> Reset',
      '<kbd>Esc</kbd> Pause',
    ],
    disclaimerSmash: 'Unofficial fan-made demo. Not affiliated with Rockstar Games or its affiliates. Pedestrians, vehicles and scenery are fictional and code-generated; no gore. Flight distances are computed live from impact speed, gravity and ground friction.',
    smashScoreAria: 'Smash stats',
    launched: 'Launched',
    ppl: 'ppl',
    farthest: 'Farthest Flight',
    totalFlight: 'Total Flight',
    settingsAria: 'Game settings',
    toggleViewTitle: 'Toggle camera (C)',
    cameraLabel: 'Camera',
    toggleModeTitle: 'Toggle dusk / night (N)',
    lightLabel: 'Light',
    toggleAutoTitle: 'Toggle autopilot (T)',
    driveLabel: 'Drive',
    pauseBtnTitle: 'Pause (Esc)',
    pauseBtnAria: 'Pause game',
    normalHintAria: 'Controls',
    smashHintAria: 'Smash mode controls',
    hintTitle: 'Controls',
    hintNormal: ['Accelerate', 'Brake / Reverse', 'Steer', 'Handbrake', 'Autopilot', 'Reset <b>+3s</b>', 'Pause / Resume'],
    hintSmash: ['Accelerate', 'Brake / Reverse', 'Steer', 'Handbrake', 'Camera', 'Reset to start', 'Pause / Resume'],
    smashHintNote: 'No fences on the shoulder: swing wide and keep your foot down.',
    wrongWay: 'WRONG WAY',
    minimapAria: 'Minimap: track, checkpoints and car position',
    speedoAria: 'Speed',
    legend: ['<i class="dot dot-car"></i>Vehicle', '<i class="dot dot-next"></i>Next checkpoint', '<i class="dot dot-start"></i>Start / Finish'],
    pauseTitle: 'Pause',
    pauseDescNormal: 'Vehicle simulation and lap timing are paused. Resume to continue from the exact spot.',
    pauseDescSmash: 'Pedestrians, flight physics and stats are paused. Resume to keep smashing.',
    labelTime: 'Time',
    labelCheckpoint: 'Checkpoint',
    labelPenalty: 'Penalty',
    labelLaunched: 'Launched',
    labelFarthest: 'Farthest Flight',
    labelSpeed: 'Speed',
    resumeLabel: 'RESUME',
    restartLap: 'Restart Lap',
    newSmashRun: 'New Smash Run',
    mainMenu: 'Main Menu',
    finishTitle: 'LAP COMPLETE',
    finishDesc: 'All six checkpoints cleared in order, with the finish line crossed in the right direction.',
    localBest: 'Local Best',
    labelTimeShort: 'Time',
    labelPenaltyShort: 'Penalty',
    labelFinalTime: 'Final Time',
    noResetsUsed: 'No resets used',
    runAgain: 'RUN ANOTHER LAP',
    keepBest: 'Keep your best time',
    bestChipResets: 'Penalty included · {n} resets',
    bestChipNoResets: 'Penalty included · No resets',
    noBest: 'No local best yet',
    penaltyChip: 'Penalty +{v}',
    viewCockpit: 'Cockpit',
    viewChase: 'Chase',
    viewAriaCockpit: 'Toggle camera, current cockpit view',
    viewAriaChase: 'Toggle camera, current third-person chase view',
    modeNight: 'Night',
    modeDusk: 'Dusk',
    autoOn: 'Auto',
    autoOff: 'Manual',
    autoAriaOn: 'Toggle autopilot, current autopilot demo',
    autoAriaOff: 'Toggle autopilot, currently manual',
    autoNoteOn: 'On · Complete a lap automatically',
    autoNoteOff: 'Off · Manual drive',
    toastAutoOn: 'Autopilot ON · The car will complete the lap',
    toastAutoOff: 'Manual control restored · You have the wheel',
    smashPopKmh: 'Smash +1 · {v} km/h',
    smashPopOne: 'Smash +1',
    toastModeNight: 'Night falls · Streetlights, neon and headlights are on',
    toastModeDusk: 'Dusk · The coastline returns to sunset gold',
    toastViewCockpit: 'Cockpit view · Simplified dashboard',
    toastViewChase: 'Chase view · Third person',
    pausePeople: '{n} people',
    toastAllCps: 'All checkpoints cleared · Head for the finish line!',
    resultPenaltyResets: '{n} resets × 3 s',
    toastResetSmash: 'Reset to start · Keep smashing',
    toastResetStart: 'Reset to start · Penalty +3.000 s',
    toastResetCheckpoint: 'Reset to last checkpoint · Penalty +3.000 s',
    toastEdge: "Edge of the road · Don't drive into the shops",
    toastGuardrail: 'Guardrail scrape · Hold your line',
    enteringZone: 'Entering {zone}',
    checkpointToast: 'CHECKPOINT {i} / {n} · {zone}',
    zoneOcean: 'Ocean Boulevard',
    zoneNeon: 'Neon District',
    zoneBay: 'Bayway Return',
    fatal: 'VICE COAST DRIVE failed to start\n{err}\nPlease refresh and try again, or check that WebGL 2 is enabled in your browser.',
  },
};

export function normalizeLang(value) {
  return value === 'en' ? 'en' : 'zh';
}

export function detectLang(search = '') {
  try {
    const q = new URLSearchParams(search).get('lang');
    if (q === 'en' || q === 'zh') return q;
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    /* storage or URL unavailable */
  }
  const nav = (navigator.languages && navigator.languages[0]) || navigator.language || 'zh';
  return String(nav).toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

export function storeLang(lang) {
  try {
    localStorage.setItem(LANG_KEY, normalizeLang(lang));
  } catch {
    /* ignore */
  }
}

export function t(lang, key, vars = {}) {
  const table = TEXT[normalizeLang(lang)] || TEXT.zh;
  let text = table[key];
  if (text === undefined) text = TEXT.en[key];
  if (text === undefined) return key;
  return String(text).replace(/\{(\w+)\}/g, (_, k) => (vars[k] === undefined ? '' : String(vars[k])));
}

export function zoneNameFor(zone, lang) {
  if (!zone) return '';
  if (normalizeLang(lang) === 'zh') return zone.name;
  return zone.enName || zone.en || zone.name;
}

function setText(doc, selector, value) {
  doc.querySelectorAll(selector).forEach((el) => {
    el.textContent = value;
  });
}

function setHTML(doc, selector, value) {
  doc.querySelectorAll(selector).forEach((el) => {
    el.innerHTML = value;
  });
}

function setAttr(doc, selector, attr, value) {
  doc.querySelectorAll(selector).forEach((el) => {
    el.setAttribute(attr, value);
  });
}

export function applyStaticLanguage(lang, smashMode = false) {
  const code = normalizeLang(lang);
  const L = TEXT[code];
  const doc = document;
  doc.documentElement.lang = L.htmlLang;
  doc.title = code === 'zh' ? L.docTitleNormal : L.docTitleNormal;
  const meta = doc.querySelector('meta[name="description"]');
  if (meta) meta.setAttribute('content', L.metaDesc);
  setAttr(doc, '#scene', 'aria-label', L.sceneAria);
  setText(doc, '.loading-text', L.loadingText);

  // HUD / top bar
  setAttr(doc, '#smash-score', 'aria-label', L.smashScoreAria);
  const stats = doc.querySelectorAll('#smash-score .smash-stat');
  if (stats.length >= 3) {
    setText(doc, '#smash-score .smash-stat:nth-child(1) > span', L.launched);
    setText(doc, '#smash-score .smash-stat:nth-child(1) > em', L.ppl);
    setText(doc, '#smash-score .smash-stat:nth-child(3) > span', L.farthest);
    setText(doc, '#smash-score .smash-stat:nth-child(5) > span', L.totalFlight);
  }
  setAttr(doc, '.top-actions', 'aria-label', L.settingsAria);
  setAttr(doc, '#btn-view', 'title', L.toggleViewTitle);
  setText(doc, '#btn-view > span', L.cameraLabel);
  setAttr(doc, '#btn-mode', 'title', L.toggleModeTitle);
  setText(doc, '#btn-mode > span', L.lightLabel);
  setAttr(doc, '#btn-auto', 'title', L.toggleAutoTitle);
  setText(doc, '#btn-auto > span', L.driveLabel);
  setAttr(doc, '#btn-pause', 'title', L.pauseBtnTitle);
  setAttr(doc, '#btn-pause', 'aria-label', L.pauseBtnAria);
  setAttr(doc, '#btn-lang', 'aria-label', L.switchAria);
  setAttr(doc, '#btn-lang', 'title', code === 'zh' ? '切换语言 / Switch language' : 'Switch language / 切换语言');
  setText(doc, '#lang-label', L.switchTo);
  setText(doc, '#btn-lang-start', L.switchTo);
  setText(doc, '#btn-lang-smash', L.switchTo);
  setAttr(doc, '#btn-lang-start', 'aria-label', L.switchAria);
  setAttr(doc, '#btn-lang-smash', 'aria-label', L.switchAria);

  setAttr(doc, '#hint-card', 'aria-label', L.normalHintAria);
  setAttr(doc, '#smash-hint', 'aria-label', L.smashHintAria);
  setText(doc, '#hint-card .hint-title > span', L.hintTitle);
  setText(doc, '#smash-hint .hint-title > span', L.hintTitle);
  doc.querySelectorAll('#hint-card .hint-grid > div > span').forEach((el, i) => {
    if (L.hintNormal[i] !== undefined) el.innerHTML = L.hintNormal[i];
  });
  doc.querySelectorAll('#smash-hint .hint-grid > div > span').forEach((el, i) => {
    if (L.hintSmash[i] !== undefined) el.innerHTML = L.hintSmash[i];
  });
  setText(doc, '.smash-hint-note', L.smashHintNote);
  setText(doc, '#penalty-chip', t(code, 'penaltyChip', { v: '0.000' }));
  setText(doc, '.wrongway > span', L.wrongWay);
  setAttr(doc, '#minimap', 'aria-label', L.minimapAria);
  setAttr(doc, '.speedo-wrap', 'aria-label', L.speedoAria);
  doc.querySelectorAll('.mini-legend > span').forEach((el, i) => {
    if (L.legend[i] !== undefined) el.innerHTML = L.legend[i];
  });

  // Start overlay
  const startFan = doc.querySelector('#start-overlay .fan-pill');
  if (startFan) startFan.innerHTML = `<i></i>${L.fanPillStart}`;
  const smashLink = doc.querySelector('#link-smash');
  if (smashLink) smashLink.innerHTML = `${L.smashEntry} <span>→</span>`;
  setHTML(doc, '#start-overlay .tagline', `${L.tagline}<span>${L.taglineSub}</span>`);
  doc.querySelectorAll('#start-overlay .meta-chips > span').forEach((el, i) => {
    if (L.metaChips[i] !== undefined) el.innerHTML = L.metaChips[i];
  });
  setText(doc, '#btn-start .cta-label', L.startLabel);
  setText(doc, '#btn-start .cta-sub', L.startSub);
  setAttr(doc, '#btn-auto-toggle', 'title', L.autoToggleTitle);
  setText(doc, '#btn-auto-toggle .auto-text > strong', L.autoDemo);
  doc.querySelectorAll('#start-overlay .start-keys > span').forEach((el, i) => {
    if (L.startKeys[i] !== undefined) el.innerHTML = L.startKeys[i];
  });
  setAttr(doc, '#start-overlay .route-preview', 'aria-label', L.routeAria);
  doc.querySelectorAll('#start-overlay .route-stop > span').forEach((el, i) => {
    if (L.routeStops[i] !== undefined) el.innerHTML = L.routeStops[i];
  });
  setText(doc, '#start-overlay .disclaimer', L.disclaimerStart);

  // Smash overlay
  const smashFan = doc.querySelector('#smash-overlay .fan-pill');
  if (smashFan) smashFan.innerHTML = `<i></i>${L.fanPillSmash}`;
  setText(doc, '#smash-overlay .smash-warning', L.noFences);
  setText(doc, '#smash-overlay .smash-eyebrow', L.smashEyebrow);
  setText(doc, '#smash-overlay .smash-title .st1', L.smashTitle1);
  setText(doc, '#smash-overlay .smash-title .st2', L.smashTitle2);
  setHTML(doc, '#smash-overlay .smash-tagline', `${L.smashTagline}<span>${L.smashTaglineSub}</span>`);
  doc.querySelectorAll('#smash-overlay .smash-chips > span').forEach((el, i) => {
    if (L.smashChips[i] !== undefined) el.innerHTML = L.smashChips[i];
  });
  setText(doc, '#btn-smash-start .cta-label', L.smashCta);
  setText(doc, '#btn-smash-start .cta-sub', L.smashCtaSub);
  setText(doc, '#link-smash-back', L.backToOriginal);
  doc.querySelectorAll('#smash-overlay .smash-keys > span').forEach((el, i) => {
    if (L.smashKeys[i] !== undefined) el.innerHTML = L.smashKeys[i];
  });
  setText(doc, '#smash-overlay .disclaimer', L.disclaimerSmash);

  // Pause overlay
  setText(doc, '#pause-title', L.pauseTitle);
  setText(doc, '#pause-desc', smashMode ? L.pauseDescSmash : L.pauseDescNormal);
  setText(doc, '#pause-label-a', smashMode ? L.labelLaunched : L.labelTime);
  setText(doc, '#pause-label-b', smashMode ? L.labelFarthest : L.labelCheckpoint);
  setText(doc, '#pause-label-c', smashMode ? L.labelSpeed : L.labelPenalty);
  setText(doc, '#btn-resume .cta-label', L.resumeLabel);
  setText(doc, '#btn-restart-pause', smashMode ? L.newSmashRun : L.restartLap);
  setText(doc, '#btn-menu-pause', L.mainMenu);

  // Finish overlay
  setText(doc, '#finish-title', L.finishTitle);
  setText(doc, '#finish-overlay .modal-desc', L.finishDesc);
  const bestBadge = doc.querySelector('#new-best-badge b');
  if (bestBadge) bestBadge.textContent = L.localBest;
  const rows = doc.querySelectorAll('#finish-overlay .result-times .result-row');
  if (rows.length >= 4) {
    const labels = [L.labelTimeShort, L.labelPenaltyShort, L.labelFinalTime, L.localBest];
    [0, 2, 3].forEach((idx) => {
      const span = rows[idx].querySelector(':scope > span');
      if (span) span.textContent = labels[idx];
    });
    const penaltySpan = rows[1].querySelector(':scope > span');
    const noteEl = doc.getElementById('res-penalty-note');
    if (penaltySpan && penaltySpan.firstChild) penaltySpan.firstChild.nodeValue = `${L.labelPenaltyShort} `;
    if (noteEl) noteEl.textContent = L.noResetsUsed;
  }
  setText(doc, '#btn-again .cta-label', L.runAgain);
  setText(doc, '#btn-again .cta-sub', L.keepBest);
  setText(doc, '#btn-menu-finish', L.mainMenu);
}
