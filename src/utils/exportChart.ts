import { toPng } from 'html-to-image';

export type ExportScale = 2 | 3;
export const DEFAULT_EXPORT_SCALE: ExportScale = 3;

export interface CaptureChartOptions {
  pixelRatio?: ExportScale;
  backgroundColor?: string;
}

export async function captureChartPng(
  node: HTMLElement,
  options: CaptureChartOptions = {}
): Promise<string> {
  const pixelRatio = options.pixelRatio ?? DEFAULT_EXPORT_SCALE;
  const backgroundColor = options.backgroundColor ?? '#FFFFFF';

  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Ignore font readiness check errors
    }
  }

  // Allow current frame to flush before rasterization
  await new Promise((resolve) => setTimeout(resolve, 60));

  return toPng(node, {
    quality: 1,
    pixelRatio,
    cacheBust: true,
    backgroundColor,
    skipAutoScale: false,
  });
}

export interface DownloadChartOptions extends CaptureChartOptions {
  filename?: string;
}

export async function downloadChartPng(
  node: HTMLElement,
  options: DownloadChartOptions = {}
): Promise<string> {
  const dataUrl = await captureChartPng(node, options);
  const filename = options.filename ?? 'so-do-cho-ngoi.png';

  const link = document.createElement('a');
  link.download = filename;
  link.href = dataUrl;
  link.click();

  return dataUrl;
}

export interface ExportPdfOptions extends CaptureChartOptions {
  title?: string;
}

export async function exportChartPdf(
  node: HTMLElement,
  options: ExportPdfOptions = {}
): Promise<void> {
  const dataUrl = await captureChartPng(node, options);
  const title = options.title?.trim() || 'Sơ đồ chỗ ngồi';
  const safeTitle = title.replace(/[<>&"']/g, '');

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';

  document.body.appendChild(iframe);

  const cleanup = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  try {
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    const win = iframe.contentWindow;
    if (!doc || !win) {
      cleanup();
      throw new Error('Không thể khởi tạo khung in PDF.');
    }

    doc.open();
    doc.write(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    @page {
      size: A4 landscape;
      margin: 6mm;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #ffffff;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    img {
      display: block;
      max-width: 100%;
      max-height: 100vh;
      width: auto;
      height: auto;
      object-fit: contain;
    }
  </style>
</head>
<body>
  <img id="chart-print-img" src="${dataUrl}" alt="${safeTitle}" />
</body>
</html>`);
    doc.close();

    const triggerPrint = () => {
      try {
        win.focus();
        win.print();
      } finally {
        setTimeout(cleanup, 1000);
      }
    };

    const img = doc.getElementById('chart-print-img') as HTMLImageElement | null;
    if (img && !img.complete) {
      img.onload = triggerPrint;
      img.onerror = cleanup;
    } else {
      setTimeout(triggerPrint, 50);
    }
  } catch (err) {
    cleanup();
    throw err;
  }
}
