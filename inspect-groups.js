const items = JSON.parse(require('fs').readFileSync('data/items.json', 'utf8'));

function sortById(arr) {
  return arr.slice().sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1));
}

const visuals  = sortById(items.filter(i => i.type === 'video' || i.type === 'image'));
const notes    = sortById(items.filter(i => i.type === 'sticky_note'));
const titles   = sortById(items.filter(i => i.type === 'table_text'));

console.log(`Visuals: ${visuals.length}, Notes: ${notes.length}, Titles: ${titles.length}`);
console.log(`Visual pairs: ${Math.floor(visuals.length / 2)}\n`);

function extractLink(html) {
  const m = html?.match(/href="([^"]+)"/);
  if (!m) return null;
  return m[1].replace(/&#61;/g, '=').replace(/&amp;/g, '&');
}

// Show first 5 blocks
for (let i = 0; i < 5; i++) {
  const v1 = visuals[i * 2];
  const v2 = visuals[i * 2 + 1];
  const n1 = notes[i * 2];
  const n2 = notes[i * 2 + 1];
  const title = titles[i];

  const link1 = extractLink(n1?.data?.content);
  const link2 = extractLink(n2?.data?.content);

  console.log(`--- Block ${i + 1} ---`);
  console.log(`  Title:  ${title?.data?.content?.slice(0, 60) ?? '(none)'}`);
  console.log(`  Visual1: [${v1?.type}] id=${v1?.id}`);
  console.log(`  Visual2: [${v2?.type}] id=${v2?.id}`);
  console.log(`  Note1:  ${link1?.slice(0, 80) ?? n1?.data?.content?.slice(0, 80)}`);
  console.log(`  Note2:  ${link2?.slice(0, 80) ?? n2?.data?.content?.slice(0, 80)}`);
  console.log();
}
