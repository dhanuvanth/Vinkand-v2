import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { trackTextbook } from './textbookTracking';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const lighting = [
  { label: 'Studio Rim', color: '#83bfff', background: '#101b31' },
  { label: 'Neon Cyber', color: '#f347ff', background: '#210e35' },
  { label: 'Golden Luxe', color: '#ffb753', background: '#261b19' },
];

type SceneProps = {
  src?: string;
  preset?: number;
  cameraView?: number;
  section?: boolean;
  textbook?: "heart" | "dna";
  pageAngle?: number;
  spin?: boolean;
};

export default function VerticalARScene(props: SceneProps) {
  const { src, textbook } = props;
  const settings = useRef(props);
  settings.current = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLCanvasElement>(null);
  const [scanStatus, setScanStatus] = useState('');
  const [status, setStatus] = useState(src ? 'Loading 3D model…' : '');

  useEffect(() => {
    const element = canvas.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: element, alpha: true, antialias: true });
    } catch {
      setStatus('WebGL is unavailable on this device.');
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.localClippingEnabled = true;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 40);
    camera.position.set(3, 2, 4);
    const controls = new OrbitControls(camera, element);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.enableZoom = !textbook;
    controls.enabled = !textbook;
    const object = new THREE.Group();
    const root = new THREE.Group();
    root.add(object);
    scene.add(root, new THREE.HemisphereLight(0xdceaff, 0x58647c, 2.4));
    const key = new THREE.DirectionalLight(0xffffff, 3);
    key.position.set(2, 3, 1);
    scene.add(key);

    const time = { value: 0 };
    const effectColor = { value: new THREE.Color() };
    const clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
    let clipped = false;
    let blueprint = false;
    const shader = new THREE.ShaderMaterial({
      uniforms: { time, effectColor },
      vertexShader: `
        varying vec3 normalDirection;
        varying vec3 surface;
        uniform float time;
        void main() {
          surface = position;
          normalDirection = normalize(normalMatrix * normal);
          vec3 ripple = position + normal * sin(position.y * 12.0 + time * 2.0) * 0.035;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(ripple, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 effectColor;
        uniform float time;
        varying vec3 normalDirection;
        varying vec3 surface;
        void main() {
          float rim = pow(1.0 - abs(normalDirection.z), 2.2);
          float bands = 0.55 + 0.25 * sin(surface.y * 24.0 - time * 3.0);
          gl_FragColor = vec4(effectColor * (bands + rim), 1.0);
          #include <colorspace_fragment>
        }`,
    });

    let disposed = false;
    const disposeModel = (model: THREE.Object3D) => {
      const textures = new Set<THREE.Texture>();
      const materials = new Set<THREE.Material>();
      model.traverse(node => {
        if (!(node instanceof THREE.Mesh)) return;
        node.geometry.dispose();
        for (const material of [node.material].flat()) materials.add(material);
      });
      materials.forEach(material => {
        Object.values(material).forEach(value => {
          if (value instanceof THREE.Texture) textures.add(value);
        });
        material.dispose();
      });
      textures.forEach(texture => texture.dispose());
    };

    if (src) {
      setStatus('Loading 3D model…');
      new GLTFLoader().load(src, ({ scene: model }) => {
        if (disposed) {
          disposeModel(model);
          return;
        }
        const bounds = new THREE.Box3().setFromObject(model, true);
        const size = bounds.getSize(new THREE.Vector3());
        const scale = 2.45 / Math.max(size.x, size.y, size.z);
        model.scale.multiplyScalar(scale);
        model.position.sub(bounds.getCenter(new THREE.Vector3()).multiplyScalar(scale));
        object.add(model);
        clipped = !Boolean(settings.current.section);
        blueprint = settings.current.preset !== 2;
        setStatus('');
      }, undefined, () => {
        if (!disposed) setStatus('The 3D model could not load.');
      });
    } else {
      object.add(new THREE.Mesh(new THREE.TorusKnotGeometry(0.85, 0.27, 160, 24), shader));
    }

    const points = new Float32Array(320 * 3);
    for (let i = 0; i < points.length; i++) points[i] = Math.sin(i * 437.3) * 3.8;
    const particles = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(points, 3)),
      new THREE.PointsMaterial({ size: 0.025, transparent: true, opacity: 0.65 }),
    );
    if (!src) scene.add(particles);

    const scanCamera = new THREE.Camera();
    let tracking = false;
    const scan = textbook && frame.current ? trackTextbook({
      frame: frame.current,
      heart: textbook === 'heart',
      pose: () => settings.current.pageAngle ?? 0,
      onProjection(projection) {
        scanCamera.projectionMatrix.copy(projection);
        scanCamera.projectionMatrixInverse.copy(projection).invert();
      },
      onPose(matrix) {
        tracking = Boolean(matrix);
        root.matrixAutoUpdate = !tracking;
        if (matrix) root.matrix.copy(matrix);
        root.matrixWorldNeedsUpdate = true;
      },
      onStatus: setScanStatus,
    }) : undefined;
    if (textbook) object.scale.setScalar(0.42);

    const resize = () => {
      const { clientWidth, clientHeight } = element;
      if (!clientWidth || !clientHeight) return;
      renderer.setSize(clientWidth, clientHeight, false);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const views = [[3, 2, 4], [0, 0.45, 5], [-4, 0.8, 2], [0, 5.2, 0.025]];
    const target = new THREE.Vector3();
    let view = -1;
    let frames = 0;
    let last = 0;
    renderer.setAnimationLoop(now => {
      const delta = Math.min((now - last) / 1000, 0.05);
      last = now;
      const { preset = 0, cameraView = 0, section = false, spin = false } = settings.current;
      if (cameraView !== view) {
        view = cameraView;
        target.fromArray(views[view % views.length]);
        frames = reducedMotion ? 1 : 65;
      }
      if (frames > 0) {
        camera.position.lerp(target, frames === 1 ? 1 : 0.09);
        frames--;
      }
      if ((clipped !== section || blueprint !== (preset === 2)) && src && object.children.length) {
        clipped = section;
        blueprint = preset === 2;
        object.traverse(node => {
          if (node instanceof THREE.Mesh) {
            for (const material of [node.material].flat()) {
              material.clippingPlanes = section ? [clip] : [];
              if (material instanceof THREE.MeshStandardMaterial) material.wireframe = blueprint;
              material.needsUpdate = true;
            }
          }
        });
      }
      const palette = lighting[preset % lighting.length];
      if (!src) {
        if (!scene.background) scene.background = new THREE.Color();
        (scene.background as THREE.Color).set(palette.background);
      }
      effectColor.value.set(palette.color);
      particles.material.color.set(palette.color);
      key.color.set(src ? ['#fff4e2', '#ffb575', '#77baff', '#ff9255'][preset] : palette.color);
      key.intensity = src ? [3, 1.9, 2.8, 0.65][preset] : 3;
      if (!reducedMotion) {
        time.value += delta;
        particles.rotation.y += delta * 0.1;
        if (!src || spin) object.rotation.y += delta * 0.55;
      }
      scan?.draw();
      if (textbook && !tracking) {
        const angle = settings.current.pageAngle ?? 0;
        root.rotation.z = -angle * Math.PI / 180;
        root.position.set(angle * 0.018, 0, 0);
      }
      if (!textbook) controls.update();
      renderer.render(scene, tracking ? scanCamera : camera);
    });

    return () => {
      disposed = true;
      observer.disconnect();
      scan?.dispose();
      renderer.setAnimationLoop(null);
      controls.dispose();
      disposeModel(object);
      shader.dispose();
      particles.geometry.dispose();
      particles.material.dispose();
      renderer.dispose();
    };
  }, [src, textbook]);

  return <div className={`ar-canvas-wrap${textbook ? ' ar-tracking-stage' : ''}`}>
    {textbook && <canvas ref={frame} className="ar-tracking-feed" aria-label="Simulated textbook camera feed" />}
    <canvas ref={canvas} className="ar-canvas" aria-label={src ? 'Interactive Three.js model' : 'Real-time Three.js shader and particle showcase'} />
    {(status || scanStatus) && <p className="ar-canvas-status" role="status">{status || scanStatus}</p>}
  </div>;
}
