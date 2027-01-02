// v14/painel_acesso.js — segurança do painel (item 9): token com validade, só leitura, registro de acesso.
// Mantém a decisão 38: a resposta de negação é igual em todos os casos; o motivo fica só no registro interno.
// O registro nunca guarda o token nem o IP (só um hash curto do IP, calculado no n8n com crypto).

const PainelAcesso = (function () {
  const ABAS = ['resumo', 'grafico', 'mapa', 'roteiro', 'norte', 'quando-comprar', 'fontes', 'saude'];

  // vigente: { segredo, valido_ate } ou null; query: { token, aba }
  function decidir(vigente, query, agora, cfg) {
    const aba = ABAS.indexOf(query && query.aba) >= 0 ? query.aba : 'resumo';
    let motivo = null;
    if (!vigente) motivo = 'sem_token_cadastrado';
    else if (!query || !query.token) motivo = 'sem_token';
    else if (query.token !== vigente.segredo) motivo = 'errado';
    else if (new Date(vigente.valido_ate).getTime() <= new Date(agora).getTime()) motivo = 'vencido';
    const diasRestantes = vigente ? Math.floor((new Date(vigente.valido_ate).getTime() - new Date(agora).getTime()) / 86400000) : null;
    return {
      ok: motivo === null, aba,
      registro: { aba, resultado: motivo ? 'negado' : 'ok', motivo_interno: motivo }, // vai para voos.painel_acessos
      aviso_vencimento: motivo === null && diasRestantes !== null && diasRestantes <= cfg.token_aviso_vencimento_dias
        ? 'O link do painel vence em ' + diasRestantes + ' dia(s).' : null,
      faixa_aviso: 'Este endereço contém sua chave de acesso. Não encaminhe nem publique o link.',
    };
  }

  // O painel só lê. Toda consulta do W3 tem de começar por select/with; o único insert permitido é o registro.
  function consultaPermitida(sql) {
    const s = String(sql).trim().toLowerCase();
    if (/^(select|with)\b/.test(s) && !/\b(insert|update|delete|drop|alter|truncate|grant|create)\b/.test(s)) return true;
    return /^insert into voos\.painel_acessos\b/.test(s) && !/;\s*\S/.test(s);
  }

  function mascarar(texto, segredo) {
    return segredo ? String(texto).split(segredo).join('[token mascarado]') : String(texto);
  }

  return { ABAS, decidir, consultaPermitida, mascarar };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PainelAcesso;
