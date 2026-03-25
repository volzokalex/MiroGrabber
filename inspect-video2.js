require('dotenv').config();
const TOKEN = process.env.MIRO_TOKEN;
const headers = { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' };

const items = JSON.parse(require('fs').readFileSync('data/items.json', 'utf8'));
const video = items.find(i => i.type === 'video');

async function run() {
  // Fetch the video item directly
  const url = video.links.self;
  console.log('Fetching:', url);
  const res = await fetch(url, { headers });
  const json = await res.json();
  console.log(JSON.stringify(json, null, 2));
}

run().catch(console.error);
