// Etapa 7 · L0 — encadeamento de ganchos de shader (onBeforeCompile).
// Antes cada módulo trocava `mat.onBeforeCompile` direto; um segundo gancho apagava o primeiro (o vidro guardava o anterior à mão)
// e a chave do programa era o texto da função (padrão do three: customProgramCacheKey() = onBeforeCompile.toString()).
// Agora: encadearShader(mat, chave, fn)
//  - guarda o gancho que já existia e chama todos, na ordem em que foram encadeados (o mais antigo primeiro);
//  - monta customProgramCacheKey com TODAS as chaves ('pz:tintable+glassify'). A chave é o contrato: dois materiais com as mesmas
//    chaves (e o resto igual) dividem o programa; código diferente PRECISA de chave diferente;
//  - um gancho antigo atribuído direto (fora daqui) continua valendo e o texto dele entra na chave, como era antes;
//  - a mesma chave duas vezes no mesmo material é erro (seria o mesmo trecho de shader aplicado duas vezes).
// Sem import do three: roda no Node (teste E7-0) e no navegador.
const ESTADO = new WeakMap(); // material → { chaves: [], base: texto do gancho antigo ou '' } (WeakMap: material.clone() não herda)

export function encadearShader(mat, chave, fn) {
  if (!chave || typeof chave !== 'string' || /[+|]/.test(chave)) throw new Error('encadearShader: chave inválida ' + chave);
  if (typeof fn !== 'function') throw new Error('encadearShader: gancho não é função (' + chave + ')');
  let st = ESTADO.get(mat);
  if (!st) {
    // gancho já atribuído direto no material (não pelo protótipo): entra primeiro e o texto dele vai para a chave
    const proprio = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile') && typeof mat.onBeforeCompile === 'function';
    st = { chaves: [], ganchos: proprio ? [mat.onBeforeCompile] : [], base: proprio ? mat.onBeforeCompile.toString() : '' };
    ESTADO.set(mat, st);
  }
  if (st.chaves.includes(chave)) throw new Error('encadearShader: chave repetida no mesmo material: ' + chave);
  st.chaves.push(chave); st.ganchos.push(fn);
  const ganchos = st.ganchos.slice(), k = (st.base ? st.base + '|' : '') + 'pz:' + st.chaves.join('+');
  mat.onBeforeCompile = function (sh, r) { for (const g of ganchos) g.call(this, sh, r); };
  mat.customProgramCacheKey = function () { return k; };
  return mat;
}
// chaves já encadeadas num material (teste/diagnóstico)
export const chavesShader = (mat) => (ESTADO.get(mat)?.chaves || []).slice();
// streaming-v1: cópia de um material que leva junto os ganchos já encadeados (material.clone() não leva o onBeforeCompile); depois
// dá para encadear mais ganchos só na cópia (ex.: a variante com desvanecer do LOD das casas)
export function clonarComGanchos(mat) {
  const c = mat.clone(), st = ESTADO.get(mat);
  if (!st) { if (Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile')) { c.onBeforeCompile = mat.onBeforeCompile; c.customProgramCacheKey = mat.customProgramCacheKey; } return c; }
  const s2 = { chaves: st.chaves.slice(), ganchos: st.ganchos.slice(), base: st.base }; ESTADO.set(c, s2);
  const ganchos = s2.ganchos.slice(), k = (s2.base ? s2.base + '|' : '') + 'pz:' + s2.chaves.join('+');
  c.onBeforeCompile = function (sh, r) { for (const g of ganchos) g.call(this, sh, r); };
  c.customProgramCacheKey = function () { return k; };
  return c;
}
