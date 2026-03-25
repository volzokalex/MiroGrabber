const items = JSON.parse(require('fs').readFileSync('data/items.json', 'utf8'));
const types = {};
items.forEach(i => {
  if (!types[i.type]) types[i.type] = { min: i.id, max: i.id, count: 0 };
  types[i.type].count++;
  if (BigInt(i.id) < BigInt(types[i.type].min)) types[i.type].min = i.id;
  if (BigInt(i.id) > BigInt(types[i.type].max)) types[i.type].max = i.id;
});
Object.entries(types).forEach(([t, v]) =>
  console.log(t, v.count, 'min:', v.min, 'max:', v.max)
);
