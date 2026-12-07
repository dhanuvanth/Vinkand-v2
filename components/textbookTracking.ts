import { Matrix4 } from 'three';

const imageTrackingUrl = 'https://cdn.jsdelivr.net/npm/mind-ar@1.2.5/dist/mindar-image.prod.js';
const frameWidth = 640;
const frameHeight = 360;

type TrackingUpdate = { type: string; worldMatrix: number[] | null };
type Tracker = {
  addImageTargetsFromBuffer: (data: Uint8Array) => unknown;
  getProjectionMatrix: () => number[];
  processVideo: (frame: HTMLCanvasElement) => void;
  dispose: () => void;
};

export function trackTextbook({
  frame, heart, pose, onProjection, onPose, onStatus,
}: {
  frame: HTMLCanvasElement;
  heart: boolean;
  pose: () => number;
  onProjection: (projection: Matrix4) => void;
  onPose: (matrix: Matrix4 | null) => void;
  onStatus: (status: string) => void;
}) {
  // The PNGs and compiled MindAR targets are paired and must be updated together.
  const targetPath = heart ? '/ar/heart-textbook' : '/ar/dna-textbook';
  const target = new Image();
  target.src = `${targetPath}.png`;
  frame.width = frameWidth;
  frame.height = frameHeight;
  const context = frame.getContext('2d')!;
  let disposed = false;
  let tracker: Tracker | undefined;
  let timeout = 0;
  let lastPose = Infinity;
  let locked = false;
  const anchor = new Matrix4();
  const tracked = new Matrix4();

  function draw() {
    if (!target.complete || !target.naturalWidth) return;
    const angle = pose();
    if (angle === lastPose) return;
    lastPose = angle;
    const gradient = context.createLinearGradient(0, 0, frameWidth, frameHeight);
    gradient.addColorStop(0, '#c9dade');
    gradient.addColorStop(1, '#789da6');
    context.fillStyle = gradient;
    context.fillRect(0, 0, frameWidth, frameHeight);
    context.save();
    context.translate(frameWidth / 2 + angle * 0.9, frameHeight / 2);
    context.rotate(angle * Math.PI / 180);
    context.shadowColor = '#213d5270';
    context.shadowBlur = 16;
    context.drawImage(target, -target.width / 2, -target.height / 2);
    context.restore();
  }

  async function start() {
    onStatus('Scanning the simulated camera feed…');
    try {
      await target.decode();
      if (disposed) return;
      draw();
      anchor.makeScale(target.width, target.width, target.width);
      anchor.setPosition(target.width / 2, target.height / 2, 0);
      const [{ Controller }, response] = await Promise.all([
        import(/* @vite-ignore */ imageTrackingUrl) as Promise<{
          Controller: new (config: { inputWidth: number; inputHeight: number; onUpdate: (update: TrackingUpdate) => void }) => Tracker;
        }>,
        fetch(`${targetPath}.mind`),
      ]);
      if (!response.ok) throw new Error('Missing compiled textbook target');
      const targetData = new Uint8Array(await response.arrayBuffer());
      if (disposed) return;
      tracker = new Controller({ inputWidth: frameWidth, inputHeight: frameHeight, onUpdate(update) {
        if (disposed || update.type !== 'updateMatrix') return;
        const matrix = update.worldMatrix;
        if (matrix) onPose(tracked.fromArray(matrix).multiply(anchor));
        else if (locked) onPose(null);
        if (Boolean(matrix) !== locked) {
          locked = Boolean(matrix);
          onStatus(locked ? 'MindAR target locked. Move the page to test the anchor.' : 'Looking for the textbook target…');
          if (locked) window.clearTimeout(timeout);
        }
      } });
      tracker.addImageTargetsFromBuffer(targetData);
      onProjection(new Matrix4().fromArray(tracker.getProjectionMatrix()));
      tracker.processVideo(frame);
    } catch {
      if (!disposed) {
        window.clearTimeout(timeout);
        onStatus('Live image tracking is unavailable. Move the page to preview the simulated anchor.');
      }
    }
  }

  draw();
  timeout = window.setTimeout(() => {
    if (!locked) onStatus('Using a simulated anchor while MindAR looks for the target.');
  }, 12000);
  void start();
  return { draw, dispose() {
    disposed = true;
    window.clearTimeout(timeout);
    tracker?.dispose();
  } };
}
