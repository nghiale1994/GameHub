/** Playing without the browser's own bars.
 *
 * A page can only ask for it on a tap, and only where the browser offers it; an iPhone does
 * not. There the same result comes from the Home Screen icon, so the button explains that.
 */
const element = (tag, text, className) => {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
};

/** 'installed': already without bars · 'toggle': the page may ask · 'icon': only from the Home Screen · 'none'. */
export function screenMode({ navigator, document, matchMedia }) {
  const shown = mode => matchMedia?.(`(display-mode: ${mode})`).matches === true;
  if (navigator.standalone === true || shown('standalone') || (shown('fullscreen') && !document.fullscreenElement)) return 'installed';
  if (document.fullscreenEnabled) return 'toggle';
  return typeof navigator.standalone === 'boolean' ? 'icon' : 'none';
}
// Settled once: going full screen later must not read as an installed app.
let settled;
const here = () => settled ??= screenMode({ navigator, document, matchMedia: globalThis.matchMedia?.bind(globalThis) });
export const openedFromIcon = () => here() === 'installed';

const NS = 'http://www.w3.org/2000/svg';
function picture() {
  const svg = document.createElementNS(NS, 'svg'), path = document.createElementNS(NS, 'path');
  svg.setAttribute('viewBox', '0 0 20 20'); svg.setAttribute('aria-hidden', 'true'); svg.append(path);
  return { svg, draw: open => path.setAttribute('d', open ? 'M7 2v5H2M13 2v5h5M7 18v-5H2M13 18v-5h5' : 'M2 7V2h5M18 7V2h-5M2 13v5h5M18 13v5h-5') };
}

function iconHelp() {
  const dialog = element('dialog', '', 'players-dialog screen-dialog'), steps = element('ol'), shut = element('button', 'Đóng', 'button');
  dialog.setAttribute('aria-label', 'Chơi toàn màn hình');
  for (const step of ['Trong Safari, bấm nút Chia sẻ, chọn Thêm vào MH chính (Add to Home Screen).', 'Mở GameHub từ biểu tượng vừa thêm.', 'Dán link mời ở trang đầu để vào phòng.']) steps.append(element('li', step));
  shut.type = 'button'; shut.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  dialog.append(element('h2', 'Chơi toàn màn hình'), element('p', 'iPhone chỉ ẩn thanh trình duyệt khi mở trang từ biểu tượng trên màn hình chính.'), steps,
    element('p', 'Hãy làm trước khi vào phòng: chỗ ngồi trong Safari không chuyển sang biểu tượng.'), shut);
  // Opens at its first line, not at the button below the steps.
  dialog.tabIndex = -1; dialog.autofocus = true;
  document.body.append(dialog); dialog.showModal(); dialog.scrollTop = 0;
}

/** A button for this browser, or null where there is nothing to offer. `short` keeps only the picture. */
export function screenButton({ short = false, signal } = {}) {
  const mode = here();
  if (mode === 'installed' || mode === 'none' || (short && mode === 'icon')) return null;
  const button = element('button', '', 'screen-button'), { svg, draw } = picture(), label = element('span');
  button.type = 'button'; button.append(svg); if (!short) button.append(label);
  const show = () => {
    const open = !!document.fullscreenElement, text = open ? 'Thoát toàn màn hình' : 'Toàn màn hình';
    draw(open); label.textContent = text; button.title = text; button.setAttribute('aria-label', text);
  };
  show();
  document.addEventListener('fullscreenchange', show, { signal });
  button.addEventListener('click', () => {
    if (mode === 'icon') return iconHelp();
    Promise.resolve(document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {});
  });
  return button;
}
