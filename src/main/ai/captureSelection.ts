import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SelectionRect } from '../../shared/aiSelection';
import type { Rect } from '../../shared/teammate/coords';
import type { ContextClient } from '../teammate/contextClient';

export interface CapturedSelection {
  jpeg: Buffer;
  width: number;
  height: number;
  sourceWindow: string;
}

export interface CaptureSelectionDeps {
  context: Pick<ContextClient, 'capture'>;
  setCaptureExcluded(on: boolean): void;
  delay?: (ms: number) => Promise<void>;
  tempRoot?: string;
}

export interface CaptureSelectionRequest {
  displayRect: Rect;
  physRect: SelectionRect;
  sourceWindow: string;
}

const DEFAULT_EXCLUDE_SETTLE_MS = 40;
const OFFSCREEN_SPOT_OFFSET = 10_000;

const defaultDelay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Formats the foreground app name and window title for display and saved collection metadata. */
export function formatSourceWindow(info: { app?: string; title?: string } | null): string {
  if (!info) return '';
  const title = info.title?.trim() ?? '';
  const rawApp = info.app?.trim() ?? '';
  const app = rawApp.toLowerCase().endsWith('.exe') ? rawApp.slice(0, -4) : rawApp;
  if (title && app) {
    return title.toLowerCase() === app.toLowerCase() ? title : `${title} (${app})`;
  }
  return title || app;
}

/** Captures the cropped physical selection rectangle using context-helper while excluding lolPing overlays. */
export async function captureSelectionImage(
  deps: CaptureSelectionDeps,
  req: CaptureSelectionRequest,
  signal: AbortSignal,
): Promise<CapturedSelection> {
  const dir = await mkdtemp(join(deps.tempRoot ?? tmpdir(), 'lolping-ai-cap-'));
  deps.setCaptureExcluded(true);
  try {
    await (deps.delay ?? defaultDelay)(DEFAULT_EXCLUDE_SETTLE_MS);
    if (signal.aborted) throw signal.reason ?? new DOMException('Aborted', 'AbortError');
    const area: Rect = {
      x: Math.round(req.physRect.x),
      y: Math.round(req.physRect.y),
      w: Math.max(1, Math.round(req.physRect.width)),
      h: Math.max(1, Math.round(req.physRect.height)),
    };
    const offscreenSpot = {
      x: Math.round(req.displayRect.x - OFFSCREEN_SPOT_OFFSET),
      y: Math.round(req.displayRect.y - OFFSCREEN_SPOT_OFFSET),
    };
    const cap = await deps.context.capture(
      { display: req.displayRect, area, spots: [offscreenSpot], dir },
      signal,
    );
    const jpeg = await readFile(cap.overviewPath);
    return {
      jpeg,
      width: cap.overview.w,
      height: cap.overview.h,
      sourceWindow: req.sourceWindow,
    };
  } finally {
    deps.setCaptureExcluded(false);
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/** Writes a JPEG buffer to a temporary file for OCR/external tools and removes it afterward. */
export async function withTempJpeg<T>(
  jpeg: Buffer,
  fn: (filePath: string) => Promise<T>,
  tempRoot?: string,
): Promise<T> {
  const dir = await mkdtemp(join(tempRoot ?? tmpdir(), 'lolping-ai-ocr-'));
  const filePath = join(dir, 'selection.jpg');
  try {
    await writeFile(filePath, jpeg);
    return await fn(filePath);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
