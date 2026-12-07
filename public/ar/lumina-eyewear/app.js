'use strict';

const $ = id => document.getElementById(id);
const mindarUrl = 'https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-face-three.prod.js';
const visionUrl = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
const defaults = {
  clientName: 'VinKand Technologies',
  title: document.body.dataset.entry === 'effects' ? 'Three.js Effects Studio' : 'Virtual Try-On Studio',
  subtitle: 'Inspect eyewear finishes under four lighting setups or try them on with your camera.',
  ctaText: 'Discuss a deployment', ctaUrl: 'mailto:dhanuvanth@vinkand.com',
  faceScale: 9, faceOffset: [0, -.6, 1.1], blendshapes: true,
  skus: [{ name: 'Contour optical', shape: 'optical' }, { name: 'Contour sun', shape: 'sun' }],
  finishes: [
    { name: 'Pale Gold', color: '#d8ab73', metallic: .88, roughness: .26 },
    { name: 'Black Ceramic', color: '#313345', metallic: .45, roughness: .36 },
    { name: 'Rose Alloy', color: '#dc8b84', metallic: .75, roughness: .32 },
    { name: 'Ice Titanium', color: '#94c7e0', metallic: .9, roughness: .28 },
  ],
};
const lighting = {
  'Studio Rim': [0xffd3b2, 0x8075ff, 0x2b2145, 2.7],
  'Cyberpunk Neon': [0xf661ec, 0x26dfff, 0x1c174d, 3.4],
  'Golden Hour': [0xffbc62, 0xf2714d, 0x422337, 3.1],
  'Clean Retail': [0xffffff, 0xbddeff, 0x383c51, 2.2],
};
const views = ['Hero Orbit', 'Macro Lens Inspection', 'Exploded View'];
const asset = url => location.protocol === 'file:' ? window.VINKAND_AR_ASSETS?.[url] || url : url;
const status = message => { $('status').textContent = message; };
const tick = () => performance.now() / 1000;
const models = new Map();
let config, THREE, GLTFLoader, RoomEnvironment, studio, live, selectedFinish, skuIndex = 0;
let cameraGeneration = 0;
let lightName = Object.keys(lighting)[0], viewName = views[0];

function choiceGroup(container, items, select) {
  items.forEach((item, index) => {
    const button = document.createElement('button');
    button.textContent = item.name || item;
    button.setAttribute('aria-pressed', index === 0);
    if (item.color) {
      button.className = 'swatch';
      button.style.setProperty('--swatch', item.color);
    }
    button.onclick = () => {
      for (const child of container.children) child.setAttribute('aria-pressed', child === button);
      select(item);
    };
    container.append(button);
  });
}

function lights(scene) {
  const fill = new THREE.HemisphereLight(0xd8e7ff, 0x584257, 1.1);
  const key = new THREE.DirectionalLight(0xffffff, 2.7);
  const rim = new THREE.DirectionalLight(0x8075ff, 2);
  key.position.set(-3, 5, 6);
  rim.position.set(4, 1, -4);
  scene.add(fill, key, rim);
  return { key, rim };
}

function eyewear(shape) {
  const group = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial();
  const lens = new THREE.MeshPhysicalMaterial({
    color: shape === 'sun' ? 0x39436b : 0x6094ab, metalness: .16, roughness: .16,
    transparent: true, opacity: shape === 'sun' ? .77 : .22, depthWrite: false, clearcoat: 1,
  });
  const width = .39, height = shape === 'sun' ? .24 : .28;
  const outline = new THREE.Shape();
  for (let i = 0; i <= 80; i++) {
    const angle = i / 80 * Math.PI * 2;
    const rounded = value => Math.sign(value) * Math.abs(value) ** .68;
    const point = [rounded(Math.cos(angle)) * width, rounded(Math.sin(angle)) * height];
    if (i === 0) outline.moveTo(...point); else outline.lineTo(...point);
  }
  const tube = (points, radius) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point))), 30, radius, 10, false), frame);
  for (const side of [-1, 1]) {
    const assembly = new THREE.Group();
    assembly.position.x = side * .48;
    assembly.userData.explode = new THREE.Vector3(side * .25, 0, 0);
    const outlinePath = new THREE.CatmullRomCurve3(outline.getPoints().slice(0, -1).map(p => new THREE.Vector3(p.x, p.y, 0)), true);
    assembly.add(new THREE.Mesh(new THREE.TubeGeometry(outlinePath, 80, .033, 12, true), frame));
    const lensMesh = new THREE.Mesh(new THREE.ShapeGeometry(outline, 32), lens);
    lensMesh.position.z = -.015;
    lensMesh.userData.fixedFinish = true;
    assembly.add(lensMesh);
    group.add(assembly);
    const temple = tube([[side * .87,.09,0],[side * .92,.09,-.3],[side * .92,.08,-.65],[side * .91,-.05,-1]], .035);
    temple.userData.explode = new THREE.Vector3(side * .47, 0, -.3);
    group.add(temple);
  }
  group.add(tube([[-.115,.05,0],[0,.1,.055],[.115,.05,0]], .032));
  return group;
}

