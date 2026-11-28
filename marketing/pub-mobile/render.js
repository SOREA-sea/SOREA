// Génère la pub SOREA en MP4 (1080×1920, 30 i/s, 15 s) avec musique douce.
// Usage : node marketing/pub-mobile/render.js [chemin/vers/ffmpeg]
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const puppeteer = require('puppeteer');

const FPS = 30, DURATION = 15;
const dir = __dirname;
const frames = path.join(dir, 'frames');
const ffmpeg = process.argv[2] || 'ffmpeg';
const music = path.join(dir, '../../public/sons/CalmZenMusic.mp3');
const out = path.join(dir, 'SOREA_pub_mobile_15s.mp4');

(async () => {
  fs.rmSync(frames, { recursive: true, force: true });
  fs.mkdirSync(frames);

  const browser = await puppeteer.launch({ args: ['--allow-file-access-from-files'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1080, height: 1920 });
  await page.goto('file:///' + path.join(dir, 'pub.html').replace(/\\/g, '/') + '?render', { waitUntil: 'load' });
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode().catch(() => {}))]));
  const stage = await page.$('#stage');

  const total = FPS * DURATION;
  for (let i = 0; i < total; i++) {
    await page.evaluate(t => window.render(t), i / FPS);
    await stage.screenshot({ path: path.join(frames, `f${String(i).padStart(4, '0')}.jpg`), type: 'jpeg', quality: 95, optimizeForSpeed: true });
    if (i % 60 === 0) console.log(`image ${i}/${total}`);
  }
  // Sous Windows, browser.close() peut rester bloqué : on n'attend pas plus de 3 s puis on termine Chrome.
  await Promise.race([browser.close(), new Promise(res => setTimeout(res, 3000))]);
  try { browser.process()?.kill(); } catch {}

  execFileSync(ffmpeg, [
    '-y', '-framerate', String(FPS), '-i', path.join(frames, 'f%04d.jpg'),
    '-i', music,
    '-filter_complex', `[1:a]atrim=0:${DURATION},afade=t=in:st=0:d=0.8,afade=t=out:st=${DURATION - 2}:d=2,volume=0.9[a]`,
    '-map', '0:v', '-map', '[a]', '-t', String(DURATION),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
    '-c:a', 'aac', '-b:a', '160k', out,
  ], { stdio: 'inherit' });

  fs.rmSync(frames, { recursive: true, force: true });
  console.log('Vidéo prête :', out);
})();
