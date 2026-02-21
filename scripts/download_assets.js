// Download images into public/assets for local use.
// Usage: npm run assets:download

const fs = require('fs');
const path = require('path');
// Use global fetch available in Node 18+ instead of node-fetch
const fetch = globalThis.fetch;

const outDir = path.join(__dirname, '..', 'public', 'assets');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const assets = [
  { url: 'https://images.unsplash.com/photo-1580281657521-0f3f97fb9d3f?auto=format&fit=crop&w=1600&q=80', name: 'hero.jpg' },
  { url: 'https://images.unsplash.com/photo-1588774069261-6f0b9f2d0a8b?auto=format&fit=crop&w=1600&q=80', name: 'dashboard.jpg' },
  { url: 'https://images.unsplash.com/photo-1580281657521-0f3f97fb9d3f?auto=format&fit=crop&w=1200&q=60', name: 'doctor1.jpg' },
  { url: 'https://images.unsplash.com/photo-1580281657521-0f3f97fb9d3f?auto=format&fit=crop&w=1200&q=60', name: 'doctor2.jpg' }
];

(async () => {
  for (const a of assets) {
    const outPath = path.join(outDir, a.name);
    console.log('Downloading', a.url, '->', outPath);
    try {
      const res = await fetch(a.url);
      if (!res.ok) throw new Error(`Failed ${res.status}`);
      const buf = await res.arrayBuffer();
      fs.writeFileSync(outPath, Buffer.from(buf));
      console.log('Saved', outPath);
    } catch (e) {
      console.error('Error downloading', a.url, e.message);
    }
  }
  console.log('Done.');
})();
