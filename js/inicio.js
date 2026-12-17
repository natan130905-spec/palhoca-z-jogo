// streaming-v1 — INÍCIO: liga o service worker (sw.js) da versão publicada e só depois carrega o jogo (js/main.js).
// Por quê: o service worker guarda no aparelho os arquivos do jogo (modelos, texturas, dados, sons, three/rapier) — a 2ª vez abre
// sem baixar de novo, e o que o jogo pede no meio da partida sai do aparelho na hora.
// Atualização segura: tools/pub/montar_publicacao.py troca __PZ_BUILD__ (aqui e no sw.js) pela impressão digital da versão e
// grava no sw.js a lista arquivo → hash. O cache guarda cada arquivo COM o hash: arquivo mudado = outro hash = baixa o novo.
// Se a página nova abrir ainda controlada pelo service worker da versão anterior, espera o novo assumir (até 6 s) antes de carregar
// o jogo; se não assumir, desliga o antigo e recarrega uma vez. Na pasta game/ (desenvolvimento/testes) não há build: sem sw.
(function () {
  var B = '95912bf3e16c', foi = false;
  function vai() { if (foi) return; foi = true; var s = document.createElement('script'); s.type = 'module'; s.src = 'js/main.js'; document.body.appendChild(s); }
  var sw = null; try { sw = window.isSecureContext ? navigator.serviceWorker : null; } catch (e) { sw = null; } // iframe sem permissão: sem sw
  if (B.indexOf('__') === 0 || !sw) { vai(); return; }
  try {
  try {
    sw.register('sw.js?b=' + B, { updateViaCache: 'none' }).catch(function (e) { console.warn('service worker', e && e.message); vai(); });
  } catch (e) { vai(); return; }
  var c = sw.controller;
  if (!c || c.scriptURL.indexOf('b=' + B) >= 0) { vai(); return; } // 1ª visita (rede) ou já é a versão certa
  sw.addEventListener('controllerchange', function () { var n = sw.controller; if (!n || n.scriptURL.indexOf('b=' + B) >= 0) vai(); });
  setTimeout(function () {
    if (foi) return;
    var k = 'pz_sw_recarga';
    try { if (sessionStorage.getItem(k) === B) { vai(); return; } sessionStorage.setItem(k, B); } catch (e) { vai(); return; }
    sw.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); })
      .then(function () { location.reload(); }, function () { vai(); });
  }, 6000);
  } catch (e) { vai(); }
})();
