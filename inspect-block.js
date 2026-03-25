require('dotenv').config();
const fs = require('fs');

const items  = JSON.parse(fs.readFileSync('data/items.json', 'utf8'));
const images = items.filter(i => i.type === 'image');
const notes  = items.filter(i => i.type === 'sticky_note');

function distance(a, b) {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
}

// Find all items within radius of first image
const img = images[0];
const RADIUS = 800;

const nearby = items.filter(i => {
  if (i.id === img.id) return false;
  return distance(img.position, i.position) < RADIUS;
}).map(i => ({
  type:     i.type,
  dist:     Math.round(distance(img.position, i.position)),
  position: i.position,
  content:  i.data?.content ?? i.data?.imageUrl ?? '',
  style:    i.style,
})).sort((a, b) => a.dist - b.dist);

console.log('Image position:', img.position);
console.log(`\nNearby items (within ${RADIUS}px):`);
nearby.forEach(n => {
  console.log(`  [${n.type}] dist=${n.dist} | ${n.content.slice(0, 100)}`);
});
