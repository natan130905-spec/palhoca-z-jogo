// carro-interior-v1 — validação do link do YouTube do rádio do carro (pura: roda no Node, test/carro/node/link.mjs).
// ------------------------------------------------------------------------------------------------ validação do link (pura: testes no Node)
export const ID = /^[A-Za-z0-9_-]{11}$/;
export function idDoLink(txt) {
  if (typeof txt !== 'string') return null;
  const t = txt.trim(); if (!t || t.length > 300 || /\s/.test(t)) return null;
  let u; try { u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t); } catch (e) { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password || (u.port && u.port !== '443' && u.port !== '80')) return null;
  const h = u.hostname.toLowerCase(), p = u.pathname;
  let id = null;
  if (h === 'youtu.be') { const m = p.match(/^\/([A-Za-z0-9_-]{11})\/?$/); id = m && m[1]; }
  else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(h)) {
    if (p === '/watch' || p === '/watch/') id = u.searchParams.get('v');
    else { const m = p.match(/^\/(shorts|embed|live)\/([A-Za-z0-9_-]{11})\/?$/); id = m && m[2]; }
  }
  return id && ID.test(id) ? id : null;
}