function applyFinish(root) {
  if (!root) return;
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.userData.fixedFinish) return;
    for (const material of [].concat(mesh.material)) {
      material.color?.set(selectedFinish.color);
      if (material.isMeshStandardMaterial) {
        material.metalness = selectedFinish.metallic;
        material.roughness = selectedFinish.roughness;
      }
    }
  });
}

async function setProduct(view, forFace = false) {
  const revision = ++view.revision;
  const sku = config.skus[skuIndex];
  const url = forFace ? sku.faceModelSrc || config.faceModelSrc : sku.modelSrc || config.modelSrc;
  let source;
  if (url) {
    if (!models.has(url)) models.set(url, new GLTFLoader().loadAsync(asset(url)).then(gltf => gltf.scene).catch(() => null));
    source = await models.get(url);
  }
  if (revision !== view.revision) return;
  if (url && !source) status('Configured model unavailable. Showing procedural eyewear.');
  const product = new THREE.Group();
  if (source) {
    const object = source.clone();
    const box = new THREE.Box3().setFromObject(object);
    const size = box.getSize(new THREE.Vector3());
    object.position.sub(box.getCenter(new THREE.Vector3()));
    object.traverse(mesh => {
      if (!mesh.isMesh) return;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(material => material.clone()) : mesh.material.clone();
      const direction = new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld);
      if (direction.lengthSq() < .001) direction.set(.7, .4, .3);
      mesh.userData.explode = direction.normalize().multiplyScalar(Math.max(size.x, size.y, size.z) * .26);
    });
    product.add(object);
    product.scale.setScalar(1.94 / (Math.max(size.x, size.y, size.z) || 1));
  } else {
    product.add(eyewear(sku.shape));
  }
  if (view.product) {
    const materials = new Set();
    view.product.traverse(mesh => {
      if (!mesh.isMesh) return;
      for (const material of [].concat(mesh.material)) materials.add(material);
      if (view.ownsGeometry) mesh.geometry.dispose();
    });
    for (const material of materials) material.dispose();
    view.root.remove(view.product);
  }
  view.product = product;
  view.ownsGeometry = !source;
  view.explodable = [];
  product.traverse(object => {
    if (object.userData.explode) view.explodable.push({ object, origin: object.position.clone(), offset: object.userData.explode });
  });
  view.root.add(product);
  applyFinish(product);
}

