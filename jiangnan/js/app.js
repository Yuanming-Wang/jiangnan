/* 江南 · 烟雨 — app layer: scroll choreography, console, cursor, loop */
(function () {
  const J = window.JN;
  const $ = id => document.getElementById(id);
  const rmq = window.matchMedia('(prefers-reduced-motion: reduce)');
  let RM = rmq.matches;
  document.documentElement.classList.toggle('rm', RM);
  const compactConsole = window.matchMedia('(max-width:900px)');
  const mobile = compactConsole.matches || window.matchMedia('(pointer:coarse)').matches || new URLSearchParams(location.search).get('quality') === 'low';
  J.lowPower = mobile;

  const DEFAULTS = { rain: 62, mist: 55, wind: 30, ripple: 60, glow: 55, filter: 35, musicVolume: 95 };
  const canvas = $('gl');
  let dead = false;
  function fail(err) {
    dead = true;
    if (fx) fx.audio.setEnabled(false);
    window.JNBoot.fail('三维画面未能正常运行。可尝试轻量模式；若仍失败，请更换支持 WebGL 的浏览器。');
    if (err) console.warn('[jiangnan] WebGL unavailable:', err);
  }
  let renderer, world, fx;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'high-performance' });
    renderer.setClearColor(0x0c1416, 1);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;

    world = J.buildWorld();
    {
      const environmentScene = new THREE.Scene();
      environmentScene.add(new THREE.Mesh(world.sky.geometry, world.sky.material));
      const pmrem = new THREE.PMREMGenerator(renderer);
      world.scene.environment = pmrem.fromScene(environmentScene, .04, .1, 600).texture;
      pmrem.dispose();
    }
    fx = J.createFX(renderer, world);
  } catch (err) { fail(err); return; }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail(new Error('webgl context lost')); }, false);
  J.world = world; J.fx = fx; J.renderer = renderer;

  let pr = 1, duskTarget = 1;
  function applyQuality(q) {
    J.state.quality = q;
    world.setQuality(q); fx.setQuality(q);
    const sm = q === 'low' ? 1024 : 2048;
    if (world.key.shadow.mapSize.x !== sm) {
      world.key.shadow.mapSize.set(sm, sm);
      if (world.key.shadow.map) { world.key.shadow.map.dispose(); world.key.shadow.map = null; }
      renderer.shadowMap.needsUpdate = true;
    }
    resize();
  }
  let viewW = 0, viewH = 0;
  function resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    const cap = J.state.quality === 'low' ? 1.5 : J.state.quality === 'med' ? (mobile ? 1.75 : 2) : 2.25;
    const nextPr = Math.min(devicePixelRatio || 1, cap, Math.sqrt((mobile ? 2000000 : 6000000) / (w * h)));
    if (viewW !== w || viewH !== h || pr !== nextPr) {
      viewW = w; viewH = h; pr = nextPr;
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
      world.camera.aspect = w / h;
      world.camera.updateProjectionMatrix();
      fx.resize(w, h, pr);
    }
    measureConsole();
    measureChapters();
  }
  addEventListener('resize', resize);
  if (window.visualViewport) visualViewport.addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 150));

  const sections = [...document.querySelectorAll('section.ch')];
  const stages = sections.map(section => section.querySelector('.stage'));
  let contentTop = 64;
  function measureConsole() {
    const rect = $('console').getBoundingClientRect();
    contentTop = compactConsole.matches && rect.height ? rect.bottom + 16 : 64;
    document.documentElement.style.setProperty('--content-top', contentTop + 'px');
  }
  const lastChapter = sections.length - 1;
  const OPENING_HOLD = 3, TOUR_SECONDS = 110, IDLE_SECONDS = 4;
  let anchors = [], maxScroll = 0, floatY = scrollY, expectedY = scrollY;
  let sp = 0, px = 0, py = 0, tpx = 0, tpy = 0;
  let mode = RM ? 'paused' : 'auto', ready = false, loaderStarted = false;
  let holdRemaining = OPENING_HOLD, elapsed = 0, idleAt = 0, tapTween = null;
  let last = performance.now(), clockT = 0, motionTime = 0;

  function progressAt(y) {
    if (anchors.length < 2 || y <= anchors[0]) return 0;
    for (let i = 1; i < anchors.length; i++) {
      if (y < anchors[i]) return i - 1 + (y - anchors[i - 1]) / (anchors[i] - anchors[i - 1]);
    }
    return lastChapter;
  }
  function positionAt(p) {
    const i = Math.min(lastChapter - 1, Math.floor(J.clamp(p, 0, lastChapter)));
    return J.lerp(anchors[i], anchors[i + 1], p - i);
  }
  function writeScroll(y) {
    floatY = J.clamp(y, 0, maxScroll);
    window.scrollTo({ top: floatY, behavior: 'auto' });
    // Keep the fractional accumulator separate from the browser's rounded scroll offset.
    expectedY = scrollY;
  }
  function measureChapters() {
    const next = sections.map(s => s.getBoundingClientRect().top + scrollY);
    const max = Math.max(0, document.scrollingElement.scrollHeight - innerHeight);
    if (max === maxScroll && next.every((y, i) => Math.abs(y - anchors[i]) < .1)) return;
    const p = progressAt(floatY);
    const oldEnd = anchors[lastChapter] || 0;
    const tail = maxScroll > oldEnd ? J.clamp((floatY - oldEnd) / (maxScroll - oldEnd), 0, 1) : 0;
    const preserve = anchors.length && ready && (mode === 'auto' || mode === 'ended' || tapTween);
    anchors = next; maxScroll = max;
    if (preserve) {
      writeScroll(p >= lastChapter ? J.lerp(anchors[lastChapter], maxScroll, tail) : positionAt(p));
      if (tapTween) {
        tapTween.from = floatY;
        tapTween.duration = Math.max(.2, tapTween.duration - (motionTime - tapTween.start));
        tapTween.start = motionTime;
      }
    } else {
      floatY = J.clamp(scrollY, 0, maxScroll); expectedY = scrollY;
    }
  }

  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    tpx = J.clamp((e.clientX / viewW - .5) * 2, -1, 1);
    tpy = J.clamp((e.clientY / viewH - .5) * 2, -1, 1);
  }, { passive: true });

  const path = world.path;
  const positionCurve = new THREE.CatmullRomCurve3(path.map(k => new THREE.Vector3().fromArray(k.p)), false, 'centripetal');
  const targetCurve = new THREE.CatmullRomCurve3(path.map(k => new THREE.Vector3().fromArray(k.t)), false, 'centripetal');
  const vP = new THREE.Vector3(), vT = new THREE.Vector3();
  function cameraAt(p, t) {
    const cp = J.clamp(p, path[0].at, path[path.length - 1].at);
    let i = 0;
    while (i < path.length - 2 && cp > path[i + 1].at) i++;
    const f = (cp - path[i].at) / (path[i + 1].at - path[i].at);
    // Both curves share the same waypoint parameter, not separate arc-length clocks.
    const u = (i + f) / (path.length - 1);
    positionCurve.getPoint(u, vP); targetCurve.getPoint(u, vT);
    const portrait = J.clamp((viewH / viewW - 1) * 12, 0, 14);
    const fov = J.lerp(path[i].fov, path[i + 1].fov, f) + portrait;
    if (Math.abs(world.camera.fov - fov) > .01) { world.camera.fov = fov; world.camera.updateProjectionMatrix(); }
    if (!RM) {
      if (J.state.drift) {
        vP.x += (Math.sin(t * .23) + .45 * Math.sin(t * .61 + 1.7)) * .026;
        vP.y += (Math.sin(t * .17) + .4 * Math.sin(t * .43 + .6)) * .016;
        vT.x += Math.sin(t * .11) * .025;
      }
      const gate = 1 - .45 * Math.exp(-Math.pow((cp - 4) / .65, 2));
      vP.x += px * .045 * gate; vP.y -= py * .025 * gate;
      vT.x += px * .055 * gate; vT.y -= py * .03 * gate;
    }
    world.camera.position.copy(vP);
    world.camera.lookAt(vT);
    if (!RM && J.state.drift) world.camera.rotateZ((Math.sin(t * .13) + .6 * Math.sin(t * .37 + 2.1)) * .0022);
  }

  /* ---------- reveals ---------- */
  document.querySelectorAll('.poem').forEach(p => {
    [...p.querySelectorAll('.cl')].forEach((c, i) => c.style.transitionDelay = (i * 160) + 'ms');
  });
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) {
      e.target.classList.add('on');
      const b = e.target.closest('.blk'); if (b) b.classList.add('lit');
      io.unobserve(e.target);
    }
  }), { threshold: .2 });
  document.querySelectorAll('.rv,.poem').forEach(el => io.observe(el));

  /* ---------- cursor & foliage ---------- */
  const cur = $('cur'), curDot = $('curDot');
  let cx = viewW / 2, cy = viewH / 2, mx = cx, my = cy;
  addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; }, { passive: true });
  document.addEventListener('mouseover', e => {
    cur.classList.toggle('big', !!e.target.closest('button,input,select,.sw,a'));
  });
  const fgStages = [...document.querySelectorAll('.fg-stage')];
  fetch('plates/manifest.json').then(r => r.ok ? r.json() : { items: [] }).then(m => {
    (m.items || []).forEach(it => {
      const st = fgStages[it.chapter | 0]; if (!st) return;
      const w = document.createElement('div');
      w.className = 'fgi ' + (it.side === 'right' ? 'right fromright' : 'left fromleft');
      w.style.width = it.width || '28vw'; w.style.bottom = (it.bottom === undefined ? -2 : it.bottom) + 'px';
      const img = document.createElement('img');
      img.src = it.src; img.alt = ''; img.style.width = '100%'; img.style.display = 'block';
      if (it.flip) img.style.transform = 'scaleX(-1)';
      w.appendChild(img); st.appendChild(w);
    });
  }).catch(() => {});

  const heroWrap = document.querySelector('.hero-wrap'), heroLow = document.querySelector('.hero-low'), scrollHint = document.querySelector('.scrollhint');
  const heroBlk = heroWrap && heroWrap.closest('.blk');

  /* ---------- toast ---------- */
  let toastT = 0;
  function toast(msg) {
    const el = $('toast'); el.textContent = msg; el.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 2200);
  }

  /* ---------- console ---------- */
  const consolePanel = $('console'), consoleToggle = $('consoleToggle');
  function setConsoleOpen(open) {
    consolePanel.classList.toggle('mobile-open', open);
    consoleToggle.setAttribute('aria-expanded', String(open));
    consoleToggle.setAttribute('aria-label', open ? '收起调雨台' : '打开调雨台设置');
    consoleToggle.title = open ? '收起调雨台' : '打开调雨台设置';
    measureConsole();
  }
  consoleToggle.addEventListener('click', () => setConsoleOpen(consoleToggle.getAttribute('aria-expanded') !== 'true'));
  compactConsole.addEventListener('change', () => setConsoleOpen(false));
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && compactConsole.matches && consoleToggle.getAttribute('aria-expanded') === 'true') {
      e.preventDefault();
      setConsoleOpen(false);
      consoleToggle.focus({ preventScroll: true });
    }
  });
  const sliders = [['cRain', 'rain', 'oRain'], ['cMist', 'mist', 'oMist'], ['cWind', 'wind', 'oWind'], ['cRipple', 'ripple', 'oRipple'], ['cGlow', 'glow', 'oGlow'], ['cFilter', 'filter', 'oFilter'], ['cMusicVolume', 'musicVolume', 'oMusicVolume']];
  sliders.forEach(([id, key, oid]) => {
    const el = $(id);
    el.addEventListener('input', () => {
      takeOver();
      J.state[key] = el.value / 100; $(oid).textContent = el.value + (el.dataset.unit || '');
    });
  });
  $('cTone').addEventListener('change', e => {
    takeOver();
    J.state.filterTone = e.target.value;
  });
  function bindSwitch(id, get, set) {
    const el = $(id);
    const flip = () => { const v = !get(); set(v); el.setAttribute('aria-checked', String(v)); };
    el.addEventListener('click', flip);
    $(el.getAttribute('aria-labelledby')).addEventListener('click', flip);
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
  }
  bindSwitch('cDusk', () => duskTarget === 1, v => { duskTarget = v ? 1 : 0; toast(v ? '暮色四合 · 灯先醒' : '回到梅雨白天'); });
  bindSwitch('cDrift', () => J.state.drift, v => { J.state.drift = v; });
  $('cQual').addEventListener('change', e => { applyQuality(e.target.value); toast('画质 · ' + e.target.selectedOptions[0].textContent); });

  function syncUI() {
    sliders.forEach(([id, key, oid]) => {
      $(id).value = Math.round(J.state[key] * 100); $(oid).textContent = $(id).value + ($(id).dataset.unit || '');
    });
    $('cDusk').setAttribute('aria-checked', String(duskTarget === 1));
    $('cDrift').setAttribute('aria-checked', String(J.state.drift));
    $('cQual').value = J.state.quality;
    $('cTone').value = J.state.filterTone;
  }
  $('bReset').addEventListener('click', () => {
    Object.entries(DEFAULTS).forEach(([k, v]) => J.state[k] = v / 100);
    duskTarget = 1; J.state.drift = true; J.state.filterTone = 'cyan';
    applyQuality('med'); syncUI(); updateMusicVolume(); syncMusic(); toast('雨复原 · 如初落');
  });
  $('bRand').addEventListener('click', () => {
    J.seed = (Math.random() * 1e9) | 0; J.rnd = J.mulberry(J.seed);
    J.recolorLeaves(world.leaves);
    const at = fx.rain.pts.geometry.attributes.aSeed;
    for (let i = 0; i < at.count; i++) { at.setXYZW(i, J.rnd(), J.rnd() * 26, J.rnd(), J.rnd()); }
    at.needsUpdate = true;
    fx.mist.sprites.forEach(s => { s.userData.bx = J.rr(-26, 26); s.userData.ph = J.rr(0, 9); });
    toast('换了一场雨 · 叶色雨脚皆新');
  });

  /* ---------- export ---------- */
  function exportPNG() {
    fx.render(world, clockT);
    const w = canvas.width, h = canvas.height;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    g.drawImage(canvas, 0, 0);
    const fs = Math.round(h * .15);
    g.font = `${fs}px KaiTi, STKaiti, SimSun, serif`;
    g.fillStyle = 'rgba(238,245,241,.94)';
    g.shadowColor = 'rgba(24,45,48,.55)'; g.shadowBlur = Math.max(1, h * .002);
    [...'江南'].forEach((ch, i) => g.fillText(ch, w * .055, h * .16 + i * fs * 1.16));
    g.shadowBlur = 0;
    const ss = Math.round(fs * .26);
    g.fillStyle = '#c8442a'; g.fillRect(w * .055, h * .16 + 2 * fs * 1.16, ss * 1.5, ss * 1.5);
    g.fillStyle = '#eef5f1'; g.font = `${ss}px KaiTi, STKaiti, SimSun, serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('雨', w * .055 + ss * .75, h * .16 + 2 * fs * 1.16 + ss * .75);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(158,207,204,.85)';
    g.font = `${Math.round(h * .022)}px "Songti SC", STSong, SimSun, "Noto Serif SC", serif`;
    g.fillText('江南烟雨 · ' + new Date().toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }), w * .055, h * .955);
    const a = document.createElement('a');
    a.download = '江南烟雨.png';
    a.href = cv.toDataURL('image/png');
    a.click();
    toast('已存此雨 · 图片已导出');
  }
  $('bShot').addEventListener('click', exportPNG);
  $('bShot2').addEventListener('click', exportPNG);
  $('bReplay').addEventListener('click', replay);

  /* ---------- sound ---------- */
  const sndBtn = $('sound'), rainRecording = $('rainAudio');
  function syncSound() {
    // The button keeps its original look and labels; behind it this is the
    // master switch gating every sound (rain + pipa). Browsers that gate
    // autoplay start the sound on the first interaction without changing state.
    const on = J.state.sound;
    sndBtn.classList.toggle('on', on);
    sndBtn.setAttribute('aria-pressed', String(on));
    sndBtn.title = on ? '关闭所有声音（雨声与琵琶）' : '开启所有声音（雨声与琵琶）';
    $('soundTxt').textContent = on ? '声音 · 开' : '声音 · 关';
  }
  sndBtn.addEventListener('click', () => {
    J.state.sound = !J.state.sound;
    fx.audio.setEnabled(J.state.sound);
    if (J.state.sound) { if (musicEnabled) startMusic(); }
    else pauseMusic();
    syncSound(); syncMusic();
  });
  ['play', 'pause'].forEach(event => rainRecording.addEventListener(event, syncSound));
  syncSound();
  addEventListener('jn:rain-audio-error', () => { syncSound(); toast('雨声录音未能播放，请点击雨声重试'); });
  // Rain is on from the first frame: play immediately where autoplay is allowed;
  // where it is gated, resume() keeps the rain armed and the first interaction starts it.
  fx.audio.init(); fx.audio.resume();
  function wake(e) {
    if (!e.isTrusted || document.hidden) return;
    if (e.type === 'pointerdown' && e.pointerType !== 'mouse') return;
    if (e.type === 'keydown' && (e.repeat || e.ctrlKey || e.metaKey || e.altKey ||
        ['Escape', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key))) return;
    if (e.target instanceof Element && e.target.closest('#sound')) return;
    fx.audio.init(); fx.audio.resume();
  }
  ['pointerdown', 'pointerup', 'keydown', 'touchend', 'click'].forEach(ev => addEventListener(ev, wake, { passive: true }));

  /* ---------- pipa recording (independent of rain and tour) ---------- */
  const music = $('pipaAudio'), musicBtn = $('cMusic');
  const MUSIC_FADE = 1.2;
  let musicEnabled = true, musicUnlocked = false, musicStarting = false, musicAttempt = 0;
  function syncMusic() {
    const playing = musicEnabled && !music.paused && !document.hidden;
    musicBtn.setAttribute('aria-checked', String(playing));
    $('lMusic').textContent = musicStarting ? '琵琶 · 载入' : playing ? (J.state.musicVolume === 0 ? '琵琶 · 静音' : '琵琶 · 正在播放') : '琵琶 · 点击播放';
    musicBtn.title = playing ? '暂停琵琶录音' : '播放真实琵琶录音';
  }
  function updateMusicVolume() {
    // Use media time, not tour/frame elapsed time, so stalls and native loops keep the envelope aligned.
    const remaining = Number.isFinite(music.duration) ? music.duration - music.currentTime : MUSIC_FADE;
    const fade = J.clamp(Math.min(music.currentTime, remaining) / MUSIC_FADE, 0, 1);
    music.volume = J.state.sound && musicEnabled && !document.hidden ? J.state.musicVolume * fade * fade * (3 - 2 * fade) : 0;
  }
  $('cMusicVolume').addEventListener('input', () => { updateMusicVolume(); syncMusic(); });
  function pauseMusic() {
    // Invalidate pending play promises before pause() deliberately aborts them.
    musicAttempt++; musicStarting = false;
    music.pause(); music.volume = 0;
    syncMusic();
  }
  function musicFailed(err, attempt = musicAttempt) {
    if (attempt !== musicAttempt || !musicEnabled) return;
    if (err?.name === 'AbortError' && document.hidden) return;
    musicEnabled = false;
    pauseMusic();
    toast(err?.name === 'NotAllowedError' ? '琵琶播放被浏览器阻止，请重新开启' : '琵琶未能播放，请稍后重试');
  }
  async function startMusic() {
    if (!J.state.sound || !musicEnabled || !musicUnlocked || document.hidden || musicStarting || !music.paused) return;
    const attempt = ++musicAttempt;
    musicStarting = true; syncMusic();
    try {
      if (music.error) music.load();
      updateMusicVolume();
      await music.play();
      if (attempt !== musicAttempt) return;
      musicStarting = false; syncMusic();
    } catch (err) { musicFailed(err, attempt); }
  }
  function toggleMusic() {
    musicUnlocked = true;
    musicEnabled = music.paused;
    if (musicEnabled) {
      // Turning the pipa on activates the master sound switch together with it.
      if (!J.state.sound) { J.state.sound = true; fx.audio.setEnabled(true); syncSound(); }
      startMusic();
    }
    else pauseMusic();
    syncMusic();
  }
  // Native button activation supplies Enter/Space without invoking chapter navigation.
  musicBtn.addEventListener('click', toggleMusic);
  $('lMusic').addEventListener('click', toggleMusic);
  music.addEventListener('error', () => { if (music.error) musicFailed(music.error); });
  function unlockMusic(e) {
    if (musicUnlocked || !e.isTrusted || document.hidden) return;
    // Touch/pen activation is available on release; mouse activation is available on press.
    if (e.type === 'pointerdown' && e.pointerType !== 'mouse') return;
    if (e.type === 'pointerup' && e.pointerType === 'mouse') return;
    if (e.type === 'keydown' && (e.repeat || e.ctrlKey || e.metaKey || e.altKey ||
        ['Escape', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key))) return;
    musicUnlocked = true; syncMusic();
    // Let the switch's click decide whether to play, rather than briefly playing while turning it off.
    if (!(e.target instanceof Element && e.target.closest('#cMusic,#lMusic'))) startMusic();
  }
  ['pointerdown', 'pointerup', 'keydown', 'touchend'].forEach(ev => addEventListener(ev, unlockMusic, { passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseMusic();
    else { syncMusic(); startMusic(); }
  });
  music.volume = 0;
  syncMusic();

  const autoBtn = $('auto');
  const pointers = new Set(), touches = new Set();
  const controls = 'a,button,input,select,textarea,label,summary,[role="button"],[role="switch"],[contenteditable]:not([contenteditable="false"]),[data-no-tour]';
  let pointerCandidate = null, lastPointerUp = -Infinity, activeTouches = 0;
  const hasSelection = () => window.getSelection()?.isCollapsed === false;
  const isTouching = () => touches.size > 0 || activeTouches > 0;
  const isControl = target => target instanceof Element && !!target.closest(controls);
  function isBlank(target) {
    return target instanceof Element && !target.closest(controls + ',.blk,.poem,.prose,.scrollhint,header,aside,#loader,#toast') &&
      (target === document.body || target === document.documentElement || !!target.closest('#gl,main'));
  }
  function syncAuto() {
    const enabled = mode === 'auto' || mode === 'manual';
    const labels = { auto: '自动游走中，点击持续暂停', manual: '手动游走中，静止四秒后继续；点击持续暂停', paused: '自动游走已暂停，点击继续', ended: '本次游走已结束，点击重走' };
    autoBtn.disabled = RM;
    autoBtn.classList.toggle('on', enabled);
    autoBtn.setAttribute('aria-pressed', String(enabled));
    autoBtn.setAttribute('aria-label', RM ? '减弱动态：自动游走关闭，可轻点或滚动前进' : labels[mode]);
    autoBtn.title = autoBtn.getAttribute('aria-label');
    $('autoTxt').textContent = { auto: '自动 · 游走', manual: '自动 · 稍候', paused: '自动 · 停', ended: '游走 · 已毕' }[mode];
    autoBtn.querySelector('.ag').textContent = enabled ? '❚❚' : '▶';
  }
  function setMode(next) {
    if (mode !== next) { mode = next; syncAuto(); }
  }
  function takeOver() {
    tapTween = null; pointerCandidate = null;
    floatY = J.clamp(scrollY, 0, maxScroll); expectedY = scrollY;
    idleAt = clockT;
    if (ready) holdRemaining = 0;
    if (!RM && mode !== 'paused') setMode('manual');
  }
  function readScroll() {
    if (Math.abs(scrollY - expectedY) > .1) { takeOver(); return true; }
    return false;
  }
  addEventListener('scroll', readScroll, { passive: true });
  addEventListener('wheel', e => {
    if (e.defaultPrevented || e.ctrlKey || !e.deltaY || isControl(e.target)) return;
    if ((e.deltaY > 0 && scrollY < maxScroll) || (e.deltaY < 0 && scrollY > 0)) takeOver();
  }, { passive: true });
  addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || isControl(e.target)) return;
    const page = innerHeight * .85;
    const moves = { ArrowDown: 80, ArrowUp: -80, PageDown: page, PageUp: -page, ' ': e.shiftKey ? -page : page };
    let y;
    if (e.key === 'Home') y = 0;
    else if (e.key === 'End') y = maxScroll;
    else if (e.key in moves) y = scrollY + moves[e.key];
    else return;
    e.preventDefault();
    y = J.clamp(y, 0, maxScroll);
    if (Math.abs(y - scrollY) > .1) { takeOver(); writeScroll(y); }
  });

  function advanceChapter() {
    if (!ready || document.hidden || isTouching() || hasSelection() || readScroll()) return;
    const fromChapter = tapTween ? tapTween.chapter : Math.floor(progressAt(floatY) + .001);
    const next = Math.min(lastChapter, fromChapter + 1);
    if (next <= fromChapter) return;
    holdRemaining = 0;
    if (!RM && mode !== 'paused') setMode('auto');
    if (RM) { tapTween = null; writeScroll(anchors[next]); return; }
    tapTween = {
      chapter: next, from: floatY, start: motionTime,
      duration: 1.8 + Math.min(1.4, Math.abs(anchors[next] - floatY) / innerHeight * .45)
    };
  }
  addEventListener('pointerdown', e => {
    pointers.add(e.pointerId);
    if (e.pointerType === 'touch') touches.add(e.pointerId);
    if (pointers.size !== 1) { pointerCandidate = null; return; }
    pointerCandidate = e.isPrimary !== false && e.button === 0 && !e.defaultPrevented && !hasSelection() && isBlank(e.target)
      ? { id: e.pointerId, x: e.clientX, y: e.clientY, start: performance.now() } : null;
  }, { passive: true });
  addEventListener('pointermove', e => {
    if (pointerCandidate?.id === e.pointerId && Math.hypot(e.clientX - pointerCandidate.x, e.clientY - pointerCandidate.y) > 8) pointerCandidate = null;
  }, { passive: true });
  addEventListener('pointerup', e => {
    const candidate = pointerCandidate;
    pointerCandidate = null; lastPointerUp = performance.now();
    pointers.delete(e.pointerId); touches.delete(e.pointerId);
    if (e.pointerType === 'touch') activeTouches = Math.max(0, activeTouches - 1);
    if (mode === 'manual') idleAt = clockT;
    if (candidate?.id === e.pointerId && !pointers.size && e.button === 0 && e.isPrimary !== false &&
        !e.defaultPrevented && lastPointerUp - candidate.start <= 400 &&
        Math.hypot(e.clientX - candidate.x, e.clientY - candidate.y) <= 8 && isBlank(e.target)) advanceChapter();
  }, { passive: true });
  addEventListener('pointercancel', e => {
    pointers.delete(e.pointerId); touches.delete(e.pointerId);
    pointerCandidate = null; lastPointerUp = performance.now();
  }, { passive: true });
  // Native panning cancels pointer events before the finger actually leaves the screen.
  ['touchstart', 'touchend', 'touchcancel'].forEach(type => addEventListener(type, e => {
    activeTouches = e.touches.length;
    if (activeTouches > 1) pointerCandidate = null;
    if (mode === 'manual') idleAt = clockT;
  }, { passive: true }));
  addEventListener('click', e => {
    // Pointer taps already advanced on release; allow non-pointer activation without doubling it.
    if (e.detail === 0 && e.button === 0 && !e.defaultPrevented && performance.now() - lastPointerUp > 600 && isBlank(e.target)) advanceChapter();
  });
  addEventListener('dragstart', () => { pointerCandidate = null; });
  document.addEventListener('selectionchange', () => { if (hasSelection()) pointerCandidate = null; });
  function clearPointers() { pointers.clear(); touches.clear(); activeTouches = 0; pointerCandidate = null; }
  addEventListener('blur', clearPointers);
  document.addEventListener('visibilitychange', () => {
    last = performance.now();
    if (document.hidden) clearPointers();
  });

  function replay() {
    tapTween = null; pointerCandidate = null;
    elapsed = 0; holdRemaining = OPENING_HOLD; idleAt = clockT;
    writeScroll(0);
    setMode(RM ? 'paused' : 'auto');
  }
  autoBtn.addEventListener('click', () => {
    if (RM) return;
    if (mode === 'auto' || mode === 'manual') { tapTween = null; setMode('paused'); }
    else if (mode === 'ended' || floatY >= maxScroll - 1) replay();
    else setMode('auto');
  });
  rmq.addEventListener('change', e => {
    RM = e.matches;
    document.documentElement.classList.toggle('rm', RM);
    tpx = tpy = px = py = 0;
    if (RM) { tapTween = null; setMode('paused'); }
    syncAuto();
  });
  syncAuto();
  Object.defineProperty(J, 'tour', { enumerable: true, value: Object.freeze({
    get mode() { return mode; },
    get progress() { return sp; },
    get target() { return tapTween ? tapTween.chapter : progressAt(floatY); },
    get elapsed() { return elapsed; }
  }) });

  $('loader').addEventListener('transitionend', e => {
    if (e.target === $('loader') && e.propertyName === 'opacity' && $('loader').classList.contains('off')) {
      ready = true; holdRemaining = OPENING_HOLD;
    }
  });
  function updateTour(dt) {
    if (!ready) return;
    const blocked = pointers.size > 0 || isTouching() || hasSelection();
    if (mode === 'manual') {
      if (blocked) idleAt = clockT;
      else if (!RM && clockT - idleAt >= IDLE_SECONDS) setMode('auto');
    }
    if (blocked) return;
    motionTime += dt;
    if (mode === 'auto' && !RM) elapsed += dt;
    if (tapTween) {
      const u = J.clamp((motionTime - tapTween.start) / tapTween.duration, 0, 1);
      const eased = u * u * u * (u * (u * 6 - 15) + 10);
      writeScroll(J.lerp(tapTween.from, anchors[tapTween.chapter], eased));
      if (u === 1) tapTween = null;
    } else if (mode === 'auto' && !RM) {
      const hold = Math.min(holdRemaining, dt);
      holdRemaining -= hold;
      if (dt > hold) writeScroll(floatY + maxScroll / (TOUR_SECONDS - OPENING_HOLD) * (dt - hold));
      if (floatY >= maxScroll) setMode('ended');
    }
  }
  function chapterFade(p, onset) {
    const end = onset === lastChapter ? onset : onset + .05;
    const u = J.clamp((p - (onset - .2)) / (end - (onset - .2)), 0, 1);
    return u * u * (3 - 2 * u);
  }
  function frame(now) {
    if (dead || window.JNBoot.failed) return;
    requestAnimationFrame(frame);
    const frameDt = Math.max(0, (now - last) / 1000); last = now;
    if (document.hidden) return;
    const dt = Math.min(.05, frameDt); clockT += frameDt;
    updateMusicVolume();
    readScroll();
    updateTour(frameDt);
    const p = progressAt(floatY), damping = RM ? 1 : 1 - Math.exp(-5.2 * frameDt);
    sp += (p - sp) * damping;
    px += ((RM ? 0 : tpx) - px) * damping;
    py += ((RM ? 0 : tpy) - py) * damping;
    J.state.dusk += (duskTarget - J.state.dusk) * (1 - Math.exp(-1.8 * frameDt));
    cameraAt(sp, clockT);
    fgStages.forEach((st, i) => {
      const opacity = (i === 0 ? 1 : chapterFade(sp, i)) * (i === lastChapter ? 1 : 1 - chapterFade(sp, i + 1));
      st.style.opacity = String(opacity);
      st.style.visibility = opacity > .001 ? 'visible' : 'hidden';
    });
    if (innerWidth <= 900) {
      const rects = stages.map(stage => stage.getBoundingClientRect());
      stages.forEach((stage, i) => {
        stage.style.setProperty('--cliptop', Math.max(0, contentTop - rects[i].top) + 'px');
        stage.style.setProperty('--clipbottom', Math.max(0, rects[i].bottom - innerHeight) + 'px');
      });
    }
    world.update(clockT, dt, sp);
    fx.update(clockT, dt, sp);
    try { fx.render(world, clockT); }
    catch (err) { fail(err); return; }
    $('progress').style.transform = `scaleX(${maxScroll ? J.clamp(floatY / maxScroll, 0, 1) : 0})`;
    const he = J.clamp(floatY / (innerHeight * .58), 0, 1);
    if (heroBlk) heroBlk.classList.toggle('lit', he < .55);
    if (heroWrap) {
      heroWrap.style.opacity = String(1 - he);
      heroWrap.style.filter = RM ? 'none' : 'blur(' + (he * 10) + 'px)';
      heroWrap.style.transform = RM ? 'none' : 'translateY(' + (he * -30) + 'px)';
    }
    if (heroLow) heroLow.style.opacity = String(J.clamp(1 - he * 1.5, 0, 1));
    if (scrollHint) scrollHint.style.opacity = String(J.clamp(1 - he * 2.2, 0, 1));
    const cursorDamping = RM ? 1 : 1 - Math.exp(-14 * frameDt);
    cx += (mx - cx) * cursorDamping; cy += (my - cy) * cursorDamping;
    cur.style.transform = `translate(${cx}px,${cy}px)`;
    curDot.style.transform = `translate(${mx}px,${my}px)`;
    if (!loaderStarted) {
      const gl = renderer.getContext();
      if (gl.isContextLost() || gl.getError() !== gl.NO_ERROR || renderer.info.programs.some(p => p.diagnostics && !p.diagnostics.runnable)) {
        fail(new Error('first frame failed')); return;
      }
      loaderStarted = true;
      window.JNBoot.ready();
      $('lbar').style.transform = 'scaleX(1)';
      setTimeout(() => { if (!window.JNBoot.failed) $('loader').classList.add('off'); }, 650);
    }
  }

  applyQuality(new URLSearchParams(location.search).get('quality') === 'low' ? 'low' : 'med');
  syncUI();
  const layoutObserver = new ResizeObserver(() => {
    measureConsole();
    measureChapters();
  });
  sections.forEach(s => layoutObserver.observe(s));
  layoutObserver.observe($('console'));
  if (document.fonts) document.fonts.ready.then(measureChapters);
  requestAnimationFrame(frame);
})();