/* 江南 · 烟雨 — world layer: procedural geometry, water, camera path */
window.JN = window.JN || {};
(function () {
  const J = window.JN;
  J.state = { rain: .62, mist: .55, wind: .30, ripple: .60, glow: .55, filter: .35, filterTone: 'cyan', musicVolume: .95, dusk: 1, drift: true, sound: true, quality: 'med' };
  J.seed = 20261118;
  J.mulberry = function (a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  J.rnd = J.mulberry(J.seed);
  J.rr = (a, b) => a + (b - a) * J.rnd();
  J.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  J.lerp = (a, b, t) => a + (b - a) * t;
  J.smooth = t => t * t * (3 - 2 * t);

  THREE.ColorManagement.legacyMode = false;
  const C = h => new THREE.Color(h);
  J.P = {
    fogDay: C('#63858c'), fogDusk: C('#38465e'),
    skyDay: C('#95b1b3'), skyDusk: C('#3e4d68'),
    deepDay: C('#193c3e'), deepDusk: C('#2c4a54'),
    wall: C('#dfe9e4'), wood: C('#1a2426'), tile: C('#1a242a'),
    stone: C('#6f7d78'), stoneWet: C('#43504c'),
    leafA: C('#3f6644'), leafB: C('#587c4b'), leafC: C('#789563'), leafD: C('#99b478'),
    amber: C('#ffb454'), verm: C('#c8442a'), gold: C('#d8b45a'), ink: C('#0c1416'),
    jiao: C('#1c2124'), nong: C('#2f3a40'), zhong: C('#4c5c64'), dan: C('#8496a0'), qing: C('#bccad0'), paperSky: C('#dde6e7')
  };

  /* ---------- canvas textures ---------- */
  function radialTex(size, stops) {
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    const g = cv.getContext('2d'); const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(s => gr.addColorStop(s[0], s[1]));
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(cv); return t;
  }
  J.radialTex = radialTex;
  function verticalTextTex(text, w, h, fg, bg, font) {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(216,180,90,.55)'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    const chars = [...text]; const step = (h - 90) / chars.length;
    chars.forEach((ch, i) => g.fillText(ch, w / 2, 60 + step * (i + .5)));
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
  }
  function plaqueTex(text) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160;
    const g = cv.getContext('2d');
    g.fillStyle = '#10181a'; g.fillRect(0, 0, 512, 160);
    g.strokeStyle = 'rgba(216,180,90,.7)'; g.lineWidth = 8; g.strokeRect(8, 8, 496, 144);
    g.fillStyle = '#d8b45a'; g.font = '96px KaiTi, STKaiti, SimSun, serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const chars = [...text]; const step = 440 / chars.length;
    chars.forEach((ch, i) => g.fillText(ch, 256 + (i - (chars.length - 1) / 2) * step, 84));
    const texture = new THREE.CanvasTexture(cv); texture.encoding = THREE.sRGBEncoding;
    return texture;
  }

  /* ---------- materials ---------- */
  const surfaceLoader = new THREE.TextureLoader();
  function surfaceTexture(path, color = false) {
    const texture = surfaceLoader.load(path);
    if (color) texture.encoding = THREE.sRGBEncoding;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 8;
    return texture;
  }
  function tileTexture() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512;
    const g = cv.getContext('2d'), rnd = J.mulberry(901), pixels = g.createImageData(512, 512);
    const grain = new Float32Array(64 * 64);
    for (let i = 0; i < grain.length; i++) grain[i] = rnd();
    const noise = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y), u = J.smooth(x - ix), v = J.smooth(y - iy);
      const sample = (a, b) => grain[(b % 64) * 64 + a % 64];
      return J.lerp(J.lerp(sample(ix, iy), sample(ix + 1, iy), u), J.lerp(sample(ix, iy + 1), sample(ix + 1, iy + 1), u), v);
    };
    for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
      const i = (y * 512 + x) * 4;
      const tone = 184 + (noise(x / 64, y / 64) - .5) * 38 + (noise(x / 16, y / 32) - .5) * 24 + (noise(x / 8, y / 8) - .5) * 15 + (rnd() - .5) * 8;
      pixels.data[i] = tone + 2; pixels.data[i + 1] = tone + 1; pixels.data[i + 2] = tone - 2; pixels.data[i + 3] = 255;
    }
    g.putImageData(pixels, 0, 0);
    for (let i = 0; i < 2400; i++) {
      g.fillStyle = i % 3 ? 'rgba(49,46,40,.16)' : 'rgba(221,216,199,.20)';
      const r = .3 + rnd() * 1.1;
      g.beginPath(); g.ellipse(rnd() * 512, rnd() * 512, r, r * .6, rnd() * Math.PI, 0, Math.PI * 2); g.fill();
    }
    const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
    return tex;
  }
  function masonryTexture() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g = cv.getContext('2d'), rnd = J.mulberry(341);
    g.fillStyle = '#66756f'; g.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 4; row++) for (let col = -1; col < 4; col++) {
      const x = col * 86 + row % 2 * 43, y = row * 64, tone = 151 + Math.floor(rnd() * 30);
      g.fillStyle = `rgb(${tone},${tone + 6},${tone + 2})`;
      g.fillRect(x + 2, y + 2, 82, 60);
      g.fillStyle = 'rgba(235,241,225,.2)'; g.fillRect(x + 3, y + 3, 80, 2);
    }
    for (let i = 0; i < 7000; i++) {
      g.fillStyle = `rgba(27,48,36,${rnd() * .18})`;
      g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1);
    }
    const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8;
    return tex;
  }
  function woodTexture() {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512;
    const g = cv.getContext('2d'), rnd = J.mulberry(472);
    g.fillStyle = '#8b7869'; g.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 120; i++) {
      const x = rnd() * 256;
      g.strokeStyle = `rgba(43,32,24,${.04 + rnd() * .15})`; g.lineWidth = .5 + rnd() * 1.4;
      g.beginPath(); g.moveTo(x, 0);
      for (let y = 16; y <= 512; y += 16) g.lineTo(x + Math.sin(y * .015 + x) * 1.4 + Math.sin(y * .043 + x) * .5, y);
      g.stroke();
    }
    for (let i = 0; i < 10; i++) {
      const x = rnd() * 256, y = rnd() * 512;
      g.strokeStyle = 'rgba(42,35,28,.16)'; g.lineWidth = .6;
      for (let r = 2; r < 10; r += 2) { g.beginPath(); g.ellipse(x, y, r, r * 3.8, .08, 0, Math.PI * 2); g.stroke(); }
    }
    const texture = new THREE.CanvasTexture(cv); texture.encoding = THREE.sRGBEncoding;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 8;
    return texture;
  }
  function rockTexture() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512;
    const g = cv.getContext('2d'), rnd = J.mulberry(667);
    const N = 32, lat = []; for (let i = 0; i < (N + 1) * (N + 1); i++) lat.push(rnd());
    function vn(x, y) {
      const xi = Math.floor(x), yi = Math.floor(y), tx = x - xi, ty = y - yi;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const a = lat[(yi % N) * (N + 1) + (xi % N)], b = lat[(yi % N) * (N + 1) + (xi % N + 1)];
      const c = lat[((yi + 1) % N) * (N + 1) + (xi % N)], d = lat[((yi + 1) % N) * (N + 1) + (xi % N + 1)];
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    }
    const px = g.createImageData(512, 512);
    for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
      const i = (y * 512 + x) * 4;
      const t = 150 + (vn(x / 64, y / 64) - .5) * 66 + (vn(x / 23 + 9, y / 23 + 4) - .5) * 34 + (vn(x / 7 + 2, y / 7 + 7) - .5) * 20 + (rnd() - .5) * 16;
      px.data[i] = t + 4; px.data[i + 1] = t + 7; px.data[i + 2] = t + 1; px.data[i + 3] = 255;
    }
    g.putImageData(px, 0, 0);
    for (let i = 0; i < 5200; i++) {
      const x = rnd() * 512, y = rnd() * 512, r = .4 + rnd() * 1.3;
      g.fillStyle = rnd() < .5 ? `rgba(34,42,38,${.12 + rnd() * .3})` : `rgba(228,233,224,${.1 + rnd() * .28})`;
      g.beginPath(); g.ellipse(x, y, r, r * .75, 0, 0, 6.283); g.fill();
    }
    for (let i = 0; i < 9; i++) {
      let x = rnd() * 512, y = rnd() * 512, a = rnd() * 6.283;
      g.strokeStyle = `rgba(38,46,42,${.16 + rnd() * .22})`; g.lineWidth = .6 + rnd() * 1.1;
      g.beginPath(); g.moveTo(x, y);
      const steps = 10 + rnd() * 22;
      for (let s = 0; s < steps; s++) { a += (rnd() - .5) * 1.1; x += Math.cos(a) * (4 + rnd() * 9); y += Math.sin(a) * (4 + rnd() * 9); g.lineTo(x, y); }
      g.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const y = rnd() * 512; g.strokeStyle = `rgba(52,62,56,${.04 + rnd() * .07})`; g.lineWidth = 2 + rnd() * 6;
      g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= 512; x += 16) g.lineTo(x, y + Math.sin(x * .02 + i) * 6);
      g.stroke();
    }
    const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    return t;
  }
  function barkTexture() {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512;
    const ctx = cv.getContext('2d'), rnd = J.mulberry(552);
    ctx.fillStyle = '#807c73'; ctx.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 72; i++) {
      let x = rnd() * 256;
      ctx.strokeStyle = `rgba(25,26,23,${.14 + rnd() * .20})`; ctx.lineWidth = .65 + rnd() * 1.8;
      ctx.beginPath(); ctx.moveTo(x, -8);
      for (let y = 8; y < 528; y += 12) { x += (rnd() - .5) * 6; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    for (let i = 0; i < 6000; i++) {
      ctx.fillStyle = rnd() > .5 ? 'rgba(215,214,185,.12)' : 'rgba(25,31,23,.18)';
      ctx.fillRect(rnd() * 256, rnd() * 512, 1 + rnd() * 2, 2 + rnd() * 6);
    }
    const texture = new THREE.CanvasTexture(cv); texture.encoding = THREE.sRGBEncoding; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.anisotropy = 4; return texture;
  }
  const roofTex = tileTexture(), stoneTex = masonryTexture(), plasterTex = surfaceTexture('textures/plaster-color.jpg', true), woodTex = woodTexture(), rockTex = rockTexture(), barkTex = barkTexture();
  const M = J.M = {
    wall: new THREE.MeshStandardMaterial({ color: C('#f1f0e9'), roughness: .98, envMapIntensity: .24, map: plasterTex, normalMap: surfaceTexture('textures/plaster-normal.jpg'), normalScale: new THREE.Vector2(.62, .62), roughnessMap: surfaceTexture('textures/plaster-roughness.jpg') }),
    wood: new THREE.MeshStandardMaterial({ color: C('#817667'), map: woodTex, bumpMap: woodTex, bumpScale: .0035, roughness: .91, metalness: 0, envMapIntensity: .22, side: THREE.DoubleSide }),
    woodSeat: new THREE.MeshStandardMaterial({ color: C('#d9ccb9'), map: woodTex, bumpMap: woodTex, bumpScale: .018, roughness: .72, metalness: 0, envMapIntensity: .5 }),
    woodSeat2: new THREE.MeshStandardMaterial({ color: C('#c8baa5'), map: woodTex, bumpMap: woodTex, bumpScale: .016, roughness: .78, metalness: 0, envMapIntensity: .45 }),
    woodSeat3: new THREE.MeshStandardMaterial({ color: C('#e2d6c2'), map: woodTex, bumpMap: woodTex, bumpScale: .02, roughness: .68, metalness: 0, envMapIntensity: .55 }),
    woodSeat4: new THREE.MeshStandardMaterial({ color: C('#b7a78f'), map: woodTex, bumpMap: woodTex, bumpScale: .014, roughness: .82, metalness: 0, envMapIntensity: .4 }),
    woodFrame: new THREE.MeshStandardMaterial({ color: C('#c6b69c'), map: woodTex, bumpMap: woodTex, bumpScale: .008, roughness: .8, metalness: 0, envMapIntensity: .65 }),
    tile: new THREE.MeshStandardMaterial({ color: C('#73736e'), map: roofTex, bumpMap: roofTex, bumpScale: .0015, roughness: .9, metalness: 0, envMapIntensity: .28, vertexColors: true }),
    roofBed: new THREE.MeshStandardMaterial({ color: C('#343b39'), roughness: .94, side: THREE.DoubleSide }),
    bark: new THREE.MeshStandardMaterial({ color: C('#92918a'), map: barkTex, bumpMap: barkTex, bumpScale: .018, roughness: .90, envMapIntensity: .24 }),
    soil: new THREE.MeshStandardMaterial({ color: C('#424337'), roughness: .98 }),
    stone: new THREE.MeshStandardMaterial({ color: C('#a5abad'), map: stoneTex, bumpMap: stoneTex, bumpScale: .018, roughness: .83 }),
    rock: new THREE.MeshStandardMaterial({ color: C('#a8aead'), map: rockTex, bumpMap: rockTex, bumpScale: .045, roughness: .9, vertexColors: true }),
    stoneWet: new THREE.MeshStandardMaterial({ color: C('#686b69'), roughness: .78, metalness: 0, envMapIntensity: .38 }),
    ink: new THREE.MeshStandardMaterial({ color: C('#141e20'), roughness: .7 }),
    gold: new THREE.MeshStandardMaterial({ color: J.P.gold, roughness: .45, metalness: .5 }),
    leafShadow: new THREE.MeshBasicMaterial({ map: radialTex(128, [[0, 'rgba(6,12,10,.42)'], [1, 'rgba(6,12,10,0)']]), transparent: true, depthWrite: false })
  };

  M.wall.onBeforeCompile = shader => {
    shader.uniforms.tWallGrain = { value: rockTex };
    shader.uniforms.uWallRain = wetUniforms.uRain;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aPlasterEdge;\nvarying vec2 vPlasterEdge;\nvarying vec3 vWallPosition;').replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec4 wallPosition = vec4(transformed,1.);
      #ifdef USE_INSTANCING
        wallPosition = instanceMatrix*wallPosition;
      #endif
      vWallPosition = (modelMatrix*wallPosition).xyz;
      vPlasterEdge = aPlasterEdge;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWallPosition;\nvarying vec2 vPlasterEdge;\nuniform sampler2D tWallGrain;\nuniform float uWallRain;').replace('#include <map_fragment>', `
      #include <map_fragment>
      vec2 wallPlane = vec2(vWallPosition.x+vWallPosition.z,vWallPosition.y);
      float plasterValue = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      float wallGrain = texture2D(tWallGrain,wallPlane*vec2(.37,.21)).g;
      float damp = (1.-smoothstep(.48+wallGrain*.35,1.05+wallGrain*.6,vWallPosition.y))*(.35+.65*uWallRain);
      float drip = smoothstep(.48,.68,texture2D(tWallGrain,wallPlane*vec2(2.6,.12)).g);
      drip *= exp(-max(vPlasterEdge.y,0.)*1.25)*.12;
      diffuseColor.rgb = vec3(.55,.55,.53)+vec3(plasterValue)*vec3(.30,.30,.29);
      diffuseColor.rgb *= .96+wallGrain*.08;
      diffuseColor.rgb *= 1.-damp*(.16+wallGrain*.12)-drip;
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = .86+.12*roughnessFactor-damp*.06;
    `).replace('#include <aomap_fragment>', `
      #include <aomap_fragment>
      float plasterAO = 1.-.3*exp(-max(vPlasterEdge.y,0.)*4.)-.12*exp(-max(vPlasterEdge.x,0.)*7.);
      reflectedLight.indirectDiffuse *= plasterAO;
      reflectedLight.indirectSpecular *= plasterAO;
    `);
  };

  M.tile.onBeforeCompile = shader => {
    shader.uniforms.uClayRain = wetUniforms.uRain;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vClayPosition;\nvarying vec2 vClayUV;').replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec4 clayPosition = vec4(transformed,1.);
      #ifdef USE_INSTANCING
        clayPosition = instanceMatrix*clayPosition;
      #endif
      vClayPosition = (modelMatrix*clayPosition).xyz;
      vClayUV = uv;
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vClayPosition;\nvarying vec2 vClayUV;\nuniform float uClayRain;').replace('#include <color_fragment>', `
      #include <color_fragment>
      float clayPatch = .5+.5*sin(vClayPosition.x*.8+sin(vClayPosition.z*.61))*sin(vClayPosition.z*.37+vClayPosition.y*.5);
      float clayWet = smoothstep(.28,.76,clayPatch)*uClayRain;
      float clayGrain = texture2D(map,vClayUV*vec2(1.3,1.)).g;
      float clayLip = smoothstep(.95,1.,vClayUV.y)*(.4+.6*clayGrain);
      diffuseColor.rgb *= mix(1.,.76,clayWet)*(1.+clayLip*.12);
    `).replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      roughnessFactor = mix(.98-clayGrain*.08,.72,clayWet);
    `).replace('#include <aomap_fragment>', `
      #include <aomap_fragment>
      float overlapAO = .66+.34*smoothstep(.04,.32,vClayUV.y);
      reflectedLight.indirectDiffuse *= overlapAO;
      reflectedLight.indirectSpecular *= overlapAO;
    `);
  };

  const wetUniforms = {
    uTime: { value: 0 }, uRain: { value: .62 },
    tGround: { value: null }, uGroundMatrix: { value: new THREE.Matrix4() },
    uGroundTexel: { value: new THREE.Vector2(1 / 384, 1 / 384) }, uGroundOn: { value: 0 }
  };
  M.stoneWet.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, wetUniforms);
    shader.uniforms.tStoneSurface = { value: rockTex };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>
      varying vec3 vWetWorld, vWetNormal;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vWetWorld = (modelMatrix * vec4(position, 1.)).xyz;
      vWetNormal = normalize(mat3(modelMatrix) * normal);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uTime, uRain, uGroundOn; uniform sampler2D tGround, tStoneSurface;
      uniform mat4 uGroundMatrix; uniform vec2 uGroundTexel;
      varying vec3 vWetWorld, vWetNormal;
      float stoneHash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 stoneGrid = vWetWorld.xz / vec2(.72,1.4);
        stoneGrid.x += mod(floor(stoneGrid.y),2.)*.5;
        vec2 stoneCell = fract(stoneGrid);
        float stoneEdge = min(min(stoneCell.x,1.-stoneCell.x)*.72,min(stoneCell.y,1.-stoneCell.y)*1.4);
        float stoneAA = max(fwidth(stoneEdge),.003);
        float stoneJoint = smoothstep(.012-stoneAA,.024+stoneAA,stoneEdge);
        float stoneTop = smoothstep(.6,.9,vWetNormal.y);
        float stoneSurface = texture2D(tStoneSurface,vWetWorld.xz*.48).g;
        float stoneGrain = texture2D(tStoneSurface,vWetWorld.xz*2.6).g;
        float stoneVariation = stoneHash(floor(stoneGrid));
        float wetPatch = smoothstep(.27,.57,stoneSurface+sin(vWetWorld.x*.61+sin(vWetWorld.z*.38))*.1)*stoneTop;
        diffuseColor.rgb *= mix(1.,(.52+.48*stoneJoint)*(.72+.4*stoneVariation)*(.8+stoneSurface*.55),stoneTop);
        diffuseColor.rgb *= 1.-wetPatch*.20*uRain;
        float stoneHeight = stoneTop*(stoneJoint*.004+stoneSurface*.006+stoneGrain*.0012);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(.84-stoneGrain*.12,.38,wetPatch*uRain);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 stoneDx = dFdx(-vViewPosition), stoneDy = dFdy(-vViewPosition);
        vec3 stoneR1 = cross(stoneDy,normal), stoneR2 = cross(normal,stoneDx);
        float stoneDet = dot(stoneDx,stoneR1);
        vec3 stoneGradient = sign(stoneDet)*(dFdx(stoneHeight)*stoneR1+dFdy(stoneHeight)*stoneR2);
        normal = normalize(abs(stoneDet)*normal-stoneGradient);
        vec2 wetDrift = vec2(cos(vWetWorld.x*5.+vWetWorld.z*3.-uTime*1.2),sin(vWetWorld.z*6.-vWetWorld.x*2.+uTime*.8));
        vec3 wetSlope = (viewMatrix * vec4(wetDrift.x,0.,wetDrift.y,0.)).xyz;
        float wetRain = uRain;
        if((abs(vWetWorld.x)<5.4 && abs(vWetWorld.z+106.)<10.6) ||
           (abs(vWetWorld.x-9.)<2.65 && abs(vWetWorld.z+70.)<2.9) ||
           (abs(vWetWorld.x+6.)<8.3 && abs(vWetWorld.z+88.)<1.6)) wetRain=0.;
        normal = normalize(normal + wetSlope*wetPatch*wetRain*.006);
        vec2 rDir = vec2(0.);
        vec2 rCell = floor(vWetWorld.xz/.65);
        for(int i=-1;i<=1;i++){ for(int j=-1;j<=1;j++){
          vec2 c = rCell+vec2(float(i),float(j));
          float seed = stoneHash(c), cycle = uTime*(.9+seed*.5)+seed*11.;
          float life = fract(cycle), born = floor(cycle), age = clamp(life/.4,0.,1.);
          vec2 cen = (c+.5+vec2(stoneHash(c+born),stoneHash(c+born+8.3))*.4-.2)*.65;
          vec2 delta = vWetWorld.xz-cen; float d = length(delta)+.0001;
          float r = age*.12, width = .009+age*.008, x = (d-r)/width;
          float env = smoothstep(0.,.12,age)*(1.-smoothstep(.4,1.,age));
          float str = step(stoneHash(c+born+7.7),wetRain*.5)*wetRain*smoothstep(.6,.9,wetPatch);
          float wave = exp(-x*x)*env*str;
          rDir += delta/d*(-2.*x/width)*wave*.0005;
        }}
        normal = normalize(normal + (viewMatrix*vec4(rDir.x,0.,rDir.y,0.)).xyz);`)
      .replace('#include <output_fragment>', `
        vec3 gV = normalize(cameraPosition - vWetWorld);
        float gFres = pow(1.-max(dot(gV,normalize(vWetNormal)),0.),3.);
        vec4 gp = uGroundMatrix * vec4(vWetWorld,1.);
        vec2 guv = gp.xy/max(gp.w,.001);
        guv += rDir*.08;
        float gEdge = smoothstep(0.,.04,guv.x)*smoothstep(0.,.04,guv.y)*smoothstep(0.,.04,1.-guv.x)*smoothstep(0.,.04,1.-guv.y)*step(.001,gp.w);
        vec2 gSafe = clamp(guv,uGroundTexel*2.,1.-uGroundTexel*2.);
        vec2 gBlur = uGroundTexel*(1.2+(1.-wetPatch)*4.);
        vec3 gRef = texture2D(tGround,gSafe).rgb*.5;
        gRef += texture2D(tGround,gSafe+gBlur).rgb*.25;
        gRef += texture2D(tGround,gSafe-gBlur).rgb*.25;
        float puddle = smoothstep(.45,.85,wetPatch+sin(vWetWorld.x*.23)*sin(vWetWorld.z*.19)*.18);
        outgoingLight = mix(outgoingLight,gRef,gEdge*puddle*(.06+.26*gFres)*uGroundOn*uRain*stoneTop);
        #include <output_fragment>`);
  };

  function chamferedBox(w, h, d) {
    const b = Math.min(.012, Math.min(w, h, d) * .07), shape = new THREE.Shape();
    shape.moveTo(-w / 2 + b, -h / 2 + b); shape.lineTo(w / 2 - b, -h / 2 + b);
    shape.lineTo(w / 2 - b, h / 2 - b); shape.lineTo(-w / 2 + b, h / 2 - b); shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: d - b * 2, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1, steps: 1 });
    geometry.translate(0, 0, -d / 2 + b); return geometry;
  }
  const roofTimberGeometry = chamferedBox(1, 1, 1);
  function clayTileGeometry(cover, detailed = false) {
    const shape = new THREE.Shape(), rise = cover ? .044 : -.032, segments = 8;
    for (let i = 0; i <= segments; i++) {
      const x = i / segments * 2 - 1, y = Math.sin(i * Math.PI / segments) * rise;
      if (i) shape.lineTo(x, y); else shape.moveTo(x, y);
    }
    for (let i = segments; i >= 0; i--) shape.lineTo(i / segments * 2 - 1, Math.sin(i * Math.PI / segments) * rise - .014);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: detailed ? .984 : 1, bevelEnabled: detailed, bevelSize: .003, bevelThickness: .008, bevelSegments: 1, steps: 1 }); geometry.translate(0, 0, detailed ? -.492 : -.5);
    const p = geometry.attributes.position, n = geometry.attributes.normal, uv = geometry.attributes.uv, color = [];
    const normal = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) + 1) / 2, t = p.getZ(i) + .5, ny = n.getY(i);
      const waviness = Math.sin(u * 19.7 + t * 3.1) * Math.sin(t * 9.4 + .4) * .0008;
      p.setY(i, p.getY(i) + .027 * t + waviness); uv.setXY(i, u, t);
      if (Math.abs(ny) > .5 && Math.abs(n.getZ(i)) < .05) {
        normal.set(-Math.cos(u * Math.PI) * rise * Math.PI / 2, 1, -.027).normalize().multiplyScalar(Math.sign(ny));
        n.setXYZ(i, normal.x, normal.y, normal.z);
      }
      const tone = ny < -.5 ? .68 : Math.abs(n.getZ(i)) > .5 ? .81 : 1;
      color.push(tone, tone, tone);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); return geometry;
  }
  const panTileGeometry = clayTileGeometry(false), coverTileGeometry = clayTileGeometry(true);
  const eavePanGeometry = clayTileGeometry(false, true), eaveCoverGeometry = clayTileGeometry(true, true);

  function makeRoof(w, d, h, up, ov = .5, hip = false, aperture = 0) {
    const W = w / 2 + (hip ? ov : 0), D = d / 2 + ov, ridgeHalf = hip ? Math.max(0, (w - d) * .42) : W;
    const grp = new THREE.Group(); grp.name = hip ? '四坡瓦顶' : '双坡瓦顶';
    const rnd = J.mulberry(Math.round(w * 719 + d * 127));
    const roofHeight = (x, z) => {
      const vx = Math.min(1, Math.abs(x) / W), vz = Math.min(1, Math.abs(z) / D);
      const q = hip ? Math.min(1, Math.max(vz, Math.max(0, (Math.abs(x) - ridgeHalf) / (W - ridgeHalf)))) : vz;
      const corner = hip ? Math.pow(Math.min(vx, vz), 4) : J.smooth(Math.max(0, (vx - .45) / .55)) * vz * vz;
      return h * Math.pow(1 - q, 1.45) + up * corner + up * .12 * Math.pow(q, 3);
    };
    const positions = [], uvs = [], colors = [], indices = [], timbers = [], panTiles = [], coverTiles = [], eavePans = [], eaveCovers = [];
    const tile = new THREE.Object3D(), across = new THREE.Vector3(), down = new THREE.Vector3(), normal = new THREE.Vector3(), basis = new THREE.Matrix4();
    function tileBody(point, shade, reverse, trough) {
      const N = 8, L = 2, count = (N + 1) * (L + 1), base = positions.length / 3;
      for (let layer = 0; layer < 2; layer++) for (let j = 0; j <= L; j++) for (let i = 0; i <= N; i++) {
        const u = i / N, t = j / L, p = point(u, t);
        positions.push(p[0], p[1] - layer * .016, p[2]); uvs.push(u, t);
        const cavity = trough ? .96 + .04 * Math.abs(u * 2 - 1) : 1;
        const tone = shade * (layer ? .74 : cavity); colors.push(tone, tone, tone);
      }
      function triangle(a, b, c) {
        const ux = positions[b * 3] - positions[a * 3], uy = positions[b * 3 + 1] - positions[a * 3 + 1], uz = positions[b * 3 + 2] - positions[a * 3 + 2];
        const vx = positions[c * 3] - positions[a * 3], vy = positions[c * 3 + 1] - positions[a * 3 + 1], vz = positions[c * 3 + 2] - positions[a * 3 + 2];
        if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) > 1e-10) indices.push(a, b, c);
      }
      function quad(a, b, c, e, flip) {
        if (flip) { triangle(a, c, b); triangle(b, c, e); } else { triangle(a, b, c); triangle(b, e, c); }
      }
      for (let layer = 0; layer < 2; layer++) for (let j = 0; j < L; j++) for (let i = 0; i < N; i++) {
        const a = base + layer * count + j * (N + 1) + i;
        quad(a, a + 1, a + N + 1, a + N + 2, layer ? !reverse : reverse);
      }
      function rim(a, b, flip) {
        const edge = positions.length / 3;
        for (const k of [a, b, a + count, b + count]) {
          positions.push(positions[k * 3], positions[k * 3 + 1], positions[k * 3 + 2]);
          uvs.push(uvs[k * 2], uvs[k * 2 + 1]); colors.push(shade * .86, shade * .86, shade * .86);
        }
        quad(edge, edge + 1, edge + 2, edge + 3, flip);
      }
      for (let i = 0; i < N; i++) {
        rim(base + i, base + i + 1, !reverse);
        rim(base + L * (N + 1) + i, base + L * (N + 1) + i + 1, reverse);
      }
      for (let j = 0; j < L; j++) {
        rim(base + j * (N + 1), base + (j + 1) * (N + 1), reverse);
        rim(base + j * (N + 1) + N, base + (j + 1) * (N + 1) + N, !reverse);
      }
    }
    function distancePath(point, start, end) {
      const samples = [{ s: start, length: 0 }]; let previous = point(start), length = 0;
      for (let i = 1; i <= 128; i++) {
        const s = J.lerp(start, end, i / 128), p = point(s);
        length += Math.hypot(p[0] - previous[0], p[1] - previous[1], p[2] - previous[2]);
        samples.push({ s, length }); previous = p;
      }
      return { length, at(value) {
        let i = 1; while (i < samples.length - 1 && samples[i].length < value) i++;
        const a = samples[i - 1], b = samples[i]; return J.lerp(a.s, b.s, (value - a.length) / (b.length - a.length));
      } };
    }
    function timber(a, b, width, depth) { timbers.push({ a, b, width, depth }); }
    const deckPositions = [], deckUVs = [], deckIndices = [];
    function slope(front, side) {
      const extent = front ? D : W, start = front ? D * aperture : ridgeHalf + (W - ridgeHalf) * aperture;
      const halfWidth = front ? W : D;
      const span = s => hip ? (front ? ridgeHalf + (W - ridgeHalf) * Math.min(1, s / D) : D * Math.min(1, (s - ridgeHalf) / (W - ridgeHalf))) : W;
      const location = (a, s) => front ? [a, roofHeight(a, side * s), side * s] : [side * s, roofHeight(side * s, a), a];
      const reverse = front ? side > 0 : side < 0;
      const base = deckPositions.length / 3, NU = 24, NV = 20;
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
        const s = J.lerp(start, extent, j / NV), a = (i / NU * 2 - 1) * span(s), p = location(a, s);
        deckPositions.push(p[0], p[1] - .045, p[2]); deckUVs.push(p[0] / .5, p[2] / 2.5);
      }
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
        const a = base + j * (NU + 1) + i, b = a + 1, c = a + NU + 1, e = c + 1;
        if (reverse) deckIndices.push(a, c, b, b, c, e); else deckIndices.push(a, b, c, b, e, c);
      }
      const arc = distancePath(s => location(0, s), start + .035, extent);
      const rows = Math.max(1, Math.ceil(arc.length / .31)), exposure = arc.length / rows;
      const columns = Math.max(2, Math.round(halfWidth * 2 / .27)), pitch = halfWidth * 2 / columns;
      for (let j = 0; j < rows; j++) {
        const s0 = arc.at(j * exposure), s1 = arc.at(Math.min(arc.length + .045, j * exposure + .43));
        for (let i = 0; i <= columns; i++) for (const cover of [false, true]) {
          if (!cover && i === columns) continue;
          const center = -halfWidth + (i + (cover ? 0 : .5)) * pitch;
          const half = cover ? .058 : pitch / 2 + .005;
          if (Math.abs(center) - half >= span(s1) || (cover && !hip && (i === 0 || i === columns))) continue;
          const shade = .72 + rnd() * .38;
          if (Math.abs(center) + half < Math.min(span(s0), span(s1)) - .005) {
            const s = (s0 + s1) / 2, p = location(center, s), A = location(center, s0), B = location(center, s1);
            const lo = location(center - .01, s), hi = location(center + .01, s), slopeA = (hi[1] - lo[1]) / .02;
            across.set(front ? 1 : 0, slopeA, front ? 0 : 1).normalize();
            down.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); const length = down.length(); down.normalize();
            down.addScaledVector(across, -down.dot(across)).normalize(); normal.crossVectors(down, across).normalize();
            if (normal.y < 0) { across.negate(); normal.negate(); }
            basis.makeBasis(across, normal, down); tile.quaternion.setFromRotationMatrix(basis);
            tile.position.set(p[0], p[1], p[2]).addScaledVector(normal, (cover ? .068 : .052) + (rnd() - .5) * .008);
            tile.position.addScaledVector(down, (rnd() - .5) * .016);
            tile.rotateY((rnd() - .5) * .016);
            tile.scale.set(half * Math.sqrt(1 + slopeA * slopeA) * (.98 + rnd() * .04), 1, length * (.98 + rnd() * .04)); tile.updateMatrix();
            const batch = j === rows - 1 ? (cover ? eaveCovers : eavePans) : (cover ? coverTiles : panTiles);
            batch.push({ matrix: tile.matrix.clone(), shade });
          } else {
            tileBody((u, t) => {
              const s = J.lerp(s0, s1, t), edge = span(s), a = J.clamp(center + (u * 2 - 1) * half, -edge, edge), p = location(a, s);
              const arch = Math.sin(u * Math.PI) * (cover ? .044 : -.032);
              p[1] += (cover ? .068 : .052) + arch + .027 * t;
              return p;
            }, shade, reverse, !cover);
          }
        }
      }
      const rafterCount = Math.max(2, Math.round(halfWidth * 2 / .48)), segments = Math.max(2, Math.ceil((extent - start) / .85));
      const size = J.clamp(h * .065, .065, .14);
      for (let i = 0; i <= rafterCount; i++) {
        const a = -halfWidth + (i + .25) * halfWidth * 2 / (rafterCount + .5);
        for (let j = 0; j < segments; j++) {
          const sa = J.lerp(start, extent, j / segments), sb = J.lerp(start, extent + .035, (j + 1) / segments);
          if (Math.abs(a) > span(sa) - .035) continue;
          const A = location(a, sa), B = location(a, sb); A[1] -= .20; B[1] -= .20;
          timber(A, B, size, size * 1.15);
        }
      }
      const purlinRows = Math.max(2, Math.ceil((extent - start) / 1.7));
      for (let j = 0; j <= purlinRows; j++) {
        const s = J.lerp(start + .06, extent - .26, j / purlinRows), width = span(s);
        for (let i = 0; i < 6; i++) {
          const A = location(J.lerp(-width, width, i / 6), s), B = location(J.lerp(-width, width, (i + 1) / 6), s);
          A[1] -= .32; B[1] -= .32; timber(A, B, size * 1.2, size * 1.3);
        }
      }
      for (let i = 0; i < 20; i++) {
        const A = location(J.lerp(-halfWidth, halfWidth, i / 20), extent), B = location(J.lerp(-halfWidth, halfWidth, (i + 1) / 20), extent);
        A[1] -= .13; B[1] -= .13; timber(A, B, .17, .13);
      }
    }
    for (const side of [-1, 1]) slope(true, side);
    if (hip) for (const side of [-1, 1]) slope(false, side);
    function capPath(start, end, width, lift) {
      const point = s => { const x = J.lerp(start[0], end[0], s), z = J.lerp(start[1], end[1], s); return [x, roofHeight(x, z), z]; };
      const arc = distancePath(point, 0, 1), count = Math.max(1, Math.ceil(arc.length / .30));
      const direction = new THREE.Vector2(end[0] - start[0], end[1] - start[1]).normalize();
      for (let j = 0; j < count; j++) {
        const s0 = arc.at(j * arc.length / count), s1 = arc.at(Math.min(arc.length, j * arc.length / count + .42));
        tileBody((u, t) => {
          const p = point(J.lerp(s0, s1, t)), cross = (u * 2 - 1) * width / 2;
          p[0] += direction.y * cross; p[2] -= direction.x * cross;
          p[1] += lift + Math.sin(u * Math.PI) * width * .38 + .025 * t; return p;
        }, .94 + rnd() * .08, true, false);
      }
    }
    if (hip) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const start = [sx * (ridgeHalf + (W - ridgeHalf) * aperture), sz * D * aperture];
        capPath(start, [sx * W, sz * D], .22, .10);
        const A = [start[0], roofHeight(...start) - .23, start[1]], B = [sx * W, roofHeight(sx * W, sz * D) - .23, sz * D];
        const parts = Math.ceil(Math.hypot(B[0] - A[0], B[2] - A[2]));
        for (let i = 0; i < parts; i++) {
          const a = [J.lerp(A[0], B[0], i / parts), 0, J.lerp(A[2], B[2], i / parts)];
          const b = [J.lerp(A[0], B[0], (i + 1) / parts), 0, J.lerp(A[2], B[2], (i + 1) / parts)];
          a[1] = roofHeight(a[0], a[2]) - .24; b[1] = roofHeight(b[0], b[2]) - .24; timber(a, b, .16, .18);
        }
      }
      if (aperture) {
        const x = ridgeHalf + (W - ridgeHalf) * aperture, z = D * aperture;
        for (const side of [-1, 1]) {
          const y = roofHeight(x, z);
          timber([-x, y - .18, side * z], [x, y - .18, side * z], .22, .20);
          timber([side * x, y - .18, -z], [side * x, y - .18, z], .22, .20);
          capPath([-x, side * z], [x, side * z], .22, .085);
          capPath([side * x, -z], [side * x, z], .22, .085);
        }
      } else if (ridgeHalf > .12) capPath([-ridgeHalf, 0], [ridgeHalf, 0], .30, .10);
    } else {
      capPath([-W - .035, 0], [W + .035, 0], .30, .10);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        capPath([sx * W, 0], [sx * W, sz * D], .20, .10);
        for (let i = 0; i < 16; i++) {
          const za = sz * D * i / 16, zb = sz * D * (i + 1) / 16;
          timber([sx * W, roofHeight(sx * W, za) - .13, za], [sx * W, roofHeight(sx * W, zb) - .13, zb], .17, .13);
        }
      }
    }
    const compactPositions = [], compactUVs = [], compactColors = [], compactIndices = [];
    const remap = new Int32Array(positions.length / 3); remap.fill(-1);
    indices.forEach(index => {
      if (remap[index] < 0) {
        remap[index] = compactPositions.length / 3;
        compactPositions.push(positions[index * 3], positions[index * 3 + 1], positions[index * 3 + 2]);
        compactUVs.push(uvs[index * 2], uvs[index * 2 + 1]);
        compactColors.push(colors[index * 3], colors[index * 3 + 1], colors[index * 3 + 2]);
      }
      compactIndices.push(remap[index]);
    });
    const tileGeometry = new THREE.BufferGeometry();
    tileGeometry.setAttribute('position', new THREE.Float32BufferAttribute(compactPositions, 3));
    tileGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(compactUVs, 2));
    tileGeometry.setAttribute('color', new THREE.Float32BufferAttribute(compactColors, 3));
    tileGeometry.setIndex(compactIndices); tileGeometry.computeVertexNormals();
    const tiles = new THREE.Mesh(tileGeometry, M.tile); tiles.name = '裁切瓦与脊瓦'; grp.add(tiles);
    for (const [items, geometry, name] of [[panTiles, panTileGeometry, '板瓦实例'], [coverTiles, coverTileGeometry, '筒瓦实例'], [eavePans, eavePanGeometry, '檐口板瓦'], [eaveCovers, eaveCoverGeometry, '檐口筒瓦']]) {
      if (!items.length) continue;
      const mesh = new THREE.InstancedMesh(geometry, M.tile, items.length), tint = new THREE.Color(); mesh.name = name;
      items.forEach(({ matrix, shade }, i) => { mesh.setMatrixAt(i, matrix); tint.setRGB(shade * 1.015, shade, shade * .97); mesh.setColorAt(i, tint); });
      grp.add(mesh);
    }
    const deck = new THREE.BufferGeometry();
    deck.setAttribute('position', new THREE.Float32BufferAttribute(deckPositions, 3));
    deck.setAttribute('uv', new THREE.Float32BufferAttribute(deckUVs, 2));
    deck.setIndex(deckIndices); deck.computeVertexNormals();
    grp.add(new THREE.Mesh(deck, M.roofBed));
    const soffit = new THREE.Mesh(deck, M.wood); soffit.position.y = -.095; grp.add(soffit);
    const beams = new THREE.InstancedMesh(roofTimberGeometry, M.wood, timbers.length); beams.name = '檐椽檩条与封檐板';
    const beam = new THREE.Object3D(), axis = new THREE.Vector3(0, 1, 0);
    timbers.forEach(({ a, b, width, depth }, i) => {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), delta = B.clone().sub(A);
      beam.position.copy(A).add(B).multiplyScalar(.5); beam.scale.set(width, delta.length() + .006, depth);
      beam.quaternion.setFromUnitVectors(axis, delta.normalize()); beam.updateMatrix(); beams.setMatrixAt(i, beam.matrix);
    });
    grp.add(beams); return grp;
  }
  J.makeRoof = makeRoof;

  function plasterGeometry(shape, depth, height) {
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: .018, bevelThickness: .018, bevelSegments: 2, steps: 1 });
    const p = geometry.attributes.position, n = geometry.attributes.normal, uv = geometry.attributes.uv, edge = [];
    const offset = (height * .71 + depth * 3.1) % 1;
    for (let i = 0; i < p.count; i++) {
      const u = Math.abs(n.getX(i)) > .5 ? p.getZ(i) : p.getX(i);
      uv.setXY(i, u / 2.4 + offset, p.getY(i) / 2.4 + offset * .37);
      edge.push(p.getY(i), height - p.getY(i));
    }
    geometry.setAttribute('aPlasterEdge', new THREE.Float32BufferAttribute(edge, 2));
    return geometry;
  }
  function box(w, h, d, mat, x, y, z) {
    const geometry = mat === M.wood ? chamferedBox(w, h, d) : new THREE.BoxGeometry(w, h, d);
    if (mat === M.stone || mat === M.wall || mat === M.wood) {
      const p = geometry.attributes.position, n = geometry.attributes.normal, uv = geometry.attributes.uv, edge = [];
      for (let i = 0; i < p.count; i++) {
        const u = Math.abs(n.getX(i)) > .5 ? p.getZ(i) + z : p.getX(i) + x;
        const v = Math.abs(n.getY(i)) > .5 ? p.getZ(i) + z : p.getY(i) + y;
        uv.setXY(i, u / (mat === M.wood ? .5 : 2.4), v / (mat === M.wood ? 3 : mat === M.wall ? 2.4 : 1.2));
        if (mat === M.wall) edge.push(p.getY(i) + h / 2, h / 2 - p.getY(i));
      }
      if (mat === M.wall) geometry.setAttribute('aPlasterEdge', new THREE.Float32BufferAttribute(edge, 2));
    }
    const m = new THREE.Mesh(geometry, mat);
    m.position.set(x, y, z); return m;
  }
  function timberBetween(a, b, radius, material = M.wood) {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), direction = end.clone().sub(start);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * .88, radius, direction.length(), 6), material);
    mesh.position.copy(start).add(end).multiplyScalar(.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
    return mesh;
  }
  function contactShadow(x, z, r) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), M.leafShadow);
    m.rotation.x = -Math.PI / 2; m.position.set(x, .37, z); return m;
  }

  /* ---------- architecture ---------- */
  function lattice(w, h, open = false) {
    const group = new THREE.Group();
    if (!open) group.add(box(w + .04, h + .04, .04, M.ink, 0, 0, -.15));
    const bars = [[0, -h / 2, w + .14, .1, .15], [0, h / 2, w + .14, .1, .15], [-w / 2, 0, .1, h, .15], [w / 2, 0, .1, h, .15]];
    for (let i = -2; i <= 2; i++) bars.push([i * w / 6, 0, .024, h - .06, .045]);
    [-.32, 0, .32].forEach(y => bars.push([0, y * h, w - .06, .027, .045]));
    for (const side of [-1, 1]) {
      bars.push([side * (w / 2 - .07), 0, .018, h - .08, .035]);
      bars.push([0, side * (h / 2 - .07), w - .08, .018, .035]);
    }
    const mesh = new THREE.InstancedMesh(roofTimberGeometry, M.wood, bars.length);
    const item = new THREE.Object3D();
    bars.forEach((b, i) => { item.position.set(b[0], b[1], b[4] === .035 ? .05 : 0); item.scale.set(b[2], b[3], b[4]); item.updateMatrix(); mesh.setMatrixAt(i, item.matrix); });
    group.add(mesh); return group;
  }
  function house(w, d, hw, rh, up) {
    const g = new THREE.Group();
    function facade(width, windows, doorway) {
      const shape = new THREE.Shape();
      shape.moveTo(-width / 2, 0); shape.lineTo(width / 2, 0); shape.lineTo(width / 2, hw); shape.lineTo(-width / 2, hw); shape.closePath();
      const opening = (x, y, ow, oh) => {
        const hole = new THREE.Path(); hole.moveTo(x - ow / 2, y); hole.lineTo(x - ow / 2, y + oh); hole.lineTo(x + ow / 2, y + oh); hole.lineTo(x + ow / 2, y); hole.closePath(); shape.holes.push(hole);
      };
      windows.forEach(([x, ow]) => opening(x, hw * .55 - .675, ow, 1.35));
      if (doorway) opening(0, .02, 1.1, 2.28);
      return new THREE.Mesh(plasterGeometry(shape, .18, hw), M.wall);
    }
    for (const side of [-1, 1]) {
      const front = facade(w, [[-.24 * w, 1], [.24 * w, 1]], side > 0);
      front.rotation.y = side < 0 ? Math.PI : 0; front.position.z = side * (d / 2 - .18); g.add(front);
      const end = facade(d, [[0, 1.15]], false);
      end.rotation.y = side * Math.PI / 2; end.position.x = side * (w / 2 - .18); g.add(end);
    }
    g.add(box(w + .06, .18, d + .06, M.wood, 0, hw - .09, 0));
    g.add(box(w + .04, .28, d + .04, M.stoneWet, 0, .14, 0));
    [-1, 1].forEach(side => {
      [-.24, .24].forEach(x => {
        const win = lattice(1, 1.35); win.position.set(x * w, hw * .55, side * (d / 2 - .13)); win.rotation.y = side < 0 ? Math.PI : 0; g.add(win);
      });
      const win = lattice(1.15, 1.35); win.position.set(side * (w / 2 - .13), hw * .55, 0); win.rotation.y = side * Math.PI / 2; g.add(win);
    });
    const door = new THREE.Group();
    door.position.set(0, 0, d / 2 - .12);
    for (const x of [-.605, .605]) g.add(box(.11, 2.38, .25, M.wood, x, 1.19, d / 2 - .025));
    g.add(box(1.32, .14, .25, M.wood, 0, 2.34, d / 2 - .025));
    door.add(box(1.1, 1.05, .08, M.wood, 0, .55, 0));
    const upper = lattice(1.1, 1.2); upper.position.y = 1.7; door.add(upper);
    for (const x of [-.28, .28]) {
      const handle = new THREE.Mesh(new THREE.TorusGeometry(.052, .009, 6, 12), M.ink);
      handle.position.set(x, .92, .065); door.add(handle);
    }
    door.add(box(.04, 2.3, .035, M.wood, 0, 1.15, .06));
    g.add(door);
    g.add(box(1.45, .12, .6, M.stone, 0, .06, d / 2 + .22));
    [-1, 1].forEach(side => [-.24, .24].forEach(x => g.add(box(1.16, .08, .24, M.stone, x * w, hw * .55 - .72, side * (d / 2 + .06)))));
    const r = makeRoof(w + .3, d + .3, rh, up); r.position.y = hw; g.add(r);
    const gable = new THREE.Shape(); gable.moveTo(-d / 2, -.1);
    const cu = Math.max(0, (w / (w + .3) - .45) / .55);
    for (let i = 0; i <= 32; i++) {
      const z = -d / 2 + d * i / 32, v = Math.abs(z) / (d / 2 + .65);
      gable.lineTo(z, rh * Math.pow(1 - v, 1.45) + up * cu * cu * (3 - 2 * cu) * v * v + up * .12 * v * v * v - .12);
    }
    gable.lineTo(d / 2, -.1); gable.closePath();
    [-1, 1].forEach(side => {
      const end = new THREE.Mesh(plasterGeometry(gable, .14, rh), M.wall);
      end.rotation.y = Math.PI / 2; end.position.set(side * w / 2 - .07, hw, 0); g.add(end);
    });
    return g;
  }
  function wallRun(len, h) {
    const g = new THREE.Group(), shape = new THREE.Shape();
    shape.moveTo(-len / 2, 0); shape.lineTo(len / 2, 0); shape.lineTo(len / 2, h); shape.lineTo(-len / 2, h); shape.closePath();
    for (let z = -len / 2 + 4; z < len / 2 - 1; z += 6.5) {
      const hole = new THREE.Path(), u = -z;
      hole.moveTo(u - .48, 1.45); hole.lineTo(u - .48, 2.45); hole.lineTo(u + .48, 2.45); hole.lineTo(u + .48, 1.45); hole.closePath(); shape.holes.push(hole);
      const win = lattice(.85, .9, true); win.position.set(0, 1.95, z); win.rotation.y = Math.PI / 2; g.add(win);
      g.add(box(.5, .09, 1.1, M.stoneWet, 0, 1.405, z));
      g.add(box(.4, .08, 1.05, M.stoneWet, 0, 2.48, z));
    }
    const wall = new THREE.Mesh(plasterGeometry(shape, .34, h), M.wall);
    wall.rotation.y = Math.PI / 2; wall.position.x = -.17; g.add(wall);
    g.add(box(.42, .48, len, M.stoneWet, 0, .24, 0));
    const stoneGeometry = new THREE.BoxGeometry(.035, .21, .59);
    stoneGeometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(stoneGeometry.attributes.position.count * 3).fill(1), 3));
    const stones = new THREE.InstancedMesh(stoneGeometry, M.rock, Math.ceil(len / .61) * 4);
    const block = new THREE.Object3D(), shade = new THREE.Color(); let count = 0;
    for (const side of [-1, 1]) for (let row = 0; row < 2; row++) {
      for (let z = -len / 2 + .3 + row * .3; z < len / 2 - .29; z += .61) {
        block.position.set(side * .224, .12 + row * .235, z); block.rotation.set(J.rr(-.008, .008), 0, J.rr(-.008, .008)); block.updateMatrix(); stones.setMatrixAt(count, block.matrix);
        shade.setScalar(J.rr(.74, 1)); stones.setColorAt(count++, shade);
      }
    }
    stones.count = count; g.add(stones);
    const cap = makeRoof(len, .8, .5, .08, .18); cap.rotation.y = Math.PI / 2; cap.position.y = h; g.add(cap);
    for (let z = -len / 2 + 2; z < len / 2; z += 6.5) g.add(box(.43, h, .3, M.wall, 0, h / 2, z));
    return g;
  }
  function moonGate(w, h, r) {
    const sh = new THREE.Shape();
    sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, h); sh.lineTo(-w / 2, h); sh.closePath();
    const hole = new THREE.Path(); hole.absarc(0, r + .12, r, 0, Math.PI * 2, true); sh.holes.push(hole);
    const g = new THREE.Group();
    const m = new THREE.Mesh(plasterGeometry(sh, .34, h), M.wall);
    m.position.z = -.17; g.add(m);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r + .06, .07, 8, 40), M.stoneWet);
    ring.position.set(0, r + .12, .2); g.add(ring);
    const cap = makeRoof(w + .4, .8, .4, .1, .15); cap.position.y = h; g.add(cap);
    return g;
  }
  function railing(len, alongX) {
    const g = new THREE.Group(); const n = Math.max(2, Math.round(len / 1.5));
    for (let i = 0; i <= n; i++) {
      const t = -len / 2 + len * i / n;
      const p = box(.12, .82, .12, M.stoneWet, alongX ? t : 0, .41, alongX ? 0 : t); g.add(p);
    }
    [.78, .42].forEach(y => g.add(box(alongX ? len : .09, .08, alongX ? .09 : len, M.stoneWet, 0, y, 0)));
    return g;
  }
  /* Wood plank with grain running along its length (seat boards, rails, aprons). */
  function seatPlank(w, h, d, mat, x, y, z) {
    const geometry = chamferedBox(w, h, d);
    const p = geometry.attributes.position, n = geometry.attributes.normal, uv = geometry.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const u = (Math.abs(n.getX(i)) > .5 ? p.getZ(i) + z : p.getX(i) + x) / .5;
      const v = (Math.abs(n.getY(i)) > .5 ? p.getZ(i) + z : p.getY(i) + y) / 3;
      uv.setXY(i, v * 6, u / 3);
    }
    const m = new THREE.Mesh(geometry, mat); m.position.set(x, y, z); return m;
  }
  /* 美人靠 / 吴王靠: the bench-railing of a Jiangnan pavilion — plank seat on legs,
     back posts leaning outward carrying a tilted top rail, board seams and wear. */
  function benchRun(len) {
    const g = new THREE.Group();
    const n = Math.max(2, Math.round(len / 1.25)), lean = .25, seatY = .44, tilt = Math.atan(lean);
    for (let i = 0; i <= n; i++) {
      const x = -len / 2 + len * i / n;
      g.add(box(.12, seatY + .02, .12, M.woodFrame, x, (seatY + .02) / 2, -.14));
      const ph = .98, post = box(.11, ph, .11, M.woodFrame, x, ph / 2 - .02, .06 + lean * ph / 2);
      post.rotation.x = tilt; g.add(post);
    }
    /* slender leaning balusters between seat and rail — the signature of 美人靠 */
    const k = Math.max(3, Math.round(len / .36));
    for (let i = 1; i < k; i++) {
      const x = -len / 2 + len * i / k;
      const sp = new THREE.Mesh(new THREE.CylinderGeometry(.017, .021, .4, 6), M.woodFrame);
      sp.position.set(x, .68, .06 + lean * .68); sp.rotation.x = tilt; g.add(sp);
    }
    /* one wide seat board per bay, like a real bench plank — not decking strips */
    const m = Math.max(1, Math.round(len / 1.15)), seg = len / m;
    const seatMats = [M.woodSeat, M.woodSeat2, M.woodSeat3, M.woodSeat4];
    for (let j = 0; j < m; j++) {
      const pl = seatPlank(seg - .025, .06, .42, seatMats[Math.min(3, Math.floor(J.rr(0, 4)))],
        -len / 2 + seg * (j + .5), seatY + .03 + J.rr(-.004, .004), 0);
      pl.rotation.y = J.rr(-.005, .005); pl.rotation.z = J.rr(-.003, .003);
      pl.scale.y = J.rr(.94, 1.06); g.add(pl);
    }
    g.add(seatPlank(len, .13, .04, M.woodSeat2, 0, seatY - .06, .16));
    g.add(seatPlank(len, .11, .035, M.woodFrame, 0, seatY - .05, -.2));
    const top = seatPlank(len + .06, .14, .16, M.woodSeat, 0, .95, .06 + lean * .95);
    top.rotation.x = tilt; g.add(top);
    /* rounded armrest cap catches the sky light like worn, rain-damp wood */
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, len + .06, 10), M.woodSeat);
    cap.rotation.z = Math.PI / 2; cap.position.set(0, 1.02, .06 + lean * .95); g.add(cap);
    const mid = seatPlank(len, .09, .06, M.woodFrame, 0, .7, .06 + lean * .7);
    mid.rotation.x = tilt; g.add(mid);
    return g;
  }
  function bridge(len) {
    const g = new THREE.Group();
    g.add(box(len, .22, 2.3, M.stoneWet, 0, .52, 0));
    g.add(box(len, .3, 2.5, M.stone, 0, .3, 0));
    [-1.05, 1.05].forEach(z => { const r = railing(len - .4, true); r.position.set(0, .62, z); g.add(r); });
    for (let i = -1; i <= 1; i++) g.add(box(.5, .6, 2.4, M.stone, i * len / 3, .12, 0));
    return g;
  }
  function pavilion(s) {
    const g = new THREE.Group();
    g.add(box(s * 2.5, .5, s * 2.5, M.stone, 0, .25, 0));
    const ch = 2.7;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(p => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(.14, .16, ch, 8), M.wood);
      c.position.set(p[0] * s, .5 + ch / 2, p[1] * s); g.add(c);
    });
    [[0, s - .12, 0], [s - .12, 0, Math.PI / 2], [-(s - .12), 0, -Math.PI / 2]].forEach(([x, z, ry]) => {
      const b = benchRun(s * 2 - .3); b.position.set(x, .5, z); b.rotation.y = ry; g.add(b);
    });
    [-1, 1].forEach(side => {
      const b = benchRun(s - .7); b.position.set(side * (s + .7) / 2, .5, -(s - .12)); b.rotation.y = Math.PI; g.add(b);
    });
    [[-s, -s], [s, -s], [-s, s], [s, s]].forEach(([x, z]) => {
      g.add(timberBetween([x, 2.5, z], [x - Math.sign(x) * .55, 3.08, z], .06));
      g.add(timberBetween([x, 2.5, z], [x, 3.08, z - Math.sign(z) * .55], .06));
    });
    const r1 = makeRoof(s * 2.7, s * 2.7, s * .83, s * .18, .5, true, .3); r1.position.y = .5 + ch; g.add(r1);
    [[0, -s, 0], [0, s, 0], [-s, 0, 1], [s, 0, 1]].forEach(b => {
      g.add(box(b[2] ? .18 : s * 2.15, .22, b[2] ? s * 2.15 : .18, M.wood, b[0], .5 + ch - .1, b[1]));
    });
    const drumWidth = s * .81 + .3, drumBottom = .5 + ch + s * .5, drumTop = .5 + ch + s * .96;
    for (const x of [-drumWidth / 2, drumWidth / 2]) for (const z of [-drumWidth / 2, drumWidth / 2]) {
      g.add(box(.13, drumTop - drumBottom + .16, .13, M.wood, x, (drumTop + drumBottom) / 2 - .04, z));
    }
    for (let side = 0; side < 4; side++) {
      const face = new THREE.Group(); face.rotation.y = side * Math.PI / 2;
      face.add(box(drumWidth + .15, .14, .17, M.wood, 0, drumTop - .07, drumWidth / 2));
      face.add(box(drumWidth + .18, .15, .22, M.tile, 0, drumBottom + .025, drumWidth / 2));
      const window = lattice(drumWidth - .22, drumTop - drumBottom - .22);
      window.position.set(0, (drumTop + drumBottom) / 2, drumWidth / 2); face.add(window); g.add(face);
    }
    const r2 = makeRoof(s * 1.7, s * 1.7, s * .7, s * .16, .35, true); r2.position.y = drumTop; g.add(r2);
    const fin = new THREE.Mesh(new THREE.SphereGeometry(.13, 12, 8), M.gold);
    fin.position.y = drumTop + s * .7 + .13; g.add(fin);
    return g;
  }
  function corridor(len) {
    const g = new THREE.Group(); const n = Math.round(len / 2.4);
    for (let i = 0; i <= n; i++) {
      const x = -len / 2 + len * i / n;
      [-1, 1].forEach(s => {
        const c = new THREE.Mesh(new THREE.CylinderGeometry(.09, .11, 2.5, 8), M.wood);
        c.position.set(x, 1.25, s * 1.0); g.add(c);
      });
      g.add(box(.16, .16, 2.1, M.wood, x, 2.42, 0));
    }
    g.add(box(len, .16, .16, M.wood, 0, 2.45, 0));
    const r = makeRoof(len + .8, 2.6, 1.0, .22, .4); r.position.y = 2.5; g.add(r);
    const rl = railing(len, true); rl.position.set(0, 0, 1.0); g.add(rl);
    g.add(box(len, .16, 2.4, M.stoneWet, 0, .08, 0));
    return g;
  }
  function paifang() {
    const g = new THREE.Group();
    const xs = [-4.6, -1.6, 1.6, 4.6];
    xs.forEach((x, i) => {
      const h = (i === 1 || i === 2) ? 6.4 : 5.4;
      g.add(box(.42, h, .42, M.stone, x, h / 2, 0));
      g.add(box(.7, .3, .7, M.stone, x, .15, 0));
    });
    g.add(box(10.0, .5, .5, M.stone, 0, 4.7, 0));
    g.add(box(3.6, .45, .5, M.stone, 0, 5.8, 0));
    g.add(box(10.0, .3, .46, M.stone, 0, 5.15, 0));
    const rc = makeRoof(4.2, 1.1, .8, .45, .3); rc.position.y = 6.05; g.add(rc);
    [-3.1, 3.1].forEach(x => { const r = makeRoof(3.4, 1.0, .6, .35, .25); r.position.set(x, 5.0, 0); g.add(r); });
    const plaque = surfaceLoader.load('textures/shuitian-foguo.png');
    plaque.encoding = THREE.sRGBEncoding; plaque.anisotropy = 4;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(2.6, .8), new THREE.MeshBasicMaterial({ map: plaque }));
    pl.position.set(0, 5.45, .28); g.add(pl);
    return g;
  }
  function pagoda() {
    const g = new THREE.Group(); g.name = '八角九层佛塔';
    const wood = [], dark = [], pans = [], covers = [];
    const rp = [], ru = [], ri = [];
    const item = new THREE.Object3D(), axis = new THREE.Vector3(), down = new THREE.Vector3(), normal = new THREE.Vector3(), basis = new THREE.Matrix4();
    const c = Math.cos(Math.PI / 8), s = Math.sin(Math.PI / 8), rnd = J.mulberry(711);
    function bar(target, x, y, z, w, h, d, a) {
      item.position.set(x * Math.cos(a) + z * Math.sin(a), y, z * Math.cos(a) - x * Math.sin(a));
      item.rotation.set(0, a, 0); item.scale.set(w, h, d); item.updateMatrix(); target.push(item.matrix.clone());
    }
    function octagon(radius, height, y, material) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 8, 1, false, Math.PI / 8), material);
      m.position.y = y; g.add(m);
    }
    octagon(9.0, .48, .24, M.stone);
    octagon(8.5, .52, .74, M.stone);
    octagon(7.9, .9, 1.45, M.stone);
    octagon(8.15, .22, 2.01, M.stone);
    for (let k = 0; k < 6; k++) g.add(box(4.1, .18 * (k + 1), .43, M.stone, 0, .09 * (k + 1), 9.8 - k * .4));
    for (let level = 0; level < 9; level++) {
      const radius = 6 * Math.pow(.94, level), width = 2 * radius * s, y = 2.16 + level * 3.62;
      const height = level === 0 ? 2.85 : 2.55, openingWidth = Math.min(1.4, width * .36), oh = level === 0 ? 2.3 : 1.75;
      octagon(radius + .82, .18, y, M.stone);
      const wall = new THREE.Shape();
      wall.moveTo(-width / 2, 0); wall.lineTo(width / 2, 0); wall.lineTo(width / 2, height); wall.lineTo(-width / 2, height); wall.closePath();
      const hole = new THREE.Path(), sill = level === 0 ? .05 : .28;
      hole.moveTo(-openingWidth / 2, sill); hole.lineTo(-openingWidth / 2, sill + oh);
      hole.lineTo(openingWidth / 2, sill + oh); hole.lineTo(openingWidth / 2, sill); hole.closePath(); wall.holes.push(hole);
      const walls = new THREE.InstancedMesh(plasterGeometry(wall, .3, height), M.wall, 8);
      for (let face = 0; face < 8; face++) {
        const a = face * Math.PI / 4, z = radius * c, railZ = (radius + .72) * c, railW = (radius + .72) * s * 2;
        item.position.set((z - .3) * Math.sin(a), y, (z - .3) * Math.cos(a)); item.rotation.set(0, a, 0); item.scale.setScalar(1); item.updateMatrix(); walls.setMatrixAt(face, item.matrix);
        bar(dark, 0, y + sill + oh / 2, z - .25, openingWidth, oh, .06, a);
        for (const x of [-openingWidth / 2, openingWidth / 2]) bar(wood, x, y + sill + oh / 2, z - .08, .1, oh + .12, .12, a);
        for (const yy of [sill, sill + oh]) bar(wood, 0, y + yy, z - .07, openingWidth + .18, .12, .14, a);
        if (level > 0) {
          for (const x of [-.3, 0, .3]) bar(wood, x * openingWidth, y + sill + oh / 2, z - .12, .042, oh, .06, a);
          for (const yy of [.55, 1.1]) bar(wood, 0, y + sill + yy, z - .1, openingWidth, .05, .06, a);
        }
        for (const x of [-width / 2, width / 2]) bar(wood, x, y + height / 2, z, .2, height, .22, a);
        bar(wood, 0, y + height - .12, railZ, railW, .24, .22, a);
        for (const x of [-railW / 2 + .12, railW / 2 - .12]) bar(wood, x, y + height / 2, railZ, .16, height, .16, a);
        if (level > 0 || face !== 0) {
          for (const yy of [.28, .86]) bar(wood, 0, y + yy, railZ, railW, .11, .13, a);
          const posts = Math.ceil(railW / .48);
          for (let k = 0; k <= posts; k++) bar(wood, -railW / 2 + k * railW / posts, y + .49, railZ, .07, .87, .07, a);
        }
        for (const x of [-width * .34, 0, width * .34]) for (let step = 0; step < 3; step++) {
          bar(wood, x, y + height - .37 + step * .14, railZ + step * .1, .27 + step * .19, .12, .3 + step * .24, a);
        }
      }
      g.add(walls);
      const outer = radius + 1.62, inner = level === 8 ? 0 : radius * .89, rise = level === 8 ? 3.6 : 1.35;
      const roofY = y + height, rows = Math.ceil((outer - inner + rise * .5) / (J.lowPower ? .43 : .32));
      for (let face = 0; face < 8; face++) {
        const a = face * Math.PI / 4;
        function point(u, t) {
          const r = J.lerp(inner, outer, t), x = u * r * s, z = r * c;
          return new THREE.Vector3(x * Math.cos(a) + z * Math.sin(a), roofY + rise * Math.pow(1 - t, 1.4) + .42 * Math.pow(t, 3) * Math.pow(Math.abs(u), 5), z * Math.cos(a) - x * Math.sin(a));
        }
        const cols = 18, segments = 14, start = rp.length / 3;
        for (let j = 0; j <= segments; j++) for (let k = 0; k <= cols; k++) {
          const p = point(k / cols * 2 - 1, j / segments); rp.push(p.x, p.y - .035, p.z); ru.push(k / cols, j / segments);
        }
        for (let j = 0; j < segments; j++) for (let k = 0; k < cols; k++) {
          const v = start + j * (cols + 1) + k; ri.push(v, v + cols + 1, v + 1, v + 1, v + cols + 1, v + cols + 2);
        }
        for (let j = 0; j < rows; j++) {
          const t0 = j / rows, t1 = Math.min(1, (j + 1.28) / rows), t = (t0 + t1) / 2;
          const span = J.lerp(inner, outer, t0) * s, pitch = J.lowPower ? .37 : .27;
          const count = Math.max(1, Math.floor(span * 2 / pitch));
          for (let k = 0; k < count; k++) for (const cover of [false, true]) {
            const x = (k - (count - 1) / 2 + (cover ? .5 : 0)) * pitch;
            if (Math.abs(x) + pitch * .5 > span) continue;
            const A = point(x / (J.lerp(inner, outer, t0) * s), t0), B = point(x / (J.lerp(inner, outer, t1) * s), t1);
            const p = A.clone().lerp(B, .5);
            axis.set(Math.cos(a), 0, -Math.sin(a)); down.copy(B).sub(A); const length = down.length(); down.normalize(); normal.crossVectors(down, axis).normalize();
            basis.makeBasis(axis, normal, down); item.quaternion.setFromRotationMatrix(basis); item.position.copy(p).addScaledVector(normal, cover ? .065 : .05);
            item.scale.set(cover ? .064 : pitch * .52, 1, length); item.updateMatrix();
            (cover ? covers : pans).push({ matrix: item.matrix.clone(), shade: .82 + rnd() * .18 });
          }
        }
        const tip = point(1, 1), lower = point(1, .12);
        const ridge = new THREE.CatmullRomCurve3([lower, point(1, .45), point(1, .78), tip]);
        g.add(new THREE.Mesh(new THREE.TubeGeometry(ridge, 12, .07, 5, false), M.roofBed));
        bar(wood, 0, roofY - .15, outer * c - .12, outer * s * 2, .18, .22, a);
        for (let k = 0; k < 9; k++) bar(wood, (k / 8 * 2 - 1) * outer * s * .92, roofY - .16, outer * c - .38, .08, .12, .8, a);
      }
    }
    const deck = new THREE.BufferGeometry(); deck.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); deck.setAttribute('uv', new THREE.Float32BufferAttribute(ru, 2)); deck.setIndex(ri); deck.computeVertexNormals(); g.add(new THREE.Mesh(deck, M.roofBed));
    const boxes = new THREE.BoxGeometry(1, 1, 1);
    [[wood, M.wood], [dark, M.ink]].forEach(([matrices, material]) => {
      const mesh = new THREE.InstancedMesh(boxes, material, matrices.length); matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix)); g.add(mesh);
    });
    [[pans, panTileGeometry], [covers, coverTileGeometry]].forEach(([tiles, geometry]) => {
      const mesh = new THREE.InstancedMesh(geometry, M.tile, tiles.length), color = new THREE.Color();
      tiles.forEach((tile, i) => { mesh.setMatrixAt(i, tile.matrix); mesh.setColorAt(i, color.setRGB(tile.shade, tile.shade, tile.shade)); }); g.add(mesh);
    });
    const top = 2.16 + 8 * 3.62 + 2.55 + 3.6;
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(.14, .3, 3.3, 12), M.ink); finial.position.y = top + 1.6; g.add(finial);
    for (let k = 0; k < 7; k++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.53 - k * .047, .055, 5, 16), M.ink); ring.rotation.x = Math.PI / 2; ring.position.y = top + .3 + k * .3; g.add(ring);
    }
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(.19, 10, 8), M.gold); pearl.position.y = top + 3.3; g.add(pearl);
    return g;
  }
  function hall() {
    const g = new THREE.Group();
    g.add(box(10, .6, 20, M.stoneWet, 0, .3, 0));
    const ch = 4.0;
    [-3.6, 3.6].forEach(x => [-8, 0, 8].forEach(z => {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(.16, .19, ch, 10), M.wood);
      c.position.set(x, .6 + ch / 2, z); g.add(c);
    }));
    [-9.8, 9.8].forEach(z => {
      [-3.4, 3.4].forEach(x => g.add(box(3.2, ch, .4, M.wall, x, .6 + ch / 2, z)));
      g.add(box(3.6, .5, .4, M.wall, 0, 4.35, z));
      [-1.8, 1.8].forEach(x => g.add(box(.15, 3.5, .48, M.wood, x, 2.35, z)));
      g.add(box(3.75, .16, .48, M.wood, 0, 4.02, z));
    });
    [-8, 0, 8].forEach(z => {
      g.add(box(7.55, .25, .22, M.wood, 0, 4.46, z));
      const v = Math.abs(z) / 11.45, roofY = 4.6 + 2.3 * Math.pow(1 - v, 1.45) - .15;
      g.add(box(.18, roofY - 4.5, .18, M.wood, 0, (roofY + 4.5) / 2, z));
    });
    [-3.6, 3.6].forEach(x => g.add(box(.18, .22, 19, M.wood, x, 4.46, 0)));
    const r = makeRoof(11.4, 21.5, 2.3, .55, .7); r.position.y = .6 + ch; g.add(r);
    const up = verticalTextTex('一院烟雨一院梦', 128, 1024, '#d8b45a', '#10181a', '86px KaiTi, STKaiti, SimSun, serif');
    const dn = verticalTextTex('满城水色满城诗', 128, 1024, '#d8b45a', '#10181a', '86px KaiTi, STKaiti, SimSun, serif');
    [[-2.5, up], [2.5, dn]].forEach(c => {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(.62, 3.5), new THREE.MeshStandardMaterial({ map: c[1], roughness: .6 }));
      b.position.set(c[0], 2.5, -9.72); g.add(b);
    });
    const pq = new THREE.Mesh(new THREE.PlaneGeometry(2.8, .88), new THREE.MeshStandardMaterial({ map: plaqueTex('听雨'), roughness: .6 }));
    pq.position.set(0, 4.15, -9.72); g.add(pq);
    return g;
  }

  /* ---------- trees & instanced leaves ---------- */
  const leafSlots = [];
  /* Shared wind field: uWind = slider 0..1, uGust = live gust envelope computed per frame. */
  const windUniforms = { uTime: { value: 0 }, uWind: { value: .3 }, uGust: { value: 1 } };
  function tree(x, z, s, lean, groundY = .42) {
    const baseY = groundY - .16;
    const g = new THREE.Group(); g.name = 'Tree'; g.position.set(x, baseY, z);
    const positions = [], uvs = [], indices = [], trunk = [new THREE.Vector3()];
    const radial = new THREE.Vector3(); let angle = lean;
    function limb(points, startRadius, endRadius, segments, rooted = false) {
      const curve = new THREE.CatmullRomCurve3(points), frames = curve.computeFrenetFrames(segments, false), base = positions.length / 3, sides = rooted ? 16 : 8;
      const length = curve.getLength();
      for (let i = 0; i <= segments; i++) {
        const t = i / segments, p = curve.getPoint(t), flare = rooted ? Math.exp(-p.y / (s * .22)) : 0;
        const radius = J.lerp(startRadius, endRadius, Math.pow(t, .85)) + s * .14 * flare;
        for (let k = 0; k <= sides; k++) {
          const a = k / sides * Math.PI * 2, r = radius * (1 + .055 * Math.sin(a * 3 + t * 4) + flare * .12 * Math.cos(a * 5));
          radial.copy(frames.normals[i]).multiplyScalar(Math.cos(a) * r).addScaledVector(frames.binormals[i], Math.sin(a) * r).add(p);
          positions.push(radial.x, radial.y, radial.z); uvs.push(k / sides * 2, t * length / 2);
        }
      }
      for (let i = 0; i < segments; i++) for (let k = 0; k < sides; k++) {
        const a = base + i * (sides + 1) + k; indices.push(a, a + 1, a + sides + 1, a + 1, a + sides + 2, a + sides + 1);
      }
    }
    for (let i = 0; i < 5; i++) {
      const len = s * (1.22 - i * .13), prev = trunk[trunk.length - 1];
      trunk.push(prev.clone().add(new THREE.Vector3(Math.sin(angle) * len, Math.cos(angle) * len, J.rr(-.12, .12) * s))); angle += J.rr(-.12, .18);
    }
    limb(trunk, s * .25, s * .018, 24, true);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + J.rr(-.16, .16), spread = s * J.rr(.52, .60);
      limb([
        new THREE.Vector3(Math.cos(a) * s * .16, s * .22, Math.sin(a) * s * .16),
        new THREE.Vector3(Math.cos(a + .12) * spread * .68, .19, Math.sin(a + .12) * spread * .68),
        new THREE.Vector3(Math.cos(a) * spread, .065, Math.sin(a) * spread)
      ], s * .10, .004, 7);
    }
    const soil = new THREE.CircleGeometry(s * .62, 32); soil.rotateX(-Math.PI / 2);
    const soilPosition = soil.attributes.position;
    for (let i = 0; i < soilPosition.count; i++) {
      const px = soilPosition.getX(i), pz = soilPosition.getZ(i);
      soilPosition.setY(i, .115 + .018 * Math.sin(px * 8) * Math.sin(pz * 7));
    }
    soil.computeVertexNormals(); g.add(new THREE.Mesh(soil, M.soil));
    const trunkCurve = new THREE.CatmullRomCurve3(trunk);
    for (let i = 0; i < 15; i++) {
      const t = .38 + .57 * i / 14, origin = trunkCurve.getPoint(t);
      const a = i * 2.39996 + J.rr(-.32, .32), length = s * 1.55 * Math.sqrt(1 - Math.pow((t - .61) / .43, 2)) * J.rr(.85, 1.15);
      const end = origin.clone().add(new THREE.Vector3(Math.cos(a) * length, s * J.rr(.35, 1.0), Math.sin(a) * length));
      const mid = origin.clone().lerp(end, .5); mid.y += s * .12;
      const branch = new THREE.CatmullRomCurve3([origin, mid, end]);
      limb(branch.points, s * (.076 - t * .045), s * .004, 7);
      for (let k = 0; k < 7; k++) {
        const fork = branch.getPoint(.26 + k * .115), turn = a + (k % 2 ? 1 : -1) * J.rr(.65, 1.3);
        const tip = fork.clone().add(new THREE.Vector3(Math.cos(turn) * s * J.rr(.28, .55), s * J.rr(.12, .45), Math.sin(turn) * s * J.rr(.28, .55)));
        const middle = fork.clone().lerp(tip, .5).add(new THREE.Vector3(0, s * .09, 0));
        limb([fork, middle, tip], s * .014, s * .0015, 4);
        leafSlots.push({ curve: new THREE.CatmullRomCurve3([fork, middle, tip].map(p => p.clone().add(new THREE.Vector3(x, baseY, z)))), angle: turn, scale: s });
      }
    }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geometry.setIndex(indices); geometry.computeVertexNormals(); g.add(new THREE.Mesh(geometry, M.bark));
    return g;
  }
  function buildLeaves(max) {
    const geo = new THREE.BufferGeometry(), positions = [], uv = [], indices = [];
    const profile = [[0, .0012], [.1, .0012], [.24, .031], [.4, .055], [.57, .059], [.73, .044], [.9, .02], [1, .0003]];
    profile.forEach(([t, width], row) => {
      for (let k = -1; k <= 1; k++) {
        const fold = Math.sin(t * Math.PI);
        positions.push(t * .27, k * width, fold * (.022 - Math.abs(k) * .017) - .016 * t * t + k * .006 * t);
        uv.push(t, (k + 1) / 2);
      }
      if (row < profile.length - 1) for (let k = 0; k < 2; k++) {
        const a = row * 3 + k; indices.push(a, a + 3, a + 1, a + 1, a + 3, a + 4);
      }
    });
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(indices); geo.computeVertexNormals();
    const occlusion = new Float32Array(max), uniforms = windUniforms;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, side: THREE.DoubleSide, roughness: .82, envMapIntensity: .28 });
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float aOcclusion; uniform float uTime,uWind,uGust; varying float vLeafShade; varying vec2 vLeafUv;').replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vLeafShade = aOcclusion; vLeafUv = uv;
        float phase = instanceMatrix[3].x*.37 + instanceMatrix[3].z*.29;
        float cluster = floor(instanceMatrix[3].x*.45)*1.7 + floor(instanceMatrix[3].z*.45)*2.3;
        float w = clamp(uWind, 0., 1.);
        float gust = uGust;
        float tip = uv.x*uv.x;
        /* whole branch sways in slow gusts — amplitude grows with wind squared */
        float swayA = .010 + w*w*.115;
        transformed.z += sin(uTime*.9 + cluster)*swayA*gust*tip;
        transformed.z += cos(uTime*.63 + cluster*1.31)*(.005 + w*w*.055)*gust*uv.x;
        transformed.y += sin(uTime*.77 + cluster*.73)*(.004 + w*w*.06)*gust*tip;
        /* leaf bends downwind around its stem, deeper as wind rises */
        float bend = w*gust*(.045 + .10*w);
        transformed.z += bend*tip*(.62 + .38*sin(uTime*1.35 + phase));
        transformed.y -= bend*tip*.30;
        transformed.x -= bend*tip*.22;
        /* fast flutter rides on top — only strong wind makes leaves tremble hard */
        float fl = w*w*.030 + .0016;
        transformed.z += sin(uTime*(5.5 + w*8.) + phase*3.1 + uv.x*9.)*fl*gust*uv.x;
        transformed.y += cos(uTime*(6.3 + w*7.) + phase*2.3 + uv.x*7.)*(w*w*.017 + .001)*gust*uv.x;
      `);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLeafShade; varying vec2 vLeafUv;').replace('#include <color_fragment>', `
        #include <color_fragment>
        float midrib = 1.-smoothstep(.009,.027,abs(vLeafUv.y-.5));
        float veins = pow(max(0.,cos((vLeafUv.x*7.-abs(vLeafUv.y-.5)*1.8)*6.283)),24.);
        diffuseColor.rgb *= vLeafShade*(1.+midrib*.12+veins*.045);
        if(vLeafUv.x<.12) diffuseColor.rgb = vec3(.12,.105,.045);
      `).replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb*(gl_FrontFacing ? .08 : .22);
      `);
    };
    const mesh = new THREE.InstancedMesh(geo, mat, max), dummy = new THREE.Object3D(), col = new THREE.Color();
    const greens = [J.P.leafA, J.P.leafB, J.P.leafC, J.P.leafD];
    const xAxis = new THREE.Vector3(), yAxis = new THREE.Vector3(), zAxis = new THREE.Vector3(), basis = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < max; i++) {
      const slot = leafSlots[Math.floor(J.rnd() * leafSlots.length)], t = J.rr(.12, 1);
      dummy.position.copy(slot.curve.getPoint(t));
      const angle = slot.angle + (i % 2 ? 1 : -1) * J.rr(.6, 1.4);
      xAxis.set(Math.cos(angle), J.rr(-.45, .35), Math.sin(angle)).normalize();
      yAxis.crossVectors(up, xAxis).normalize(); zAxis.crossVectors(xAxis, yAxis).normalize();
      basis.makeBasis(xAxis, yAxis, zAxis); dummy.quaternion.setFromRotationMatrix(basis); dummy.rotateX(J.rr(-.65, .65));
      const scale = J.rr(.82, 1.45) * (J.lowPower ? 1.25 : 1); dummy.scale.set(scale, scale, scale);
      occlusion[i] = .76 + .24 * t;
      dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      col.copy(greens[J.rnd() < .45 ? 0 : J.rnd() < .85 ? 1 : 2]).offsetHSL(J.rr(-.015, .015), J.rr(-.03, .03), J.rr(-.025, .04)); mesh.setColorAt(i, col);
    }
    geo.setAttribute('aOcclusion', new THREE.InstancedBufferAttribute(occlusion, 1));
    mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; mesh.frustumCulled = false;
    return { mesh, uniforms };
  }
  J.recolorLeaves = function (leaves) {
    const greens = [J.P.leafA, J.P.leafB, J.P.leafC, J.P.leafD]; const col = new THREE.Color();
    for (let i = 0; i < leaves.mesh.count; i++) {
      const g = greens[J.rnd() < .5 ? 0 : J.rnd() < .85 ? 1 : J.rnd() < .97 ? 2 : 3];
      col.copy(g).offsetHSL(J.rr(-.03, .03), J.rr(-.08, .08), J.rr(-.06, .08));
      leaves.mesh.setColorAt(i, col);
    }
    leaves.mesh.instanceColor.needsUpdate = true;
  };

  function rockHash(x, y, z) {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function rockNoise(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const fx = x - ix, fy = y - iy, fz = z - iz;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
    const n = (a, b, c) => rockHash(ix + a, iy + b, iz + c);
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(n(0, 0, 0), n(1, 0, 0), u), l(n(0, 1, 0), n(1, 1, 0), u), v),
      l(l(n(0, 0, 1), n(1, 0, 1), u), l(n(0, 1, 1), n(1, 1, 1), u), v), w);
  }
  function rockFbm(x, y, z, oct) {
    let a = .5, f = 1, sum = 0;
    for (let i = 0; i < oct; i++) { sum += a * rockNoise(x * f, y * f, z * f); f *= 2.03; a *= .5; }
    return sum;
  }
  function rocks(x, z, n, s) {
    const g = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const r = s * J.rr(.5, 1.2);
      const geo = new THREE.SphereGeometry(r, 30, 24);
      const p = geo.attributes.position, col = [];
      const ox = J.rr(0, 40), oy = J.rr(0, 40), oz = J.rr(0, 40);
      const stretch = J.rr(.95, 1.55), narrow = J.rr(.72, 1);
      const pits = [];
      for (let k = 0; k < 4; k++) {
        const pa = J.rr(0, Math.PI * 2), py = J.rr(-.7, .9), pl = Math.hypot(Math.cos(pa), py, Math.sin(pa));
        pits.push({ x: Math.cos(pa) / pl, y: py / pl, z: Math.sin(pa) / pl, s: J.rr(.12, .3), d: J.rr(.12, .32) });
      }
      for (let v = 0; v < p.count; v++) {
        const x0 = p.getX(v), y0 = p.getY(v), z0 = p.getZ(v);
        const nx = x0 / r, ny = y0 / r, nz = z0 / r;
        // 皱: ridged fbm folds + broad form + fine grain
        const f1 = rockFbm(nx * 1.5 + ox, ny * 1.5 + oy, nz * 1.5 + oz, 2) * 2 - 1;
        const rg = 1 - Math.abs(rockFbm(nx * 3.1 + ox, ny * 3.1 + oy, nz * 3.1 + oz, 2) * 2 - 1);
        const fine = rockFbm(nx * 7.3 + ox, ny * 7.3 + oy, nz * 7.3 + oz, 2) * 2 - 1;
        let disp = .34 * f1 + .22 * (rg * 2 - 1) + .06 * fine;
        // 漏: sunken pits
        let pit = 0;
        for (const q of pits) {
          const d = 1 - (nx * q.x + ny * q.y + nz * q.z);
          pit += q.d * Math.exp(-(d * d) / (q.s * q.s));
        }
        disp -= pit;
        const f = 1 + disp;
        const y = y0 * f * stretch;
        p.setXYZ(v, x0 * f * narrow, y, z0 * f * narrow);
        // damp base darkening, crevice occlusion, mineral mottle, moss in damp folds
        const wet = Math.max(0, Math.min(1, (y / r + .55) / 1.1));
        const crease = Math.min(1, rg * .8 + pit * 2.4);
        const mottle = rockFbm(nx * 2.2 + oy, ny * 2.2 + oz, nz * 2.2 + ox, 2) - .5;
        let shade = (.6 + .36 * Math.min(1, wet * 1.4)) * (1 - crease * .3) + mottle * .1;
        const moss = Math.max(0, ny * .5 + .5) * Math.max(0, crease - .35) * .85;
        col.push(shade * (1 - moss * .2), shade * (1 + moss * .12), shade * (1 - moss * .26));
      }
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, M.rock);
      m.position.set(x + J.rr(-2, 2), .35 + s * .3, z + J.rr(-1.6, 1.6));
      m.rotation.set(J.rr(-.35, .35), J.rr(0, 6.28), J.rr(-.3, .3));
      m.updateMatrixWorld();
      m.position.y -= new THREE.Box3().setFromObject(m).min.y + .16;
      g.add(m);
    }
    return g;
  }

  /* ---------- lanterns ---------- */
  const lanterns = [];
  function lantern(x, y, z, withLight, drop = .5) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, drop, 5), M.wood); cord.position.y = .2 + drop / 2; g.add(cord);
    const bodyMat = new THREE.MeshStandardMaterial({ color: C('#a94727'), emissive: C('#ffb86b'), emissiveIntensity: .18, roughness: .88 });
    bodyMat.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLanternPosition;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLanternPosition = position;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLanternPosition;').replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        float facing = max(0.,dot(normal,normalize(vViewPosition)));
        float latitude = exp(-pow((vLanternPosition.y-.018)/.155,2.));
        float ribAngle = atan(vLanternPosition.x,vLanternPosition.z)*16.;
        float ribCover = smoothstep(.94,.995,cos(ribAngle));
        float transmission = (.16+.84*pow(facing,.65))*(.28+.72*latitude)*(1.-ribCover*.36);
        totalEmissiveRadiance *= transmission;
      `);
    };
    const profile = [[.092, -.205], [.17, -.16], [.237, -.08], [.252, 0], [.237, .08], [.17, .16], [.092, .205]];
    const profileCurve = new THREE.CatmullRomCurve3(profile.map(([r, h]) => new THREE.Vector3(r, h, 0)));
    const shell = new THREE.LatheGeometry(profileCurve.getPoints(32).map(p => new THREE.Vector2(p.x, p.y)), 96);
    const shellPositions = shell.attributes.position;
    for (let i = 0; i < shellPositions.count; i++) {
      const x = shellPositions.getX(i), y = shellPositions.getY(i), z = shellPositions.getZ(i), r = Math.hypot(x, z);
      const fold = .0018*(1-Math.cos(Math.atan2(x, z)*16))*Math.pow(Math.cos(y/.205*Math.PI/2),2);
      shellPositions.setXYZ(i, x*(1-fold/r), y, z*(1-fold/r));
    }
    shell.computeVertexNormals();
    const body = new THREE.Mesh(shell, bodyMat); g.add(body);
    const ribCurve = new THREE.CatmullRomCurve3(profile.map(([r, h]) => new THREE.Vector3(0, h, r + .0008)));
    const ribMaterial = new THREE.MeshStandardMaterial({ color: C('#92542e'), emissive: C('#71341b'), emissiveIntensity: .08, roughness: .94 });
    const ribs = new THREE.InstancedMesh(new THREE.TubeGeometry(ribCurve, 32, .0011, 4, false), ribMaterial, 16), rib = new THREE.Object3D();
    for (let i = 0; i < 16; i++) { rib.rotation.y = i * Math.PI / 8; rib.updateMatrix(); ribs.setMatrixAt(i, rib.matrix); } g.add(ribs);
    const capT = new THREE.Mesh(new THREE.CylinderGeometry(.1, .13, .07, 8), M.wood); capT.position.y = .2; g.add(capT);
    const capB = new THREE.Mesh(new THREE.CylinderGeometry(.13, .1, .07, 8), M.wood); capB.position.y = -.2; g.add(capB);
    const tasselMaterial = new THREE.MeshStandardMaterial({ color: C('#752b21'), roughness: .96 });
    const knot = new THREE.Mesh(new THREE.SphereGeometry(.022, 8, 6), tasselMaterial); knot.position.y = -.255; knot.scale.y = 1.4; g.add(knot);
    const threads = new THREE.InstancedMesh(new THREE.CylinderGeometry(.002, .0014, .19, 4), tasselMaterial, 14), thread = new THREE.Object3D();
    for (let i = 0; i < 14; i++) { const a = i * 2.39996; thread.position.set(Math.cos(a) * .013, -.36 + J.rr(-.012, .008), Math.sin(a) * .013); thread.rotation.set(Math.sin(a) * .05, 0, Math.cos(a) * .05); thread.updateMatrix(); threads.setMatrixAt(i, thread.matrix); } g.add(threads);
    const corona = new THREE.Sprite(new THREE.SpriteMaterial({
      map: radialTex(128, [[0, 'rgba(255,196,120,.95)'], [.35, 'rgba(255,170,80,.4)'], [1, 'rgba(255,160,70,0)']]),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, opacity: .5
    }));
    corona.scale.set(.72, .72, 1); g.add(corona);
    let light = null;
    if (withLight) { light = new THREE.PointLight(J.P.amber, .6, 10, 2); light.position.y = 0; g.add(light); }
    lanterns.push({ g, bodyMat, light, corona, phase: J.rr(0, 9), pos: new THREE.Vector3(x, y, z) });
    return g;
  }

  /* ---------- water ---------- */
  function makeWater() {
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uRain: { value: .6 }, uRate: { value: .22 }, uAmp: { value: .7 }, uWind: { value: .3 }, uDusk: { value: 1 },
      uDeep: { value: J.P.deepDay.clone() }, uSky: { value: J.P.skyDay.clone() }, uBg: { value: C('#a8d4cc') },
      uBanks: { value: Array.from({ length: 12 }, () => new THREE.Vector4()) },
      tReflection: { value: null }, uReflectionMatrix: { value: new THREE.Matrix4() },
      uTexel: { value: new THREE.Vector2(1 / 512, 1 / 320) }
    }]);
    const mat = new THREE.ShaderMaterial({
      fog: true, uniforms,
      vertexShader: `
        uniform mat4 uReflectionMatrix;
        varying vec3 vW; varying vec4 vMirror;
        #include <fog_pars_vertex>
        void main(){
          vec4 wpos=modelMatrix*vec4(position,1.0);
          vW=wpos.xyz; vMirror=uReflectionMatrix*wpos;
          vec4 mvPosition=viewMatrix*wpos;
          gl_Position=projectionMatrix*mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float uTime,uRain,uRate,uAmp,uWind,uDusk;
        uniform vec3 uDeep,uSky,uBg; uniform vec4 uBanks[12];
        uniform sampler2D tReflection; uniform vec2 uTexel;
        varying vec3 vW; varying vec4 vMirror;
        #include <fog_pars_fragment>
        float hash21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
        float noise(vec2 p){
          vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x),mix(hash21(i+vec2(0.,1.)),hash21(i+1.),f.x),f.y);
        }
        float heightAt(vec2 p){
          float t=uTime*(.7+uWind*.5);
          return sin(dot(p,vec2(.48,.27))-t*.62)*.024
            +sin(dot(p,vec2(-.31,.65))+t*.44)*.017
            +sin(dot(p,vec2(.82,-.38))-t*.31)*.01
            +(noise(p*2.1+vec2(t*.12,-t*.09))-.5)*.014
            +(noise(p*3.8-vec2(t*.1,t*.13))-.5)*.006;
        }
        void main(){
          vec3 V=normalize(cameraPosition-vW);
          float dist=length(cameraPosition-vW);
          float fine=1.-smoothstep(12.,65.,dist);
          float eps=.04;
          vec2 grad=vec2(heightAt(vW.xz+vec2(eps,0.))-heightAt(vW.xz-vec2(eps,0.)),heightAt(vW.xz+vec2(0.,eps))-heightAt(vW.xz-vec2(0.,eps)))/(2.*eps);
          vec2 cell=floor(vW.xz/2.4);
          float rings=0.,ringContrast=0.;
          for(int i=-1;i<=1;i++){for(int j=-1;j<=1;j++){
            vec2 c=cell+vec2(float(i),float(j));
            float seed=hash21(c), cycle=uTime*uRate*(.8+seed*.4)+seed*17.;
            float life=fract(cycle), born=floor(cycle);
            vec2 cen=(c+.5+vec2(hash21(c+born),hash21(c+born+8.3))*.38-.19)*2.4;
            vec2 delta=vW.xz-cen;float d=length(delta)+.0001;
            float r=life*.95, width=.018+life*.045, x=(d-r)/width;
            float envelope=smoothstep(0.,.12,life)*(1.-smoothstep(.4,1.,life));
            float strength=step(hash21(c+born+34.7),uRain*.65)*uRain;
            float crest=exp(-x*x*1.35), inner=(x+.82)/.72;
            float wave=crest*envelope*strength*fine;
            rings+=wave;
            ringContrast+=(crest-exp(-inner*inner)*.42)*envelope*strength*fine;
            grad+=delta/d*(-2.*x/width)*wave*.017;
          }}
          grad*=uAmp;
          vec3 N=normalize(vec3(-grad.x,1.,-grad.y));
          float fres=pow(1.-max(dot(V,N),0.),3.);
          vec3 R=reflect(-V,N);
          vec3 sky=mix(uDeep*1.1,uSky,clamp(R.y*1.6+.18,0.,1.));
          vec3 col=mix(uDeep,sky,.38+.5*fres);
          vec2 uv=vMirror.xy/max(vMirror.w,.001);
          uv+=vec2(grad.x,grad.y*.6)*(.055+.035*fine);
          float edge=smoothstep(0.,.035,uv.x)*smoothstep(0.,.035,uv.y)*smoothstep(0.,.035,1.-uv.x)*smoothstep(0.,.035,1.-uv.y)*step(.001,vMirror.w);
          vec2 safeUV=clamp(uv,uTexel*2.,1.-uTexel*2.);
          vec2 blur=uTexel*(.32+smoothstep(6.,95.,dist)*1.45);
          vec3 reflected=texture2D(tReflection,safeUV).rgb*.7;
          reflected+=texture2D(tReflection,safeUV+blur).rgb*.15;
          reflected+=texture2D(tReflection,safeUV-blur).rgb*.15;
          reflected=mix(reflected*uSky*.74,reflected,.88);
          col=mix(col,reflected,edge*(.48+.40*fres));
          col+=uSky*rings*(.05+uAmp*.18);
          col+=vec3(.10,.14,.18)*rings*uDusk*(.05+uAmp*.12);
          col*=1.+clamp(ringContrast,-.3,.5)*(.14+.10*uAmp);
          col+=uSky*pow(max(dot(R,normalize(vec3(.2,1.,.15))),0.),12.)*.025;
          float bankD=1e3;
          for(int i=0;i<12;i++){
            vec4 b=uBanks[i];
            vec2 q=abs(vW.xz-b.xy)-b.zw;
            bankD=min(bankD,length(max(q,0.))+min(max(q.x,q.y),0.));
          }
          float shallow=1.-smoothstep(0.,2.2,bankD);
          float foamN=noise(vW.xz*3.1+vec2(uTime*.35,-uTime*.22));
          float foam=smoothstep(.55,.85,foamN)*shallow*(.35+.65*uRain);
          col=mix(col,uDeep*.6+mix(vec3(.10,.14,.13),vec3(.05,.09,.13),uDusk),shallow*.24);
          col+=mix(vec3(.75,.85,.82),vec3(.42,.52,.62),uDusk)*foam*.10;
          col+=uSky*pow(noise(vW.xz*4.7+vec2(uTime*.5,uTime*.37)),3.)*shallow*.06;
          gl_FragColor=vec4(col,1.);
          #include <fog_fragment>
          float hf=smoothstep(fogFar*.45,fogFar*.97,vFogDepth);
          gl_FragColor.rgb=mix(gl_FragColor.rgb,uBg,hf);
        }`
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(520, 520), mat);
    m.rotation.x = -Math.PI / 2;
    return { mesh: m, mat };
  }

  /* ---------- ink ridges / veils / motifs ---------- */
  function makeRidges() {
    const grp = new THREE.Group();
    const W = 2048, H = 720, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d'), layers = [], mats = [];
    [[-400, '#9db8b2', 88, 3.2, .07, .7, '#3c4c5c'], [-330, '#74938d', 72, 3.8, .39, .52, '#2e3c4a'], [-260, '#4f6f6a', 58, 4.6, .68, .38, '#222e3a']].forEach(d => {
      const tex = new THREE.CanvasTexture(cv);
      tex.wrapS = THREE.MirroredRepeatWrapping; tex.repeat.set(d[3], 1); tex.offset.x = d[4]; tex.anisotropy = 8;
      const mat = new THREE.MeshBasicMaterial({ map: tex, color: C(d[1]), transparent: true, opacity: d[5], depthWrite: false, fog: false });
      mat.userData = { day: C(d[1]), dusk: C(d[6]), op: d[5] };
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2000, d[2]), mat);
      m.position.set(0, d[2] * .5 - 4, d[0]); grp.add(m); layers.push(tex); mats.push(mat);
    });
    const img = new Image();
    img.onload = () => {
      const sourceH = Math.floor(img.naturalHeight * .86);
      g.drawImage(img, 0, 0, img.naturalWidth, sourceH, 0, 0, W, H);
      const data = g.getImageData(0, 0, W, H), px = data.data;
      for (let y = 0; y < H; y++) {
        const fade = 1 - J.smooth(J.clamp((y / H - .74) / .26, 0, 1));
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const lum = px[i] * .299 + px[i + 1] * .587 + px[i + 2] * .114;
          const ink = J.clamp((248 - lum) / 232, 0, 1);
          const alpha = Math.min(.92, Math.pow(ink, .78) * 1.18) * fade;
          px[i] = px[i + 1] = px[i + 2] = 255; px[i + 3] = Math.round(alpha * 255);
        }
      }
      g.putImageData(data, 0, 0); layers.forEach(tex => { tex.needsUpdate = true; });
    };
    img.src = 'plates/ridges-ink-v3.png';
    return { grp, mats };
  }
  function makeGroundFog() {
    const grp = new THREE.Group(); const mats = [];
    [[.55, .16], [1.15, .12], [1.95, .09]].forEach(d => {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
        uniforms: { uTime: { value: 0 }, uMist: { value: .55 }, uColor: { value: C('#abbfb3') }, uOpacity: { value: d[1] } },
        vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
        fragmentShader: `uniform float uTime,uMist,uOpacity; uniform vec3 uColor; varying vec3 vW;
          float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
          float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
          void main(){
            vec2 p=vW.xz*.045+vec2(uTime*.012,-uTime*.008);
            float n=n2(p)*.6+n2(p*2.3+7.)*.3+n2(p*5.1+3.)*.1;
            float a=smoothstep(.42,.78,n)*uOpacity*uMist*1.7;
            float dist=length(cameraPosition-vW);
            a*=smoothstep(24.,52.,dist)*(1.-smoothstep(90.,190.,dist));
            gl_FragColor=vec4(uColor,a);
          }`
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), mat);
      m.rotation.x = -Math.PI / 2; m.position.y = d[0]; m.renderOrder = 3;
      grp.add(m); mats.push(mat);
    });
    return { grp, mats };
  }
  function makeVeils() {
    const tex = radialTex(256, [[0, 'rgba(255,255,255,.8)'], [.5, 'rgba(255,255,255,.28)'], [1, 'rgba(255,255,255,0)']]);
    const grp = new THREE.Group(); const list = [];
    [[0, 10, -196, 120, 10, .22], [0, 4.2, -141, 74, 6, .19], [0, 3, -118, 160, 9, .15], [0, 2.4, -80, 180, 7, .13]].forEach(d => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(d[3], d[4]),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, color: C('#abbfb3'), opacity: d[5] }));
      m.position.set(d[0], d[1], d[2]); m.userData.opacity = d[5];
      m.renderOrder = 2; grp.add(m); list.push(m);
    });
    return { grp, list };
  }
  function figure(x, y, z) {
    const g = new THREE.Group(); g.position.set(x, y, z);
    const mat = new THREE.MeshStandardMaterial({ color: J.P.jiao, roughness: .9 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(.13, .18, .95, 7), mat); body.position.y = .55; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 7), mat); head.position.y = 1.12; g.add(head);
    const umb = new THREE.Mesh(new THREE.ConeGeometry(.74, .34, 14, 1, true), new THREE.MeshStandardMaterial({ color: C('#2a2118'), roughness: .85, side: THREE.DoubleSide }));
    umb.position.y = 1.44; g.add(umb);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .52, 5), mat); handle.position.y = 1.2; g.add(handle);
    g.rotation.y = J.rr(0, 6.28); return g;
  }
  function boat(x, z, rot) {
    const g = new THREE.Group(); g.position.set(x, .06, z); g.rotation.y = rot;
    const sh = new THREE.Shape();
    sh.moveTo(-2.2, 0); sh.quadraticCurveTo(0, -.42, 2.2, 0); sh.lineTo(2.05, .34); sh.quadraticCurveTo(0, .5, -2.05, .34); sh.closePath();
    const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 1.15, bevelEnabled: false }), new THREE.MeshStandardMaterial({ color: J.P.jiao, roughness: .8 }));
    hull.position.z = -.575; g.add(hull);
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(.62, 12, 7, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: C('#2b2620'), roughness: .9, side: THREE.DoubleSide }));
    canopy.scale.set(1.7, .78, 1.0); canopy.position.set(-.1, .42, 0); g.add(canopy);
    [-.7, -.1, .5].forEach(x => {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(.625, .025, 4, 18, Math.PI), M.wood);
      rib.rotation.y = Math.PI / 2; rib.scale.y = .78; rib.position.set(x, .42, 0); g.add(rib);
    });
    const oar = box(2.5, .04, .085, M.wood, 1.1, .45, .8); oar.rotation.y = -.35; g.add(oar);
    return g;
  }
  const bananaLeafGeo = new THREE.PlaneGeometry(1.9, .52, 10, 1);
  {
    const lp = bananaLeafGeo.attributes.position;
    for (let i = 0; i < lp.count; i++) { const lx = lp.getX(i); lp.setY(i, lp.getY(i) - Math.pow(Math.abs(lx) / .95, 2) * .3); lp.setZ(i, Math.sin(lx * 1.6) * .06); }
    bananaLeafGeo.computeVertexNormals();
  }
  function banana(x, z) {
    const g = new THREE.Group(); g.position.set(x, .35, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.12, .17, 1.1, 7), new THREE.MeshStandardMaterial({ color: C('#3a4a2a'), roughness: .9 })); trunk.position.y = .55; g.add(trunk);
    const leafMat = new THREE.MeshStandardMaterial({ color: J.P.leafB, roughness: .6, side: THREE.DoubleSide });
    leafMat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, windUniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime,uWind,uGust;').replace('#include <begin_vertex>', `
        #include <begin_vertex>
        float bw = clamp((position.x + .95)/1.9, 0., 1.);
        float ph = modelMatrix[3].x*.71 + modelMatrix[3].z*.93;
        float w = clamp(uWind, 0., 1.);
        /* big leaves catch the wind: slow heave + steady downwind droop, both wind-driven */
        transformed.y += sin(uTime*1.05 + ph)*(.015 + w*w*.30)*uGust*bw*bw;
        transformed.z += cos(uTime*.82 + ph*1.4)*(.010 + w*w*.17)*uGust*bw*bw;
        transformed.y -= w*uGust*.14*bw*bw;
        transformed.x -= w*uGust*.05*bw*bw;
        /* ripple along the blade in strong wind */
        transformed.z += sin(uTime*(3.6 + w*5.5) + ph + position.x*3.2)*(w*w*.055 + .003)*uGust*bw;
        transformed.y += cos(uTime*(4.4 + w*5.) + ph*1.7 + position.x*2.6)*(w*w*.03 + .002)*uGust*bw;
      `);
    };
    for (let i = 0; i < 7; i++) {
      const l = new THREE.Mesh(bananaLeafGeo, leafMat); const a = i / 7 * Math.PI * 2 + J.rr(-.2, .2);
      l.position.set(Math.cos(a) * .5, 1.15 + J.rr(-.1, .25), Math.sin(a) * .5);
      l.rotation.set(J.rr(-.55, -.2), a, Math.cos(a) * .3); l.scale.setScalar(J.rr(.85, 1.2)); g.add(l);
    }
    return g;
  }
  function gableStep(x, z, rot) {
    const g = new THREE.Group(); g.position.set(x, .35, z); g.rotation.y = rot;
    [[1.7, 3.0], [1.25, 3.8], [.8, 4.6]].forEach((st, i) => {
      g.add(box(st[0], st[1], .4, M.wall, 0, st[1] / 2, (i - 1) * .55));
      const cap = makeRoof(st[0] + .2, .6, .26, .1, .12); cap.position.set(0, st[1], (i - 1) * .55); g.add(cap);
    });
    return g;
  }

  /* ---------- assemble ---------- */
  J.buildWorld = function () {
    const scene = new THREE.Scene();
    scene.background = J.P.fogDay.clone();
    scene.fog = new THREE.Fog(J.P.fogDay.clone(), 24, 226);
    const camera = new THREE.PerspectiveCamera(58, 1, .1, 600);

    const hemi = new THREE.HemisphereLight(C('#c2d6d9'), C('#303b3c'), .8); scene.add(hemi);
    const key = new THREE.DirectionalLight(C('#e0e5df'), .7);
    key.position.set(-35, 70, -75); key.target.position.set(0, 0, -105);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 160 });
    key.shadow.bias = -.000025; key.shadow.normalBias = .012;
    const shadowCenter = new THREE.Vector3(Infinity, Infinity, Infinity), shadowFocus = new THREE.Vector3();
    const lightOffset = key.position.clone().sub(key.target.position);
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(C('#adc4c4'), .22); rim.position.set(14, 10, -40); scene.add(rim);
    scene.add(new THREE.AmbientLight(C('#4b5960'), .28));

    const water = makeWater(); scene.add(water.mesh);

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        uBot: { value: J.P.fogDay.clone() }, uTop: { value: J.P.skyDay.clone() },
        uZen: { value: C('#7d9da4') }, uCloud: { value: C('#c9d9db') }, uTime: { value: 0 }
      },
      vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform vec3 uBot,uTop,uZen,uCloud; uniform float uTime; varying vec3 vP;
        float cloudHash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
        float cloudNoise(vec3 p){
          vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
          return mix(mix(mix(cloudHash(i),cloudHash(i+vec3(1,0,0)),f.x),mix(cloudHash(i+vec3(0,1,0)),cloudHash(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(cloudHash(i+vec3(0,0,1)),cloudHash(i+vec3(1,0,1)),f.x),mix(cloudHash(i+vec3(0,1,1)),cloudHash(i+vec3(1,1,1)),f.x),f.y),f.z);
        }
        void main(){
          vec3 n=normalize(vP);
          vec3 col=mix(uBot,uTop,smoothstep(-.08,.5,n.y));
          col=mix(col,uZen,smoothstep(.42,.95,n.y));
          vec3 p=n*3.4+vec3(uTime*.006,0.,-uTime*.003);
          float c=cloudNoise(p)*.62+cloudNoise(p*2.13)*.26+cloudNoise(p*4.3)*.12;
          float bank=smoothstep(.46,.66,c)*smoothstep(.02,.22,n.y)*(1.-.55*smoothstep(.75,.95,n.y));
          col=mix(col,uCloud,bank*.34);
          float cir=cloudNoise(vec3(p.x*2.6,p.y*7.5,p.z*2.6)+vec3(uTime*.01,0.,0.));
          col+=uCloud*smoothstep(.62,.85,cir)*.10*smoothstep(.15,.5,n.y);
          col+=vec3(.02,.026,.025)*(c-.5)*smoothstep(.03,.35,n.y);
          gl_FragColor=vec4(col,1.);
        }`
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 24, 16), skyMat);
    sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);
    const ridges = makeRidges(); scene.add(ridges.grp);
    const veils = makeVeils(); scene.add(veils.grp);
    const groundFog = makeGroundFog(); scene.add(groundFog.grp);

    const treeDefs = [
      [-6.5, -8, 1.5, .18], [7, -18, 1.7, -.22], [-9, -34, 1.6, .3],
      [-13, -60, 2.0, .25], [16.5, -57, 1.8, -.22], [-10, -80, 1.7, .2],
      [12, -92, 1.9, -.25], [-7, -120, 1.6, .3], [8, -128, 1.8, -.2],
      [-15, -152, 2.2, .2], [13, -166, 2.0, -.25], [-11, -186, 2.1, .15],
      [18, -80, 2.7, -.2], [19, -94, 3.1, -.16], [-18, -76, 2.8, .2], [-18, -104, 3.0, .18],
      [-4.5, -52, 1.4, .55], [2.2, -57.5, 1.25, .32]
    ];
    const land = new THREE.Group(); scene.add(land);
    const banks = [];
    function platform(w, d, x, z) {
      banks.push({ x, z, w, d });
      land.add(box(w, 1.1, d, M.stone, x, -.2, z));
      const planting = treeDefs.filter(([tx, tz, s]) => Math.abs(tx - x) + s * .62 < w / 2 && Math.abs(tz - z) + s * .62 < d / 2);
      if (!planting.length) { land.add(box(w + .12, .12, d + .12, M.stoneWet, x, .36, z)); return; }
      const shape = new THREE.Shape(), hw = w / 2 + .06, hd = d / 2 + .06;
      shape.moveTo(-hw, -hd); shape.lineTo(hw, -hd); shape.lineTo(hw, hd); shape.lineTo(-hw, hd); shape.closePath();
      planting.forEach(([tx, tz, s]) => { const hole = new THREE.Path(); hole.absarc(tx - x, z - tz, s * .62, 0, Math.PI * 2, true); shape.holes.push(hole); });
      const floor = new THREE.ExtrudeGeometry(shape, { depth: .12, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 1, curveSegments: 20, steps: 1 });
      floor.rotateX(-Math.PI / 2);
      const paving = new THREE.Mesh(floor, M.stoneWet); paving.name = 'Paving with tree wells'; paving.position.set(x, .3, z); land.add(paving);
    }
    platform(7.4, 48, 0, -22);
    platform(3.8, 12, 0, -50);
    platform(8.8, 37, -16, -72);
    platform(8.8, 38, 17, -73);
    platform(33, 3.6, 0, -89);
    platform(6, 6, 9, -70);
    platform(2.2, 17, 9, -80);
    platform(12, 3, -4, -88);
    platform(4, 7, 0, -92);
    platform(18, 5, -3, -96);
    platform(5.6, 39, -7, -126);
    platform(5.6, 43, 8, -124);
    platform(7, 59, -14, -173);
    platform(7, 48, 14, -173);
    platform(6.5, 48, -7.5, -24);
    platform(6.5, 48, 8, -24);
    platform(3.2, 3.2, 2.2, -57.5);
    platform(7, 3.2, -3, -52);
    platform(5, 8, -12, -80);
    platform(6, 8, 14, -92);
    platform(15, 24, 0, -106);
    platform(4.4, 14, 0, -124);
    platform(15, 11, 0, -141);
    platform(22, 18, 0, -196);
    const gardenMaterial = new THREE.MeshStandardMaterial({ color: C('#52614b'), map: rockTex, roughness: .97, vertexColors: true });
    for (const side of [-1, 1]) {
      const p = [], uv = [], color = [], index = [], U = 32, V = 128;
      for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
        const z = 20 - j * 260 / V, u = i / U;
        const edge = 11.8 + 4.8 * Math.exp(-Math.pow((z + 56) / 15, 2)) + Math.sin(z * .12 + side) * .8;
        const x = side * (edge + u * 48), lift = 1 - Math.exp(-u * 28);
        const y = -.14 + lift * (.34 + Math.sin(x * .3 + z * .14) * .08 + Math.sin(z * .4) * .035);
        const tone = .72 + .18 * Math.sin(x * .12 + z * .24) * Math.sin(z * .1);
        p.push(x, y, z); uv.push(x / 3, z / 3); color.push(tone, tone, tone);
      }
      for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) {
        const a = j * (U + 1) + i, b = a + 1, c = a + U + 1;
        if (side > 0) index.push(a, b, c, b, c + 1, c); else index.push(a, c, b, b, c, c + 1);
      }
      const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); geometry.setIndex(index); geometry.computeVertexNormals(); scene.add(new THREE.Mesh(geometry, gardenMaterial));
    }
    for (let i = 0; i < 4; i++) {
      const h = .66 - i * .13;
      land.add(box(.46, h, 2.5, M.stone, 12.65 - i * .42, h / 2 - .24, -76));
      land.add(box(.46, h, 2.1, M.stone, -11.6 + i * .42, h / 2 - .24, -66));
    }
    [[-10.7, -150], [12.85, -77.7], [-11.9, -64.4]].forEach(([x, z]) => {
      land.add(box(.24, .58, .24, M.stone, x, .63, z));
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.09, .016, 5, 12), M.wood);
      ring.position.set(x, .67, z + .13); land.add(ring);
    });

    // alley walls + houses
    [-3.6, 3.6].forEach(x => {
      const w = wallRun(44, 3.1); w.position.set(x, .35, -22); scene.add(w);
    });
    const h1 = house(5, 6, 3.4, 1.5, .3); h1.position.set(-7.5, .35, -12); h1.rotation.y = .12; scene.add(h1);
    const h2 = house(6, 7, 3.8, 1.7, .35); h2.position.set(8, .35, -26); h2.rotation.y = -.1; scene.add(h2);
    const h3 = house(5, 5, 3.2, 1.4, .3); h3.position.set(-8.5, .35, -36); scene.add(h3);
    const gate = moonGate(7.6, 4.3, 1.7); gate.position.set(0, .35, -45.4); scene.add(gate);
    scene.add(lantern(2.9, 2.65, -30, true));
    scene.add(lantern(-2.9, 2.65, -14, false));
    [[2.9, -30], [-2.9, -14]].forEach(([x, z]) => {
      const wallX = Math.sign(x) * 3.43;
      scene.add(box(.65, .07, .08, M.wood, (x + wallX) / 2, 3.35, z));
      scene.add(timberBetween([wallX, 3.02, z], [x, 3.35, z], .03));
    });

    // bridge across canal
    const br = bridge(30); br.position.set(0, 0, -56); scene.add(br);

    // far bank: pavilion over water, corridor, houses
    const pav = pavilion(2.1); pav.position.set(9, 0, -70); scene.add(pav);
    scene.add(lantern(9, 2.45, -67.9, true, .45));
    /* warm pool inside the pavilion so the bench wood reads in the rain dusk */
    const pavLight = new THREE.PointLight(C('#ffca8f'), 1, 11, 2);
    pavLight.position.set(9, 2.15, -70); scene.add(pavLight);
    const cor = corridor(16); cor.position.set(-6, .35, -88); scene.add(cor);
    const h4 = house(7, 6, 3.6, 1.6, .4); h4.position.set(-14, .35, -70); h4.rotation.y = .3; scene.add(h4);
    const h5 = house(6, 6, 3.4, 1.5, .35); h5.position.set(16, .35, -84); h5.rotation.y = -.25; scene.add(h5);
    const mg2 = moonGate(5.6, 3.1, 1.15); mg2.position.set(-4, .35, -95.6); mg2.rotation.y = .0; scene.add(mg2);
    scene.add(lantern(-6, 2.3, -88, false, .3));

    // hall + pier + paifang + pagoda
    const hl = hall(); hl.position.set(0, .0, -106); scene.add(hl);
    scene.add(lantern(-2.6, 3.1, -114, true, 1.16));
    scene.add(lantern(2.6, 3.1, -114, true, 1.16));
    const pf = paifang(); pf.position.set(0, .35, -141); scene.add(pf);
    const pg = pagoda(); pg.position.set(0, .35, -196); scene.add(pg);

    // 点景 umbrella figure, 乌篷船 half-hidden, 芭蕉 by the hall, 马头墙 skyline accents
    scene.add(figure(2.2, .62, -56));
    const boat1 = boat(-8, -150, .35); scene.add(boat1);
    const boat2 = boat(8, -63, -.25); scene.add(boat2);
    scene.add(banana(-5.5, -100)); scene.add(banana(5.5, -101));
    scene.add(gableStep(-17, -82, .3)); scene.add(gableStep(18, -90, -.2));

    treeDefs.forEach(([x, z, s, lean]) => {
      const paved = banks.some(b => Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2);
      const side = Math.sign(x), edge = 11.8 + 4.8 * Math.exp(-Math.pow((z + 56) / 15, 2)) + Math.sin(z * .12 + side) * .8;
      const lift = 1 - Math.exp(-Math.max(0, (Math.abs(x) - edge) / 48) * 28);
      const groundY = paved ? .42 : -.14 + lift * (.34 + Math.sin(x * .3 + z * .14) * .08 + Math.sin(z * .4) * .035);
      scene.add(tree(x, z, s, lean, groundY));
    });

    [[-5, -48, 4, 1], [6, -50, 3, .9], [-12, -76, 5, 1.2], [14, -76, 4, 1], [-6, -98, 4, 1.1], [7, -100, 3, .9], [-8, -132, 4, 1], [9, -136, 4, 1.1], [-13, -176, 5, 1.3]].forEach(r => scene.add(rocks(...r)));

    const reedGeometry = new THREE.BufferGeometry();
    reedGeometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -.035, .35, 0, .035, .35, 0, .11, .85, .015], 3));
    reedGeometry.setIndex([0, 2, 1, 1, 2, 3]); reedGeometry.computeVertexNormals();
    const reedPatches = [[-11.45, -62], [-11.4, -73], [12.45, -72], [12.4, -80], [10.45, -157], [-10.4, -163], [10.4, -178], [-10.4, -182]];
    const reeds = new THREE.InstancedMesh(reedGeometry, new THREE.MeshStandardMaterial({ color: C('#4b7250'), roughness: .82, side: THREE.DoubleSide }), reedPatches.length * 28);
    const reed = new THREE.Object3D(); let reedIndex = 0;
    reedPatches.forEach(([x, z]) => {
      for (let i = 0; i < 28; i++) {
        reed.position.set(x + J.rr(-.16, .16), -.025, z + J.rr(-.6, .6));
        reed.rotation.set(0, J.rr(0, Math.PI * 2), J.rr(-.15, .15)); reed.scale.setScalar(J.rr(.55, 1.25)); reed.updateMatrix(); reeds.setMatrixAt(reedIndex++, reed.matrix);
      }
    });
    scene.add(reeds);

    // lotus pond — floating peltate pads: wavy rim, sunken navel, radial veins
    function lotusLeafGeo(radius, cup, dip, wave, lobes, phase, segs, rings) {
      const pos = [], uvs = [], idx = [];
      for (let iy = 0; iy <= rings; iy++) {
        const t = iy / rings;
        for (let ix = 0; ix <= segs; ix++) {
          const a = ix / segs * Math.PI * 2, r = t * radius;
          const y = radius * (cup * Math.pow(t, 2.4) - dip * Math.pow(1 - t, 3) + wave * Math.pow(t, 3) * Math.sin(a * lobes + phase));
          pos.push(Math.cos(a) * r, y, Math.sin(a) * r); uvs.push(ix / segs, t);
        }
      }
      for (let iy = 0; iy < rings; iy++) for (let ix = 0; ix < segs; ix++) {
        const a = iy * (segs + 1) + ix, b = a + segs + 1;
        idx.push(a, a + 1, b, a + 1, b + 1, b);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx); g.computeVertexNormals(); return g;
    }
    const lotusMat = new THREE.MeshStandardMaterial({ color: C('#2f7f4a'), roughness: .5, side: THREE.DoubleSide, envMapIntensity: .14 });
    lotusMat.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vLotusUv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLotusUv = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vLotusUv;')
        .replace('#include <color_fragment>', `
          #include <color_fragment>
          float la = vLotusUv.x*6.28318, lr = vLotusUv.y;
          /* radial veins: primary ribs plus finer secondary striations */
          float vein = pow(abs(cos(la*12.)), 5.);
          float vein2 = pow(abs(cos(la*36. + lr*4.)), 6.);
          float veins = (vein*.75 + vein2*.2)*smoothstep(.06,.4,lr);
          diffuseColor.rgb *= 1. - veins*.08;
          diffuseColor.rgb += vec3(.025,.035,.012)*veins*(1.-lr*.5);
          /* sunken navel reads darker, blade lightens toward the rim */
          diffuseColor.rgb *= mix(.8, 1.08, smoothstep(0.,.9,lr));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(1.18,1.12,.72), smoothstep(.88,1.,lr)*.55);
          float mot = sin(la*9. + sin(lr*22.)*1.5)*sin(lr*31. + la*3.);
          diffuseColor.rgb *= 1. + mot*.035;
        `)
        .replace('#include <emissivemap_fragment>', `
          #include <emissivemap_fragment>
          totalEmissiveRadiance += diffuseColor.rgb*(gl_FrontFacing ? .05 : .16);
        `);
    };
    const lotusStemMat = new THREE.MeshStandardMaterial({ color: C('#2f7f4a'), roughness: .6 });
    const LOT = 150;
    const dm = new THREE.Object3D(); const lc = new THREE.Color();
    [lotusLeafGeo(.55, .10, .05, .045, 7, 1.3, 48, 8), lotusLeafGeo(.55, .13, .06, .06, 5, 4.1, 48, 8)].forEach(geo => {
      const n = Math.round(LOT / 2);
      const mesh = new THREE.InstancedMesh(geo, lotusMat, n);
      for (let i = 0; i < n; i++) {
        let x, z;
        do { x = J.rr(-9.5, 9.5); z = J.rr(-184, -148); } while (banks.some(b => Math.abs(x - b.x) < b.w / 2 + .8 && Math.abs(z - b.z) < b.d / 2 + .8));
        dm.position.set(x, .035 + J.rr(0, .035), z);
        dm.rotation.set(J.rr(-.05, .05), J.rr(0, 6.3), J.rr(-.05, .05));
        const s = J.rr(.6, 1.5); dm.scale.set(s, s, s);
        dm.updateMatrix(); mesh.setMatrixAt(i, dm.matrix);
        lc.setHSL(.36 + J.rr(-.03, .03), .45, .28 + J.rr(0, .12)); mesh.setColorAt(i, lc);
      }
      mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
      mesh.frustumCulled = false; scene.add(mesh);
    });
    for (let i = 0; i < 9; i++) {
      const bud = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 7), new THREE.MeshStandardMaterial({ color: C('#bd8f9c'), roughness: .6 }));
      let x, z;
      do { x = J.rr(-9, 9); z = J.rr(-180, -150); } while (banks.some(b => Math.abs(x - b.x) < b.w / 2 + .3 && Math.abs(z - b.z) < b.d / 2 + .3));
      bud.scale.set(1, 1.8, 1); bud.position.set(x, .48, z); scene.add(bud);
      scene.add(timberBetween([x, -.05, z], [x, .48, z], .016, lotusStemMat));
    }

    const lotusTexture = new THREE.TextureLoader().load('plates/lotus-clump.png');
    lotusTexture.encoding = THREE.sRGBEncoding; lotusTexture.anisotropy = 4;
    const lotusClumpMaterial = new THREE.MeshStandardMaterial({ map: lotusTexture, alphaTest: .45, roughness: .85, side: THREE.DoubleSide });
    const lotusClumpGeometry = new THREE.PlaneGeometry(1.6, 1.55); lotusClumpGeometry.translate(0, .775, 0);
    [[-4.4, -150], [5.8, -153], [8.5, -162], [-8.2, -169], [6.5, -174], [-3.8, -183]].forEach(([x, z], i) => {
      const plant = new THREE.Mesh(lotusClumpGeometry, lotusClumpMaterial);
      plant.position.set(x, .01, z); plant.rotation.y = (i % 3 - 1) * .12; plant.scale.setScalar(.82 + i % 3 * .12); scene.add(plant);
    });


    const leaves = buildLeaves(J.lowPower ? 16000 : 60000); scene.add(leaves.mesh);
    leaves.mesh.count = J.lowPower ? 12000 : 40000;
    scene.traverse(object => {
      // three r149 culls InstancedMesh by its base geometry sphere, so the tower's
      // walls/tiles/rails vanish at steep angles — never cull instanced meshes.
      if (object.isInstancedMesh) object.frustumCulled = false;
      if (object.isMesh && !object.material.isShaderMaterial && !object.material.transparent) {
        object.castShadow = true; object.receiveShadow = true;
      }
    });

    const path = [
      { at: 0, p: [7.5, 6.2, 11], t: [0, 3.6, -70], fov: 58 },
      { at: .45, p: [1, 3.5, 6], t: [0, 2.1, -30], fov: 55 },
      { at: 1, p: [0, 1.9, -8], t: [0, 2.1, -39], fov: 52 },
      { at: 1.35, p: [0, 1.9, -25], t: [0, 2.1, -46], fov: 52 },
      { at: 1.65, p: [0, 2, -42], t: [0, 2.1, -59], fov: 54 },
      { at: 1.78, p: [0, 2, -47.8], t: [3, 1.8, -61], fov: 55 },
      { at: 2, p: [-9, 2.1, -51], t: [5, 1.4, -57], fov: 56 },
      { at: 2.35, p: [-9, 2.2, -60], t: [8, 2.3, -69], fov: 55 },
      { at: 2.65, p: [-4, 2.1, -65], t: [9, 2.6, -72], fov: 54 },
      { at: 3, p: [0, 2.2, -70], t: [9, 2.7, -73], fov: 54 },
      { at: 3.4, p: [2, 2.3, -81], t: [2, 2.6, -97], fov: 54 },
      { at: 3.7, p: [0, 2.2, -91], t: [0, 2.3, -117], fov: 52 },
      { at: 4, p: [0, 2.2, -100], t: [0, 2.6, -141], fov: 50 },
      { at: 4.5, p: [0, 2.2, -111], t: [0, 3.1, -150], fov: 50 },
      { at: 5, p: [0, 2.1, -124], t: [0, 12, -196], fov: 55 },
      { at: 5.55, p: [-5, 2.5, -138], t: [-2, 16, -196], fov: 57 },
      { at: 6, p: [-14, 2.8, -152], t: [-5, 18.7, -196], fov: 58 }
    ];
    const keys = path.filter(k => Number.isInteger(k.at));

    const duskTargets = {
      fog: [J.P.fogDay, J.P.fogDusk], sky: [J.P.skyDay, J.P.skyDusk], deep: [J.P.deepDay, J.P.deepDusk]
    };
    const tmp = new THREE.Color();
    const SKY_LIFT = C('#b4cbcf');
    function update(t, dt, progress) {
      const S = J.state;
      camera.getWorldDirection(shadowFocus).multiplyScalar(14).add(camera.position); shadowFocus.y = 3;
      if (shadowCenter.distanceToSquared(shadowFocus) > 9) {
        shadowCenter.set(Math.round(shadowFocus.x), 3, Math.round(shadowFocus.z));
        key.target.position.copy(shadowCenter); key.position.copy(shadowCenter).add(lightOffset);
        key.shadow.needsUpdate = true;
      }
      water.mat.uniforms.uTime.value = t;
      water.mat.uniforms.uRain.value = S.rain * (1 - J.smooth(J.clamp(progress - 4, 0, 1)));
      water.mat.uniforms.uAmp.value = .12 + S.ripple * 2.1;
      water.mat.uniforms.uWind.value = S.wind;
      water.mat.uniforms.uDusk.value = S.dusk;
      wetUniforms.uTime.value = t;
      wetUniforms.uRain.value = S.rain;
      M.stoneWet.envMapIntensity = J.lerp(.38, .18, S.dusk);
      boat1.position.y = .06 + Math.sin(t * .65) * .018;
      boat1.rotation.z = Math.sin(t * .44) * .008;
      boat2.position.y = .06 + Math.sin(t * .58 + 2) * .018;
      boat2.rotation.z = Math.sin(t * .4 + 2) * .008;
      windUniforms.uTime.value = t;
      windUniforms.uWind.value = S.wind;
      /* gust envelope: layered slow waves; stronger wind = wilder gusts */
      const gustWave = Math.sin(t * .31) * .5 + Math.sin(t * .83 + 1.7) * .3 + Math.sin(t * 2.1 + .4) * .2;
      windUniforms.uGust.value = 1 + gustWave * (.18 + .5 * S.wind);
      const d = S.dusk;
      scene.fog.color.copy(tmp.copy(duskTargets.fog[0]).lerp(duskTargets.fog[1], d));
      scene.background.copy(scene.fog.color).lerp(SKY_LIFT, .32 * (1 - d * .9));
      skyMat.uniforms.uBot.value.copy(scene.background);
      skyMat.uniforms.uTop.value.copy(tmp.copy(duskTargets.sky[0]).lerp(duskTargets.sky[1], d));
      skyMat.uniforms.uZen.value.copy(tmp.set('#7d9da4').lerp(C('#26334c'), d));
      skyMat.uniforms.uCloud.value.copy(tmp.set('#c9d9db').lerp(C('#566480'), d));
      skyMat.uniforms.uTime.value = t;
      water.mat.uniforms.uBg.value.copy(scene.background);
      veils.list.forEach(v => {
        v.material.color.copy(tmp.copy(C('#abbfb3')).lerp(C('#62707e'), d));
        v.material.opacity = v.userData.opacity * S.mist * 1.6 * J.smooth(J.clamp((Math.abs(camera.position.z - v.position.z) - 24) / 36, 0, 1));
      });
      ridges.mats.forEach(m => {
        m.color.copy(tmp.copy(m.userData.day).lerp(m.userData.dusk, d));
        m.opacity = m.userData.op * (1 - .12 * d);
      });
      groundFog.mats.forEach(m => {
        m.uniforms.uTime.value = t;
        m.uniforms.uMist.value = S.mist;
        m.uniforms.uColor.value.copy(tmp.copy(C('#abbfb3')).lerp(C('#62707e'), d));
      });
      gardenMaterial.color.copy(tmp.set('#52614b').lerp(C('#2b3a3a'), d));
      scene.fog.far = S.mist === 0 ? camera.far + 1 : 50 + 1150 * Math.pow(1 - S.mist, 2);
      scene.fog.near = S.mist === 0 ? camera.far : J.lerp(80, 14, S.mist);
      water.mat.uniforms.uSky.value.copy(tmp.copy(duskTargets.sky[0]).lerp(duskTargets.sky[1], d));
      water.mat.uniforms.uDeep.value.copy(tmp.copy(duskTargets.deep[0]).lerp(duskTargets.deep[1], d));
      hemi.color.copy(tmp.set('#c2d6d9').lerp(C('#6e7886'), d));
      hemi.intensity = J.lerp(.8, .52, d);
      key.color.copy(tmp.set('#e0e5df').lerp(C('#cfd6d2'), d));
      key.intensity = J.lerp(.7, .55, d);
      lanterns.forEach((L, i) => {
        const fl = 1 + .035 * Math.sin(t * 1.1 + L.phase) + .02 * Math.sin(t * 2.7 + L.phase * 2);
        const base = (.06 + S.glow * .32) * (1 + d * 3.4);
        L.bodyMat.emissiveIntensity = base * fl;
        if (L.corona) L.corona.material.opacity = J.clamp(base * fl * .2, 0, .26);
        if (L.light) L.light.intensity = base * fl * 1.1;
      });
      pavLight.intensity = (.15 + S.glow * .8) * (1 + d * 1.3);
    }
    function setQuality(q) {
      leaves.mesh.count = J.lowPower
        ? (q === 'low' ? 7000 : q === 'med' ? 12000 : 16000)
        : (q === 'low' ? 9000 : q === 'med' ? 40000 : 60000);
    }
    for (let i = 0; i < 12; i++) {
      const b = banks[i % banks.length];
      water.mat.uniforms.uBanks.value[i].set(b.x, b.z, b.w * .5, b.d * .5);
    }
    return {
      scene, camera, keys, path, water, leaves, lanterns, update, setQuality, hemi, key, veils, sky,
      banks, groundFog,
      groundMatrix: wetUniforms.uGroundMatrix.value, groundTexture: wetUniforms.tGround,
      groundTexel: wetUniforms.uGroundTexel, groundOn: wetUniforms.uGroundOn
    };
  };
})();