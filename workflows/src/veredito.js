// veredito.js — fonte única da sanidade (4.1), da normalização (4.2), da qualidade (4.3), do veredito 🟢/🟡/🔴 (6),
// do forte candidato (6.1) e da regra dos R$ 300 para perseguir 2 bilhetes (5.6). Especificação v9.
//
// COMO ESTE ARQUIVO É USADO, E O QUE PODE SER MEXIDO
// O texto inteiro deste arquivo é colado, sem mudar nada, no topo de dois Code nodes do n8n:
// 12_ha_alerta_imediato (W1) e 05_ranking_veredito (W2). Depois dele, cada node escreve o seu próprio código,
// que usa o objeto Veredito. O runner (test.js) compara o sha256 deste arquivo com o das duas cópias: se você
// mudar uma vírgula aqui, tem de recopiar nos dois nodes.
//
// Por isso:
//   - Nada de require, import ou API só do Node. Só JavaScript comum, que roda igual no Node e no Code node.
//   - Nenhum número de regra escrito aqui (teto, 14 dias, 0,90, 1,10, R$ 300, escalas, durações, faixa de 45% a
//     55%). Todos entram pelo parâmetro cfg, que no n8n vem do node 00_config e no runner vem de config.js.
//   - Nenhum telefone, token ou chave. O repositório é público.
//   - Tudo fica dentro de uma função que devolve o objeto Veredito, para não vazar nomes soltos no Code node.
//   - A ÚLTIMA LINHA publica o objeto para o Node só quando "module" existe. No Code node ela não faz nada.
//     Não apague essa linha e não ponha nada depois dela.

