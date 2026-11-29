import { escapeHtml, renderMarkdownToSafeHtml } from './markdownUtils';
import { downloadFileLocally } from './vaultStorage';

export const buildStandaloneHtmlDocument = (
  title: string,
  markdown: string,
  exportedAt = new Date()
): string => {
  const safeTitle = escapeHtml(title || 'Not');
  const bodyHtml = renderMarkdownToSafeHtml(markdown);
  const formattedDate = exportedAt.toLocaleDateString('tr-TR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #18181b;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 15px;
      line-height: 1.7;
      -webkit-font-smoothing: antialiased;
    }
    .page {
      max-width: 740px;
      margin: 0 auto;
      padding: 40px 32px 56px;
    }
    .doc-meta {
      font-size: 12px;
      color: #71717a;
      padding-bottom: 14px;
      margin-bottom: 24px;
      border-bottom: 1px solid #e4e4e7;
    }
    h1 {
      font-size: 28px;
      line-height: 1.25;
      letter-spacing: -0.02em;
      margin: 0 0 16px;
      color: #09090b;
    }
    h2 {
      font-size: 20px;
      line-height: 1.35;
      margin: 28px 0 12px;
      padding-bottom: 6px;
      border-bottom: 1px solid #e4e4e7;
      color: #18181b;
    }
    h3 {
      font-size: 17px;
      margin: 22px 0 8px;
      color: #18181b;
    }
    p { margin: 0 0 14px; }
    ul, ol {
      margin: 0 0 14px;
      padding-left: 22px;
    }
    li { margin-bottom: 5px; }
    li.task-list-item {
      list-style: none;
      margin-left: -20px;
      display: flex;
      align-items: flex-start;
      gap: 8px;
    }
    li.task-list-item input[type="checkbox"] {
      margin-top: 5px;
      width: 14px;
      height: 14px;
      accent-color: #4f46e5;
    }
    blockquote {
      margin: 16px 0;
      padding: 12px 16px;
      border: 1px solid #e4e4e7;
      border-radius: 8px;
      background: #fafafa;
      color: #3f3f46;
      font-style: italic;
    }
    blockquote p:last-child { margin-bottom: 0; }
    pre {
      margin: 16px 0;
      padding: 14px 16px;
      border-radius: 8px;
      border: 1px solid #e4e4e7;
      background: #f4f4f5;
      overflow-x: auto;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 13px;
      line-height: 1.55;
    }
    code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.88em;
      background: #f4f4f5;
      padding: 2px 5px;
      border-radius: 4px;
    }
    pre code {
      background: transparent;
      padding: 0;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 16px 0;
      font-size: 14px;
    }
    th, td {
      border: 1px solid #e4e4e7;
      padding: 8px 12px;
      text-align: left;
    }
    th {
      background: #f4f4f5;
      font-weight: 600;
    }
    hr {
      border: 0;
      border-top: 1px solid #e4e4e7;
      margin: 24px 0;
    }
    a, .notis-wikilink {
      color: #4f46e5;
      text-decoration: underline;
      text-underline-offset: 3px;
      background: transparent;
      border: none;
      padding: 0;
      font: inherit;
    }
    .notis-tag {
      color: #0284c7;
      font-weight: 500;
    }
    img {
      max-width: 100%;
      border-radius: 8px;
      border: 1px solid #e4e4e7;
      margin: 12px 0;
    }
    @media print {
      .page { padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <article class="page">
    <div class="doc-meta">${safeTitle} · ${escapeHtml(formattedDate)}</div>
    ${bodyHtml}
  </article>
</body>
</html>
`;
};

export const exportMarkdownAsHtml = (fileName: string, markdown: string): void => {
  const html = buildStandaloneHtmlDocument(fileName, markdown);
  downloadFileLocally(`${fileName}.html`, html);
};

export const exportMarkdownAsPdf = async (
  fileName: string,
  markdown: string
): Promise<void> => {
  const html = buildStandaloneHtmlDocument(fileName, markdown);

  if (typeof window !== 'undefined' && window.electronAPI?.exportPdf) {
    const saved = await window.electronAPI.exportPdf(html, `${fileName}.pdf`);
    if (saved) return;
  }

  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import('html2canvas'),
    import('jspdf'),
  ]);

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-99999px';
  iframe.style.top = '0';
  iframe.style.width = '794px';
  iframe.style.height = '1123px';
  iframe.style.border = '0';
  iframe.style.background = '#ffffff';
  document.body.appendChild(iframe);

  try {
    const doc = iframe.contentDocument;
    if (!doc) {
      throw new Error('PDF önizleme belgesi oluşturulamadı.');
    }
    doc.open();
    doc.write(html);
    doc.close();

    await new Promise<void>((resolve) => {
      if (doc.readyState === 'complete') {
        resolve();
      } else {
        iframe.onload = () => resolve();
        window.setTimeout(resolve, 250);
      }
    });

    const targetEl = doc.querySelector<HTMLElement>('.page') || doc.body;
    const canvas = await html2canvas(targetEl, {
      backgroundColor: '#ffffff',
      scale: 2,
      useCORS: true,
      logging: false,
      windowWidth: 794,
    });

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 12;
    const printableWidth = pageWidth - margin * 2;
    const printableHeight = pageHeight - margin * 2;

    const imgWidth = printableWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    const imgData = canvas.toDataURL('image/png');

    let heightLeft = imgHeight;
    let positionY = margin;

    pdf.addImage(imgData, 'PNG', margin, positionY, imgWidth, imgHeight);
    heightLeft -= printableHeight;

    while (heightLeft > 0) {
      positionY = margin - (imgHeight - heightLeft);
      pdf.addPage();
      pdf.addImage(imgData, 'PNG', margin, positionY, imgWidth, imgHeight);
      heightLeft -= printableHeight;
    }

    pdf.save(`${fileName}.pdf`);
  } finally {
    document.body.removeChild(iframe);
  }
};
