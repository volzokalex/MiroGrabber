const items = JSON.parse(require('fs').readFileSync('data/items.json', 'utf8'));
const video = items.find(i => i.type === 'video');
const image = items.find(i => i.type === 'image');
console.log('VIDEO:', JSON.stringify(video, null, 2));
console.log('\nIMAGE:', JSON.stringify(image, null, 2));
