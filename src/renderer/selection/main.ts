import { DEFAULT_AI_WHEEL, normalizeSelectionRect, pickAiWheelSignal, type SelectionPoint, type SelectionViewport } from '../../shared/aiSelection';
import {
  DEFAULT_CLICK_PING, LOGO_TEXTURE, TICK_SOUND, allSoundNames, pingById, pingLook, soundUrl, textureUrl,
} from '../../shared/pings';
import type { SelectionOverlayConfig } from '../../shared/selectionIpc';
import { SoundBank } from '../overlay/soundBank';
import { Wheel } from '../overlay/wheel';
import { pingItem } from '../overlay/wheelItems';

const boxEl = document.getElementById('selectionBox') as HTMLElement;
const sizeBadge = document.getElementById('sizeBadge') as HTMLElement;
const hintPill = document.getElementById('hintPill') as HTMLElement;
const wheelSvg = document.getElementById('aiWheel') as unknown as SVGSVGElement;

const sounds = new SoundBank();
void sounds.load(allSoundNames().map((name) => ({ key: name, url: soundUrl(name) })));

let config: SelectionOverlayConfig = {
  wheelSizePx: 420,
  colourblindPings: false,
  volume: 70,
  muted: false,
  tickSound: true,
  labels: {
    danger: 'Spot Pitfalls',
    push: 'Next Steps',
    omw: 'Bookmark',
    assist: 'Translate',
    needvision: 'Add Background',
    allin: 'Go Deeper',
    missing: 'Explain',
    enemyvision: 'Devil’s Advocate',
  },
  centerTitle: 'AI',
  selectionHint: '',
  wheelHint: '',
};

const volume01 = (): number => (config.muted ? 0 : config.volume / 100);

const wheel = new Wheel(
  wheelSvg,
  'AI',
  textureUrl(LOGO_TEXTURE),
  () => {
    if (config.tickSound) sounds.play(TICK_SOUND, volume01() * 0.5);
  },
);

let phase: 'idle' | 'dragging' | 'wheel' = 'idle';
let startPoint: SelectionPoint = { x: 0, y: 0 };
let viewport: SelectionViewport = { width: window.innerWidth, height: window.innerHeight };
let wheelCenter: SelectionPoint = { x: 0, y: 0 };

function syncWheelItems(): void {
  const items = DEFAULT_AI_WHEEL.map((id) => {
    const def = pingById(id) ?? pingById(DEFAULT_CLICK_PING)!;
    const look = pingLook(def, config.colourblindPings);
    return { ...pingItem(look), label: config.labels[id] };
  });
  wheel.setItems(items);
  wheel.setSize(config.wheelSizePx);
  wheel.setCenterLabel(config.centerTitle);
}

function drawRect(x: number, y: number, width: number, height: number): void {
  boxEl.hidden = false;
  boxEl.style.left = `${x}px`;
  boxEl.style.top = `${y}px`;
  boxEl.style.width = `${width}px`;
  boxEl.style.height = `${height}px`;
  if (width >= 4 || height >= 4) {
    sizeBadge.hidden = false;
    sizeBadge.textContent = `${width} × ${height}`;
    sizeBadge.style.top = y < 30 ? `${height + 6}px` : '-26px';
  } else {
    sizeBadge.hidden = true;
  }
}

function showHint(text: string): void {
  if (!text) {
    hintPill.hidden = true;
    return;
  }
  hintPill.hidden = false;
  hintPill.textContent = text;
}

function resetUi(): void {
  phase = 'idle';
  document.body.classList.remove('dragging', 'wheel');
  wheel.cancel();
  boxEl.hidden = true;
  sizeBadge.hidden = true;
  hintPill.hidden = true;
}

syncWheelItems();

window.selectionApi.onConfig((next) => {
  config = next;
  syncWheelItems();
  if (phase === 'dragging') showHint(config.selectionHint);
  else if (phase === 'wheel') showHint(config.wheelHint);
});

window.selectionApi.onStart((payload) => {
  phase = 'dragging';
  startPoint = payload.point;
  viewport = payload.viewport;
  wheel.cancel();
  document.body.classList.remove('wheel');
  document.body.classList.add('dragging');
  drawRect(startPoint.x, startPoint.y, 0, 0);
  showHint(config.selectionHint);
});

window.selectionApi.onMove((payload) => {
  if (phase !== 'dragging') return;
  const r = normalizeSelectionRect(startPoint, payload.point, viewport);
  drawRect(r.x, r.y, r.width, r.height);
});

window.selectionApi.onWheel((payload) => {
  phase = 'wheel';
  wheelCenter = payload.wheelCenter;
  document.body.classList.remove('dragging');
  document.body.classList.add('wheel');
  drawRect(payload.rect.x, payload.rect.y, payload.rect.width, payload.rect.height);
  syncWheelItems();
  wheel.open(wheelCenter.x, wheelCenter.y);
  showHint(config.wheelHint);
});

window.selectionApi.onReset(resetUi);

window.addEventListener('mousemove', (e) => {
  if (phase === 'wheel') wheel.move(e.clientX, e.clientY);
});

window.addEventListener('mousedown', (e) => {
  if (phase !== 'wheel') return;
  if (e.button === 2) {
    e.preventDefault();
    resetUi();
    window.selectionApi.cancel();
    return;
  }
  if (e.button !== 0) return;
  const picked = pickAiWheelSignal(e.clientX - wheelCenter.x, e.clientY - wheelCenter.y, config.wheelSizePx);
  if (!picked) {
    resetUi();
    window.selectionApi.cancel();
    return;
  }
  const def = pingById(picked);
  if (def) sounds.play(def.sound, volume01());
  resetUi();
  window.selectionApi.pick(picked);
});

window.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (phase === 'wheel') {
    resetUi();
    window.selectionApi.cancel();
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && phase !== 'idle') {
    resetUi();
    window.selectionApi.cancel();
  }
});
