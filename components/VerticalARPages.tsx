import { lazy, Suspense, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowRight, Box, Building2, GraduationCap, ScanLine, ShoppingBag } from 'lucide-react';
import type { ModelViewerElement } from '@google/model-viewer';
import QRCode from 'qrcode';
import verticals from './ar-verticals.json';
import './vertical-ar.css';

const Scene = lazy(() => import('./VerticalARScene'));
const FaceTryOn = lazy(() => import('./VerticalFaceTryOn'));
const contact = 'dhanuvanth@vinkand.com';
const site = 'https://vinkand.com';
const email = (subject: string) => `mailto:${contact}?subject=${encodeURIComponent(subject)}`;
const [property, education, commerce] = verticals;
const icons = [Building2, GraduationCap, ShoppingBag];
export { verticals };

export function VerticalShowcase() {
  return <section className="ar-showcase">
    <div className="ar-wrap">
      <div className="ar-showcase-heading">
        <h2>B2B WebAR &amp; Spatial Verticals</h2>
        <a href={`mailto:${contact}`}>Talk to our spatial team <ArrowRight size={17} /></a>
      </div>
      <div className="ar-card-grid">
        {verticals.map((vertical, index) => {
          const Icon = icons[index];
          return <Link key={vertical.route} to={vertical.route}>
            <Icon size={25} />
            <h3>{vertical.label}</h3>
            <p>{vertical.description}</p>
            <span>Explore the demo <ArrowRight size={16} /></span>
          </Link>;
        })}
      </div>
    </div>
  </section>;
}

type Vertical = typeof property;
function Landing({ vertical, children, pilot, enterprise }: {
  vertical: Vertical; children: ReactNode; pilot: string; enterprise: string;
}) {
  const link = email(vertical.subject);
  useEffect(() => {
    if (location.hash === '#demo') document.getElementById('demo')?.scrollIntoView();
  }, []);
  return <article className={`ar-landing ar-${vertical.label.split(' ')[0].toLowerCase()}`}>
    <header className="ar-hero ar-wrap">
      <div className="ar-eyebrow"><Box size={17} /> {vertical.label}</div>
      <h1>{vertical.h1}</h1>
      <p>{vertical.text}</p>
      <div className="ar-actions">
        <a className="ar-primary" href={link}>{vertical.cta} <ArrowRight size={18} /></a>
        <a className="ar-secondary" href="#demo">Explore the live demo <ArrowDown size={17} /></a>
      </div>
    </header>
    <div className="ar-wrap">
      {children}
      <section className="ar-delivery" aria-labelledby="ar-delivery-heading">
        <h2 id="ar-delivery-heading">From pilot to enterprise rollout</h2>
        <div className="ar-two-col">
          <div><p className="ar-eyebrow">Under $500 · 48-hour pilot</p><h3>Rapid WebAR deployment</h3><p>{pilot}</p></div>
          <div><p className="ar-eyebrow">Over $500 · Custom scope</p><h3>Enterprise spatial experiences</h3><p>{enterprise}</p></div>
        </div>
      </section>
      <section className="ar-cta">
        <div><h2>{vertical.cta}</h2><p>Share your assets, audience, and launch date with our team.</p></div>
        <div className="ar-actions">
          <a className="ar-primary" href={link}>Email our team <ArrowRight size={18} /></a>
          <Link className="ar-secondary" to="/contact">Contact &amp; meetings</Link>
        </div>
      </section>
    </div>
  </article>;
}

