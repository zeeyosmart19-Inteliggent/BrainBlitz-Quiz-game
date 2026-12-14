// Mascot skins (the 241 characters in pack-mascots.js) used as profile pictures and decoration.
// If an id isn't a known skin (an old emoji, say), it is shown as plain text so nothing breaks.
(() => {
  const P = window.PackMascots;
  const LAST = 'brainblitz-skin';
  const cache = new Map();
  const style = document.createElement('style');
  style.textContent = '.skin{height:1.2em;width:auto;max-width:100%;vertical-align:middle;object-fit:contain;user-select:none;-webkit-user-drag:none;pointer-events:none}';
  document.head.append(style);

  // 82 of the pack's drawings repeat an attribute on a tag (fine in a web page, but a browser refuses to draw
  // them as an <img>). Keep the first copy, which is what a web page does too.
  function clean(svg) {
    return svg.replace(/<[a-zA-Z][^>]*>/g, tag => {
      const seen = new Set();
      return tag.replace(/(\s+)([\w:-]+)(="[^"]*")/g, (all, space, name, value) => {
        if (seen.has(name)) return '';
        seen.add(name); return all;
      });
    });
  }

  const Skin = window.Skin = {
    clean,
    ready: !!P,
    all: () => P ? P.CHARACTERS : [],
    info: id => P && P.getById(id) || null,
    url(id) {
      return Skin.dataURL(id, false);
    },
    // background:true gives the card with its animated rarity backdrop (used in the shop)
    dataURL(id, background) {
      const key = id + (background ? '+bg' : '');
      if (!cache.has(key)) cache.set(key, 'data:image/svg+xml,' + encodeURIComponent(clean(P.renderSVG(id, {background}))));
      return cache.get(key);
    },
    img(id) {
      if (!Skin.info(id)) return null;
      const image = new Image();
      image.src = Skin.url(id); image.alt = ''; image.className = 'skin'; image.draggable = false;
      return image;
    },
    // Puts the skin (or the old emoji text) inside a node
    fill(node, id) { node.replaceChildren(Skin.img(id) || document.createTextNode(id || '')); return node; },
    span(id, className) {
      const span = document.createElement('span');
      if (className) span.className = className;
      span.setAttribute('aria-hidden', 'true');
      return Skin.fill(span, id);
    },
    hydrate(root = document) { root.querySelectorAll('[data-skin]').forEach(n => Skin.fill(n, n.dataset.skin)); },
    remember(id) { try { localStorage.setItem(LAST, id); } catch (e) {} },
    // The profile picture of the person using this browser: the last skin they picked, or one chosen from their name
    mine(name = '') {
      let id = window.BB && BB.user() && BB.user().skin;          // the skin they chose to wear in the shop
      if (Skin.info(id)) return id;
      try { id = localStorage.getItem(LAST); } catch (e) {}
      if (Skin.info(id)) return id;
      const common = Skin.all().filter(c => c.rarity === 'common');
      let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      return common.length ? common[h % common.length].id : '';
    }
  };
  document.addEventListener('DOMContentLoaded', () => Skin.hydrate());
})();
