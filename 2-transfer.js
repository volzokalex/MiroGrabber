require('dotenv').config();
const fs = require('fs');

const TOKEN        = process.env.MIRO_TOKEN;
const TARGET       = process.env.TARGET_BOARD;
const SOURCE_BOARD = process.env.SOURCE_BOARD;
const SHARE_LINK_ID = '892860459138';

const MIRO    = 'https://api.miro.com/v2';
const headers = { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' };

// ── Helpers ───────────────────────────────────────────────────────────────────
function sortById(arr) {
  return arr.slice().sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
}

function extractLink(html) {
  const m = html?.match(/href="([^"]+)"/);
  if (!m) return null;
  return m[1].replace(/&#61;/g, '=').replace(/&amp;/g, '&');
}

function extractLabel(html) {
  const m = html?.match(/>([^<]+)</);
  return m ? m[1].trim() : '';
}

function extractBrand(n1, n2) {
  const label = extractLabel(n1?.data?.content) || extractLabel(n2?.data?.content);
  return label.replace(/\s*[-–]\s*(ads library|funnel.*|direct.*)/i, '').trim();
}

// ── Group items into blocks ───────────────────────────────────────────────────
function buildBlocks(items) {
  const visuals = sortById(items.filter(i => i.type === 'video' || i.type === 'image'));
  const notes   = sortById(items.filter(i => i.type === 'sticky_note'));

  const count = Math.floor(Math.min(visuals.length, notes.length) / 2);
  const blocks = [];
  for (let i = 0; i < count; i++) {
    const v1 = visuals[i * 2];
    const v2 = visuals[i * 2 + 1];
    const n1 = notes[i * 2];
    const n2 = notes[i * 2 + 1];
    const adsLink    = extractLink(n1?.data?.content);
    const funnelLink = extractLink(n2?.data?.content);
    const brand      = extractBrand(n1, n2);
    const images     = [v1, v2].filter(v => v?.type === 'image' && v?.data?.imageUrl);
    const videoItem  = [v1, v2].find(v => v?.type === 'video');
    blocks.push({ images, videoItem, adsLink, funnelLink, brand });
  }
  return blocks;
}

// ── Screenshot video widget via Playwright ────────────────────────────────────
async function screenshotVideo(page, videoItem) {
  try {
    const vp = await page.evaluate(async (id) => {
      const items = await window.miro.board.get({ id });
      if (!items.length) return null;
      await window.miro.board.viewport.zoomTo(items);
      await new Promise(r => setTimeout(r, 3000));
      return window.miro.board.viewport.get();
    }, videoItem.id);

    if (!vp) return null;

    await page.waitForTimeout(1000);
    const shot = await page.screenshot();

    const SCREEN_W = 1280, SCREEN_H = 900;
    const scale    = Math.min(SCREEN_W / vp.width, SCREEN_H / vp.height);
    const widgetW  = Math.round(videoItem.geometry.width  * scale);
    const widgetH  = Math.round(videoItem.geometry.height * scale);
    const cropX    = Math.max(0, Math.round((SCREEN_W - widgetW) / 2));
    const cropY    = Math.max(0, Math.round((SCREEN_H - widgetH) / 2));
    const cropW    = Math.min(widgetW, SCREEN_W - cropX);
    const cropH    = Math.min(widgetH, SCREEN_H - cropY);

    const sharp  = require('sharp');
    const buffer = await sharp(shot)
      .extract({ left: cropX, top: cropY, width: cropW, height: cropH })
      .jpeg({ quality: 90 })
      .toBuffer();

    return { buffer, mime: 'image/jpeg' };
  } catch (e) {
    return null;
  }
}

// ── Download image from Miro ──────────────────────────────────────────────────
async function downloadImage(imageUrl) {
  const url = imageUrl.replace('format=preview', 'format=original');
  const res = await fetch(url, { headers });
  const ct  = res.headers.get('content-type') ?? '';
  if (ct.includes('application/json')) {
    const json = await res.json();
    const redirect = json.url ?? json.imageUrl;
    if (!redirect) return null;
    const r2 = await fetch(redirect);
    return { buffer: Buffer.from(await r2.arrayBuffer()), mime: r2.headers.get('content-type') ?? 'image/jpeg' };
  }
  return { buffer: Buffer.from(await res.arrayBuffer()), mime: ct };
}

// ── Upload image to target board ──────────────────────────────────────────────
async function uploadImage(buffer, mime, position) {
  const form = new global.FormData();
  form.append('resource', new Blob([buffer], { type: mime }), 'image.jpg');
  form.append('data', JSON.stringify({ position, geometry: { width: 300 } }));

  const res = await fetch(`${MIRO}/boards/${encodeURIComponent(TARGET)}/images`, {
    method:  'POST',
    headers: { Authorization: `Bearer ${TOKEN}` },
    body:    form,
  });
  if (!res.ok) throw new Error(`Upload failed ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// ── Create text label ─────────────────────────────────────────────────────────
async function createText(content, position) {
  const body = {
    data:     { content: `<p><strong>${content}</strong></p>` },
    style:    { fillColor: '#ffffff', fillOpacity: '0', fontSize: '48', color: '#1a1a1a' },
    position: { x: position.x, y: position.y, origin: 'center' },
    geometry: { width: 400 },
  };
  const res = await fetch(`${MIRO}/boards/${encodeURIComponent(TARGET)}/texts`, {
    method:  'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body:    JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Text failed ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// ── Create sticky note ────────────────────────────────────────────────────────
async function createNote(link, label, fillColor, position) {
  const content = link ? `<a href="${link}">${label}</a>` : label;
  const body = {
    data:     { content, shape: 'square' },
    style:    { fillColor, textAlign: 'center', textAlignVertical: 'middle' },
    position: { x: position.x, y: position.y, origin: 'center' },
    geometry: { width: 200 },
  };
  const res = await fetch(`${MIRO}/boards/${encodeURIComponent(TARGET)}/sticky_notes`, {
    method:  'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body:    JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Note failed ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function run() {
  const items  = JSON.parse(fs.readFileSync('data/items.json', 'utf8'));
  const blocks = buildBlocks(items);
  console.log(`Found ${blocks.length} blocks`);

  // Open browser for video screenshots
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ headless: true });
  const page    = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 900 });
  const boardUrl = `https://miro.com/app/board/${encodeURIComponent(SOURCE_BOARD)}/?share_link_id=${SHARE_LINK_ID}`;
  await page.goto(boardUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
  console.log('Waiting 15s for Miro board to load...');
  await page.waitForTimeout(15000);

  // Grid layout: 9 columns
  const COLS      = 9;
  const SPACING_X = 1200;
  const SPACING_Y = 1400;

  let done = 0, failed = 0;
  const log = [];

  const LIMIT = parseInt(process.env.LIMIT || '0') || blocks.length;
  for (let i = 0; i < LIMIT; i++) {
    const { images, videoItem, adsLink, funnelLink, brand } = blocks[i];
    const col   = i % COLS;
    const row   = Math.floor(i / COLS);
    const baseX = col * SPACING_X - (COLS / 2) * SPACING_X;
    const baseY = row * SPACING_Y;

    try {
      // Creative: screenshot if video, download if image
      let creative = null;
      if (videoItem) {
        creative = await screenshotVideo(page, videoItem);
      } else if (images.length > 1) {
        creative = await downloadImage(images[0].data.imageUrl);
      }

      // Funnel: last image in pair
      const funnelImg = images[images.length - 1];
      const funnel = funnelImg ? await downloadImage(funnelImg.data.imageUrl) : null;

      // Upload images
      if (creative && funnel) {
        await uploadImage(creative.buffer, creative.mime, { x: baseX - 160, y: baseY, origin: 'center', relativeTo: 'canvas_center' });
        await uploadImage(funnel.buffer,   funnel.mime,   { x: baseX + 160, y: baseY, origin: 'center', relativeTo: 'canvas_center' });
      } else if (funnel) {
        await uploadImage(funnel.buffer, funnel.mime, { x: baseX, y: baseY, origin: 'center', relativeTo: 'canvas_center' });
      } else if (creative) {
        await uploadImage(creative.buffer, creative.mime, { x: baseX, y: baseY, origin: 'center', relativeTo: 'canvas_center' });
      }

      // Title above
      if (brand) await createText(brand, { x: baseX, y: baseY - 500 });

      // Sticky notes below
      const noteY = baseY + 500;
      await Promise.all([
        createNote(adsLink,    'Ads Library', 'cyan',   { x: baseX - 110, y: noteY }),
        createNote(funnelLink, 'Funnel',      'yellow', { x: baseX + 110, y: noteY }),
      ]);

      done++;
      log.push({ i: i + 1, brand, baseX, baseY, hasVideo: !!videoItem, videoId: videoItem?.id ?? null, status: 'ok' });
    } catch (e) {
      failed++;
      log.push({ i: i + 1, brand, status: 'error', error: e.message });
      console.error(`\n[${i + 1}] Error: ${e.message}`);
    }

    process.stdout.write(`\r  [${i + 1}/${blocks.length}] done=${done} failed=${failed}`);
    await new Promise(r => setTimeout(r, 300));
  }

  await browser.close();

  console.log(`\n\nDone: ${done} transferred, ${failed} failed`);
  fs.writeFileSync('data/transfer-log.json', JSON.stringify(log, null, 2));
  console.log('Log → data/transfer-log.json');
}

run().catch(err => { console.error(err.message); process.exit(1); });