type Hotspot = { label: string; point: [number, number, number]; detail: string };
type Asset = { name: string; src: string; hotspots: Hotspot[]; animated?: boolean };
type Variant = { label: string; color: string; exposure?: string; metallic?: number };
const pavilion: Asset = {
  name: 'VinKand Pavilion', src: '/models/arch-pavilion.glb',
  hotspots: [
    { label: 'Cantilever roof structure', point: [0.29, 0.48, 0.02], detail: 'The overhanging roof shades the terrace and illustrates a cantilevered load path.' },
    { label: 'Double-height glazing', point: [0.30, 0.12, 0.32], detail: 'Full-height glazing extends the view from the interior into the courtyard.' },
    { label: 'Terrace lounge', point: [-0.3, -0.34, 0.42], detail: 'The terrace extends the interior living area into an open-air gathering space.' },
    { label: 'MEP and floorplan metrics', point: [-0.19, -0.45, -0.25], detail: 'At handover, this pin can expose unit area, floorplan layers, and coordinated mechanical, electrical and plumbing zones.' },
  ],
};
const heart: Asset = {
  name: 'Human heart anatomy', src: '/models/heart.glb', animated: true,
  hotspots: [
    { label: 'Aortic arch', point: [-0.17, 0.38, 0.16], detail: 'The aortic arch carries oxygenated blood toward the head and upper body.' },
    { label: 'Left ventricle', point: [0.23, -0.33, 0.29], detail: 'This muscular chamber pumps oxygenated blood into the aorta. Quiz: which valve opens when the ventricle ejects blood? The aortic valve.' },
    { label: 'Pulmonary artery', point: [0.04, 0.30, 0.39], detail: 'The pulmonary artery carries oxygen-poor blood to the lungs.' },
  ],
};
const dna: Asset = {
  name: 'DNA double helix', src: '/models/dna-double-helix.glb',
  hotspots: [
    { label: 'Nucleotide base pairs', point: [0, 0.24, 0], detail: 'Adenine pairs with thymine, and guanine pairs with cytosine.' },
    { label: 'Sugar-phosphate backbone', point: [0.43, -0.19, 0.28], detail: 'Alternating deoxyribose sugars and phosphate groups form the two strands.' },
  ],
};
const shoe: Asset = {
  name: 'Designer footwear', src: '/models/sneaker.glb',
  hotspots: [
    { label: 'Upper', point: [-0.17, 0.29, 0.37], detail: 'Inspect the texture and seam placement on the upper.' },
    { label: 'Outsole', point: [0.29, -0.43, 0.27], detail: 'Rotate the shoe to inspect the outsole profile and contact surfaces.' },
  ],
};
const chair: Asset = {
  name: 'Luxury furniture', src: '/models/modern-chair.glb',
  hotspots: [
    { label: 'Upholstered shell', point: [0.16, 0.29, 0.28], detail: 'Inspect the wraparound shell and compare upholstery finishes.' },
    { label: 'Base', point: [0.05, -0.45, 0.25], detail: 'Orbit the chair to examine the base and its footprint.' },
  ],
};
const finishes: Variant[] = [
  { label: 'Daylight Travertine', color: '#ffffff', exposure: '1.15' },
  { label: 'Dusk Glass & Bronze', color: '#c99771', exposure: '0.85', metallic: 0.5 },
  { label: 'Blueprint Structural Mode', color: '#77baff', exposure: '1.3', metallic: 0 },
  { label: 'Night Warm Illumination', color: '#ffd5a4', exposure: '0.48' },
];
const productFinishes: Variant[] = [
  { label: 'Original finish', color: '#ffffff' },
  { label: 'Graphite', color: '#606579', metallic: 0.35 },
  { label: 'Clay', color: '#ef9b79', metallic: 0.05 },
  { label: 'Glacier', color: '#81b7ff', metallic: 0.2 },
];
const anatomyFinishes: Variant[] = [
  { label: 'Original colors', color: '#ffffff' },
  { label: 'Color highlight', color: '#86d9ff' },
];
const views = [
  { label: 'Aerial Isometric', orbit: '35deg 62deg 105%' },
  { label: 'Street Elevation', orbit: '0deg 86deg 100%' },
  { label: 'Courtyard Entry', orbit: '-62deg 75deg 95%' },
  { label: 'Plan Overview', orbit: '0deg 1deg 110%' },
];

