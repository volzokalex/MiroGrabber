require('dotenv').config();
const fs = require('fs');

const TOKEN  = process.env.MIRO_TOKEN;
const SOURCE = process.env.SOURCE_BOARD;

const headers = { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' };

async function run() {
  const items = JSON.parse(fs.readFileSync('data/items.json', 'utf8'));
  const img   = items.find(i => i.type === 'image');

  console.log('Testing image download...');
  console.log('imageUrl:', img.data.imageUrl);

  const res = await fetch(img.data.imageUrl, { headers });
  console.log('Status:', res.status);
  console.log('Content-Type:', res.headers.get('content-type'));

  if (res.headers.get('content-type')?.includes('json')) {
    const json = await res.json();
    console.log('JSON response:', JSON.stringify(json, null, 2));
  } else {
    const buf = Buffer.from(await res.arrayBuffer());
    console.log('Image size:', buf.length, 'bytes');
    fs.writeFileSync('data/test-image.jpg', buf);
    console.log('Saved → data/test-image.jpg');
  }
}

run().catch(err => { console.error(err.message); process.exit(1); });
