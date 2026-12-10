import { spawn } from 'node:child_process';
import { platformOf, type Platform } from '../../shared/platform';

export interface OcrResult {
  ok: boolean;
  text: string;
  language?: string;
  error?: string;
}

export type OcrExecFn = (
  file: string,
  args: readonly string[],
  opts: { env: NodeJS.ProcessEnv; timeoutMs: number; signal?: AbortSignal },
) => Promise<{ stdout: string; stderr: string; code: number | null }>;

const DEFAULT_OCR_TIMEOUT_MS = 8000;

const CJK_SPACE_RE =
  /(?<=[\u3400-\u9fff\uf900-\ufaff，。！？；：（）【】《》“”‘’、])[ \t]+(?=[\u3400-\u9fff\uf900-\ufaff，。！？；：（）【】《》“”‘’、])/g;

/** Cleans spurious spaces Windows zh-Hans-CN OCR inserts between CJK characters while keeping Latin spaces intact. */
export function cleanWinOcrText(lines: readonly string[]): string {
  return lines
    .map((line) => line.replace(CJK_SPACE_RE, '').trim())
    .filter((line) => line.length > 0)
    .join('\n');
}

/** Computes upscaled pixel dimensions for WinRT OCR so small desktop text is crisp while staying within maxDim. */
export function computeOcrScaleDimensions(
  width: number,
  height: number,
  maxDim = 4096,
): { width: number; height: number; scaled: boolean } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const longest = Math.max(w, h);
  if (longest >= 1600 || longest >= maxDim) return { width: w, height: h, scaled: false };
  const targetScale = longest < 600 ? 3 : 2;
  const maxScale = maxDim / longest;
  const scale = Math.min(targetScale, maxScale);
  if (scale <= 1.05) return { width: w, height: h, scaled: false };
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
    scaled: true,
  };
}

const PS_OCR_SCRIPT = [
  '$ErrorActionPreference = "Stop"',
  '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
  'Add-Type -AssemblyName System.Runtime.WindowsRuntime',
  '$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq \'IAsyncOperation`1\' })[0]',
  'function Await($WinRtTask, $ResultType) {',
  '  $netTask = $asTaskGeneric.MakeGenericMethod($ResultType).Invoke($null, @($WinRtTask))',
  '  $netTask.Wait(-1) | Out-Null',
  '  return $netTask.Result',
  '}',
  '[Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null',
  '[Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType=WindowsRuntime] | Out-Null',
  '[Windows.Media.Ocr.OcrEngine, Windows.Foundation.UniversalApiContract, ContentType=WindowsRuntime] | Out-Null',
  '[Windows.Media.Ocr.OcrResult, Windows.Foundation.UniversalApiContract, ContentType=WindowsRuntime] | Out-Null',
  '$imgPath = $env:LOLPING_OCR_IMAGE',
  'if (-not $imgPath -or -not (Test-Path -LiteralPath $imgPath)) { Write-Output (@{ ok = $false; error = "missing-file" } | ConvertTo-Json -Compress); exit 0 }',
  '$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()',
  'if ($null -eq $engine) {',
  '  $langs = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages',
  '  if ($langs.Count -gt 0) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($langs[0]) }',
  '}',
  'if ($null -eq $engine) { Write-Output (@{ ok = $false; error = "no-ocr-engine" } | ConvertTo-Json -Compress); exit 0 }',
  '$fs = [System.IO.File]::OpenRead($imgPath)',
  'try {',
  '  $stream = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($fs)',
  '  try {',
  '    $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])',
  '    $w = [int]$decoder.PixelWidth; $h = [int]$decoder.PixelHeight',
  '    $maxDim = [int][Windows.Media.Ocr.OcrEngine]::MaxImageDimension',
  '    if ($maxDim -le 0) { $maxDim = 4096 }',
  '    $longest = [Math]::Max($w, $h)',
  '    $transform = New-Object Windows.Graphics.Imaging.BitmapTransform',
  '    if ($longest -gt 0 -and $longest -lt 1600 -and $longest -lt $maxDim) {',
  '      $targetScale = if ($longest -lt 600) { 3.0 } else { 2.0 }',
  '      $scale = [Math]::Min($targetScale, ($maxDim / [double]$longest))',
  '      if ($scale -gt 1.05) {',
  '        $transform.ScaledWidth = [uint32][Math]::Max(1, [Math]::Round($w * $scale))',
  '        $transform.ScaledHeight = [uint32][Math]::Max(1, [Math]::Round($h * $scale))',
  '        $transform.InterpolationMode = [Windows.Graphics.Imaging.BitmapInterpolationMode]::Fant',
  '      }',
  '    }',
  '    $bitmap = Await ($decoder.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied, $transform, [Windows.Graphics.Imaging.ExifOrientationMode]::IgnoreExifOrientation, [Windows.Graphics.Imaging.ColorManagementMode]::DoNotColorManage)) ([Windows.Graphics.Imaging.SoftwareBitmap])',
  '    try {',
  '      $res = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])',
  '      $lines = @($res.Lines | ForEach-Object { [string]$_.Text })',
  '      Write-Output (@{ ok = $true; language = [string]$engine.RecognizerLanguage.LanguageTag; lines = $lines } | ConvertTo-Json -Compress)',
  '    } finally {',
  '      $bitmap.Dispose()',
  '    }',
  '  } finally {',
  '    $stream.Dispose()',
  '  }',
  '} finally {',
  '  $fs.Dispose()',
  '}',
].join('\n');

