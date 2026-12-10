import { describe, expect, it } from 'vitest';
import { assessOcrQuality, decideAiInput } from '../../src/shared/aiContentDecision';

describe('aiContentDecision', () => {
  it('assesses clear Chinese and English OCR text as usable and rejects empty/garbled/formula text', () => {
    expect(assessOcrQuality({ text: '这是一段清晰的中文说明文字', imageWidth: 600, imageHeight: 200 }).usable).toBe(true);
    expect(assessOcrQuality({ text: 'const sum = (a: number, b: number) => a + b;', imageWidth: 600, imageHeight: 200 }).usable).toBe(true);

    expect(assessOcrQuality({ text: '   ', imageWidth: 600, imageHeight: 200 }).usable).toBe(false);
    expect(assessOcrQuality({ text: 'abc', imageWidth: 400, imageHeight: 100 }).usable).toBe(false);
    expect(assessOcrQuality({ text: '啊哦', imageWidth: 400, imageHeight: 100 }).usable).toBe(false);
    expect(assessOcrQuality({ text: '∑∫≈≠≤≥±×÷√∞', imageWidth: 400, imageHeight: 120 }).usable).toBe(false);
    expect(assessOcrQuality({ text: 'A1 B2', imageWidth: 800, imageHeight: 400 }).usable).toBe(false);
  });

  it('sends text only in ocr mode when OCR is sufficient even if supportsVision is true', () => {
    expect(decideAiInput({
      recognitionMode: 'ocr',
      supportsVision: true,
      ocrText: '这是一段完整的屏幕文字，可以直接交给模型解释。',
      ocrOk: true,
      imageWidth: 500,
      imageHeight: 200,
    })).toEqual({
      mode: 'text',
      sendImage: false,
      sendText: true,
      reason: 'ocr-sufficient',
    });
  });

  it('falls back to image in ocr mode for pure image or formula only when supportsVision is true', () => {
    expect(decideAiInput({
      recognitionMode: 'ocr',
      supportsVision: true,
      ocrText: '',
      ocrOk: true,
      imageWidth: 500,
      imageHeight: 300,
    })).toEqual({
      mode: 'image',
      sendImage: true,
      sendText: false,
      reason: 'ocr-fallback-vision',
    });

    expect(decideAiInput({
      recognitionMode: 'ocr',
      supportsVision: true,
      ocrText: '∑∫≈≠≤≥',
      ocrOk: true,
      imageWidth: 400,
      imageHeight: 120,
    })).toEqual({
      mode: 'image',
      sendImage: true,
      sendText: true,
      reason: 'ocr-fallback-vision',
    });
  });

  it('never sends an image when supportsVision is false, even in vision mode', () => {
    expect(decideAiInput({
      recognitionMode: 'vision',
      supportsVision: false,
      ocrText: 'Hello world from OCR',
      ocrOk: true,
      imageWidth: 500,
      imageHeight: 300,
    })).toEqual({
      mode: 'text',
      sendImage: false,
      sendText: true,
      reason: 'vision-disabled',
    });

    expect(decideAiInput({
      recognitionMode: 'vision',
      supportsVision: false,
      ocrText: '',
      ocrOk: true,
      imageWidth: 500,
      imageHeight: 300,
    })).toEqual({
      mode: 'empty',
      sendImage: false,
      sendText: false,
      reason: 'no-text-and-vision-disabled',
    });

    expect(decideAiInput({
      recognitionMode: 'ocr',
      supportsVision: false,
      ocrText: '',
      ocrOk: false,
      imageWidth: 500,
      imageHeight: 300,
    })).toEqual({
      mode: 'empty',
      sendImage: false,
      sendText: false,
      reason: 'no-text-and-vision-disabled',
    });
  });

  it('sends the image in vision mode when supportsVision is true', () => {
    expect(decideAiInput({
      recognitionMode: 'vision',
      supportsVision: true,
      ocrText: 'Some OCR text',
      ocrOk: true,
      imageWidth: 500,
      imageHeight: 300,
    })).toEqual({
      mode: 'image',
      sendImage: true,
      sendText: true,
      reason: 'prefer-vision',
    });
  });
});
