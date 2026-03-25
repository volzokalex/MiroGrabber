require('dotenv').config();
const TOKEN = process.env.MIRO_TOKEN;
const headers = { Authorization: `Bearer ${TOKEN}`, Accept: 'application/json' };

const items = JSON.parse(require('fs').readFileSync('data/items.json', 'utf8'));
const tableTexts = items.filter(i => i.type === 'table_text').slice(0, 3);

async function run() {
  for (const t of tableTexts) {
    console.log('\n--- table_text from items.json ---');
    console.log(JSON.stringify(t, null, 2));

    // Fetch directly from API
    if (t.links?.self) {
      console.log('\n--- Fetched from API ---');
      const res = await fetch(t.links.self, { headers });
      const json = await res.json();
      console.log(JSON.stringify(json, null, 2));
    }
  }
}

run().catch(console.error);