function Choices({ label, labels, selected, onChange }: {
  label: string; labels: string[]; selected: number; onChange: (value: number) => void;
}) {
  return <div className="ar-choices" role="group" aria-label={label}>
    {labels.map((item, index) => <button type="button" key={item} aria-pressed={selected === index} onClick={() => onChange(index)}>{item}</button>)}
  </div>;
}

function Inspector({ asset, variant, view, spinning = false, playing = false, ruler = false }: {
  asset: Asset; variant: Variant; view?: number; spinning?: boolean; playing?: boolean; ruler?: boolean;
}) {
  const viewer = useRef<HTMLElement>(null);
  const original = useRef<{ color: [number, number, number, number]; metal: number }[]>([]);
  const [hotspot, setHotspot] = useState<number | null>(null);
  const [bounds, setBounds] = useState<{ center: number[]; size: number[] }>();
  const [status, setStatus] = useState('Loading local 3D model…');

  useEffect(() => {
    const element = viewer.current! as ModelViewerElement;
    function loaded() {
      const center = element.getBoundingBoxCenter();
      const size = element.getDimensions();
      setBounds({ center: [center.x, center.y, center.z], size: [size.x, size.y, size.z] });
      original.current = element.model!.materials.map(({ pbrMetallicRoughness: pbr }) => ({
        color: [...pbr.baseColorFactor] as [number, number, number, number],
        metal: pbr.metallicFactor,
      }));
      setStatus('');
    }
    const fail = () => setStatus('The local model could not load. Try refreshing the page.');
    element.addEventListener('load', loaded);
    element.addEventListener('error', fail);
    if (element.loaded) loaded();
    return () => {
      element.removeEventListener('load', loaded);
      element.removeEventListener('error', fail);
    };
  }, [asset]);

  useEffect(() => {
    const element = viewer.current! as ModelViewerElement;
    if (!bounds || !element.model) return;
    const shade = variant.color.slice(1).match(/../g)!.map(channel => parseInt(channel, 16) / 255);
    element.model.materials.forEach(({ pbrMetallicRoughness: pbr }, index) => {
      const base = original.current[index];
      pbr.setBaseColorFactor([base.color[0] * shade[0], base.color[1] * shade[1], base.color[2] * shade[2], base.color[3]]);
      pbr.setMetallicFactor(variant.metallic ?? base.metal);
    });
    if (asset.animated) {
      if (playing) element.play();
      else element.pause();
    }
  }, [asset, bounds, variant, playing]);

  return <div className="ar-viewer-shell">
    <model-viewer ref={viewer} src={asset.src} alt={asset.name} camera-controls ar
      ar-modes="webxr scene-viewer quick-look" loading="eager" touch-action="pan-y"
      camera-orbit={views[view ?? 0].orbit} exposure={variant.exposure ?? '1'}
      shadow-intensity="1" shadow-softness="0.65" auto-rotate={spinning}
      rotation-per-second="28deg">
      <button type="button" slot="ar-button" className="ar-placement"><ScanLine size={18} /> Place in AR</button>
      {bounds && asset.hotspots.map(({ label, point }, index) => {
        const position = point.map((value, axis) => `${bounds.center[axis] + value * bounds.size[axis]}m`).join(' ');
        return <button type="button" key={label} slot={`hotspot-${index}`} data-position={position}
          className="ar-pin" aria-label={label} aria-pressed={hotspot === index}
          onClick={() => setHotspot(hotspot === index ? null : index)}>{index + 1}</button>;
      })}
    </model-viewer>
    {status && <p className="ar-canvas-status" role="status">{status}</p>}
    {ruler && bounds && <div className="ar-ruler" aria-label="Model dimensions">
      {bounds.size.map(value => new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(value)).join(' × ')} m
      <span>Width × height × depth · GLB units</span>
    </div>}
    {bounds && <div className="ar-hotspots">
      <Choices label="Model hotspots" labels={asset.hotspots.map(({ label }) => label)} selected={hotspot ?? -1} onChange={setHotspot} />
      {hotspot !== null && <p role="status">{asset.hotspots[hotspot].detail}</p>}
    </div>}
  </div>;
}

