import {
  KINDS,
  countdownLabel,
  LATER_LABELS,
  dateMark,
  deadlineLabel,
  googleCalendarUrl,
  icsText,
  mapUrl,
  organizerParts,
  venueLabel,
  splitEvents,
} from './schedule.js';

const KIND_CLASS = Object.fromEntries(Object.entries(KINDS).map(([name, kind]) => [name, kind.slug]));

function isOfficialUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function isImageSrc(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 500) return false;
  if (isOfficialUrl(value)) return true;
  if (value.startsWith('//') || value.includes('\\') || value.includes('..')) return false;
  return /^\/?[A-Za-z0-9._/-]+$/.test(value);
}

function renderDate(event) {
  const mark = dateMark(event);
  const time = document.createElement('time');
  time.className = 'datemark';
  if (event.date) time.dateTime = event.date;
  if (!mark) return time;
  const num = document.createElement('span');
  num.className = 'num';
  num.textContent = `${mark.month}/${mark.day}`;
  const sub = document.createElement('span');
  sub.className = 'sub';
  const when = document.createElement('span');
  when.textContent = `${mark.year}年(${mark.weekday})`;
  sub.append(when);
  if (mark.clock) {
    const clock = document.createElement('span');
    clock.className = 'clock';
    clock.textContent = mark.clock;
    sub.append(clock);
  }
  time.append(num, sub);
  return time;
}

let flyerOpener = null;

function openFlyer(src, label, opener) {
  const dialog = document.querySelector('#flyer');
  const image = dialog.querySelector('img');
  image.src = src;
  image.alt = label;
  flyerOpener = opener;
  dialog.showModal();
}

function setupFlyer() {
  const dialog = document.querySelector('#flyer');
  dialog.querySelector('.flyer-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    flyerOpener?.focus();
    flyerOpener = null;
  });
}

function renderFrame(src, label) {
  const frame = document.createElement('button');
  frame.type = 'button';
  frame.className = 'frame';
  frame.setAttribute('aria-label', label);
  const photo = document.createElement('img');
  photo.className = 'photo';
  photo.alt = '';
  photo.src = src;
  photo.addEventListener('error', () => frame.remove());
  frame.addEventListener('click', () => openFlyer(src, label, frame));
  frame.append(photo);
  return frame;
}

