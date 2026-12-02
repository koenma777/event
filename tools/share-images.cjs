// SNS シェア用の画像を作る（「これから」のイベントを使う）。
//
// 使い方（リポジトリの直下で）:
//   python3 -m http.server 8123 &          # サイトを手元で表示する
//   node tools/share-images.cjs            # 今日の日付で作る
//   node tools/share-images.cjs 2026-12-05 # 投稿する日の日付で作る（「あと○日」がその日基準になる）
//
// 出力先は share/（.gitignore 済み。コミットしない）:
//   share/upcoming.png      全件を1枚に並べた画像（PCの3列表示を切り出し）
//   share/carousel-1.png    Instagram カルーセルの表紙（1080×1350）
//   share/carousel-2.png〜  1画像1イベント（1080×1350）
//
// Playwright が必要（Claude Code クラウドには入っている）。
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const SITE = 'http://localhost:8123/';
const URL_TEXT = 'koenma777.github.io/event';
const OUT = path.join(__dirname, '..', 'share');
const dateArg = process.argv[2];
const NOW = dateArg ? new Date(`${dateArg}T09:00:00+09:00`) : new Date();

// カルーセル: 600×750 を 1.8 倍で撮って 1080×1350（4:5）にする
const W = 600, H = 750, DSF = 1.8;
const TOP = 72, BOTTOM = 84; // 上下の帯の分の余白

async function open(browser, viewport, dsf) {
  const p = await browser.newPage({ viewport, deviceScaleFactor: dsf });
  await p.clock.setFixedTime(NOW);
  await p.goto(SITE);
  await p.waitForTimeout(2000);
  return p;
}

const BAR_CSS = `
  .cbar { display:flex; justify-content:space-between; align-items:center; font:700 15px Outfit,sans-serif; letter-spacing:.02em }
  .cbar .pg { border:2px solid #111; border-radius:999px; padding:2px 12px; background:#fff; box-shadow:2px 2px 0 #111; font-size:13px }
  .url { font:700 15px Outfit,sans-serif; border:2px solid #111; border-radius:999px; padding:4px 14px; background:#ffe45c; box-shadow:3px 3px 0 #111 }
`;

// 1. 全件を1枚に並べた画像。件数が3の倍数でないときは、空いた枠にURLを入れる
async function grid(browser) {
  const p = await open(browser, { width: 1280, height: 1600 }, 2);
  await p.addStyleTag({ content: '*{animation:none!important;transition:none!important} footer{display:none!important}' });
  await p.evaluate((URL_TEXT) => {
    document.getElementById('past-title')?.closest('section')?.style.setProperty('display', 'none');
    const ul = document.getElementById('upcoming');
    if (ul.querySelectorAll(':scope > .event').length % 3 === 0) return;
    const li = document.createElement('li');
    li.style.cssText = 'display:flex;flex-direction:column;justify-content:center;align-items:center;gap:14px;border:2.5px solid #111;border-radius:24px;box-shadow:5px 5px 0 #111;background:#fff;padding:24px;text-align:center';
    li.innerHTML = `<div style="font:700 15px Outfit,sans-serif;letter-spacing:.08em">ALL EVENTS</div><div style="font:700 21px Outfit,sans-serif;border:2.5px solid #111;border-radius:999px;padding:10px 18px;box-shadow:3px 3px 0 #111;background:#ffe45c">${URL_TEXT}</div>`;
    ul.appendChild(li);
  }, URL_TEXT);
  await p.waitForTimeout(500);
  const a = await (await p.$('header.mast')).boundingBox();
  const c = await (await p.$('#upcoming')).boundingBox();
  const pad = 32;
  await p.screenshot({
    path: path.join(OUT, 'upcoming.png'),
    clip: { x: 0, y: Math.max(0, a.y - pad), width: 1280, height: c.y + c.height - a.y + pad * 2 },
    fullPage: true,
  });
  await p.close();
}

