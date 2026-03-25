require('dotenv').config();
const fs = require('fs');

const TOKEN  = process.env.MIRO_TOKEN;
const BOARD  = process.env.SOURCE_BOARD;

async function getItems(cursor = null) {
  const url = `https://api.miro.com/v2/boards/${encodeURIComponent(BOARD)}/items?limit=50${cursor ? '&cursor=' + cursor : ''}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' }
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API error ${res.status}: ${text}`);
  }
  return res.json();
}

async function run() {
  console.log('Reading board:', BOARD);
  const allItems = [];
  let cursor = null;

  do {
    const data = await getItems(cursor);
    allItems.push(...data.data);
    cursor = data.cursor;
    process.stdout.write(`\r  Fetched ${allItems.length} items...`);
  } while (cursor);

  console.log(`\nTotal items: ${allItems.length}`);

  // Show types breakdown
  const types = allItems.reduce((acc, item) => {
    acc[item.type] = (acc[item.type] ?? 0) + 1;
    return acc;
  }, {});
  console.log('Types:', types);

  // Save for inspection
  fs.mkdirSync('data', { recursive: true });
  fs.writeFileSync('data/items.json', JSON.stringify(allItems, null, 2));
  console.log('Saved → data/items.json');

  // Show first item as example
  if (allItems.length) {
    console.log('\nFirst item example:');
    console.log(JSON.stringify(allItems[0], null, 2));
  }
}

run().catch(err => { console.error(err.message); process.exit(1); });