const Veredito = (function () {
  const COR = { VERDE: '🟢', AMARELO: '🟡', VERMELHO: '🔴' };

  function numero(x) {
    return x === null || x === undefined || x === '' ? null : Number(x);
  }

  // ---------------------------------------------------------------- 4.2 normalização
  // Devolve o preço total para os adultos da viagem, o preço por pessoa e a regra aplicada (sempre preenchida).
  function normalizar(precoBruto, fonte, cfg) {
    const bruto = numero(precoBruto);
    if (fonte === 'aviasales_dates') {
      const total = bruto === null ? null : bruto * cfg.adultos;
      return { preco_total: total, preco_pp: bruto, regra_normalizacao: 'aviasales_x' + cfg.adultos + '_adultos' };
    }
    // SerpApi: premissa da 4.2, o price com adults = cfg.adultos já é o total.
    return {
      preco_total: bruto,
      preco_pp: bruto === null ? null : bruto / cfg.adultos,
      regra_normalizacao: 'nenhuma',
    };
  }

  // ---------------------------------------------------------------- 4.1 sanidade
  // oferta: { perna, preco_total, moeda, data_ida, noites }
  // ctx:    { adultos_busca, min_valido_rota_perna }  (min = menor preco_total válido já visto na rota e na perna)
  // Devolve { valido, motivo_invalido }. Nunca apaga nada: quem grava usa isto para marcar a linha.
  function sanidade(oferta, ctx, cfg) {
    const preco = numero(oferta.preco_total);
    const perna = oferta.perna || 'rt';
    const motivo = (m) => ({ valido: false, motivo_invalido: m });

    if (preco === null || !(preco > 0)) return motivo('preco_zero');
    if ((oferta.moeda || '') !== cfg.moeda) return motivo('moeda_errada');
    if (numero(ctx && ctx.adultos_busca) !== cfg.adultos) return motivo('passageiros_errados');

    // Só estas duas dependem de existir um mínimo válido na rota e na perna (4.1, v9).
    const min = numero(ctx && ctx.min_valido_rota_perna);
    if (min !== null && min > 0) {
      const [baixo, alto] = cfg.faixa_suspeito_pp;
      if (preco >= baixo * min && preco <= alto * min) return motivo('preco_suspeito_pp');
      if (preco < baixo * min) return motivo('preco_implausivel');
    }

    const d = oferta.data_ida || '';
    if (perna === 'rt') {
      const j = cfg.janelas.rt;
      if (d < j.ida_de || d > j.ida_ate) return motivo('data_fora_janela');
      const n = numero(oferta.noites);
      if (n === null || n < j.noites_min || n > j.noites_max) return motivo('noites_fora_janela');
    } else {
      const j = cfg.janelas[perna];
      if (!j || d < j.de || d > j.ate) return motivo('data_fora_janela');
    }
    return { valido: true, motivo_invalido: null };
  }

  // ---------------------------------------------------------------- 4.3 qualidade
  // escalas e duracao_min são o MAIOR valor entre as pernas da oferta (o normalizador grava assim).
  // Devolve { passa, motivos[] }. Bagagem só reprova quando está provadamente excluída.
  function qualidade(oferta, cfg) {
    const motivos = [];
    if (oferta.bagagem_despachada === 'nao_incluida') motivos.push('bagagem_paga');
    const esc = numero(oferta.escalas);
    if (esc !== null && esc > cfg.max_escalas_por_perna) motivos.push('escalas');
    const dur = numero(oferta.duracao_min);
    if (dur !== null && dur > cfg.duracao_max_perna_min) motivos.push('duracao');
    const esp = numero(oferta.espera_conexao_min);
    if (oferta.pernoite_conexao === true || (esp !== null && esp > cfg.espera_max_conexao_min)) motivos.push('espera_conexao');
    return { passa: motivos.length === 0, motivos };
  }

  // ---------------------------------------------------------------- 6 e 6.1 veredito
  // oferta: { perna, valido, confirmada, bilhetes, preco_total, nivel_google, bagagem_despachada, ...qualidade }
  // ref:    { min_hist_anterior, media_7d, dias_de_historico, tem_comparacao_bilhete_unico }
  // Devolve { elegivel, cor, rotulos[], forte_candidato, novo_minimo, motivos_fora }
  function rotuloHistorico(dias, cfg) {
    return 'histórico insuficiente (' + dias + ' de ' + cfg.dias_minimos_historico + ' dias)';
  }
  function rotuloForte(dias, cfg) {
    return 'forte candidato (histórico insuficiente: ' + dias + ' de ' + cfg.dias_minimos_historico + ' dias)';
  }

  function avaliar(oferta, ref, cfg) {
    const fora = (motivos) => ({ elegivel: false, cor: null, rotulos: [], forte_candidato: false, novo_minimo: false, motivos_fora: motivos });
    if (oferta.valido === false) return fora(['invalida']);
    if ((oferta.perna || 'rt') !== 'rt') return fora(['perna_so_ida']);
    const q = qualidade(oferta, cfg);
    if (!q.passa) return fora(q.motivos);

    const preco = numero(oferta.preco_total);
    const min = numero(ref.min_hist_anterior);
    const media = numero(ref.media_7d);
    const dias = numero(ref.dias_de_historico) || 0;
    const confirmada = oferta.confirmada === true;
    const doisBilhetes = numero(oferta.bilhetes) === 2;
    const comparacaoOk = !doisBilhetes || ref.tem_comparacao_bilhete_unico === true;
    const novoMinimo = min !== null && preco < min;
    const base = { elegivel: true, novo_minimo: novoMinimo, motivos_fora: [] };

    // 🔴 primeiro: o teto é barreira dura, e caro demais contra a média vence qualquer outra condição.
    if (preco > cfg.teto_total || (media !== null && preco >= media * cfg.fator_caro)) {
      return Object.assign(base, { cor: COR.VERMELHO, rotulos: [], forte_candidato: false });
    }

    const historicoOk = dias >= cfg.dias_minimos_historico;
    const abaixo = novoMinimo || (media !== null && preco <= media * cfg.fator_abaixo_media) || oferta.nivel_google === 'low';
    if (confirmada && historicoOk && abaixo && comparacaoOk) {
      return Object.assign(base, { cor: COR.VERDE, rotulos: [], forte_candidato: false });
    }

    const bagagemRotulo = oferta.bagagem_despachada === 'nao_informada' ? ['bagagem não confirmada'] : [];

    // 6.1: destaque nos primeiros dias. Substitui os rótulos de ordem 1 a 3.
    const forte = !historicoOk && confirmada && preco <= cfg.teto_total && oferta.nivel_google === 'low' && comparacaoOk;
    if (forte) {
      return Object.assign(base, { cor: COR.AMARELO, rotulos: [rotuloForte(dias, cfg)].concat(bagagemRotulo), forte_candidato: true });
    }

    // 6: todos os rótulos que se aplicam, nesta ordem fixa. Por último, o de 5.6 (v10): 2 bilhetes sem bilhete único
    // para comparar nem na mesma rota nem em GRU⇄FCO.
    const rotulos = [];
    if (!confirmada) rotulos.push('a confirmar');
    if (!historicoOk) rotulos.push(rotuloHistorico(dias, cfg));
    else if (min === null && media === null) rotulos.push('sem referência');
    const semComparacao = comparacaoOk ? [] : ['sem bilhete único para comparar'];
    return Object.assign(base, { cor: COR.AMARELO, rotulos: rotulos.concat(bagagemRotulo, semComparacao), forte_candidato: false });
  }

  // ---------------------------------------------------------------- 5.6 perseguir 2 bilhetes
  // Só vale gastar as 2 buscas quando a oferta de 2 bilhetes é a campeã do dia e economiza o mínimo configurado
  // contra o melhor bilhete único do mesmo período.
  function devePerseguirDoisBilhetes(ofertaDois, melhorUnico, ehCampea, cfg) {
    if (!ehCampea || numero(ofertaDois.bilhetes) !== 2) return { perseguir: false, economia: null };
    const unico = numero(melhorUnico && melhorUnico.preco_total);
    if (unico === null) return { perseguir: false, economia: null };
    const economia = unico - numero(ofertaDois.preco_total);
    return { perseguir: economia >= cfg.min_economia_2_bilhetes, economia };
  }

  return { COR, normalizar, sanidade, qualidade, avaliar, devePerseguirDoisBilhetes };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Veredito;
