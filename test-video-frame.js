require('dotenv').config();
const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');

const SOURCE_BOARD  = process.env.SOURCE_BOARD;
const SHARE_LINK_ID = '892860459138';

async function run() {
  const items = JSON.parse(fs.readFileSync('data/items.json', 'utf8'));
  const video = items.find(i => i.type === 'video');
  console.log('Video id:', video.id);

  const browser = await chromium.launch({ headless: false });
  const page    = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });

  // Intercept responses and find actual video content by Content-Type
  const videoUrls = [];
  page.on('response', async res => {
    const ct = res.headers()['content-type'] ?? '';
    const url = res.url();
    if (ct.startsWith('video/') || url.match(/\.(mp4|webm|mov|m3u8)(\?|$)/i)) {
      console.log('Video response:', ct, url.slice(0, 120));
      videoUrls.push(url);
    }
  });

  const url = `https://miro.com/app/board/${encodeURIComponent(SOURCE_BOARD)}/?moveToWidget=${video.id}&share_link_id=${SHARE_LINK_ID}`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  console.log('Waiting 10s for board + video to load...');
  await page.waitForTimeout(10000);

  // Zoom to video widget to trigger lazy load
  await page.evaluate(async (id) => {
    const items = await window.miro.board.get({ id });
    if (items.length) await window.miro.board.viewport.zoomTo(items);
    await new Promise(r => setTimeout(r, 3000));
  }, video.id);

  await page.waitForTimeout(5000);
  console.log(`\nCaptured ${videoUrls.length} video URLs:`);
  videoUrls.forEach(u => console.log(' ', u.slice(0, 150)));

  if (videoUrls.length === 0) {
    console.log('No video URLs found.');
    await browser.close();
    return;
  }

  // Try to download first video URL and extract frame
  const videoUrl = videoUrls[0];
  console.log('\nDownloading video...');
  try {
    execSync(`curl -L -o data/test-video.mp4 "${videoUrl}" 2>/dev/null`);
    console.log('Downloaded → data/test-video.mp4');

    execSync('ffmpeg -y -i data/test-video.mp4 -frames:v 1 data/test-frame.jpg 2>/dev/null');
    console.log('Frame extracted → data/test-frame.jpg');
  } catch(e) {
    console.error('Download/extract failed:', e.message);
  }

  await browser.close();
}

run().catch(console.error);
