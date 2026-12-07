(() => {
  const { THREE, OrbitControls, GLTFLoader, RoomEnvironment } = VinkandThree;

  function lightRig(scene) {
    const ambient = new THREE.HemisphereLight(0xffeddb, 0x34405b, 1.4);
    const key = new THREE.DirectionalLight(0xffdcc0, 3);
    key.position.set(3, 5, 5);
    const rim = new THREE.DirectionalLight(0x88baff, 3);
    rim.position.set(-4, 2, -4);
    const fill = new THREE.PointLight(0x95b9ff, 20, 15);
    fill.position.set(-3, 2, 3);
    scene.add(ambient, key, rim, fill);
    return { ambient, key, rim, fill };
  }

  function environment(renderer, scene) {
    const room = new RoomEnvironment();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(room, .05);
    scene.environment = env.texture;
    room.dispose();
    pmrem.dispose();
    return env;
  }

  function create(container, position, target, frame, preserveDrawingBuffer = false) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.append(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(39, 1, .025, 100);
    camera.position.set(...position);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...target);
    controls.minDistance = .2;
    controls.maxDistance = 14;
    controls.enableDamping = true;
    controls.update();
    const lights = lightRig(scene);
    environment(renderer, scene);
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = container;
      if (!width || !height) return;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    new ResizeObserver(resize).observe(container);
    resize();
    let prior = 0;
    renderer.setAnimationLoop(time => {
      const delta = Math.min((time - prior) / 1000, .05);
      prior = time;
      if (container.hidden) return;
      frame(time / 1000, delta);
      controls.update();
      renderer.render(scene, camera);
    });
    return { renderer, scene, camera, controls, lights };
  }

  function particleField(count, radius, height, color, size) {
    const values = new Float32Array(count * 3);
    for (let index = 0; index < count; index++) {
      const theta = Math.random() * 2 * Math.PI;
      const distance = Math.sqrt(Math.random()) * radius;
      values.set([Math.cos(theta) * distance, Math.random() * height - height / 2,
        Math.sin(theta) * distance], index * 3);
    }
    const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(values, 3));
    return new THREE.Points(geometry, new THREE.PointsMaterial({
      color, size, transparent: true, opacity: .65, depthWrite: false, blending: THREE.AdditiveBlending
    }));
  }

  async function loadModel(url, extent) {
    const gltf = await new GLTFLoader().loadAsync(url);
    gltf.scene.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(gltf.scene);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const factor = extent / Math.max(size.x, size.y, size.z);
    if (!Number.isFinite(factor)) throw new Error('Model has no renderable geometry');
    const offset = new THREE.Group();
    offset.position.copy(center).negate();
    offset.add(gltf.scene);
    const group = new THREE.Group();
    group.add(offset);
    group.scale.setScalar(factor);
    return { group, scene: gltf.scene, animations: gltf.animations };
  }

  function releaseTracker(tracker, container) {
    if (!tracker) return;
    tracker.renderer.setAnimationLoop(null);
    tracker.controller?.stopProcessVideo();
    if (tracker.video) {
      tracker.video.srcObject?.getTracks().forEach(track => track.stop());
      tracker.video.remove();
    }
    tracker.renderer.dispose();
    tracker.renderer.forceContextLoss();
    container.replaceChildren();
  }

  function startTracker(tracker, timeout = 25000) {
    let timer;
    return Promise.race([
      tracker.start(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Camera startup timed out')), timeout);
      })
    ]).finally(() => clearTimeout(timer));
  }

  function createTracker(Tracker, options) {
    // MindAR registers its bound resize listener in the constructor.
    const add = window.addEventListener;
    const listeners = [];
    window.addEventListener = function (type, listener, ...args) {
      if (this === window && type === 'resize') listeners.push([type, listener, ...args]);
      return add.call(this, type, listener, ...args);
    };
    try {
      const tracker = new Tracker(options);
      tracker.removeResizeListener = () => listeners.forEach(args => window.removeEventListener(...args));
      return tracker;
    } finally {
      window.addEventListener = add;
    }
  }

  function cameraModes({ moduleUrl, configure, onStart, onStop, check }) {
    const { $, note } = Vinkand;
    const live = $('#live');
    const screen = $('#screen');
    const scan = $('#scan');
    const simulation = $('#simulate');
    let tracker;
    let cleanup;
    let generation = 0;

    function stop() {
      generation++;
      cleanup?.();
      cleanup = undefined;
      tracker?.removeResizeListener();
      releaseTracker(tracker, live);
      tracker = undefined;
      live.hidden = true;
      screen.hidden = false;
      scan.disabled = false;
      scan.setAttribute('aria-pressed', 'false');
      simulation.setAttribute('aria-pressed', 'true');
      onStop();
    }
    simulation.addEventListener('click', () => { note(''); stop(); });
    window.addEventListener('pagehide', stop);
    scan.addEventListener('click', async () => {
      const request = ++generation;
      scan.disabled = true;
      note('Starting camera…');
      try {
        if (!navigator.mediaDevices?.getUserMedia || location.protocol === 'file:') {
          throw new Error('Open the hosted preview to use the camera.');
        }
        const options = await check?.();
        const { MindARThree } = await import(moduleUrl);
        if (generation !== request) return;
        live.hidden = false;
        tracker = createTracker(MindARThree, {
          container: live, uiLoading: 'no', uiScanning: 'no', uiError: 'no', ...options
        });
        const pending = tracker;
        cleanup = configure(pending);
        const original = pending.start.bind(pending);
        pending.start = async () => {
          await original();
          if (generation !== request) {
            pending.video.srcObject?.getTracks().forEach(track => track.stop());
            pending.controller?.stopProcessVideo();
          }
        };
        await startTracker(pending);
        if (generation !== request) return;
        screen.hidden = true;
        scan.setAttribute('aria-pressed', 'true');
        simulation.setAttribute('aria-pressed', 'false');
        note('');
        onStart(pending);
      } catch (error) {
        if (generation !== request) return;
        stop();
        note(error instanceof Error && error.message.startsWith('Open the hosted')
          ? error.message
          : 'Camera tracking is unavailable. You can continue in the 3D preview.');
      }
    });
    stop();
  }

  window.VinkandStudio = { create, lightRig, environment, particleField, loadModel, cameraModes };
})();
