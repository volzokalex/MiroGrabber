require('dotenv').config();
const { chromium } = require('playwright');

const SOURCE_BOARD  = process.env.SOURCE_BOARD;
const SHARE_LINK_ID = '892860459138';

async function run() {
  const items = JSON.parse(require('fs').readFileSync('data/items.json', 'utf8'));
  const video = items.find(i => i.type === 'video');

  console.log('Video item id:', video.id);

  const url = `https://miro.com/app/board/${encodeURIComponent(SOURCE_BOARD)}/?moveToWidget=${video.id}&share_link_id=${SHARE_LINK_ID}`;
  console.log('Opening:', url);

  const browser = await chromium.launch({ headless: false });
  const page    = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  console.log('Waiting 15s for board to render...');
  await page.waitForTimeout(15000);

  // Use Miro SDK to zoom to widget
  const result = await page.evaluate(async (id) => {
    try {
      const boardApi = window.miro.board;
      const items = await boardApi.get({ id });
      if (items && items.length > 0) {
        await boardApi.viewport.zoomTo(items);
        await new Promise(r => setTimeout(r, 2000));
        return { ok: true, item: JSON.stringify(items[0]) };
      }
      return { ok: false, msg: 'item not found', keys: Object.keys(boardApi) };
    } catch(e) { return { error: e.message }; }
  }, video.id);
  console.log('Zoom result:', JSON.stringify(result));

  await page.waitForTimeout(3000);
  await page.screenshot({ path: 'data/test-board.png' });
  console.log('Screenshot saved → data/test-board.png');

  await browser.close();
}

run().catch(console.error);
