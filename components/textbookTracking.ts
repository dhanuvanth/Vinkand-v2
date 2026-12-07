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

function drawTarget(heart: boolean) {
  const page = document.createElement('canvas');
  page.width = 290;
  page.height = 240;
  const ink = page.getContext('2d')!;
  ink.fillStyle = '#f9f9ed';
  ink.fillRect(0, 0, page.width, page.height);
  ink.fillStyle = '#124d55';
  ink.fillRect(0, 0, page.width, 34);
  ink.fillStyle = '#fff';
  ink.font = 'bold 15px system-ui';
  ink.fillText('BIOLOGY FIELD GUIDE', 15, 23);
  ink.fillStyle = '#172f43';
  ink.font = 'bold 21px system-ui';
  ink.fillText(heart ? 'Circulatory system' : 'DNA and inheritance', 15, 66);
  ink.font = '12px system-ui';
  ink.fillText(heart ? 'Vessels, valves and chambers' : 'Base pairs and the double helix', 16, 89);
  ink.strokeStyle = '#376972';
  ink.lineWidth = 2;
  const labels = heart ? ['AORTA', 'ATRIUM', 'VENTRICLE'] : ['STRAND 1', 'BASE PAIR', 'STRAND 2'];
  labels.forEach((label, index) => {
    const y = 117 + 33 * index;
    ink.strokeRect(14, y, 82 + 4 * index, 21);
    ink.fillText(label, 21, y + 14);
    ink.beginPath();
    ink.moveTo(104 + 4 * index, y + 10);
    ink.lineTo(157 + 12 * index, y + 10);
    ink.stroke();
  });
  if (heart) {
    ink.fillStyle = '#c74668';
    ink.beginPath();
    ink.moveTo(221, 201);
    ink.bezierCurveTo(196, 185, 155, 155, 173, 122);
    ink.bezierCurveTo(183, 105, 203, 107, 215, 126);
    ink.bezierCurveTo(230, 94, 262, 108, 265, 137);
    ink.bezierCurveTo(270, 164, 240, 192, 221, 201);
    ink.fill();
    ink.strokeStyle = '#712b54';
    ink.lineWidth = 6;
    ink.beginPath();
    ink.moveTo(191, 154);
    ink.bezierCurveTo(220, 154, 210, 119, 229, 118);
    ink.lineTo(243, 146);
    ink.stroke();
  } else {
    for (let row = 0; row < 15; row++) {
      const y = 109 + row * 7;
      const x = 27 * Math.cos(row / 2);
      ink.strokeStyle = row % 2 ? '#ad365f' : '#1957ab';
      ink.lineWidth = 3;
      ink.beginPath();
      ink.moveTo(215 - x, y);
      ink.lineTo(215 + x, y + 5);
      ink.stroke();
      ink.fillStyle = '#176e68';
      ink.fillRect(211 - x, y - 3, 7, 8);
      ink.fillStyle = '#302e73';
      ink.fillRect(212 + x, y + 1, 7, 8);
    }
  }
  ink.fillStyle = '#124d55';
  ink.fillRect(0, 225, page.width, 15);
  return page;
}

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
  const target = drawTarget(heart);
  frame.width = frameWidth;
  frame.height = frameHeight;
  const context = frame.getContext('2d')!;
  let disposed = false;
  let tracker: Tracker | undefined;
  let timeout = 0;
  let lastPose = Infinity;
  let locked = false;
  const anchor = new Matrix4().makeScale(target.width, target.width, target.width);
  anchor.setPosition(target.width / 2, target.height / 2, 0);
  const tracked = new Matrix4();

  function draw() {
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
      const { Compiler, Controller } = await import(/* @vite-ignore */ imageTrackingUrl) as {
        Compiler: new () => {
          compileImageTargets(images: HTMLCanvasElement[], progress: (percent: number) => void): Promise<unknown>;
          exportData(): Uint8Array;
        };
        Controller: new (config: { inputWidth: number; inputHeight: number; onUpdate: (update: TrackingUpdate) => void }) => Tracker;
      };
      if (disposed) return;
      const compiler = new Compiler();
      await compiler.compileImageTargets([target], () => {});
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
      tracker.addImageTargetsFromBuffer(compiler.exportData());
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
