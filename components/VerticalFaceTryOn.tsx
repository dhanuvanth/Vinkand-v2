import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { lighting } from './VerticalARScene';

type Score = { categoryName: string; score: number };
type Frame = { hasFace: boolean; estimateResult?: { blendshapes?: { categories: Score[] } } };
type FaceController = {
  setup: (flip: boolean) => Promise<void>;
  onInputResized: (video: HTMLVideoElement) => void;
  getCameraParams: () => { fov: number; aspect: number; near: number; far: number };
  getLandmarkMatrix: (index: number) => number[];
  processVideo: (video: HTMLVideoElement) => void;
  stopProcessVideo: () => void;
};

const controllerUrl = 'https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/controller-d1-OMKPY.js';

export default function VerticalFaceTryOn({ preset, onClose }: { preset: number; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState('Starting camera and MindAR Face…');
  const [scores, setScores] = useState<Score[]>([]);
  const color = useRef(lighting[preset].color);
  color.current = lighting[preset].color;

  useEffect(() => {
    const feed = video.current!;
    const element = canvas.current!;
    let active = true;
    let stream: MediaStream | undefined;
    let renderer: THREE.WebGLRenderer | undefined;
    let controller: FaceController | undefined;
    let observer: ResizeObserver | undefined;
    let lastSample = 0;
    let hadFace = false;
    const scene = new THREE.Scene();
    const anchor = new THREE.Group();
    anchor.matrixAutoUpdate = false;
    anchor.visible = false;
    scene.add(anchor);
    const lens = new THREE.TorusGeometry(1.1, 0.13, 12, 48);
    const bridge = new THREE.BoxGeometry(1, 0.16, 0.17);
    const material = new THREE.MeshStandardMaterial({ color: color.current, metalness: 0.7, roughness: 0.27 });
    for (const x of [-1.6, 1.6]) {
      const frame = new THREE.Mesh(lens, material);
      frame.position.set(x, 0, 0.5);
      frame.scale.y = 0.66;
      anchor.add(frame);
    }
    const connector = new THREE.Mesh(bridge, material);
    connector.position.z = 0.5;
    anchor.add(connector);
    const key = new THREE.DirectionalLight(0xffffff, 3);
    key.position.set(2, 4, 5);
    scene.add(key, new THREE.HemisphereLight(0xffffff, 0x42517a, 2.5));
    const camera = new THREE.PerspectiveCamera();

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires HTTPS or localhost.');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        if (!active) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        feed.srcObject = stream;
        await feed.play();
        const { C: MindARFaceController } = await import(/* @vite-ignore */ controllerUrl) as {
          C: new (config: { onUpdate: (frame: Frame) => void }) => FaceController;
        };
        if (!active) return;
        controller = new MindARFaceController({ onUpdate: ({ hasFace, estimateResult }) => {
          if (!active) return;
          anchor.visible = hasFace;
          if (hasFace) anchor.matrix.set(...controller!.getLandmarkMatrix(168) as Parameters<THREE.Matrix4['set']>);
          if (hasFace !== hadFace) {
            hadFace = hasFace;
            setStatus(hasFace ? 'Face tracked. Try smiling or blinking.' : 'Center your face in the camera.');
            if (!hasFace) setScores([]);
          }
          const sampledAt = performance.now();
          const categories = estimateResult?.blendshapes?.categories;
          if (categories && sampledAt - lastSample > 180) {
            lastSample = sampledAt;
            setScores(categories);
            const smile = categories.find(score => score.categoryName === 'mouthSmileLeft')?.score ?? 0;
            for (const part of anchor.children) part.scale.x = 1 + smile * 0.12;
          }
          anchor.matrixWorldNeedsUpdate = true;
        } });
        await controller.setup(false);
        if (!active) return;
        feed.width = feed.videoWidth;
        feed.height = feed.videoHeight;
        controller.onInputResized(feed);
        Object.assign(camera, controller.getCameraParams());
        camera.updateProjectionMatrix();
        element.parentElement!.style.aspectRatio = String(camera.aspect);
        renderer = new THREE.WebGLRenderer({ canvas: element, alpha: true, antialias: true });
        renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
        const resize = () => renderer!.setSize(element.clientWidth, element.clientHeight, false);
        observer = new ResizeObserver(resize);
        observer.observe(element);
        resize();
        controller.processVideo(feed);
        renderer.setAnimationLoop(() => {
          material.color.set(color.current);
          renderer!.render(scene, camera);
        });
        setStatus('Center your face in the camera.');
      } catch (error) {
        stream?.getTracks().forEach(track => track.stop());
        if (active) {
          setStatus(error instanceof Error && error.name === 'NotAllowedError'
            ? 'Camera permission was declined. You can return to the shader demo.'
            : 'The camera or MindAR tracker is unavailable. You can return to the shader demo.');
        }
      }
    }
    void start();
    return () => {
      active = false;
      controller?.stopProcessVideo();
      stream?.getTracks().forEach(track => track.stop());
      feed.pause();
      feed.srcObject = null;
      observer?.disconnect();
      renderer?.setAnimationLoop(null);
      renderer?.dispose();
      lens.dispose();
      bridge.dispose();
      material.dispose();
    };
  }, []);

  return <>
    <div className="ar-face-stage">
      <video ref={video} muted playsInline aria-label="Front-facing camera preview" />
      <canvas ref={canvas} aria-label="MindAR Face tracked eyewear" />
    </div>
    <div className="ar-controls">
      <p role="status">{status}</p>
      <button type="button" onClick={onClose}>Return to shader studio</button>
    </div>
    {scores.length > 0 && <details className="ar-blends">
      <summary>{scores.length} live expression blendshapes</summary>
      <ul>{scores.map(({ categoryName, score }) =>
        <li key={categoryName}><span>{categoryName}</span><meter min={0} max={1} value={score}>{score.toFixed(2)}</meter></li>)}</ul>
    </details>}
  </>;
}
