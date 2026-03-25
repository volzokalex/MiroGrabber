require('dotenv').config();
const { chromium } = require('playwright');
const fs = require('fs');

const SOURCE_BOARD  = process.env.SOURCE_BOARD;
const SHARE_LINK_ID = '892860459138';

async function run() {
  const items = JSON.parse(fs.readFileSync('data/items.json', 'utf8'));
  const video = items.find(i => i.type === 'video');
  console.log('Video id:', video.id, '| dimensions:', video.geometry.width, 'x', video.geometry.height);

  const browser = await chromium.launch({ headless: false });
  const page    = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });

  const url = `https://miro.com/app/board/${encodeURIComponent(SOURCE_BOARD)}/?moveToWidget=${video.id}&share_link_id=${SHARE_LINK_ID}`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  console.log('Waiting 12s for board to render...');
  await page.waitForTimeout(12000);

  // Zoom to widget and get viewport info
  const vp = await page.evaluate(async (id) => {
    const items = await window.miro.board.get({ id });
    if (!items.length) return null;
    await window.miro.board.viewport.zoomTo(items);
    await new Promise(r => setTimeout(r, 3000));
    return await window.miro.board.viewport.get();
  }, video.id);
  console.log('Viewport after zoom:', JSON.stringify(vp));

  await page.waitForTimeout(2000);

  // Take full screenshot
  const shot = await page.screenshot();
  fs.writeFileSync('data/test-zoom.png', shot);
  console.log('Full screenshot → data/test-zoom.png');

  // Calculate crop based on viewport
  // viewport.x,y = canvas center, viewport.width/height = canvas area shown
  // widget is at canvas 0,0 centered
  if (vp) {
    const SCREEN_W = 1280, SCREEN_H = 900;
    // scale = screen pixels per canvas unit
    const scaleX = SCREEN_W / vp.width;
    const scaleY = SCREEN_H / vp.height;
    const scale = Math.min(scaleX, scaleY);

    const widgetW = video.geometry.width  * scale;
    const widgetH = video.geometry.height * scale;
    const cropX = Math.round((SCREEN_W - widgetW) / 2);
    const cropY = Math.round((SCREEN_H - widgetH) / 2);

    console.log(`Scale: ${scale.toFixed(3)} | Widget on screen: ${Math.round(widgetW)}x${Math.round(widgetH)}`);
    console.log(`Crop: x=${cropX} y=${cropY} w=${Math.round(widgetW)} h=${Math.round(widgetH)}`);

    // Crop using sharp if available, otherwise just save the full shot
    try {
      const sharp = require('sharp');
      await sharp(shot)
        .extract({ left: cropX, top: cropY, width: Math.round(widgetW), height: Math.round(widgetH) })
        .toFile('data/test-crop.png');
      console.log('Cropped → data/test-crop.png');
    } catch(e) {
      console.log('sharp not available, install with: npm install sharp');
    }
  }

  await browser.close();
}

run().catch(console.error);