// 2. カルーセルの表紙
async function cover(browser, total) {
  const p = await open(browser, { width: W, height: H }, DSF);
  await p.evaluate(({ total, URL_TEXT, BAR_CSS }) => {
    const items = [...document.querySelectorAll('#upcoming > li.event')].map((li) => ({
      img: li.querySelector('.photo')?.src || '',
      kind: li.querySelector('.meta .tag')?.textContent || '',
      date: li.querySelector('.num')?.textContent || '',
      sub: li.querySelector('.sub')?.textContent || '',
      title: li.querySelector('h3')?.textContent || '',
      bg: getComputedStyle(li.querySelector('.event-body') || li).backgroundColor,
    }));
    const stance = document.querySelector('.stance')?.textContent || '';
    const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    document.querySelector('.wrap').style.display = 'none';
    const st = document.createElement('style');
    st.textContent = BAR_CSS + `
      *{animation:none!important;transition:none!important}
      html,body{overflow:hidden}
      .cv{position:fixed;inset:0;padding:26px 30px 30px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;gap:12px}
      .hero{background:#fff;border:2.5px solid #111;border-radius:24px;box-shadow:5px 5px 0 #111;padding:18px 22px 16px}
      .hero .lb{display:inline-block;font:700 12px Outfit,sans-serif;letter-spacing:.12em;border:2px solid #111;border-radius:999px;padding:2px 10px;background:#ffe45c;box-shadow:2px 2px 0 #111}
      .hero h1{margin:10px 0 6px;font:700 38px/1.1 Outfit,"Zen Maru Gothic",sans-serif;letter-spacing:-.01em}
      .hero h1 b{font-size:50px}
      .hero p{margin:0;font-size:11.5px;line-height:1.6;font-weight:700;color:#333}
      .list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
      .list li{height:68px;box-sizing:border-box;display:flex;align-items:center;gap:12px;border:2.5px solid #111;border-radius:16px;box-shadow:4px 4px 0 #111;padding:6px 12px 6px 6px;overflow:hidden}
      .list img{height:54px;width:54px;object-fit:cover;object-position:top center;border:2px solid #111;border-radius:10px;background:#fff}
      .list .tx{min-width:0;flex:1}
      .list .r1{display:flex;align-items:baseline;gap:8px}
      .list .dt{font:700 24px/1 Outfit,sans-serif}
      .list .sb{font:700 11px Outfit,sans-serif}
      .list .kd{margin-left:auto;font-size:10.5px;font-weight:700;border:1.5px solid #111;border-radius:999px;padding:1px 8px;background:#fff}
      .list .tt{margin-top:5px;font-size:13px;font-weight:700;line-height:1.35;overflow:hidden;display:-webkit-box;-webkit-line-clamp:1;-webkit-box-orient:vertical}
      .foot{display:flex;justify-content:space-between;align-items:center}
      .sw{font:700 15px Outfit,"Zen Maru Gothic",sans-serif}
    `;
    document.head.appendChild(st);
    const cv = document.createElement('div');
    cv.className = 'cv';
    cv.innerHTML = `
      <div class="cbar"><span>KENSEI HIRANO's EVENTS</span><span class="pg">1 / ${total}</span></div>
      <div class="hero"><span class="lb">UPCOMING</span><h1>これからの<b>${items.length}</b>件</h1><p>${esc(stance)}</p></div>
      <ul class="list">${items.map((it) => `
        <li style="background:${it.bg}">${it.img ? `<img src="${esc(it.img)}">` : ''}
          <div class="tx"><div class="r1"><span class="dt">${esc(it.date)}</span><span class="sb">${esc((it.sub.match(/\(.\)/) || [''])[0])}</span><span class="kd">${esc(it.kind)}</span></div>
          <div class="tt">${esc(it.title)}</div></div></li>`).join('')}
      </ul>
      <div class="foot"><span class="url">${URL_TEXT}</span><span class="sw">スワイプ →</span></div>`;
    document.body.appendChild(cv);
  }, { total, URL_TEXT, BAR_CSS });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, 'carousel-1.png') });
  await p.close();
}