const ENCODED_PS_OCR = Buffer.from(PS_OCR_SCRIPT, 'utf16le').toString('base64');

const defaultExec: OcrExecFn = (file, args, opts) => new Promise((resolve, reject) => {
  const child = spawn(file, args, { env: opts.env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  let settled = false;
  let timedOut = false;

  const finish = (fn: () => void) => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onAbort);
    fn();
  };

  const killChild = () => {
    try { child.kill(); } catch { /* ignore */ }
  };

  const onAbort = () => {
    killChild();
    finish(() => reject(opts.signal?.reason ?? new DOMException('Aborted', 'AbortError')));
  };

  if (opts.signal?.aborted) {
    killChild();
    reject(opts.signal.reason ?? new DOMException('Aborted', 'AbortError'));
    return;
  }
  opts.signal?.addEventListener('abort', onAbort, { once: true });

  const timer = setTimeout(() => {
    timedOut = true;
    killChild();
  }, opts.timeoutMs);

  child.stdout?.setEncoding('utf8');
  child.stdout?.on('data', (chunk: string) => { stdout += chunk; });
  child.stderr?.setEncoding('utf8');
  child.stderr?.on('data', (chunk: string) => { stderr += chunk; });
  child.on('error', (err) => finish(() => reject(err)));
  child.on('close', (code) => {
    if (timedOut) {
      finish(() => reject(new Error('ocr-timeout')));
      return;
    }
    finish(() => resolve({ stdout, stderr, code }));
  });
});

function parseOcrPayload(stdout: string): OcrResult {
  const line = stdout.trim().split(/\r?\n/).pop() ?? '';
  if (!line) return { ok: false, text: '', error: 'empty-output' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return { ok: false, text: '', error: 'invalid-json' };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, text: '', error: 'invalid-payload' };
  }
  const r = parsed as Record<string, unknown>;
  if (r.ok !== true) {
    return { ok: false, text: '', error: typeof r.error === 'string' ? r.error : 'ocr-failed' };
  }
  const lines = Array.isArray(r.lines)
    ? r.lines.filter((x): x is string => typeof x === 'string')
    : [];
  const language = typeof r.language === 'string' ? r.language : undefined;
  return { ok: true, text: cleanWinOcrText(lines), ...(language ? { language } : {}) };
}

/** Runs local offline OCR on an image file using Windows built-in WinRT OCR (`OcrEngine`). */
export async function runLocalOcr(
  imagePath: string,
  opts: { platform?: Platform; timeoutMs?: number; signal?: AbortSignal; exec?: OcrExecFn } = {},
): Promise<OcrResult> {
  const platform = opts.platform ?? platformOf(process.platform);
  if (platform !== 'win') {
    return { ok: false, text: '', error: 'unsupported-platform' };
  }
  const exec = opts.exec ?? defaultExec;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_OCR_TIMEOUT_MS;
  try {
    const out = await exec(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', ENCODED_PS_OCR],
      { env: { ...process.env, LOLPING_OCR_IMAGE: imagePath }, timeoutMs, signal: opts.signal },
    );
    if (out.code !== 0 && out.stdout.trim() === '') {
      return { ok: false, text: '', error: out.stderr.trim() || `exit-${out.code ?? 'unknown'}` };
    }
    return parseOcrPayload(out.stdout);
  } catch (err) {
    if (opts.signal?.aborted) throw err;
    return { ok: false, text: '', error: err instanceof Error ? err.message : 'ocr-failed' };
  }
}
