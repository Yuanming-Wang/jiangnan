/* 江南 · 烟雨 — fx layer: rain, mist, cinematic post chain, recorded audio */
(function () {
  const J = window.JN;

  const RAIN_DAY = new THREE.Color('#d1ede9'), RAIN_DUSK = new THREE.Color('#94adb8');
  function makeRain(max, cfg) {
    cfg = cfg || {};
    const size = cfg.size || .18, spread = cfg.spread || 44, height = cfg.height || 26, speed = cfg.speed || 1;
    const seeds = new Float32Array(max * 4);
    for (let i = 0; i < max; i++) {
      seeds[i * 4] = J.rnd(); seeds[i * 4 + 1] = J.rnd() * height; seeds[i * 4 + 2] = J.rnd(); seeds[i * 4 + 3] = J.rnd();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uTime: { value: 0 }, uWind: { value: .3 }, uOpacity: { value: .18 }, uViewportHeight: { value: 900 },
        uCenter: { value: new THREE.Vector3() }, uSize: { value: size }, uTint: { value: new THREE.Color('#d1ede9') },
        uSpread: { value: spread }, uHeight: { value: height }, uSpeed: { value: speed },
        uShelters: { value: [new THREE.Vector4(0, -106, 5.4, 10.6), new THREE.Vector4(9, -70, 2.65, 2.9), new THREE.Vector4(-6, -88, 8.3, 1.6)] },
        uRoofs: { value: new THREE.Vector3(4.5, 3.1, 2.75) }
      }]),
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime,uWind,uSize,uSpread,uHeight,uSpeed,uViewportHeight; uniform vec3 uCenter,uRoofs;
        uniform vec4 uShelters[3];
        varying float vA,vSize;
        #include <fog_pars_vertex>
        void main(){
          float sp = (7.0+aSeed.w*5.0)*uSpeed;
          float fall = mod(aSeed.y - uTime*sp, uHeight);
          vec3 p = uCenter + vec3(aSeed.x*uSpread-uSpread*.5 + uWind*fall*1.9, fall-uHeight*.27, aSeed.z*uSpread-uSpread*.5);
          vec4 mvPosition = viewMatrix * vec4(p,1.0);
          gl_Position = projectionMatrix * mvPosition;
          vSize = clamp(uSize*(.65+aSeed.w*.7)*uViewportHeight*projectionMatrix[1][1]*.5/max(.4,-mvPosition.z), 2., 32.);
          gl_PointSize = vSize;
          vA = (.5+.5*aSeed.w)*step(.02,p.y)*smoothstep(0.,2.5,fall)*smoothstep(uHeight,uHeight-5.,fall);
          for(int i=0;i<3;i++){
            vec2 local=abs(p.xz-uShelters[i].xy);
            float roof=i==0?uRoofs.x:(i==1?uRoofs.y:uRoofs.z);
            if(local.x<uShelters[i].z && local.y<uShelters[i].w && p.y<roof) vA=0.;
          }
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform float uOpacity,uWind; uniform vec3 uTint; varying float vA,vSize;
        #include <fog_pars_fragment>
        void main(){
          vec2 pc = gl_PointCoord;
          float ax = abs(pc.x-.5+(pc.y-.5)*uWind*.13);
          float a = (1.-smoothstep(.35/vSize,1.1/vSize,ax))*smoothstep(0.,.22,pc.y)*smoothstep(1.,.72,pc.y);
          if(a<.02) discard;
          gl_FragColor = vec4(uTint, a*uOpacity*vA);
          #include <fog_fragment>
        }`
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return { pts, mat, max };
  }

  function makeSplash(max, banks) {
    const rects = Array.from({ length: 12 }, (_, i) => {
      const b = banks[i % Math.min(12, banks.length)];
      return new THREE.Vector4(b.x, b.z, b.w * .5, b.d * .5);
    });
    const seeds = new Float32Array(max * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = J.rnd();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uTime: { value: 0 }, uRain: { value: .6 }, uViewportHeight: { value: 900 },
        uTint: { value: new THREE.Color('#9dbeb8') }, uBanks: { value: rects }
      }]),
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime,uRain,uViewportHeight; uniform vec4 uBanks[12];
        varying float vA;
        #include <fog_pars_vertex>
        float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
        void main(){
          int bi = int(aSeed.x*12.);
          vec4 r = uBanks[0];
          for(int i=0;i<12;i++){ if(i==bi) r=uBanks[i]; }
          float cycle = uTime*(.7+aSeed.w*.5)+aSeed.y*13.7;
          float life = fract(cycle), age = clamp(life/.18,0.,1.);
          float seed = floor(cycle)+aSeed.z*937.;
          vec2 xz = r.xy + (vec2(hash(seed),hash(seed+9.))*2.-1.)*r.zw*.94;
          float angle = aSeed.w*6.283;
          xz += vec2(cos(angle),sin(angle))*age*.035;
          vec3 p = vec3(xz.x, .431+4.*age*(1.-age)*.035, xz.y);
          vec4 mvPosition = viewMatrix * vec4(p,1.);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(.007*uViewportHeight*projectionMatrix[1][1]/max(.3,-mvPosition.z),.6,2.4);
          vA = uRain*step(life,.18)*(1.-age)*.38;
          if((abs(xz.x)<5.4 && abs(xz.y+106.)<10.6) ||
             (abs(xz.x-9.)<2.65 && abs(xz.y+70.)<2.9) ||
             (abs(xz.x+6.)<8.3 && abs(xz.y+88.)<1.6)) vA=0.;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform vec3 uTint; varying float vA;
        #include <fog_pars_fragment>
        void main(){
          float a = (1.-smoothstep(.1,.5,length(gl_PointCoord-.5)))*vA;
          if(a<.01) discard;
          gl_FragColor = vec4(uTint,a);
          #include <fog_fragment>
        }`
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return { pts, mat, max };
  }

  /* eave drip lines: droplets accelerating off the roof edges */
  function makeDrips(max) {
    const eaves = [
      new THREE.Vector4(-5.4, -106, 4.5, 21.2), new THREE.Vector4(5.4, -106, 4.5, 21.2),
      new THREE.Vector4(6.35, -70, 3.1, 5.8), new THREE.Vector4(11.65, -70, 3.1, 5.8),
      new THREE.Vector4(-14.3, -88, 2.75, 3.2), new THREE.Vector4(2.3, -88, 2.75, 3.2)
    ];
    const seeds = new Float32Array(max * 4);
    for (let i = 0; i < max * 4; i++) seeds[i] = J.rnd();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uTime: { value: 0 }, uRain: { value: .6 }, uTint: { value: new THREE.Color('#dcefe9') },
        uEaves: { value: eaves }
      }]),
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime,uRain; uniform vec4 uEaves[6];
        varying float vA;
        #include <fog_pars_vertex>
        void main(){
          int ei = int(mod(aSeed.x*6.,6.));
          vec4 e = uEaves[0];
          for(int i=0;i<6;i++){ if(i==ei) e=uEaves[i]; }
          float T = sqrt(2.*max(.4,e.z-.46)/9.8);
          float ph = fract(uTime/(T*2.6)+aSeed.y*7.31);
          float tt = ph*T;
          float y = e.z - 4.9*tt*tt;
          vec3 p = vec3(e.x, y, e.y + (aSeed.z*2.-1.)*e.w*.5);
          vec4 mvPosition = viewMatrix * vec4(p,1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(2.*(25./max(1.,-mvPosition.z)), 1., 5.);
          vA = step(aSeed.w, uRain*.7)*step(.46,y)*smoothstep(0.,.05,ph)*(1.-smoothstep(.9,1.,ph));
          #include <fog_vertex>
        }`,
      fragmentShader: `
        uniform vec3 uTint; varying float vA;
        #include <fog_pars_fragment>
        void main(){
          vec2 pc = gl_PointCoord;
          float ax = abs(pc.x-.5);
          float a = smoothstep(.09,.02,ax)*smoothstep(0.,.15,pc.y)*smoothstep(1.,.6,pc.y);
          a += smoothstep(.16,.0,length(pc-vec2(.5,.82)))*.8;
          if(a*vA<.02) discard;
          gl_FragColor = vec4(uTint, a*vA*.55);
          #include <fog_fragment>
        }`
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    return { pts, mat, max };
  }

  /* cylindrical-billboard mist: correct vertical parallax while panning */
  function makeMist() {
    const tex = J.radialTex(256, [[0, 'rgba(255,255,255,.85)'], [.45, 'rgba(255,255,255,.32)'], [1, 'rgba(255,255,255,0)']]);
    const group = new THREE.Group();
    const sprites = [];
    const geo = new THREE.PlaneGeometry(1, 1);
    function add(x, y, z, sc, op, color, band) {
      const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: op, color: new THREE.Color(color), fog: false });
      const s = new THREE.Mesh(geo, m);
      s.position.set(x, y, z);
      s.scale.set(sc, sc * (band ? .13 : .42), 1);
      s.userData = { bx: x, sp: J.rr(.4, 1.1), ph: J.rr(0, 9), band: !!band };
      s.renderOrder = 2;
      group.add(s); sprites.push(s);
    }
    for (let i = 0; i < 12; i++) add(J.rr(-26, 26), J.rr(1.2, 6.5), -8 - i * 17 + J.rr(-6, 6), J.rr(26, 62), .16, '#cfe6e0', false);
    for (let i = 0; i < 5; i++) add(J.rr(-14, 14), .9, -132 - i * 16, 70, .2, '#d8ece6', true);
    return { group, sprites };
  }

  function makeReflection(renderer, world, opts) {
    const layer = opts.layer, planeY = opts.planeY || 0;
    const target = new THREE.WebGLRenderTarget(2, 2, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType, depthBuffer: true, stencilBuffer: false
    });
    const camera = new THREE.PerspectiveCamera();
    camera.layers.set(layer);
    const excluded = new Set();
    (opts.exclude || []).forEach(g => g.traverse(o => excluded.add(o)));
    world.scene.traverse(o => {
      if (excluded.has(o)) { o.layers.disable(layer); return; }
      if (o.isPoints) { o.layers.disable(layer); return; }
      if (o.isSprite && !opts.includeSprites) { o.layers.disable(layer); return; }
      if (o.isMesh || o.isSprite) o.layers.enable(layer);
    });
    const matrix = opts.matrix;
    opts.texture.value = target.texture;
    const look = new THREE.Vector3(), up = new THREE.Vector3(), normal = new THREE.Vector3(0, 1, 0);
    const plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
    const viewport = new THREE.Vector4(), scissor = new THREE.Vector4();
    let quality = 'med', width = 2, height = 2, ratio = 1, enabled = true;
    function resize(w, h, pr) {
      width = w; height = h; ratio = pr;
      const cap = opts.caps[quality] || 0;
      if (!cap) { enabled = false; return; }
      enabled = opts.allow !== false;
      const scale = Math.min(pr * .5, cap / Math.max(w, h));
      const rw = Math.max(2, Math.round(w * scale)), rh = Math.max(2, Math.round(h * scale));
      target.setSize(rw, rh);
      if (opts.texel) opts.texel.value.set(1 / rw, 1 / rh);
    }
    function setQuality(value, allow) { quality = value; if (allow !== undefined) opts.allow = allow; resize(width, height, ratio); }
    function render() {
      if (!enabled) return;
      const source = world.camera;
      source.updateMatrixWorld();
      camera.position.copy(source.position); camera.position.y = 2 * planeY - camera.position.y;
      source.getWorldDirection(look).add(source.position); look.y = 2 * planeY - look.y;
      up.set(0, 1, 0).applyQuaternion(source.quaternion); up.y *= -1;
      camera.up.copy(up); camera.lookAt(look); camera.updateMatrixWorld();
      camera.near = source.near; camera.far = source.far;
      camera.projectionMatrix.copy(source.projectionMatrix);
      matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
      matrix.multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
      plane.set(normal, -(planeY + .015)).applyMatrix4(camera.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const p = camera.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1 - .002; p[14] = clip.w;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      const previous = renderer.getRenderTarget(), scissorTest = renderer.getScissorTest();
      const reflectedTexture = opts.texture.value;
      renderer.getViewport(viewport); renderer.getScissor(scissor);
      try {
        // A reflection receiver must not sample the texture currently being drawn.
        opts.texture.value = null;
        renderer.setRenderTarget(target); renderer.setScissorTest(false);
        renderer.clear(); renderer.render(world.scene, camera);
      } finally {
        opts.texture.value = reflectedTexture;
        renderer.setRenderTarget(previous); renderer.setViewport(viewport);
        renderer.setScissor(scissor); renderer.setScissorTest(scissorTest);
      }
    }
    return { resize, render, setQuality, target, camera, get enabled() { return enabled; } };
  }

  /* ---------- cinematic post ---------- */
  const QUAD_VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
  const DEPTH_FN = `
    uniform sampler2D tDepth; uniform float uNear,uFar,uTanHalf,uAspect;
    float viewZ(vec2 uv){ float d=texture2D(tDepth,uv).x; return (uNear*uFar)/((uFar-uNear)*d-uFar); }
    vec3 viewPos(vec2 uv){ float vz=viewZ(uv); return vec3((uv*2.-1.)*vec2(uAspect*uTanHalf,uTanHalf)*(-vz), vz); }
`;
  function makePost(renderer, world) {
    const depthEffects = !J.lowPower && renderer.capabilities.isWebGL2;
    const hdr = depthEffects && renderer.extensions.has('EXT_color_buffer_float');
    const rtType = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const rtOpts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: rtType };
    let rtScene = new THREE.WebGLRenderTarget(2, 2, rtOpts);
    const samples = renderer.capabilities.isWebGL2 ? Math.min(J.lowPower ? 2 : 4, renderer.capabilities.maxSamples) : 0;
    rtScene.samples = samples;
    let depthTex = null;
    if (depthEffects) {
      depthTex = new THREE.DepthTexture(2, 2);
      depthTex.type = THREE.UnsignedIntType;
      rtScene.depthTexture = depthTex;
    }
    const mk = () => new THREE.WebGLRenderTarget(2, 2, { ...rtOpts, depthBuffer: false });
    const rtA = mk(), rtB = mk();
    const rtAO = depthEffects ? mk() : null, rtAO2 = depthEffects ? mk() : null;
    const quadGeo = new THREE.PlaneGeometry(2, 2);
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const sceneQ = new THREE.Scene();
    const brightMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uTh: { value: 1.0 } },
      vertexShader: QUAD_VS,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uTh; varying vec2 vUv;
        void main(){ vec3 c = texture2D(tDiffuse,vUv).rgb;
          float l = dot(c,vec3(.299,.587,.114));
          float w = smoothstep(uTh,uTh+.6,l);
          gl_FragColor = vec4(c*w,1.); }`
    });
    const blurMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, uDir: { value: new THREE.Vector2(1, 0) }, uRes: { value: new THREE.Vector2(2, 2) }, uScale: { value: 1 } },
      vertexShader: QUAD_VS,
      fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uDir,uRes; uniform float uScale; varying vec2 vUv;
        void main(){ vec2 px = uDir/uRes*uScale; vec3 c = texture2D(tDiffuse,vUv).rgb*.227;
          c += (texture2D(tDiffuse,vUv+px*1.384).rgb+texture2D(tDiffuse,vUv-px*1.384).rgb)*.316;
          c += (texture2D(tDiffuse,vUv+px*3.230).rgb+texture2D(tDiffuse,vUv-px*3.230).rgb)*.070;
          gl_FragColor = vec4(c,1.); }`
    });
    const aoMat = new THREE.ShaderMaterial({
      uniforms: {
        tDepth: { value: null }, uRes: { value: new THREE.Vector2(2, 2) },
        uNear: { value: .1 }, uFar: { value: 600 }, uTanHalf: { value: .5 }, uAspect: { value: 1 },
        uRadius: { value: .55 }, uIntensity: { value: .62 }
      },
      vertexShader: QUAD_VS,
      fragmentShader: DEPTH_FN + `
        uniform vec2 uRes; uniform float uRadius,uIntensity; varying vec2 vUv;
        void main(){
          float d0 = texture2D(tDepth,vUv).x;
          if(d0>=.9999){ gl_FragColor=vec4(1.); return; }
          vec3 P = viewPos(vUv);
          vec3 N = normalize(cross(dFdx(P),dFdy(P)));
          if(dot(N,-P)<0.) N=-N;
          vec3 T = normalize(cross(N,vec3(0.,1.,0.))+vec3(.001));
          vec3 B = cross(N,T);
          float occ = 0.;
          for(int i=0;i<8;i++){
            float fi=float(i);
            float a = fi*2.39996+.7;
            float r = uRadius*(fi+1.)/8.;
            vec3 sp = P + (T*cos(a)+B*sin(a))*r + N*r*.4;
            vec2 suv = (sp.xy/(-sp.z)/vec2(uAspect*uTanHalf,uTanHalf))*.5+.5;
            if(suv.x<0.||suv.x>1.||suv.y<0.||suv.y>1.) continue;
            float sd = viewZ(suv);
            float range = 1.-smoothstep(0.,uRadius*2.5,abs(sd-P.z));
            occ += step(sp.z+.03, sd)*range;
          }
          float ao = 1.-uIntensity*occ/8.;
          gl_FragColor = vec4(clamp(ao,0.,1.));
        }`
    });
    const aoBlurMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(2, 2) }, uNear: { value: .1 }, uFar: { value: 600 } },
      vertexShader: QUAD_VS,
      fragmentShader: `uniform sampler2D tDiffuse,tDepth; uniform vec2 uRes; uniform float uNear,uFar; varying vec2 vUv;
        float vz(vec2 uv){ float d=texture2D(tDepth,uv).x; return (uNear*uFar)/((uFar-uNear)*d-uFar); }
        void main(){
          float z0=vz(vUv); float sum=0., wsum=0.;
          for(int i=-1;i<=1;i++){ for(int j=-1;j<=1;j++){
            vec2 uv=vUv+vec2(float(i),float(j))/uRes;
            float w=1./(1.+abs(vz(uv)-z0)*8.);
            sum+=texture2D(tDiffuse,uv).r*w; wsum+=w;
          }}
          gl_FragColor=vec4(sum/wsum);
        }`
    });
    const filterTones = {
      green: new THREE.Vector3(-.75, .40, -.50),
      cyan: new THREE.Vector3(-.65, .16, .42),
      amber: new THREE.Vector3(.55, .05, -.60),
      violet: new THREE.Vector3(.40, -.25, .65)
    };
    const compMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null }, tBloom: { value: null }, tAO: { value: null },
        uBloom: { value: 0 }, uDusk: { value: 0 }, uVig: { value: .14 },
        uUseAO: { value: 0 }, uExposure: { value: .80 },
        uFilter: { value: .35 }, uFilterTone: { value: filterTones.cyan.clone() }
      },
      vertexShader: QUAD_VS,
      fragmentShader: `
        uniform sampler2D tScene,tBloom,tAO;
        uniform float uBloom,uDusk,uVig,uExposure,uUseAO,uFilter;
        uniform vec3 uFilterTone;
        varying vec2 vUv;
        vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
        void main(){
          vec3 col = texture2D(tScene,vUv).rgb;
          if(uUseAO>.5) col *= mix(1., texture2D(tAO,vUv).r, .7);
          if(uBloom>0.) col += texture2D(tBloom,vUv).rgb*uBloom;
          col = pow(aces(col*uExposure),vec3(1.12));
          float l = dot(col,vec3(.2126,.7152,.0722));
          float shadow = 1.-smoothstep(.04,.4,l);
          vec3 tinted = col * exp2(uFilterTone * uFilter * (.55 + .45 * shadow));
          col = tinted * ((l + .00001) / (dot(tinted,vec3(.2126,.7152,.0722)) + .00001));
          col = mix(col,col*vec3(1.04,1.,.94),uDusk*.35);
          col *= 1.-.12*uDusk;
          l = dot(col,vec3(.2126,.7152,.0722));
          col = mix(vec3(l),col,1.02);
          col *= 1.-uVig*smoothstep(.42,.92,distance(vUv,vec2(.5,.52)));
          col = mix(12.92*col,1.055*pow(max(col,vec3(0.)),vec3(1./2.4))-.055,step(vec3(.0031308),col));
          gl_FragColor = vec4(col,1.);
        }`
    });
    const quad = new THREE.Mesh(quadGeo, compMat); sceneQ.add(quad);
    function pass(mat, target) {
      quad.material = mat;
      renderer.setRenderTarget(target);
      renderer.render(sceneQ, cam);
    }
    let useAO = false, useBloom = false;
    function resize(w, h, pr) {
      const W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr));
      rtScene.setSize(W, H);
      const bw = hdr ? Math.max(2, W >> 2) : 2, bh = hdr ? Math.max(2, H >> 2) : 2;
      rtA.setSize(bw, bh); rtB.setSize(bw, bh);
      blurMat.uniforms.uRes.value.set(bw, bh);
      if (depthEffects) {
        const hw = Math.max(2, W >> 1), hh = Math.max(2, H >> 1);
        rtAO.setSize(hw, hh); rtAO2.setSize(hw, hh);
        aoMat.uniforms.uRes.value.set(hw, hh);
        aoBlurMat.uniforms.uRes.value.set(hw, hh);
        aoMat.uniforms.uNear.value = aoBlurMat.uniforms.uNear.value = world.camera.near;
        aoMat.uniforms.uFar.value = aoBlurMat.uniforms.uFar.value = world.camera.far;
      }
    }
    function setQuality(q) {
      useAO = depthEffects && q !== 'low';
      useBloom = hdr && q !== 'low';
      compMat.uniforms.uUseAO.value = useAO ? 1 : 0;
    }
    function render(world) {
      renderer.setRenderTarget(rtScene);
      renderer.render(world.scene, world.camera);
      if (useBloom) {
        brightMat.uniforms.tDiffuse.value = rtScene.texture;
        pass(brightMat, rtA);
        blurMat.uniforms.tDiffuse.value = rtA.texture;
        blurMat.uniforms.uDir.value.set(1, 0); pass(blurMat, rtB);
        blurMat.uniforms.tDiffuse.value = rtB.texture;
        blurMat.uniforms.uDir.value.set(0, 1); pass(blurMat, rtA);
      }
      if (useAO) {
        aoMat.uniforms.uTanHalf.value = Math.tan(world.camera.fov * Math.PI / 360);
        aoMat.uniforms.uAspect.value = world.camera.aspect;
        aoMat.uniforms.tDepth.value = depthTex;
        pass(aoMat, rtAO);
        aoBlurMat.uniforms.tDiffuse.value = rtAO.texture;
        aoBlurMat.uniforms.tDepth.value = depthTex;
        pass(aoBlurMat, rtAO2);
      }
      compMat.uniforms.tScene.value = rtScene.texture;
      compMat.uniforms.tBloom.value = rtA.texture;
      compMat.uniforms.tAO.value = rtAO2 ? rtAO2.texture : null;
      compMat.uniforms.uDusk.value = J.state.dusk;
      compMat.uniforms.uFilter.value = J.state.filter;
      compMat.uniforms.uFilterTone.value.copy(filterTones[J.state.filterTone]);
      compMat.uniforms.uBloom.value = useBloom ? J.state.glow * .12 : 0;
      compMat.uniforms.uExposure.value = .80 - J.state.dusk * .02;
      pass(compMat, null);
    }
    return { resize, render, setQuality, compMat };
  }

  function makeAudio() {
    const recording = document.getElementById('rainAudio');
    let ctx = null, master = null, started = false, starting = false, attempt = 0, elVol = true;
    function init() {
      if (started) return;
      started = true;
      // Browsers differ: some ignore media element volume (iOS), some fail to route the
      // element through WebAudio. Probe which control actually works and use that one.
      recording.volume = .5;
      elVol = Math.abs(recording.volume - .5) < .001;
      recording.volume = 1;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && !elVol) {
        try {
          ctx = new AC(); master = ctx.createGain(); master.gain.value = 0;
          ctx.createMediaElementSource(recording).connect(master); master.connect(ctx.destination);
        } catch (e) { ctx = null; master = null; }
      }
    }
    function pause() {
      attempt++; starting = false; recording.pause();
      if (master) master.gain.setTargetAtTime(0, ctx.currentTime, .08);
      else recording.volume = 0;
    }
    function failed() {
      if (!J.state.sound) return;
      J.state.sound = false; pause();
      window.dispatchEvent(new Event('jn:rain-audio-error'));
    }
    async function resume(retried) {
      if (!started || !J.state.sound || document.hidden || starting) return;
      if (!recording.paused) {
        // Playing but silent can happen when the context got suspended (e.g. iOS interruption):
        // a trusted interaction resumes it without restarting the recording.
        if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
        return;
      }
      const current = ++attempt; starting = true;
      try {
        if (recording.error) recording.load();
        const play = recording.play();
        await Promise.all([play, ctx && ctx.state === 'suspended' ? ctx.resume() : undefined]);
        if (current === attempt) starting = false;
      } catch (error) {
        if (current !== attempt) return;
        starting = false;
        // Autoplay blocked: the rain stays switched on and begins with the first interaction.
        if (error && error.name === 'NotAllowedError') {
          if (!retried && navigator.userActivation && navigator.userActivation.hasBeenActive) resume(true);
          return;
        }
        if (!document.hidden) failed();
      }
    }
    function setEnabled(enabled) {
      if (enabled) { init(); resume(); }
      else pause();
    }
    let fadePaused = false;
    function update(rain) {
      if (!started) return;
      // Rain volume follows the 雨势 slider and the ending fade only — nothing else may override it.
      const volume = J.state.sound && !document.hidden ? .8 * Math.pow(rain, .85) : 0;
      if (master) master.gain.setTargetAtTime(volume, ctx.currentTime, .18);
      if (!master) recording.volume = volume;
      // Some mobile browsers ignore media element volume: enforce silence audibly via pause/play.
      if (volume <= 0) {
        if (!recording.paused) { fadePaused = true; recording.pause(); }
      } else if (fadePaused) {
        // Keep retrying until it actually plays — a one-shot resume can lose to an
        // autoplay rejection and leave the rain silent after rewinding the tour.
        if (recording.paused) resume();
        else fadePaused = false;
      }
    }
    recording.addEventListener('error', failed);
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else resume(); });
    return { init, resume, setEnabled, update };
  }

  J.createFX = function (renderer, world) {
    const rain = makeRain(J.lowPower ? 1800 : 4200); world.scene.add(rain.pts);
    const near = makeRain(J.lowPower ? 180 : 620, { size: .24, spread: 15, height: 16, speed: 1.45 }); world.scene.add(near.pts);
    const splash = makeSplash(520, world.banks); world.scene.add(splash.pts);
    const drips = makeDrips(240); world.scene.add(drips.pts);
    const mist = makeMist(); world.scene.add(mist.group);
    const post = makePost(renderer, world);
    const atmo = [world.veils.grp, mist.group, world.groundFog.grp];
    const reflection = makeReflection(renderer, world, {
      layer: 1, planeY: 0, caps: J.lowPower ? { low: 192, med: 256, high: 384 } : { low: 256, med: 512, high: 768 },
      matrix: world.water.mat.uniforms.uReflectionMatrix.value,
      texture: world.water.mat.uniforms.tReflection,
      texel: world.water.mat.uniforms.uTexel,
      includeSprites: true, exclude: atmo.concat([world.water.mesh])
    });
    const ground = makeReflection(renderer, world, {
      layer: 2, planeY: .42, caps: { low: 0, med: 384, high: 512 },
      matrix: world.groundMatrix, texture: world.groundTexture, texel: world.groundTexel,
      includeSprites: true, exclude: atmo.concat([world.water.mesh]), allow: !J.lowPower
    });
    const audio = makeAudio();
    let qualFactor = .75;
    const mistDay = new THREE.Color('#abbfb3'), mistDusk = new THREE.Color('#93a4a8');
    const tmp = new THREE.Color();
    const fwd = new THREE.Vector3();
    function update(t, dt, chapter) {
      const S = J.state;
      // 雨歇 · 巷尽：终章雨丝、水花与雨声一同淡出至无，回卷可复雨。
      const chRain = S.rain * (1 - J.smooth(J.clamp(chapter - 4, 0, 1)));
      rain.mat.uniforms.uTime.value = t;
      rain.mat.uniforms.uWind.value = S.wind * 1.4;
      rain.mat.uniforms.uOpacity.value = .10 + chRain * .26;
      rain.mat.uniforms.uTint.value.copy(RAIN_DAY).lerp(RAIN_DUSK, S.dusk);
      rain.mat.uniforms.uCenter.value.copy(world.camera.position);
      const density = Math.pow(chRain, 1.35);
      const n = Math.floor(rain.max * qualFactor * density);
      rain.pts.geometry.setDrawRange(0, n);
      world.camera.getWorldDirection(fwd);
      near.mat.uniforms.uTime.value = t;
      near.mat.uniforms.uWind.value = S.wind * 1.6;
      near.mat.uniforms.uOpacity.value = .07 + chRain * .19;
      near.mat.uniforms.uTint.value.copy(RAIN_DAY).lerp(RAIN_DUSK, S.dusk);
      near.mat.uniforms.uCenter.value.copy(world.camera.position).addScaledVector(fwd, 5);
      near.pts.geometry.setDrawRange(0, Math.floor(near.max * qualFactor * density));
      splash.mat.uniforms.uTime.value = t;
      splash.mat.uniforms.uRain.value = chRain;
      splash.pts.geometry.setDrawRange(0, Math.floor(splash.max * qualFactor * chRain));
      drips.mat.uniforms.uTime.value = t;
      drips.mat.uniforms.uRain.value = chRain;
      drips.pts.geometry.setDrawRange(0, Math.floor(drips.max * qualFactor * chRain));
      mist.sprites.forEach(s => {
        const u = s.userData;
        s.position.x = u.bx + Math.sin(t * .05 * u.sp + u.ph) * (10 + S.wind * 8) + Math.sin(t * .018 + u.ph) * 6;
        const distance = Math.abs(world.camera.position.z - s.position.z);
        const fade = J.smooth(J.clamp((distance - 20) / 35, 0, 1));
        s.material.opacity = fade * S.mist * (u.band ? .25 : .19) * (u.band ? 1 : (.7 + .3 * Math.sin(t * .1 + u.ph)));
        s.material.color.copy(tmp.copy(mistDay).lerp(mistDusk, S.dusk));
        s.rotation.y = Math.atan2(world.camera.position.x - s.position.x, world.camera.position.z - s.position.z);
      });
      audio.update(chRain);
    }
    function setQuality(q) {
      qualFactor = q === 'low' ? .4 : q === 'med' ? .75 : 1;
      post.setQuality(q);
      reflection.setQuality(q);
      ground.setQuality(q, !J.lowPower && q !== 'low');
      world.groundOn.value = ground.enabled ? 1 : 0;
    }
    function resize(w, h, pr) {
      [rain, near, splash].forEach(effect => { effect.mat.uniforms.uViewportHeight.value = h * pr; });
      reflection.resize(w, h, pr); ground.resize(w, h, pr); post.resize(w, h, pr);
      world.groundOn.value = ground.enabled ? 1 : 0;
    }
    function render(scene, t) {
      if (world.key.shadow.needsUpdate) renderer.shadowMap.needsUpdate = true;
      reflection.render(); ground.render(); post.render(scene, t);
    }
    return { update, resize, render, setQuality, audio, rain, mist, reflection, ground, post };
  };
})();