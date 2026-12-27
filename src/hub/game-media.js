// The pictures of a game: one cover in the list, and a row to look through on its own page.
const catalog = new URL('../catalog/games.json', import.meta.url);
const address = picture => new URL(picture.file + '?v=' + picture.sha256.slice(0, 10), catalog).href;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
function image(picture, width, height, alt = '') {
  const img = el('img');
  img.width = width; img.height = height; img.alt = alt; img.decoding = 'async'; img.loading = 'lazy';
  if (picture) img.src = address(picture);
  return img;
}

/** The cover leads to the same page as the button under it, so it is one stop less for a keyboard. */
export function gameCover(game, href) {
  if (!game.media) return null;
  const link = el('a', 'game-cover');
  link.href = href; link.tabIndex = -1; link.setAttribute('aria-hidden', 'true');
  link.append(image(game.media.cover, 960, 540));
  return link;
}

/** Swipe, press the arrows or choose a small picture. A large one is downloaded when it is first shown. */
export function gameGallery(game) {
  const shots = game.media?.shots ?? [];
  if (!shots.length) return null;
  const root = el('section', 'game-gallery'), stage = el('div', 'gallery-stage'), track = el('div', 'gallery-track'), thumbs = el('div', 'gallery-thumbs'), caption = el('p', 'gallery-caption');
  root.setAttribute('aria-label', 'Hình ảnh ' + game.title);
  caption.setAttribute('aria-live', 'polite');
  let now = -1;
  const slides = shots.map((shot, i) => {
    const slide = el('div', 'gallery-slide');
    slide.append(image(null, 1600, 900, shot.caption)); track.append(slide);
    const small = el('button', 'gallery-thumb');
    small.type = 'button'; small.setAttribute('aria-label', `Hình ${i + 1}: ${shot.caption}`);
    small.append(image(shot.thumb, 240, 135)); small.addEventListener('click', () => go(i)); thumbs.append(small);
    return slide;
  });
  const arrow = (step, label, sign) => {
    const button = el('button', 'gallery-arrow', sign);
    button.type = 'button'; button.dataset.step = String(step); button.setAttribute('aria-label', label);
    button.addEventListener('click', () => go((now + step + shots.length) % shots.length));
    return button;
  };
  function load(i) {
    const img = slides[i].firstChild;
    if (!img.src) { img.loading = 'eager'; img.src = address(shots[i]); }
  }
  function show(i) {
    load(i);
    if (i === now) return;
    now = i;
    caption.textContent = shots[i].caption;
    [...thumbs.children].forEach((thumb, k) => k === i ? thumb.setAttribute('aria-current', 'true') : thumb.removeAttribute('aria-current'));
    // Only the row of small pictures moves; the page stays where the reader left it.
    const thumb = thumbs.children[i];
    thumbs.scrollTo?.({ left: thumb.offsetLeft - (thumbs.clientWidth - thumb.offsetWidth) / 2 });
  }
  function go(i) { show(i); track.scrollTo({ left: slides[i].offsetLeft }); }
  // The next picture starts to load as soon as a finger pulls its edge into view.
  const seen = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const i = slides.indexOf(entry.target);
      if (entry.intersectionRatio > .6) show(i); else if (entry.intersectionRatio > .02) load(i);
    }
  }, { root: track, threshold: [.03, .61] });
  for (const slide of slides) seen.observe(slide);
  stage.append(track);
  if (shots.length > 1) stage.append(arrow(-1, 'Hình trước', '‹'), arrow(1, 'Hình sau', '›'));
  root.append(stage, caption);
  if (shots.length > 1) root.append(thumbs);
  show(0);
  return root;
}
