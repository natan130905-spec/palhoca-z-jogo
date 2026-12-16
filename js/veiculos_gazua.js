// veiculos-v1 — adaptador da gazua (porta trancada). O minijogo é da sobrevivência (branch sobrevivencia-v1):
// abrirTrancado(alvo, { dificuldade, onOk, onFalha }). Este arquivo só procura a API; sem ela, veiculos.js mostra
// "Precisa de gazua." (e, no modo de teste, oferece destrancar). Não há minijogo próprio aqui.
export function apiGazua(game) {
  const f = game?.sobrev?.abrirTrancado || game?.abrirTrancado || (typeof window !== 'undefined' && window.abrirTrancado);
  return typeof f === 'function' ? f.bind(game?.sobrev || game) : null;
}
// API da sobrevivência (trancas.js): game.sobrev.abrirTrancado(alvo {x,z,y?,nome}, { dificuldade 1..3, onOk, onFalha({motivo}), forcar })
// dificuldade da fechadura pelo carro (determinística): carro mais conservado = fechadura melhor
export const dificuldadeGazua = (s) => (s.condicao || 0) >= 80 ? 3 : (s.condicao || 0) >= 55 ? 2 : 1;
export const MSG_FALHA = { sem_gazua: 'Precisa de gazua.', quebrou: 'A gazua quebrou.', barulho: 'A gazua escapou. Barulho!', desistiu: '', cancelou: '' };
