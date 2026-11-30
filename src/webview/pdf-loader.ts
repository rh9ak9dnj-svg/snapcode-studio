/**
 * Loads jsPDF on demand.
 *
 * The PDF library is ~800 KB, which is larger than the whole studio. It is
 * bundled as its own file (`media/pdf.js`) and injected as a script the first
 * time the user exports a PDF, so opening the studio never pays for it.
 *
 * The injected script reuses the CSP nonce of the studio bundle, which is what
 * allows it under `script-src 'nonce-…'`.
 */

export interface PdfDocument {
  addImage(
    imageData: string,
    format: string,
    x: number,
    y: number,
    width: number,
    height: number,
    alias?: string,
    compression?: string,
  ): void;
  output(type: 'arraybuffer'): ArrayBuffer;
}

export type JsPdfConstructor = new (options?: Record<string, unknown>) => PdfDocument;

interface PdfCarrier {
  __snapcodeJsPDF?: JsPdfConstructor;
  __snapcodeJsPDFLoading?: Promise<JsPdfConstructor>;
}

const PDF_SCRIPT_FLAG = 'data-snapcode-pdf';

function scriptSource(): string | undefined {
  const app = document.getElementById('app');
  return app?.dataset.pdfSrc || undefined;
}

async function injectScript(src: string, nonce: string | undefined): Promise<void> {
  const pending = document.querySelector<HTMLScriptElement>(`script[${PDF_SCRIPT_FLAG}]`);
  if (pending) {
    if (pending.dataset.loaded === 'true') return;
    await new Promise<void>((resolve, reject) => {
      pending.addEventListener('load', () => resolve(), { once: true });
      pending.addEventListener('error', () => reject(new Error('PDF module failed to load')), {
        once: true,
      });
    });
    return;
  }
  const script = document.createElement('script');
  script.src = src;
  script.async = true;
  script.setAttribute(PDF_SCRIPT_FLAG, 'true');
  if (nonce) script.nonce = nonce;
  await new Promise<void>((resolve, reject) => {
    script.addEventListener('load', () => {
      script.dataset.loaded = 'true';
      resolve();
    });
    script.addEventListener('error', () => reject(new Error('PDF module failed to load')));
    document.head.appendChild(script);
  });
}

export async function loadJsPdf(): Promise<JsPdfConstructor> {
  const carrier = globalThis as unknown as PdfCarrier;
  if (carrier.__snapcodeJsPDF) return carrier.__snapcodeJsPDF;
  if (carrier.__snapcodeJsPDFLoading) return carrier.__snapcodeJsPDFLoading;

  const src = scriptSource();
  if (!src) throw new Error('The PDF module is not available in this build');

  const nonce =
    document.querySelector<HTMLScriptElement>('script[nonce]')?.getAttribute('nonce') ?? undefined;

  carrier.__snapcodeJsPDFLoading = (async () => {
    await injectScript(src, nonce);
    const ready = carrier.__snapcodeJsPDF;
    if (!ready) throw new Error('The PDF module did not initialise');
    return ready;
  })();

  try {
    return await carrier.__snapcodeJsPDFLoading;
  } finally {
    carrier.__snapcodeJsPDFLoading = undefined;
  }
}
