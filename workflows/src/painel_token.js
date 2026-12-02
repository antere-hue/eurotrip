// painel_token.js — corpo do node 02b_compara_token do W3 (7.5): compara o ?token= recebido com o vigente em
// voos.painel_tokens e confere a validade. Nenhuma saída leva o token: nem o recebido, nem o guardado.

const PainelToken = (function () {
  const MASCARA = '[token mascarado]';

  // Comparação em tempo que não depende de onde os textos diferem.
  function iguais(a, b) {
    const x = String(a);
    const y = String(b);
    let dif = x.length ^ y.length;
    const n = Math.max(x.length, y.length);
    for (let i = 0; i < n; i++) dif |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
    return dif === 0;
  }

  // recebido: o ?token= da URL. linha: { segredo, valido_ate } ou null. agora: Date.
  function validar(recebido, linha, agora) {
    const negar = (motivo) => ({ token_valido: false, motivo, token: recebido ? MASCARA : null });
    if (!linha || !linha.segredo) return negar('sem_token_cadastrado');
    if (!recebido) return negar('sem_token');
    if (!iguais(recebido, linha.segredo)) return negar('token_errado');
    if (linha.valido_ate && new Date(linha.valido_ate).getTime() <= agora.getTime()) return negar('token_vencido');
    return { token_valido: true, motivo: null, token: MASCARA };
  }

  // Para qualquer texto que vá a log ou erro: troca o token, onde aparecer, pela máscara.
  function mascarar(texto, token) {
    if (!token) return String(texto);
    return String(texto).split(String(token)).join(MASCARA);
  }

  return { validar, mascarar, MASCARA };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PainelToken;
