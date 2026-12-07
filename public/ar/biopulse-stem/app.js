'use strict';

const $ = id => document.getElementById(id);
const example = 'https://raw.githubusercontent.com/hiukim/mind-ar-js/v1.2.5/examples/image-tracking/assets/card-example/';
const mindarUrl = 'https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image-three.prod.js';
const defaults = {
  clientName: 'VinKand Technologies', title: 'Print-to-AR Inspector',
  subtitle: 'Scan a printed target or inspect its interactive desktop simulation.',
  imageTargetSrc: example + 'card.mind', targetPreviewImage: example + 'card.png',
  ctaText: 'Discuss this experience', ctaUrl: 'mailto:dhanuvanth@vinkand.com',
  layers: [
    { name: 'Exterior', description: 'Inspect the assembled form.', color: '#e7b271' },
    { name: 'Structure', description: 'Trace the supporting structure.', color: '#63dbd1', wireframe: true },
    { name: 'Services', description: 'Highlight internal service paths.', color: '#8baaff' },
  ],
};
const asset = url => location.protocol === 'file:' ? window.VINKAND_AR_ASSETS?.[url] || url : url;
const status = message => { $('status').textContent = message; };
let config, THREE, GLTFLoader, desktop, live, layer = 0;
const models = new Map();
const pointers = new Map();
const clock = () => performance.now() / 1000;
const fallbackImage = new Image();

function setupGestures(container) {
  container.addEventListener('pointerdown', event => {
    container.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, [event.clientX, event.clientY]);
  });
  container.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const previous = pointers.get(event.pointerId);
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
    const next = [event.clientX, event.clientY];
    if (other) {
      const dist = point => Math.hypot(point[0] - other[0], point[1] - other[1]);
      $('scale').value = Number($('scale').value) * dist(next) / Math.max(1, dist(previous));
    } else {
      const degrees = Number($('rotation').value) + (next[0] - previous[0]) * .65;
      $('rotation').value = ((degrees + 540) % 360) - 180;
    }
    pointers.set(event.pointerId, next);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) container.addEventListener(type, event => pointers.delete(event.pointerId));
}

function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xe3eeff, 0x736045, 2));
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(2, 3, 4);
  scene.add(key);
}

function labelTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#101b25';
  ctx.fillRect(0, 0, 512, 80);
  ctx.strokeStyle = '#77ece0';
  ctx.strokeRect(2, 2, 508, 76);
  ctx.font = 'bold 34px system-ui';
  ctx.fillStyle = '#e6fffd';
  ctx.fillText(text, 22, 52, 468);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function overlay(root) {
  const pivot = new THREE.Group();
  const model = new THREE.Group();
  const ringMaterial = new THREE.MeshBasicMaterial({ color: 0x75ffe3, transparent: true, opacity: .7 });
  const rings = [.28, .34].map((radius, index) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, .005, 8, 80), ringMaterial.clone());
    ring.position.z = .025 + .04 * index;
    root.add(ring);
    return ring;
  });
  const labels = config.layers.map((entry, index) => {
    const pin = new THREE.Mesh(new THREE.SphereGeometry(.013), new THREE.MeshBasicMaterial({ color: 0x81f4dd }));
    pin.position.set(.26 - .51 * (index % 2), .16 - index * .04, .27);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(entry.name), depthTest: false }));
    label.position.copy(pin.position).add(new THREE.Vector3(0, .045, 0));
    label.scale.set(.28, .044, 1);
    label.renderOrder = 2;
    root.add(pin, label);
    return [pin, label];
  });
  pivot.add(model);
  root.add(pivot);
  const view = { pivot, model, rings, labels, revision: 0 };
  updateModel(view);
  return view;
}

