// streaming-v1 — DESVANECER: o que entra (ou sai) do desenho por distância aparece em PONTILHADO ao longo de uma faixa, em vez de
// pular de uma vez na frente do jogador ("a moita que surge do nada"). Ruído do pontilhado: "interleaved gradient noise" na posição do
// pixel (sem textura, estável na tela).
//
// desvanecer(material, U, opções) encadeia o trecho no shader (shaderutil.js) e devolve o material.
//   U = { value: Vector4(cx, cz, r0, r1) }: até r0 o objeto está inteiro; em r1 sumiu. Com cam: true o centro é a câmera (cx, cz não valem).
//   modo 'instancia': a distância é a do CENTRO da instância (ou do objeto) — a peça inteira desvanece junto; peça já sumida sai da
//                     tela no vértice (sem custo de pixel).
//   modo 'fragmento': a distância é a de cada pixel (malhas únicas com muitas peças: quintais, mobília).
//   inverso: true = o contrário (some perto, aparece longe): LOD de longe. Com o mesmo U e o mesmo ruído, perto e longe se completam
//   pixel a pixel (cada pixel da faixa é desenhado por exatamente um dos dois).
// Para os testes (test/streaming/pop.js), a malha que usa um material desvanecido recebe userData.pzFade = { u: U, cam }.
import { encadearShader } from './shaderutil.js';

export const RUIDO_GLSL = 'float pzRuido(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }\n';

//   modo 'valor': o fator vem direto de U.value.x (0 sumido … 1 inteiro), sem distância — troca de LOD animada no tempo (casas).
//   atributo: nome de um atributo float por instância com o raio r1 de cada peça (r0 = r1 − faixa): itens de raios diferentes na
//             mesma malha (apocalipse). Com atributo, U.value.z/w não valem.
export function desvanecer(mat, U, { modo = 'instancia', cam = true, inverso = false, chave = 'desvanecer', atributo = null, faixa = 8 } = {}) {
  const k = chave + (modo === 'fragmento' ? 'F' : modo === 'valor' ? 'V' : 'I') + (cam ? 'C' : 'P') + (inverso ? 'Inv' : '') + (atributo ? 'A' + atributo + faixa : '');
  encadearShader(mat, k, (sh) => {
    sh.uniforms.pzDesv = U;
    const centro = modo === 'fragmento'
      ? `#ifdef USE_INSTANCING
  vec3 pzC = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vec3 pzC = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif`
      : `#ifdef USE_INSTANCING
  vec3 pzC = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#else
  vec3 pzC = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#endif`;
    const r0 = atributo ? `(${atributo} - ${faixa.toFixed(2)})` : 'pzDesv.z', r1 = atributo ? atributo : 'pzDesv.w';
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 pzDesv; varying float vPzDesv;' + (atributo ? `\nattribute float ${atributo};` : ''))
      .replace('#include <begin_vertex>', modo === 'valor' ? '#include <begin_vertex>\n  vPzDesv = pzDesv.x;' : `#include <begin_vertex>
  {
${centro}
    vPzDesv = 1.0 - smoothstep(${r0}, ${r1}, distance(pzC.xz, ${cam ? 'cameraPosition.xz' : 'pzDesv.xy'}));
  }`);
    if (modo !== 'fragmento') sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>',
      `#include <project_vertex>\n  if (${inverso ? 'vPzDesv > 0.997' : 'vPzDesv < 0.003'}) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vPzDesv;\n' + (sh.fragmentShader.includes('float pzRuido(') ? '' : RUIDO_GLSL))
      .replace('#include <clipping_planes_fragment>', inverso
        ? '{ if (vPzDesv > 0.001 && pzRuido(gl_FragCoord.xy) < vPzDesv) discard; }\n#include <clipping_planes_fragment>'
        : '{ if (vPzDesv < 0.999 && pzRuido(gl_FragCoord.xy) >= vPzDesv) discard; }\n#include <clipping_planes_fragment>');
  });
  return mat;
}

// marca a malha para os testes (pop.js): fator de desvanecer = 1 - smoothstep(r0, r1, distância)
export const marcarDesv = (mesh, U, cam = true, extra = {}) => { mesh.userData.pzFade = { u: U, cam, ...extra }; return mesh; };