function Studio({ heading, description, children }: { heading: string; description: string; children: ReactNode }) {
  return <section id="demo" className="ar-studio" aria-labelledby="ar-studio-heading">
    <div className="ar-studio-heading"><p className="ar-eyebrow">Live browser demo</p><h2 id="ar-studio-heading">{heading}</h2><p>{description}</p></div>
    {children}
  </section>;
}

function BrochureModal({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [qr, setQR] = useState('');
  const [failed, setFailed] = useState(false);
  const url = `${site}${property.route}#demo`;
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(url, { margin: 2, width: 220 }).then(data => {
      if (active) setQR(data);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [url]);
  return <dialog ref={dialog} className="ar-dialog" aria-labelledby="ar-brochure-title" onCancel={onClose}>
    <button type="button" className="ar-dialog-close" onClick={onClose} aria-label="Close brochure simulator">×</button>
    <p className="ar-eyebrow">Sample property brochure</p>
    <h2 id="ar-brochure-title">Scan to tour the pavilion</h2>
    {qr && <img src={qr} width={220} height={220} alt="QR code linking to the pavilion demo" />}
    {failed && <p role="status">The code could not be generated. Use the link below.</p>}
    <p>Scan with your phone camera, then select <strong>Place in AR</strong> on a compatible device.</p>
    <a className="ar-primary" href={url}>Open the brochure link <ArrowRight size={17} /></a>
  </dialog>;
}

function ScopeForm() {
  const [units, setUnits] = useState('1');
  const [feature, setFeature] = useState('Tabletop placement');
  const enterprise = units === 'Multiple developments' || feature === 'Multi-unit configurator' || feature === 'Full-scale walkthrough';
  const estimate = enterprise ? 'Enterprise scope · over $500' : 'Rapid pilot · under $500';
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = `Project: ${data.get('project')}\nScope: ${units === '1' ? 'One development' : units}\nActivation: ${feature}\nEstimated tier: ${estimate}\n\nNotes: ${data.get('notes')}`;
    window.location.href = `${email(property.subject)}&body=${encodeURIComponent(body)}`;
  }
  return <section className="ar-info">
    <h2>Estimate your property activation</h2>
    <form className="ar-form" onSubmit={submit}>
      <label>Project name <input name="project" required placeholder="Development or property name" /></label>
      <label>Project scope <select value={units} onChange={event => setUnits(event.target.value)}><option value="1">One development</option><option>Multiple developments</option></select></label>
      <label>Activation <select value={feature} onChange={event => setFeature(event.target.value)}>
        {['Tabletop placement', 'Brochure image tracking', 'Full-scale walkthrough', 'Multi-unit configurator'].map(item => <option key={item}>{item}</option>)}
      </select></label>
      <label>Launch date or asset details <input name="notes" placeholder="Optional" /></label>
      <p aria-live="polite"><strong>{estimate}</strong><br />Indicative tier. Final scope depends on asset readiness.</p>
      <button className="ar-primary" type="submit">Email project brief <ArrowRight size={16} /></button>
    </form>
  </section>;
}

export function RealEstateARPage() {
  const [finish, setFinish] = useState(0);
  const [view, setView] = useState(0);
  const [engine, setEngine] = useState(0);
  const [brochure, setBrochure] = useState(false);
  return <Landing vertical={property}
    pilot="Publish a tabletop model with <model-viewer>, a MindAR-tracked brochure image or a Three.js showcase for pre-sales."
    enterprise="Build ImageTracker brochure experiences and WorldTracker walkthroughs with Unity + Imagine WebAR, or multi-unit masterplan configurators with Needle Engine.">
    <Studio heading="Architectural pavilion inspector" description="Orbit the pavilion, inspect construction details, and compare lighting from concept to evening presentation.">
      <div className="ar-controls">
        <Choices label="Rendering engine" labels={['3D & AR placement', 'Three.js architectural study']} selected={engine} onChange={setEngine} />
      </div>
      {engine === 0 ? <Inspector asset={pavilion} variant={finishes[finish]} view={view} /> :
        <Suspense fallback={<p className="ar-loading">Loading Three.js…</p>}>
          <Scene src={pavilion.src} preset={finish} cameraView={view} section={finish === 2} />
        </Suspense>}
      <div className="ar-controls">
        <Choices label="Architectural lighting and finish" labels={finishes.map(item => item.label)} selected={finish} onChange={setFinish} />
        <Choices label="Camera presets" labels={views.map(item => item.label)} selected={view} onChange={setView} />
        <button type="button" onClick={() => setBrochure(true)}><ScanLine size={17} /> Simulate brochure QR</button>
      </div>
    </Studio>
    {brochure && <BrochureModal onClose={() => setBrochure(false)} />}
    <section className="ar-info">
      <h2>From a printed brochure to a tabletop tour</h2>
      <ol className="ar-steps">
        <li><strong>Open from print</strong><p>A brochure QR opens the property experience in the buyer’s browser.</p></li>
        <li><strong>Track the printed image</strong><p>MindAR (mind-ar-js) recognizes a compiled brochure image target. Three.js keeps the floorplan overlay anchored as the camera moves.</p></li>
        <li><strong>Place the model</strong><p>One tap launches tabletop placement through &lt;model-viewer&gt; on a compatible device. Buyers can orbit the model in-browser on other devices.</p></li>
      </ol>
    </section>
    <ScopeForm />
  </Landing>;
}

function EmbedPreview({ src, learning = false, variant }: { src: string; learning?: boolean; variant?: Variant }) {
  const [format, setFormat] = useState(0);
  const [copiedSnippet, setCopiedSnippet] = useState('');
  const [copyFailed, setCopyFailed] = useState(false);
  const labels = ['Iframe', 'SCORM', 'LTI'];
  const lesson = `${site}${education.route}?lesson=${src.includes('heart') ? 'heart' : 'dna'}#demo`;
  const snippet = !learning
    ? `<script type="module" src="https://ajax.googleapis.com/ajax/libs/model-viewer/4.1.0/model-viewer.min.js"></script>\n<model-viewer src="${site}${src}" alt="Interactive product model" camera-controls ar ar-modes="webxr scene-viewer quick-look" style="width:100%;height:420px"></model-viewer>`
    : [
      `<iframe title="VinKand STEM lab" src="${lesson}" width="100%" height="560" allow="xr-spatial-tracking" loading="lazy"></iframe>`,
      `<!-- SCORM 1.2 manifest resource preview. The package launch page wraps the lesson and reports completion. -->\n<resource identifier="vinkand-lab" type="webcontent" adlcp:scormtype="sco" href="launch.html">\n  <file href="launch.html" />\n</resource>\n<!-- Lesson URL: ${lesson} -->`,
      `LTI 1.3 resource preview\nTool name: VinKand STEM Lab\nResource URL: ${lesson}\nOIDC login, deployment ID and JWKS are configured during LMS onboarding.`,
    ][format];
  const variantScript = variant && variant.color !== '#ffffff' ? `
<script>
  document.currentScript.previousElementSibling.addEventListener('load', ({ currentTarget }) => {
    const tint = '${variant.color}'.slice(1).match(/../g).map(value => parseInt(value, 16) / 255);
    for (const { pbrMetallicRoughness: pbr } of currentTarget.model.materials) {
      pbr.setBaseColorFactor(pbr.baseColorFactor.map((value, index) => index < 3 ? value * tint[index] : value));
      pbr.setMetallicFactor(${variant.metallic ?? 0});
    }
  });
</script>` : '';
  const preview = snippet + variantScript;
  return <section className="ar-embed">
    <h3>{learning ? 'Curriculum and LMS integration' : 'Embed this product'}</h3>
    {learning && <>
      <p>Preview an iframe or the launch details for a SCORM package or LTI 1.3 integration.</p>
      <Choices label="LMS integration format" labels={labels} selected={format} onChange={item => { setFormat(item); setCopyFailed(false); }} />
    </>}
    <textarea readOnly rows={4} value={preview} aria-label={learning ? 'Learning integration preview' : 'Product HTML embed snippet'} onFocus={event => event.target.select()} />
    <button type="button" onClick={async () => {
      try {
        await navigator.clipboard.writeText(preview);
        setCopiedSnippet(preview);
        setCopyFailed(false);
      } catch {
        setCopyFailed(true);
      }
    }}>{copiedSnippet === preview ? 'Copied' : 'Copy preview'}</button>
    {copyFailed && <p role="status">Select the preview text to copy it manually.</p>}
  </section>;
}

function TextbookSimulator({ asset }: { asset: Asset }) {
  const [scanned, setScanned] = useState(false);
  const [answer, setAnswer] = useState('');
  const [pageAngle, setPageAngle] = useState(0);
  const isHeart = asset === heart;
  return <section className="ar-info">
    <h2>Textbook image-target simulator</h2>
    <p>Preview the MindAR scan flow with a sample biology page. In a deployed lesson, MindAR estimates the printed target’s pose and Three.js keeps the model and study layer attached to the page.</p>
    {!scanned && <div className="ar-scan-stage">
      <div className="ar-textbook"><span>BIOLOGY FIELD GUIDE</span>
        <strong>{isHeart ? 'The circulatory system' : 'DNA and inheritance'}</strong>
        <div className={`ar-textbook-diagram ${isHeart ? 'ar-diagram-heart' : 'ar-diagram-dna'}`} aria-hidden="true"><i /><i /><i /><i /><i /><i /></div>
        <p>{isHeart ? 'Trace the path of blood through the heart.' : 'Identify the complementary bases and the two backbones.'}</p>
      </div>
    </div>}
    {scanned && <Suspense fallback={<p className="ar-loading">Loading the study layer…</p>}>
      <Scene src={asset.src} textbook={isHeart ? 'heart' : 'dna'} pageAngle={pageAngle} spin />
    </Suspense>}
    <div className="ar-controls">
      <button type="button" aria-pressed={scanned} onClick={() => { setScanned(!scanned); setAnswer(''); setPageAngle(0); }}><ScanLine size={17} />{scanned ? 'Reset textbook scan' : 'Simulate Textbook Page Scan'}</button>
    </div>
    {scanned && <div className="ar-study">
      <label className="ar-page-angle">Move the printed page
        <input type="range" min="-24" max="24" value={pageAngle} onChange={event => setPageAngle(Number(event.target.value))} />
      </label>
      <h3>Study layer</h3>
      <p>{isHeart ? 'Which chamber pumps blood into the aorta?' : 'Which base pairs with adenine in DNA?'}</p>
      <Choices label="Quiz answers" labels={isHeart ? ['Right atrium', 'Left ventricle'] : ['Guanine', 'Thymine']} selected={answer ? Number(answer) : -1} onChange={index => setAnswer(String(index))} />
      {answer && <p role="status">{answer === '1' ? 'Correct.' : 'Try again. Use the model’s study pins for a hint.'}</p>}
    </div>}
  </section>;
}

export function EducationalARPage() {
  const [model, setModel] = useState(() => new URLSearchParams(location.search).get('lesson') === 'dna' ? 1 : 0);
  const [finish, setFinish] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [section, setSection] = useState(false);
  const asset = [heart, dna][model];
  return <Landing vertical={education}
    pilot="Ship a curriculum pilot with a <model-viewer> anatomy lab, MindAR textbook tracking and a browser link for your LMS."
    enterprise="Build multi-user lab simulations, assessments and collaborative spatial learning in Unity + Imagine WebAR or Needle Engine.">
    <Studio heading="STEM and anatomy lab" description="Inspect a beating heart or a schematic DNA double helix. Select a numbered pin to review its study facts.">
      <div className="ar-controls">
        <Choices label="STEM model" labels={[heart.name, dna.name]} selected={model} onChange={item => { setModel(item); setPlaying(false); }} />
      </div>
      {section ? <Suspense fallback={<p className="ar-loading">Loading cross-section…</p>}><Scene src={asset.src} section /></Suspense>
        : <Inspector key={asset.src} asset={asset} variant={anatomyFinishes[finish]} playing={playing} spinning={playing && !asset.animated} />}
      <div className="ar-controls">
        {!section && <Choices label="Model color" labels={anatomyFinishes.map(item => item.label)} selected={finish} onChange={setFinish} />}
        <button type="button" aria-pressed={section} onClick={() => setSection(!section)}>{section ? 'Show complete model' : 'Show cross-section'}</button>
        {!section && <button type="button" aria-pressed={playing} onClick={() => setPlaying(!playing)}>{playing ? 'Pause animation' : asset.animated ? 'Play heartbeat' : 'Rotate helix'}</button>}
      </div>
    </Studio>
    <TextbookSimulator key={asset.src} asset={asset} />
    <EmbedPreview src={asset.src} learning />
  </Landing>;
}

export function CommercialWebARPage() {
  const [tab, setTab] = useState(0);
  const [model, setModel] = useState(0);
  const [finish, setFinish] = useState(0);
  const [ruler, setRuler] = useState(false);
  const [preset, setPreset] = useState(0);
  const [view, setView] = useState(0);
  const [face, setFace] = useState(false);
  const asset = [shoe, chair][model];
  return <Landing vertical={commerce}
    pilot="Launch <model-viewer> product placement, MindAR QR packaging activations, or a Three.js product and shader showcase."
    enterprise="Develop flagship brand worlds with Unity + Imagine WebAR (ImageTracker and WorldTracker) or Needle Engine for interactive multi-product experiences.">
    <Studio heading="Product configurator and shader studio" description="Make product decisions in 3D, or explore live shaders and camera-based eyewear try-on.">
      <div className="ar-controls">
        <Choices label="Showcase mode" labels={['3D product configurator', 'Three.js shader & face try-on']} selected={tab} onChange={item => { setTab(item); setFace(false); }} />
      </div>
      {tab === 0 ? <>
        <Inspector key={asset.src} asset={asset} variant={productFinishes[finish]} ruler={ruler} />
        <div className="ar-controls">
          <Choices label="Product model" labels={[shoe.name, chair.name]} selected={model} onChange={item => { setModel(item); setFinish(0); }} />
          <div className="ar-swatches" role="group" aria-label="Product finishes">
            {productFinishes.map(({ label, color }, index) => <button type="button" key={label}
              aria-pressed={finish === index} onClick={() => setFinish(index)}>
              <span style={{ background: color }} />{label}
            </button>)}
          </div>
          <button type="button" aria-pressed={ruler} onClick={() => setRuler(!ruler)}>Dimension ruler</button>
        </div>
        <EmbedPreview key={asset.src} src={asset.src} variant={productFinishes[finish]} />
      </> : <>
        <Suspense fallback={<p className="ar-loading">Loading the WebGL studio…</p>}>
          {face ? <FaceTryOn preset={preset} onClose={() => setFace(false)} /> : <Scene preset={preset} cameraView={view} />}
        </Suspense>
        <div className="ar-controls">
          <Choices label="Environment lighting" labels={['Studio Rim', 'Neon Cyber', 'Golden Luxe']} selected={preset} onChange={setPreset} />
          {!face && <>
            <Choices label="Camera choreography" labels={['Orbit view', 'Front reveal', 'Side reveal', 'Overhead']} selected={view} onChange={setView} />
            <button type="button" onClick={() => setFace(true)}><ScanLine size={17} /> Start 52-blendshape face try-on</button>
          </>}
        </div>
      </>}
    </Studio>
  </Landing>;
}