async function updateModel(view) {
  const revision = ++view.revision;
  const entry = config.layers[layer];
  const url = entry.modelSrc || config.modelSrc;
  let source;
  if (url) {
    if (!models.has(url)) models.set(url, new GLTFLoader().loadAsync(asset(url)).then(gltf => gltf.scene).catch(() => null));
    source = await models.get(url);
  }
  if (revision !== view.revision) return;
  if (url && !source && !live) status('Configured model unavailable. Showing the interactive demonstration model.');
  view.model.traverse(object => {
    if (!object.isMesh) return;
    for (const material of [].concat(object.material)) material.dispose();
    if (view.ownsGeometry) object.geometry.dispose();
  });
  view.ownsGeometry = !source;
  view.model.clear();
  let object;
  if (source) {
    let skinned = false;
    source.traverse(n => { if (n.isSkinnedMesh) skinned = true; });
    if (skinned) {
      object = new THREE.Group();
      source.traverse(n => {
        if (!n.isMesh) return;
        object.add(new THREE.Mesh(n.geometry, n.material));
      });
    } else {
      object = source.clone();
    }
  } else {
    object = new THREE.Mesh(new THREE.IcosahedronGeometry(.3, 1), new THREE.MeshStandardMaterial());
  }
  const box = new THREE.Box3().setFromObject(object);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scaleFactor = .55 / maxDim;
  object.scale.multiplyScalar(scaleFactor);
  object.position.sub(center.multiplyScalar(scaleFactor));
  view.model.scale.setScalar(1);
  object.traverse(mesh => {
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const updated = materials.map(original => {
      const material = original.clone();
      if (entry.color && material.color) material.color.set(entry.color);
      material.wireframe = !!entry.wireframe;
      return material;
    });
    mesh.material = Array.isArray(mesh.material) ? updated : updated[0];
  });
  view.model.add(object);
}

function animate(view) {
  const time = clock();
  view.pivot.position.z = .26 + Math.sin(time * 1.8) * .035;
  view.pivot.rotation.set(.13, Number($('rotation').value) * Math.PI / 180 + time * .55, 0);
  view.pivot.scale.setScalar(Number($('scale').value));
  for (const [index, ring] of view.rings.entries()) {
    ring.rotation.x = Math.sin(time * 1.1 + index) * .2;
    ring.material.opacity = .45 + Math.sin(time * 2 + index) * .2;
  }
  for (const [index, items] of view.labels.entries()) for (const item of items) item.visible = index === layer;
}

function fallback() {
  const container = $('preview');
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
    ctx.clearRect(0, 0, width, height);
    const cardWidth = Math.min(width * .72, 570);
    const cardHeight = cardWidth * (fallbackImage.naturalHeight / fallbackImage.naturalWidth || .6);
    ctx.save();
    ctx.translate(width / 2, height * .56);
    ctx.transform(1, -.15, .28, .65, 0, 0);
    ctx.fillStyle = '#242f36';
    ctx.fillRect(-cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight);
    if (fallbackImage.complete && fallbackImage.naturalWidth) ctx.drawImage(fallbackImage, -cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight);
    ctx.restore();
    ctx.save();
    ctx.translate(width / 2, height * .44 + Math.sin(clock() * 2) * 10);
    ctx.scale(Number($('scale').value), Number($('scale').value));
    const turn = clock() + Number($('rotation').value) * Math.PI / 180;
    ctx.strokeStyle = config.layers[layer].color || '#75ffe3';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 70, 28 + i * 7, turn * .2 + i * Math.PI / 5, 0, 2 * Math.PI);
      ctx.stroke();
    }
    ctx.fillStyle = '#e6fffd';
    ctx.font = '15px system-ui';
    ctx.fillText(config.layers[layer].name, 38, -45);
    ctx.restore();
  }
  draw();
}