function renderEvent(event, { hero = false, arrow = false, index = 0, now = null } = {}) {
  const item = document.createElement('li');
  item.className = hero ? 'event is-hero' : 'event';
  if (arrow) item.classList.add('has-arrow');
  item.style.setProperty('--i', String(index));
  if (event.id) item.dataset.id = event.id;
  if (event.kind) item.dataset.kind = event.kind;

  const linked = isOfficialUrl(event.url);
  const hasImage = isImageSrc(event.image);
  const tile = document.createElement('div');
  tile.className = 'tile';

  if (hasImage) {
    item.classList.add('has-image');
    const frame = renderFrame(event.image, event.title || '');
    frame.querySelector('.photo').addEventListener('error', () => item.classList.remove('has-image'));
    tile.append(frame);
  }

  const body = document.createElement(linked ? 'a' : 'div');
  body.className = 'event-body';
  if (linked) {
    body.href = event.url;
    body.target = '_blank';
    body.rel = 'noopener';
  }
  const meta = document.createElement('div');
  meta.className = 'meta';
  if (event.kind) {
    const tag = document.createElement('span');
    tag.className = `tag tag-${KIND_CLASS[event.kind] ?? 'other'}`;
    tag.textContent = event.kind;
    meta.append(tag);
  }
  const stickers = [];
  const soon = now ? countdownLabel(event, now) : '';
  if (soon) {
    const badge = document.createElement('span');
    badge.className = LATER_LABELS.includes(soon) ? 'soon is-later' : 'soon';
    badge.textContent = soon;
    stickers.push(badge);
  }
  meta.append(renderDate(event));

  const heading = document.createElement('h3');
  heading.textContent = event.title ?? '';
  if (event.title) heading.title = event.title;
  body.append(meta, heading);
  const venue = venueLabel(event.place);
  if (venue) {
    const line = document.createElement('p');
    line.className = 'venue';
    line.textContent = venue;
    if (event.place) line.title = event.place;
    body.append(line);
  }
  const deadline = now ? deadlineLabel(event, now) : null;
  if (deadline) {
    const badge = document.createElement('span');
    badge.className = deadline.closed ? 'deadline is-closed' : 'deadline';
    badge.textContent = deadline.text;
    stickers.push(badge);
  }
  if (typeof event.comment === 'string' && event.comment) {
    const comment = document.createElement('div');
    comment.className = 'comment';
    const text = document.createElement('p');
    text.className = 'comment-text';
    text.textContent = event.comment;
    comment.append(text);
    body.append(comment);
    requestAnimationFrame(() => {
      if (text.scrollHeight <= text.clientHeight + 1) return;
      comment.classList.add('is-clamped');
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'comment-more';
      more.textContent = '続きを読む';
      more.setAttribute('aria-expanded', 'false');
      more.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const open = comment.classList.toggle('is-open');
        more.textContent = open ? '閉じる' : '続きを読む';
        more.setAttribute('aria-expanded', String(open));
      });
      comment.append(more);
    });
  }
  const parts = organizerParts(event.organizer);
  if (parts.length) {
    const org = document.createElement('ul');
    org.className = 'org';
    for (const part of parts) {
      const row = document.createElement('li');
      if (part.role) {
        const role = document.createElement('span');
        role.className = 'role';
        role.textContent = part.role;
        row.append(role);
      }
      const name = document.createElement('span');
      name.className = 'org-name';
      name.textContent = part.name;
      row.append(name);
      org.append(row);
    }
    body.append(org);
  }
  if (Array.isArray(event.tags) && event.tags.length) {
    const tags = document.createElement('p');
    tags.className = 'tags';
    tags.textContent = event.tags.map((tag) => `#${tag}`).join(' ');
    body.append(tags);
  }
  if (!hasImage) {
    if (typeof event.note === 'string' && event.note) {
      const note = document.createElement('p');
      note.className = 'note';
      note.textContent = event.note;
      body.append(note);
    }
  }
  tile.append(body);
  const actions = now ? renderActions(event) : null;
  if (actions) tile.append(actions);
  if (stickers.length) {
    const group = document.createElement('div');
    group.className = 'stickers';
    // チラシがあるときは、残り日数を右上、申込締切を左上に分けて貼る
    const left = document.createElement('div');
    left.className = 'stickers is-left';
    const placeStickers = () => {
      if (item.classList.contains('has-image')) {
        const deadlines = stickers.filter((s) => s.classList.contains('deadline'));
        const others = stickers.filter((s) => !s.classList.contains('deadline'));
        group.append(...others);
        left.append(...deadlines);
        if (others.length) tile.append(group);
        if (deadlines.length) tile.append(left);
      } else {
        group.remove();
        left.remove();
        (actions ?? body).append(...stickers);
      }
    };
    placeStickers();
    tile.querySelector('.photo')?.addEventListener('error', placeStickers);
  }
  item.append(tile);
  return item;
}

const ICON = {
  calendar: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%231a1614' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='2.5' y='3.5' width='11' height='10' rx='2'/%3E%3Cpath d='M2.5 7h11M5.5 2v3M10.5 2v3'/%3E%3C/svg%3E\")",
  map: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' fill='none' stroke='%231a1614' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M8 14.5s-4.5-4.2-4.5-7.7a4.5 4.5 0 0 1 9 0c0 3.5-4.5 7.7-4.5 7.7z'/%3E%3Ccircle cx='8' cy='6.8' r='1.6'/%3E%3C/svg%3E\")",
};

function iconButton(tag, label, icon) {
  const el = document.createElement(tag);
  el.className = 'act';
  el.setAttribute('aria-label', label);
  el.title = label;
  el.style.backgroundImage = ICON[icon];
  return el;
}

