// スマホ版の操作イメージ動画を作る（iPhone 13 の画面幅、780×1328、24fps の mp4）。
// 1コマずつスクリーンショットを撮り、ffmpeg で動画にする（Playwright の録画機能は画面が小さく映るため使わない）。
//
// 使い方（リポジトリの直下で）:
//   python3 -m http.server 8123 &
//   node tools/mobile-demo.cjs             # 今日の日付で作る
//   node tools/mobile-demo.cjs 2026-12-05  # その日の「あと○日」で作る
// 出力: share/mobile-demo.mp4（.gitignore 済み。コミットしない）
// 必要なもの: Playwright、ffmpeg（Claude Code クラウドには入っている）
const { chromium, devices } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const FPS = 24;
const dateArg = process.argv[2];
const NOW = dateArg ? new Date(`${dateArg}T09:00:00+09:00`) : new Date();
const OUT = path.join(__dirname, '..', 'share', 'mobile-demo.mp4');
(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'mobile-demo-'));
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.clock.setFixedTime(NOW);
  await p.goto('http://localhost:8123/');
  await p.waitForTimeout(2000);
  await p.addStyleTag({ content: '#upcoming,#past{scroll-snap-type:none!important;scroll-behavior:auto!important} html{scroll-behavior:auto!important} .ship{transition:none!important} *{animation:none!important}' });
  let frame = 0;
  const shot = async () => {
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await p.screenshot({ path: `${out}/f${String(frame++).padStart(5, '0')}.png` });
  };
  const hold = async (sec) => { for (let i = 0; i < Math.round(sec * FPS); i++) await shot(); };
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const get = (expr) => p.evaluate(expr);
  const tween = async (sec, from, to, apply) => {
    const n = Math.round(sec * FPS);
    for (let i = 1; i <= n; i++) {
      const v = from + (to - from) * ease(i / n);
      await p.evaluate(apply, v);
      await shot();
    }
  };
  const upTo = (v) => { document.getElementById('upcoming').scrollLeft = v; };

  // 最初の画面のまま（下へは動かさず）、すぐに「これから」を送り始める
  await hold(1.0);

  const pos = await get(() => [...document.querySelectorAll('#upcoming > .event')].map((e) => e.offsetLeft - 12));
  const maxUp = await get(() => { const l = document.getElementById('upcoming'); return l.scrollWidth - l.clientWidth; });
  let cur = 0;
  for (let i = 1; i < pos.length; i++) {
    const target = Math.min(pos[i], maxUp);
    await tween(0.45, cur, target, upTo);
    cur = target;
    await hold(i <= 2 ? 0.8 : 0.35);
  }
  if (cur < maxUp) { await tween(0.5, cur, maxUp, upTo); cur = maxUp; }
  await hold(1.0);
  // 「最初に戻る」を押したように見せる（ボタンを少し沈めてから戻る）
  await p.evaluate(() => { const b = document.querySelector('#upcoming .rewind button'); b.style.transform = 'translate(2px,2px)'; b.style.background = '#ffe45c'; });
  await hold(0.35);
  await p.evaluate(() => { const b = document.querySelector('#upcoming .rewind button'); b.style.transform = ''; b.style.background = ''; });
  await tween(1.0, cur, 0, upTo);
  await hold(1.0);

  await hold(0.8);
  await b.close();
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', path.join(out, 'f%05d.png'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-preset', 'medium', '-movflags', '+faststart', OUT]);
  fs.rmSync(out, { recursive: true, force: true });
  console.log(`share/mobile-demo.mp4 を作りました（${frame}コマ、約${Math.round(frame / FPS)}秒、基準日 ${NOW.toISOString().slice(0, 10)}）`);
})();
