// Google AdSense + sitemap for website deployment (Cloudflare Pages)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, "dist");
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'ads.txt'), "google.com, pub-2318476626046237, DIRECT, f08c47fec0942fa0\n");
fs.writeFileSync(path.join(out, 'sitemap.xml'), "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n  <url><loc>https://windbell-ranch.funkygod.vip/</loc></url>\n</urlset>\n");
const idx = path.join(out, 'index.html');
if (fs.existsSync(idx)) {
  let h = fs.readFileSync(idx, 'utf8');
  if (!h.includes('pub-2318476626046237')) {
    h = h.replace(/<head([^>]*)>/i, '<head$1>\n<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2318476626046237" crossorigin="anonymous"></script>');
    fs.writeFileSync(idx, h);
  }
}