// 3. 1画像1イベント。サイトのタイルをそのまま中央に置く
async function slides(browser, n) {
  const p = await open(browser, { width: W, height: H }, DSF);
  await p.addStyleTag({ content: BAR_CSS + `
    *{animation:none!important;transition:none!important}
    html,body{overflow:hidden}
    .mast, #past-title, #upcoming-title, #past, footer, .empty, .harbor, .pager, .rewind { display:none!important }
    .wrap { position:static; width:540px; height:${H}px; padding:${TOP}px 0 ${BOTTOM}px; display:flex; flex-direction:column; justify-content:center; box-sizing:border-box }
    .cbar { position:fixed; left:30px; right:30px }
    .cbar.t { top:26px } .cbar.b { bottom:30px; justify-content:center }
    #upcoming { display:block }
    #upcoming > li { display:none!important }
    #upcoming > li.cur { display:block!important; transform:none!important }
    #upcoming .actions { display:none!important }
    #upcoming .has-arrow .event-body { padding-bottom:1.25rem }
    #upcoming .has-arrow .event-body::after { display:none }
    .comment-more { display:none!important }
    .comment .comment-text { -webkit-line-clamp:unset!important; display:block!important; overflow:visible!important; max-height:none!important }
  ` });
  for (let i = 0; i < n; i++) {
    await p.evaluate(({ i, n, H, TOP, BOTTOM, URL_TEXT }) => {
      document.querySelectorAll('.cbar').forEach((e) => e.remove());
      const lis = [...document.querySelectorAll('#upcoming > li.event')];
      // 押せないボタンは消し、ひとことは全文を出す。1件目だけ大きい表示（is-hero）もそろえる
      lis.forEach((li, k) => { li.classList.toggle('cur', k === i); li.classList.remove('is-hero'); });
      lis[i].querySelectorAll('.comment').forEach((c) => c.classList.add('is-open'));
      const ul = document.getElementById('upcoming');
      const sec = ul.parentElement;
      const top = document.createElement('div');
      top.className = 'cbar t';
      top.innerHTML = `<span>KENSEI HIRANO's EVENTS</span><span class="pg">${i + 2} / ${n + 1}</span>`;
      const bot = document.createElement('div');
      bot.className = 'cbar b';
      bot.innerHTML = `<span class="url">${URL_TEXT}</span>`;
      document.body.append(top, bot);
      // 入りきらないときは縮める（ひとことが長いイベントなど）
      ul.style.zoom = 1;
      sec.style.transform = 'none';
      const room = H - TOP - BOTTOM;
      let z = 1;
      for (let k = 0; k < 6; k++) {
        const r = ul.getBoundingClientRect();
        if (r.height <= room) break;
        z *= room / (r.height + 12);
        ul.style.zoom = z;
      }
      const r = ul.getBoundingClientRect();
      sec.style.transform = `translateY(${(TOP + H - BOTTOM) / 2 - (r.top + r.bottom) / 2}px)`;
    }, { i, n, H, TOP, BOTTOM, URL_TEXT });
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(OUT, `carousel-${i + 2}.png`) });
  }
  await p.close();
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (/^carousel-\d+\.png$/.test(f)) fs.unlinkSync(path.join(OUT, f));
  const browser = await chromium.launch();
  const probe = await open(browser, { width: 1280, height: 900 }, 1);
  const n = await probe.$$eval('#upcoming > li.event', (l) => l.length);
  await probe.close();
  if (!n) { console.log('「これから」のイベントがありません'); await browser.close(); return; }
  await grid(browser);
  await cover(browser, n + 1);
  await slides(browser, n);
  await browser.close();
  console.log(`share/ に upcoming.png と carousel-1〜${n + 1}.png を作りました（基準日 ${NOW.toISOString().slice(0, 10)}）`);
})();