function downloadIcs(event) {
  const blob = new Blob([icsText(event)], { type: 'text/calendar;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${event.id || 'event'}.ics`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

let openMenu = null;

function closeMenu() {
  if (!openMenu) return;
  openMenu.menu.hidden = true;
  openMenu.button.setAttribute('aria-expanded', 'false');
  openMenu = null;
}

document.addEventListener('click', (e) => {
  if (openMenu && !openMenu.wrap.contains(e.target)) closeMenu();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenu();
});

function renderActions(event) {
  const google = googleCalendarUrl(event);
  const map = mapUrl(event.place);
  if (!google && !map) return null;
  const actions = document.createElement('div');
  actions.className = 'actions';

  if (google) {
    const wrap = document.createElement('div');
    wrap.className = 'cal';
    const button = iconButton('button', 'カレンダーに追加', 'calendar');
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');
    const menu = document.createElement('div');
    menu.className = 'cal-menu';
    menu.hidden = true;
    const toGoogle = document.createElement('a');
    toGoogle.href = google;
    toGoogle.target = '_blank';
    toGoogle.rel = 'noopener';
    toGoogle.textContent = 'Google カレンダー';
    toGoogle.addEventListener('click', closeMenu);
    const toIcs = document.createElement('button');
    toIcs.type = 'button';
    toIcs.textContent = 'iPhone・Mac など';
    toIcs.addEventListener('click', () => {
      downloadIcs(event);
      closeMenu();
    });
    menu.append(toGoogle, toIcs);
    button.addEventListener('click', () => {
      const opening = menu.hidden;
      closeMenu();
      if (opening) {
        menu.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        openMenu = { wrap, menu, button };
      }
    });
    wrap.append(button, menu);
    actions.append(wrap);
  }

  if (map) {
    const link = iconButton('a', '地図を開く', 'map');
    link.href = map;
    link.target = '_blank';
    link.rel = 'noopener';
    actions.append(link);
  }
  return actions;
}

function renderList(list, empty, events, { hero = false, now = null } = {}) {
  list.replaceChildren(...events.map((event, index) => renderEvent(event, {
    hero: hero && index === 0,
    arrow: hero,
    index,
    now,
  })));
  empty.hidden = events.length !== 0;
  setupPager(list);
}

// スマホでは横スクロールになるので、何枚目かを「1 / 10」で出し、最後に「最初に戻る」カードを置く
// （どちらも PC・タブレットでは CSS で隠す）
// スマホの「これから」だけ：横に送るほど、見出しの横の船が右へ進み、最後に右端から出ていく
function setupHarbor(list) {
  const section = list.closest('section');
  section.querySelector('.harbor')?.remove();
  if (list.querySelectorAll(':scope > .event').length < 2) return;
  const harbor = document.createElement('div');
  harbor.className = 'harbor';
  harbor.setAttribute('aria-hidden', 'true');
  const ship = document.createElement('img');
  ship.className = 'ship';
  ship.src = 'images/ship.svg';
  ship.alt = '';
  harbor.append(ship);
  section.prepend(harbor);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const sail = () => {
    const room = list.scrollWidth - list.clientWidth;
    const progress = room > 0 && !still.matches ? Math.min(Math.max(list.scrollLeft / room, 0), 1) : 0;
    ship.style.transform = `translateX(${progress * harbor.clientWidth}px)`;
  };
  list.addEventListener('scroll', sail, { passive: true });
  window.addEventListener('resize', sail);
  sail();
}

function setupPager(list) {
  list.parentElement.querySelector('.pager')?.remove();
  list.querySelector('.rewind')?.remove();
  const count = list.querySelectorAll(':scope > .event').length;
  if (count < 2) return;
  const rewind = document.createElement('li');
  rewind.className = 'rewind';
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = '← 最初に戻る';
  back.addEventListener('click', () => list.scrollTo({ left: 0, behavior: 'smooth' }));
  rewind.append(back);
  list.append(rewind);
  const pager = document.createElement('p');
  pager.className = 'pager';
  pager.setAttribute('aria-hidden', 'true');
  list.after(pager);
  const update = () => {
    const first = list.children[0];
    const step = first.getBoundingClientRect().width + parseFloat(getComputedStyle(list).columnGap || '0');
    const atEnd = list.scrollLeft + list.clientWidth >= list.scrollWidth - 2;
    const index = atEnd ? count - 1 : Math.round(list.scrollLeft / (step || 1));
    pager.textContent = `${Math.min(index, count - 1) + 1} / ${count}`;
  };
  list.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  update();
}

function showError() {
  const main = document.querySelector('main');
  if (!main || main.querySelector('.error')) return;
  const message = document.createElement('p');
  message.className = 'error';
  message.textContent = 'イベントを読み込めませんでした。';
  main.prepend(message);
}

setupFlyer();

async function main() {
  try {
    const response = await fetch(new URL('events.json', import.meta.url), { cache: 'no-store' });
    if (!response.ok) throw new Error(`status ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error('events.json is not an array');
    const now = new Date();
    const { upcoming, past } = splitEvents(data, now);
    renderList(document.querySelector('#upcoming'), document.querySelector('#upcoming-empty'), upcoming, { hero: true, now });
    setupHarbor(document.querySelector('#upcoming'));
    renderList(document.querySelector('#past'), document.querySelector('#past-empty'), past);
  } catch (error) {
    console.error(error);
    showError();
  }
}

main();
