const path = require('path');
const fs = require('fs');
const ejs = require('ejs');
const puppeteer = require('puppeteer');

let browserPromise = null;

function findChromeExecutable() {
  const candidates = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium-browser',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

async function getBrowser() {
  if (browserPromise) {
    const existing = await browserPromise.catch(() => null);
    if (!existing || !existing.connected) {
      browserPromise = null;
    }
  }
  if (!browserPromise) {
    const executablePath = findChromeExecutable();
    browserPromise = puppeteer
      .launch({
        headless: true,
        ...(executablePath ? { executablePath } : {}),
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--no-zygote',
        ],
      })
      .then((browser) => {
        browser.on('disconnected', () => {
          browserPromise = null;
        });
        return browser;
      })
      .catch((err) => {
        browserPromise = null;
        throw err;
      });
  }
  return browserPromise;
}

const WATERMARK_SVG = encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="190" height="190" viewBox="0 0 190 190">' +
    '<text x="95" y="95" text-anchor="middle" dominant-baseline="middle" ' +
    'transform="rotate(-45 95 95)" font-family="Arial, Helvetica, sans-serif" ' +
    'font-size="13" font-weight="600" fill="rgba(0,0,0,0.09)">Falahiyya Kalarundi</text>' +
  '</svg>'
);

const WATERMARK_DIV =
  `<div style="position:fixed;inset:0;pointer-events:none;z-index:9999;` +
  `background-image:url('data:image/svg+xml;utf8,${WATERMARK_SVG}');` +
  `background-repeat:repeat;mix-blend-mode:multiply;"></div>`;

function injectWatermark(html) {
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${WATERMARK_DIV}</body>`);
  }
  return `${html}${WATERMARK_DIV}`;
}

async function renderEjsToPdf(templateName, data) {
  const templatePath = path.join(__dirname, '..', 'views', `${templateName}.ejs`);
  const rawHtml = await ejs.renderFile(templatePath, data);
  const html = injectWatermark(rawHtml);

  for (let attempt = 0; attempt < 2; attempt++) {
    const browser = await getBrowser();
    let page;
    try {
      page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });
      const pdfUint8 = await page.pdf({
        format: 'A4',
        printBackground: true,
        margin: { top: '8mm', right: '8mm', bottom: '8mm', left: '8mm' },
      });
      return Buffer.from(pdfUint8);
    } catch (err) {
      if (attempt === 0) {
        browserPromise = null;
        continue;
      }
      throw err;
    } finally {
      if (page) await page.close().catch(() => {});
    }
  }
}

module.exports = { renderEjsToPdf };