function startDesktop() {
  const container = $('preview');
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  container.replaceChildren(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(37, 1, .01, 50);
  camera.position.set(.55, -.8, 2.3);
  camera.lookAt(0, 0, .11);
  addLights(scene);
  const card = new THREE.Mesh(new THREE.PlaneGeometry(1, .6), new THREE.MeshBasicMaterial({ color: 0x52616b, side: THREE.DoubleSide }));
  scene.add(card);
  new THREE.TextureLoader().load(asset(config.targetPreviewImage), texture => {
    texture.colorSpace = THREE.SRGBColorSpace;
    card.geometry.dispose();
    card.geometry = new THREE.PlaneGeometry(1, texture.image.height / texture.image.width);
    card.material.color.set(0xffffff);
    card.material.map = texture;
    card.material.needsUpdate = true;
  }, undefined, () => status('The target image could not be loaded.'));
  desktop = overlay(scene);
  new ResizeObserver(() => {
    if (!container.clientWidth || !container.clientHeight) return;
    renderer.setSize(container.clientWidth, container.clientHeight, false);
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
  }).observe(container);
  renderer.setAnimationLoop(() => {
    if (container.hidden) return;
    animate(desktop);
    renderer.render(scene, camera);
  });
}

function previewMode(message = 'Desktop target simulation active.') {
  if (live?.running) {
    live.instance.renderer.setAnimationLoop(null);
    live.instance.stop();
    live.running = false;
  }
  $('camera').hidden = true;
  $('preview').hidden = false;
  $('simulate').setAttribute('aria-pressed', 'true');
  status(message);
}

async function startCamera() {
  if (!THREE || !navigator.mediaDevices?.getUserMedia) {
    previewMode('Camera tracking requires a compatible browser, WebGL and a secure context.');
    return;
  }
  if (live?.running) return;
  $('live').disabled = $('simulate').disabled = true;
  try {
    status('Starting camera…');
    $('camera').hidden = false;
    $('preview').hidden = true;
    $('simulate').setAttribute('aria-pressed', 'false');
    if (!live) {
      const { MindARThree } = await import(mindarUrl);
      const instance = new MindARThree({ container: $('camera'), imageTargetSrc: asset(config.imageTargetSrc) });
      addLights(instance.scene);
      const anchor = instance.addAnchor(0);
      anchor.onTargetFound = () => status('Target found. Adjust the layer or model placement.');
      anchor.onTargetLost = () => status('Point the camera at the printable target.');
      live = { instance, view: overlay(anchor.group), running: false };
    }
    await live.instance.start();
    live.running = true;
    status('Point the camera at the printable target.');
    live.instance.renderer.setAnimationLoop(() => {
      animate(live.view);
      live.instance.renderer.render(live.instance.scene, live.instance.camera);
    });
  } catch {
    live?.instance.video?.srcObject?.getTracks().forEach(track => track.stop());
    live?.instance.video?.remove();
    previewMode('Camera or target startup failed. Desktop simulation active.');
  } finally {
    $('live').disabled = $('simulate').disabled = false;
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
  fallbackImage.src = $('card-image').src = $('download').href = $('open-target').href = asset(config.targetPreviewImage);
  $('download').download = config.targetPreviewImage.split(/[/?#]/).filter(Boolean).at(-1) || 'tracking-target';
  const liveUrl = config.deployUrl || location.href;
  if (typeof qrcode === 'function') {
    const qrMatrix = qrcode(0, 'M');
    qrMatrix.addData(liveUrl);
    qrMatrix.make();
    const svgHtml = qrMatrix.createSvgTag(4, 16);
    if ($('qr-box')) $('qr-box').innerHTML = svgHtml;
    if ($('card-qr')) $('card-qr').innerHTML = svgHtml;
    if ($('qr-url')) $('qr-url').textContent = liveUrl;
  }
  $('target').onclick = () => $('card').showModal();
  if ($('qr-btn')) $('qr-btn').onclick = () => $('card').showModal();
  $('print').onclick = () => {
    document.body.classList.add('print-target');
    try { window.print(); } finally { document.body.classList.remove('print-target'); }
  };
  $('live').onclick = startCamera;
  $('simulate').onclick = () => previewMode();
  setupGestures($('preview'));
  setupGestures($('camera'));
  config.layers.forEach((entry, index) => {
    const control = document.createElement('button');
    control.textContent = entry.name;
    control.onclick = () => {
      layer = index;
      [...$('layers').children].forEach((item, i) => item.setAttribute('aria-pressed', i === layer));
      $('layer-detail').textContent = entry.description || '';
      if (desktop) updateModel(desktop);
      if (live) updateModel(live.view);
    };
    $('layers').append(control);
  });
  $('layers').firstElementChild.click();
  fallback();
  try {
    [THREE, { GLTFLoader }] = await Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js')]);
    startDesktop();
    status('Desktop target simulation active.');
  } catch {
    THREE = undefined;
    status('Canvas target preview active. Camera tracking requires WebGL.');
  }
}
start();
