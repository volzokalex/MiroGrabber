require('dotenv').config();
const fs = require('fs');

const TOKEN  = process.env.MIRO_TOKEN;
const TARGET = process.env.TARGET_BOARD;

const MIRO    = 'https://api.miro.com/v2';
const headers = { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' };

function extractLink(html) {
  const m = html?.match(/href="([^"]+)"/);
  if (!m) return null;
  return m[1].replace(/&#61;/g, '=').replace(/&amp;/g, '&');
}

function distance(a, b) {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

async function run() {
  const items  = JSON.parse(fs.readFileSync('data/items.json', 'utf8'));
  const images = items.filter(i => i.type === 'image');
  const notes  = items.filter(i => i.type === 'sticky_note');

  // Find first image that has a nearby sticky_note with a link
  let card = null;
  for (const img of images) {
    let closest = null, minDist = Infinity;
    for (const note of notes) {
      const d = distance(img.position, note.position);
      if (d < minDist) { minDist = d; closest = note; }
    }
    const link = extractLink(closest?.data?.content);
    if (link) { card = { img, note: closest, link, dist: minDist }; break; }
  }

  if (!card) { console.error('No card with link found'); process.exit(1); }

  console.log('Testing with:');
  console.log('  Image position:', card.img.position);
  console.log('  Link:', card.link);
  console.log('  Note distance:', Math.round(card.dist));

  // 1. Download image
  console.log('\n1. Downloading image...');
  const fullUrl = card.img.data.imageUrl.replace('format=preview', 'format=original');
  const r1  = await fetch(fullUrl, { headers });
  const j1  = await r1.json();
  const r2  = await fetch(j1.url);
  const buf = Buffer.from(await r2.arrayBuffer());
  console.log(`   Got ${buf.length} bytes`);

  // 2. Upload to target board
  console.log('2. Uploading to target board...');
  const { FormData, Blob } = require('buffer');
  const pos = { x: 0, y: 0, origin: 'center', relativeTo: 'canvas_center' };
  const form = new global.FormData();
  form.append('resource', new Blob([buf], { type: 'image/jpeg' }), 'image.jpg');
  form.append('data', JSON.stringify({ position: pos, geometry: { width: 300 } }));

  const uploadRes = await fetch(`${MIRO}/boards/${encodeURIComponent(TARGET)}/images`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}` },
    body: form,
  });
  if (!uploadRes.ok) {
    console.error('Upload failed:', await uploadRes.text());
    process.exit(1);
  }
  const uploaded = await uploadRes.json();
  console.log('   Uploaded image id:', uploaded.id);

  // 3. Create sticky note with link below image
  console.log('3. Creating sticky note with link...');
  const noteBody = {
    data:     { content: `<a href="${card.link}">${card.link}</a>`, shape: 'square' },
    style:    { fillColor: 'blue', textAlign: 'center', textAlignVertical: 'middle' },
    position: { x: 0, y: 350, origin: 'center', relativeTo: 'canvas_center' },
    geometry: { width: 300 },
  };
  const noteRes = await fetch(`${MIRO}/boards/${encodeURIComponent(TARGET)}/sticky_notes`, {
    method:  'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body:    JSON.stringify(noteBody),
  });
  if (!noteRes.ok) {
    console.error('Note failed:', await noteRes.text());
    process.exit(1);
  }
  const note = await noteRes.json();
  console.log('   Created note id:', note.id);

  console.log('\n✓ Done! Check your Miro board.');
}

run().catch(err => { console.error(err.message); process.exit(1); });
