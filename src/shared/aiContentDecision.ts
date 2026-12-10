import type { RecognitionMode } from './aiAssistant';

export type AiInputMode = 'text' | 'image' | 'empty';

export type AiInputReason =
  | 'ocr-sufficient'
  | 'ocr-fallback-vision'
  | 'prefer-vision'
  | 'vision-disabled'
  | 'no-text-and-vision-disabled';

export interface AiInputDecision {
  mode: AiInputMode;
  sendImage: boolean;
  sendText: boolean;
  reason: AiInputReason;
}

export interface OcrQualityInput {
  text: string;
  imageWidth: number;
  imageHeight: number;
}

const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/g;
const ASCII_ALNUM_RE = /[A-Za-z0-9]/g;
const NON_SPACE_RE = /\S/g;

/** Heuristic check for whether local OCR extracted enough clean text to answer without sending a screenshot. */
export function assessOcrQuality({ text, imageWidth, imageHeight }: OcrQualityInput): {
  usable: boolean;
  meaningfulChars: number;
} {
  const trimmed = text.trim();
  const cjk = trimmed.match(CJK_RE)?.length ?? 0;
  const asciiAlnum = trimmed.match(ASCII_ALNUM_RE)?.length ?? 0;
  const nonSpace = trimmed.match(NON_SPACE_RE)?.length ?? 0;
  const meaningfulChars = cjk + asciiAlnum;

  if (meaningfulChars === 0) return { usable: false, meaningfulChars };
  if (cjk === 0 && meaningfulChars < 6) return { usable: false, meaningfulChars };
  if (cjk > 0 && cjk < 3 && meaningfulChars < 6) return { usable: false, meaningfulChars };
  if (nonSpace >= 6 && meaningfulChars / nonSpace < 0.45) return { usable: false, meaningfulChars };
  if (imageWidth * imageHeight >= 160_000 && meaningfulChars < 8) return { usable: false, meaningfulChars };

  return { usable: true, meaningfulChars };
}

/**
 * Decides whether to send OCR text only, send the cropped image (plus optional OCR text), or fail locally.
 * Strictly obeys the manual `supportsVision` switch and never infers vision capability from model names.
 */
export function decideAiInput(opts: {
  recognitionMode: RecognitionMode;
  supportsVision: boolean;
  ocrText: string;
  ocrOk: boolean;
  imageWidth: number;
  imageHeight: number;
}): AiInputDecision {
  const trimmed = opts.ocrText.trim();

  if (opts.recognitionMode === 'vision') {
    if (opts.supportsVision) {
      return { mode: 'image', sendImage: true, sendText: trimmed.length > 0, reason: 'prefer-vision' };
    }
    if (trimmed.length > 0) {
      return { mode: 'text', sendImage: false, sendText: true, reason: 'vision-disabled' };
    }
    return { mode: 'empty', sendImage: false, sendText: false, reason: 'no-text-and-vision-disabled' };
  }

  const quality = opts.ocrOk
    ? assessOcrQuality({ text: trimmed, imageWidth: opts.imageWidth, imageHeight: opts.imageHeight })
    : { usable: false, meaningfulChars: 0 };

  if (quality.usable) {
    return { mode: 'text', sendImage: false, sendText: true, reason: 'ocr-sufficient' };
  }
  if (opts.supportsVision) {
    return { mode: 'image', sendImage: true, sendText: trimmed.length > 0, reason: 'ocr-fallback-vision' };
  }
  if (trimmed.length > 0) {
    return { mode: 'text', sendImage: false, sendText: true, reason: 'vision-disabled' };
  }
  return { mode: 'empty', sendImage: false, sendText: false, reason: 'no-text-and-vision-disabled' };
}