function makeEffects(scene) {
  const uniforms = { uTime: { value: 0 }, uTint: { value: new THREE.Color(0x8075ff) } };
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 vUv;
      void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float uTime; uniform vec3 uTint;
      void main(){
        vec2 p=(vUv-.5)*2.; float r=length(p);
        float ray=.75+.25*sin(11.*atan(p.y,p.x)+uTime*1.4);
        float halo=exp(-9.*r*r)*.55+exp(-24.*abs(r-.48))*.22*ray;
        gl_FragColor=vec4(uTint,halo*(1.-smoothstep(.65,1.,r)));
      }`,
  }));
  glow.position.z = -1.6;
  scene.add(glow);
  const positions = new Float32Array(720 * 3);
  for (let index = 0; index < positions.length; index++) positions[index] = (Math.random() - .5) * 10;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const particles = new THREE.Points(geometry, new THREE.PointsMaterial({
    color: 0xbdb0f6, size: .025, opacity: .7, transparent: true, depthWrite: false,
  }));
  scene.add(particles);
  return { uniforms, particles };
}

function studioLighting() {
  if (!studio) return;
  const [key, rim, tint, strength] = lighting[lightName];
  studio.lights.key.color.set(key);
  studio.lights.key.intensity = strength;
  studio.lights.rim.color.set(rim);
  studio.effects.uniforms.uTint.value.set(rim);
  studio.effects.particles.material.color.set(rim);
  studio.scene.background.set(tint);
  studio.scene.background.multiplyScalar(.32);
}

function startStudio() {
  const container = $('studio');
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  container.replaceChildren(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, .06).texture;
  room.dispose();
  pmrem.dispose();
  const camera = new THREE.PerspectiveCamera(36, 1, .1, 60);
  camera.position.set(0, .35, 4.3);
  const root = new THREE.Group();
  scene.add(root);
  studio = { root, scene, lights: lights(scene), effects: makeEffects(scene), revision: 0 };
  studioLighting();
  setProduct(studio);
  new ResizeObserver(() => {
    if (!container.clientWidth || !container.clientHeight) return;
    renderer.setSize(container.clientWidth, container.clientHeight, false);
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
  }).observe(container);
  renderer.setAnimationLoop(() => {
    if (container.hidden) return;
    const time = tick();
    const macro = viewName === views[1];
    const exploded = viewName === views[2];
    camera.position.x += ((macro ? .75 : Math.sin(time * .53) * .78) - camera.position.x) * .045;
    camera.position.y += ((exploded ? .75 : .28) - camera.position.y) * .045;
    const distance = macro ? 2.35 : exploded ? 4.75 : 4.05;
    camera.position.z += (distance * Math.max(1, .9 / camera.aspect) - camera.position.z) * .045;
    camera.lookAt(macro ? .35 : 0, 0, 0);
    root.rotation.y = Math.sin(time * .55) * (macro ? .09 : .21);
    root.position.y = Math.sin(time * 1.35) * .065;
    for (const { object, origin, offset } of studio.explodable || []) {
      const amount = exploded ? 1 : 0;
      object.position.x += (origin.x + offset.x * amount - object.position.x) * .09;
      object.position.y += (origin.y + offset.y * amount - object.position.y) * .09;
      object.position.z += (origin.z + offset.z * amount - object.position.z) * .09;
    }
    studio.effects.uniforms.uTime.value = time;
    studio.effects.particles.rotation.z = time * .075;
    renderer.render(scene, camera);
  });
}

function fallback() {
  const container = $('studio');
  const canvas = document.createElement('canvas');
  container.replaceChildren(canvas);
  const ctx = canvas.getContext('2d');
  function draw() {
    if (!canvas.isConnected) return;
    requestAnimationFrame(draw);
    if (container.hidden || !ctx) return;
    if (canvas.width !== container.clientWidth || canvas.height !== container.clientHeight) {
      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
    }
    const { width, height } = canvas;
    const time = tick();
    const [, rim, tint] = lighting[lightName];
    const hex = color => '#' + color.toString(16).padStart(6, '0');
    const gradient = ctx.createRadialGradient(width / 2, height / 2, 5, width / 2, height / 2, Math.max(width, height) * .68);
    gradient.addColorStop(0, hex(tint));
    gradient.addColorStop(1, '#101119');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = hex(rim);
    for (let i = 0; i < 120; i++) ctx.fillRect((i * 93 + time * (i % 8 + 2)) % width, (i * 127 + Math.sin(time + i) * 15 + height) % height, 1.5, 1.5);
    const scale = Math.min(width, height) * (viewName === views[1] ? .008 : .006);
    ctx.save();
    ctx.translate(width / 2, height / 2 + Math.sin(time * 1.8) * 9);
    ctx.scale(scale * (.91 + Math.sin(time) * .09), scale);
    ctx.strokeStyle = selectedFinish.color;
    ctx.lineWidth = 3;
    const spread = viewName === views[2] ? 55 : 37;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(side * spread - 32, -22, 64, 44, 13);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-spread + 32, 0);
    ctx.quadraticCurveTo(0, -8, spread - 32, 0);
    ctx.stroke();
    ctx.restore();
  }
  draw();
}

async function expressionTracking(instance, generation) {
  if (!config.blendshapes) return;
  const { FilesetResolver, FaceLandmarker } = await import(visionUrl + '/vision_bundle.mjs');
  const vision = await FilesetResolver.forVisionTasks(visionUrl + '/wasm');
  const tracker = await FaceLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task' },
    runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true,
  });
  if (!live?.running || cameraGeneration !== generation) tracker.close();
  else live.expressions = tracker;
}

function studioMode(message = 'Interactive product studio active.') {
  cameraGeneration++;
  if (live?.running) {
    live.instance.renderer.setAnimationLoop(null);
    live.instance.stop();
    live.running = false;
    live.expressions?.close();
    live.expressions = undefined;
    live.lastExpression = 0;
  }
  $('studio').hidden = false;
  $('camera').hidden = true;
  $('studio-mode').setAttribute('aria-pressed', 'true');
  $('live-mode').setAttribute('aria-pressed', 'false');
  status(message);
}

async function startFace() {
  if (!THREE || !navigator.mediaDevices?.getUserMedia) {
    studioMode('Live try-on requires a compatible browser, WebGL and a secure context.');
    return;
  }
  if (live?.running || config.skus[skuIndex].studioOnly) return;
  const generation = ++cameraGeneration;
  $('live-mode').disabled = $('studio-mode').disabled = true;
  try {
    $('camera').hidden = false;
    $('studio').hidden = true;
    $('studio-mode').setAttribute('aria-pressed', 'false');
    $('live-mode').setAttribute('aria-pressed', 'true');
    status('Starting face tracking…');
    if (!live) {
      const { MindARThree } = await import(mindarUrl);
      const instance = new MindARThree({ container: $('camera') });
      const light = lights(instance.scene);
      const occluder = instance.addFaceMesh();
      occluder.material.dispose();
      occluder.material = new THREE.MeshBasicMaterial({ colorWrite: false });
      occluder.renderOrder = -1;
      instance.scene.add(occluder);
      const bridge = instance.addAnchor(168);
      const forehead = instance.addAnchor(10);
      const temples = [instance.addAnchor(127), instance.addAnchor(356)];
      const root = new THREE.Group();
      root.position.fromArray(config.faceOffset);
      root.scale.setScalar(config.faceScale);
      bridge.group.add(root);
      const glowMaterial = new THREE.MeshBasicMaterial({ color: selectedFinish.color, transparent: true, opacity: .18, depthWrite: false });
      for (const anchor of [forehead, ...temples]) {
        const marker = new THREE.Mesh(new THREE.TorusGeometry(.45, .055, 8, 32), glowMaterial);
        marker.position.z = .6;
        anchor.group.add(marker);
      }
      live = { instance, root, light, glowMaterial, revision: 0, lastExpression: 0 };
      setProduct(live, true);
    }
    await live.instance.start();
    live.running = true;
    status('Center your face in the camera to try on the selected finish.');
    const { instance } = live;
    expressionTracking(instance, generation).catch(() => {});
    instance.renderer.setAnimationLoop(() => {
      const now = performance.now();
      if (live.expressions && instance.video.readyState >= 2 && now - live.lastExpression > 100) {
        live.lastExpression = now;
        try {
          const output = live.expressions.detectForVideo(instance.video, now).faceBlendshapes[0]?.categories || [];
          const smile = output.find(item => item.categoryName === 'mouthSmileLeft')?.score || 0;
          live.glowMaterial.opacity = .18 + smile * .48;
        } catch {
          live.expressions.close();
          live.expressions = undefined;
        }
      }
      instance.renderer.render(instance.scene, instance.camera);
    });
  } catch {
    live?.instance.video?.srcObject?.getTracks().forEach(track => track.stop());
    live?.instance.video?.remove();
    studioMode('Camera startup failed. Product studio active.');
  } finally {
    $('live-mode').disabled = $('studio-mode').disabled = false;
  }
}

async function start() {
  const supplied = window.VINKAND_AR_CONFIG || (location.protocol !== 'file:' && await fetch('./config.json').then(r => r.ok ? r.json() : {}).catch(() => ({})));
  config = { ...defaults, ...supplied };
  document.title = $('title').textContent = config.title;
  $('brand').textContent = config.clientName;
  $('subtitle').textContent = config.subtitle;
  $('hud-cta').textContent = config.ctaText;
  $('hud-cta').href = config.ctaUrl;
  selectedFinish = config.finishes[0];
  for (const [index, sku] of config.skus.entries()) $('sku').add(new Option(sku.name, index));
  $('sku').onchange = () => {
    skuIndex = Number($('sku').value);
    const studioOnly = !!config.skus[skuIndex].studioOnly;
    if (studioOnly && live?.running) studioMode();
    $('live-mode').disabled = studioOnly;
    if (studio) setProduct(studio);
    if (live && !studioOnly) setProduct(live, true);
  };
  choiceGroup($('finishes'), config.finishes, finish => {
    selectedFinish = finish;
    applyFinish(studio?.product);
    applyFinish(live?.product);
    live?.glowMaterial.color.set(finish.color);
  });
  choiceGroup($('lighting'), Object.keys(lighting), name => {
    lightName = name;
    studioLighting();
  });
  choiceGroup($('views'), views, name => { viewName = name; });
  $('live-mode').disabled = !!config.skus[skuIndex].studioOnly;
  $('studio-mode').onclick = () => studioMode();
  $('live-mode').onclick = startFace;
  fallback();
  try {
    [THREE, { GLTFLoader }, { RoomEnvironment }] = await Promise.all([
      import('three'), import('three/addons/loaders/GLTFLoader.js'), import('three/addons/environments/RoomEnvironment.js'),
    ]);
    startStudio();
    status('Interactive product studio active.');
  } catch {
    THREE = undefined;
    fallback();
    status('Canvas studio preview active. Live try-on requires WebGL.');
  }
}
start();
