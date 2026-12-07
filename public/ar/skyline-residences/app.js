(async () => {
  const { $, button, config, exclusive, mount, note, setStatus } = Vinkand;
  const settings = await config(window.__VINKAND_DEFAULTS__);
  mount(settings);
  const viewer = $('#viewer');
  const svg = $('#dimension-lines');
  const namespace = 'http://www.w3.org/2000/svg';
  const swatches = $('#swatches');
  const pins = [];
  const dimensionEdges = [
    ['width-a', 'width-b', [0, 0, 1], [1, 0, 1]],
    ['depth-a', 'depth-b', [1, 0, 1], [1, 0, 0]],
    ['height-a', 'height-b', [1, 0, 0], [1, 1, 0]]
  ];
  const materialColor = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  materialColor.canvas.width = materialColor.canvas.height = 1;
  let active = settings.variants[0];
  let showDetails = false;

  function rgba(hex) {
    materialColor.fillStyle = '#ffffff';
    materialColor.fillStyle = hex;
    materialColor.fillRect(0, 0, 1, 1);
    const pixels = materialColor.getImageData(0, 0, 1, 1).data;
    return [...pixels.slice(0, 3)].map(channel => {
      const value = channel / 255;
      return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
    }).concat(1);
  }

  function applyFinish() {
    if (!active) return;
    $('#variant').textContent = active.name;
    const materials = viewer.model?.materials;
    if (!materials?.length) {
      viewer.style.filter = 'sepia(.75) drop-shadow(0 0 12px ' + active.color + ')';
      return;
    }
    viewer.style.filter = '';
    const material = settings.materialName
      ? materials.find(item => item.name === settings.materialName)
      : materials[settings.materialIndex ?? 0];
    if (!material) {
      note('The selected material is unavailable on this model.');
      return;
    }
    const surface = material.pbrMetallicRoughness;
    if (settings.replaceMaterialTextures) {
      surface.baseColorTexture.setTexture(null);
      surface.metallicRoughnessTexture.setTexture(null);
    }
    surface.setBaseColorFactor(rgba(active.color));
    surface.setMetallicFactor(active.metallic);
    surface.setRoughnessFactor(active.roughness);
  }

  settings.variants.forEach((variant, index) => {
    const control = button(variant.name, () => {
      active = variant;
      exclusive(swatches, control);
      applyFinish();
    });
    const dot = document.createElement('span');
    dot.className = 'swatch-dot';
    dot.style.setProperty('--swatch', variant.color);
    control.prepend(dot);
    control.classList.add('swatch');
    control.setAttribute('aria-pressed', String(index === 0));
    swatches.append(control);
  });
  applyFinish();

  const cameraPresets = {
    'Front': '0deg 75deg 105%',
    'Isometric': '38deg 65deg 108%',
    'Top-Down': '0deg 8deg 120%',
    'Detail Close-Up': '-32deg 76deg 60%'
  };
  const cameras = $('#camera-presets');
  for (const [name, orbit] of Object.entries(cameraPresets)) {
    const preset = button(name, () => {
      viewer.cameraTarget = 'auto auto auto';
      viewer.cameraOrbit = orbit;
      exclusive(cameras, preset);
    });
    preset.setAttribute('aria-pressed', String(name === 'Isometric'));
    cameras.append(preset);
  }

  function toggle(id, action) {
    const control = $(id);
    control.setAttribute('aria-pressed', 'false');
    control.addEventListener('click', () => {
      const enabled = control.getAttribute('aria-pressed') !== 'true';
      control.setAttribute('aria-pressed', String(enabled));
      action(enabled);
    });
  }

  const play = $('#play');
  play.disabled = true;
  toggle('#rotate', enabled => { viewer.autoRotate = enabled; });
  toggle('#play', enabled => {
    if (enabled) viewer.play();
    else viewer.pause();
    play.textContent = enabled ? 'Pause Animation' : 'Play Animation';
  });
  if (settings.autoRotate) $('#rotate').click();
  for (const [id, property, initial] of [
    ['exposure', 'exposure', 1], ['shadow-intensity', 'shadowIntensity', 1],
    ['shadow-softness', 'shadowSoftness', .7],
  ]) {
    const slider = $('#' + id);
    slider.value = settings[property] ?? initial;
    const update = () => viewer.setAttribute(id, slider.value);
    update();
    slider.addEventListener('input', update);
  }
  const environment = $('#environment');
  const configuredEnvironment = settings.environmentImage || 'neutral';
  if (![...environment.options].some(option => option.value === configuredEnvironment)) {
    environment.add(new Option('Configured HDR', configuredEnvironment));
  }
  environment.value = configuredEnvironment;
  const updateEnvironment = () => {
    const url = environment.value;
    viewer.setAttribute('environment-image', window.VINKAND_AR_ASSETS?.[url] || url);
  };
  updateEnvironment();
  environment.addEventListener('change', updateEnvironment);
  $('#ar').addEventListener('click', async () => {
    if (!viewer.canActivateAR) {
      note('Room AR requires a compatible mobile device. Open the mobile QR code to continue.');
      return;
    }
    try { await viewer.activateAR(); }
    catch { note('Room AR could not start on this device.'); }
  });
  viewer.addEventListener('ar-status', event => {
    if (event.detail.status === 'failed') note('Room AR could not start on this device.');
  });

  function anchor(name, position, normal) {
    const element = document.createElement('button');
    element.type = 'button';
    element.slot = 'hotspot-' + name;
    element.dataset.position = position;
    element.dataset.normal = normal;
    viewer.append(element);
    return element;
  }

  function drawDimensions() {
    if (!showDetails) return;
    for (const [first, second] of dimensionEdges) {
      const line = svg.querySelector('[data-edge="' + first + '"]');
      const from = viewer.queryHotspot('hotspot-' + first)?.canvasPosition;
      const to = viewer.queryHotspot('hotspot-' + second)?.canvasPosition;
      if (!line || !from || !to) continue;
      for (const [key, value] of Object.entries({ x1: from.x, y1: from.y, x2: to.x, y2: to.y })) {
        line.setAttribute(key, value);
      }
    }
  }
  toggle('#hotspots', enabled => {
    showDetails = enabled;
    svg.hidden = !enabled;
    $('#dimensions').hidden = !enabled;
    drawDimensions();
  });
  $('#dimensions').hidden = true;
  viewer.addEventListener('camera-change', drawDimensions);
  new ResizeObserver(drawDimensions).observe(viewer);

  viewer.addEventListener('load', () => {
    applyFinish();
    setStatus('3D model ready');
    play.disabled = !viewer.availableAnimations.length;
    if (!play.disabled) viewer.animationName = viewer.availableAnimations.includes(settings.animationName) ? settings.animationName : viewer.availableAnimations[0];
    if (play.disabled) play.title = 'This model has no animation clips';
    pins.splice(0).forEach(pin => pin.remove());
    svg.replaceChildren();
    viewer.querySelectorAll('.dimension-anchor').forEach(point => point.remove());
    const center = viewer.getBoundingBoxCenter();
    const size = viewer.getDimensions();
    const position = coordinates => coordinates.map((fraction, index) => {
      const axis = ['x', 'y', 'z'][index];
      return `${center[axis] + size[axis] * (fraction - .5)}m`;
    }).join(' ');
    settings.hotspots.forEach((feature, index) => {
      const point = Array.isArray(feature.position)
        ? position(feature.position.map(value => parseFloat(value) / 100))
        : feature.position;
      const pin = anchor('feature-' + index, point, feature.normal);
      pin.className = 'pin';
      pin.textContent = '+';
      pin.setAttribute('aria-label', (feature.title || feature.label));
      pin.setAttribute('aria-expanded', 'false');
      const card = document.createElement('span');
      card.className = 'pin-card';
      card.hidden = true;
      const title = document.createElement('strong');
      title.textContent = (feature.title || feature.label);
      card.append(title, document.createElement('br'), feature.description);
      pin.append(card);
      pin.addEventListener('click', () => {
        card.hidden = !card.hidden;
        pin.setAttribute('aria-expanded', String(!card.hidden));
        if (!card.hidden) {
          viewer.cameraTarget = feature.target || point;
          viewer.cameraOrbit = feature.orbit || cameraPresets['Detail Close-Up'];
        }
      });
      pins.push(pin);
    });
    for (const [first, second, from, to] of dimensionEdges) {
      for (const [name, point] of [[first, from], [second, to]]) {
        const marker = anchor(name, position(point), '0m 1m 0m');
        marker.className = 'dimension-anchor';
        marker.tabIndex = -1;
        marker.setAttribute('aria-hidden', 'true');
      }
      const line = document.createElementNS(namespace, 'line');
      line.dataset.edge = first;
      svg.append(line);
    }
    const dimensions = ['x', 'y', 'z'].map(axis => axis.toUpperCase() + ' ' + (size[axis] * 100).toFixed(1) + ' cm / ' + Math.round(size[axis] * 1000) + ' mm');
    $('#dimensions').textContent = dimensions.join(' · ');
    requestAnimationFrame(drawDimensions);
  });

  viewer.addEventListener('error', () => {
    setStatus('Model unavailable');
    note('The 3D model could not be loaded.');
  });
  viewer.setAttribute('camera-orbit', cameraPresets.Isometric);
  viewer.setAttribute('min-camera-orbit', 'auto auto 30%');
  viewer.setAttribute('alt', settings.title);
  if (settings.asset.iosSrc) viewer.setAttribute('ios-src', settings.asset.iosSrc);
  if (settings.asset.posterUrl) viewer.setAttribute('poster', settings.asset.posterUrl);
  if (settings.asset.modelUrl) viewer.setAttribute('src', settings.asset.modelUrl);
  else setStatus('No model configured');
  setTimeout(() => {
    if (!customElements.get('model-viewer')) {
      setStatus('3D viewer unavailable');
      note('Connect to the internet to load the 3D viewer.');
    }
  }, 8500);
})();
