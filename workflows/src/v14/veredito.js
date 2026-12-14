// v14/veredito.js — veredito 🟢/🟡/🔴 das regras de 14/12/2026 (PLANO-V14.md, itens 1, 2, 3 e 8).
//
// Como o veredito.js da v13: o texto inteiro é colado no topo dos Code nodes que decidem (W1 e W2).
// Nada de require; nenhum número de regra aqui dentro (tudo vem de cfg); nenhum segredo.
// A última linha só exporta quando "module" existe.
//
// Ordem de avaliação, de propósito:
//   1. fora do veredito: inválida, perna de só ida, qualidade (escalas, duração, bagagem paga),
//      aeroporto genérico ou fora de São Paulo
//   2. só histórico: preço com mais de cfg.idade_max_veredito_horas
//   3. 🔴: total > teto OU total > mediana da rota
//   4. 🟢: confirmado por simulação de compra + teto + P25 + 14 dias + regra de bilhete separado
//   5. fase de observação: o 🟢 vira 🟡, salvo confirmado <= cfg.observacao_excecao_total
//   6. 🟡 com todos os motivos que se aplicam, em ordem fixa

const VereditoV14 = (function () {
  const COR = { VERDE: '🟢', AMARELO: '🟡', VERMELHO: '🔴' };
  const AVISO_SEPARADO = '⚠️ bilhetes separados: se um voo atrasar, a outra companhia não tem obrigação de remarcar (risco de perder a conexão sem proteção)';

  function num(x) { return x === null || x === undefined || x === '' ? null : Number(x); }
  function reais(v) { return 'R$ ' + Math.round(v).toLocaleString('pt-BR'); }

  // ---------------------------------------------------------------- estatística (item 1)
  // Percentil com interpolação linear, igual ao percentile_cont do Postgres.
  function percentil(valores, p) {
    const v = valores.map(Number).filter((x) => !isNaN(x)).sort((a, b) => a - b);
    if (!v.length) return null;
    const pos = (v.length - 1) * p;
    const lo = Math.floor(pos), hi = Math.ceil(pos);
    return v[lo] + (v[hi] - v[lo]) * (pos - lo);
  }
  // serie: [{ dia: 'AAAA-MM-DD', preco_min }] — um valor por dia (mínimo diário nas âncoras da rota).
  // hoje: 'AAAA-MM-DD' em São Paulo. O dia de hoje nunca entra (a oferta não se compara consigo mesma).
  function estatisticas(serie, hoje) {
    const dias = {};
    for (const s of serie || []) {
      if (s.dia >= hoje) continue;
      const p = num(s.preco_min);
      if (p === null || !(p > 0)) continue;
      dias[s.dia] = dias[s.dia] === undefined ? p : Math.min(dias[s.dia], p);
    }
    const v = Object.values(dias);
    return {
      mediana: percentil(v, 0.5),
      p25: percentil(v, 0.25),
      minimo: v.length ? Math.min.apply(null, v) : null,
      dias_historico_valido: v.length,
    };
  }

  // ---------------------------------------------------------------- fase (item 8)
  function fase(hojeSP, cfg) {
    return hojeSP <= cfg.fase_observacao_ate ? 'observacao' : 'compra';
  }

  // ---------------------------------------------------------------- qualidade (4.3, mantida)
  function qualidade(o, cfg) {
    const m = [];
    if (o.bagagem_despachada === 'nao_incluida') m.push('bagagem_paga');
    const esc = num(o.escalas);
    if (esc !== null && esc > cfg.max_escalas_por_perna) m.push('escalas');
    const dur = num(o.duracao_min);
    if (dur !== null && dur > cfg.duracao_max_perna_min) m.push('duracao');
    const esp = num(o.espera_conexao_min);
    if (o.pernoite_conexao === true || (esp !== null && esp > cfg.espera_max_conexao_min)) m.push('espera_conexao');
    return m;
  }

  // ---------------------------------------------------------------- aeroportos (item 2)
  function aeroportos(o, cfg) {
    const a = [o.aeroporto_ida_origem, o.aeroporto_ida_destino, o.aeroporto_volta_origem, o.aeroporto_volta_destino];
    if (a.some((x) => !/^[A-Z]{3}$/.test(x || ''))) return 'aeroporto_generico';
    if (cfg.aeroportos_sp.indexOf(o.aeroporto_ida_origem) < 0 || cfg.aeroportos_sp.indexOf(o.aeroporto_volta_destino) < 0) return 'aeroporto_fora_de_sp';
    return null;
  }

  // ---------------------------------------------------------------- confirmação (item 2)
  // Só a simulação de compra conta: 2 passageiros, taxas e bagagem de 23 kg por pessoa.
  function confirmada(c, cfg) {
    return !!c && c.tipo === 'checkout' && num(c.passageiros) === cfg.passageiros_confirmacao &&
      c.inclui_taxas === true && c.bagagem_23kg_pp === true;
  }

  // ---------------------------------------------------------------- bilhete separado (item 3)
  // separado = 2 bilhetes (ida e volta em reservas diferentes) ou autotransferência no retorno internacional.
  function regraSeparado(o, cfg) {
    const separado = num(o.bilhetes) === 2 || o.retorno_separado === true;
    if (!separado) return { separado: false, ok: true, motivos: [] };
    const motivos = [];
    const eco = num(o.economia_vs_unico_pct);
    if (eco === null) motivos.push('bilhete separado sem bilhete único para comparar');
    else if (eco < cfg.separado_economia_min_pct) {
      motivos.push('bilhete separado com economia de ' + Math.round(eco * 100) + '% (mínimo ' + Math.round(cfg.separado_economia_min_pct * 100) + '%)');
    }
    if (o.retorno_separado === true) {
      const con = num(o.conexao_separada_min);
      if (con === null || con < cfg.separado_conexao_min_min) {
        motivos.push('conexão entre bilhetes no retorno abaixo de ' + (cfg.separado_conexao_min_min / 60) + 'h');
      }
    }
    return { separado: true, ok: motivos.length === 0, motivos };
  }

  // ---------------------------------------------------------------- veredito
  // o:   oferta { perna, valido, preco_total, bilhetes, retorno_separado, conexao_separada_min,
  //              economia_vs_unico_pct, aeroporto_*, coletado_em, confirmacao{...}, qualidade... }
  // est: estatisticas() da rota (só âncoras)
  // ctx: { agora: Date ou ISO, hoje: 'AAAA-MM-DD' em SP }
  function avaliar(o, est, ctx, cfg) {
    const saida = (extra) => Object.assign({
      cor: null, so_historico: false, fora: [], motivos: [], avisos: [], fase: fase(ctx.hoje, cfg),
      excecao_observacao: false, idade_horas: null,
    }, extra);

    if (o.valido === false) return saida({ fora: ['invalida'] });
    if ((o.perna || 'rt') !== 'rt') return saida({ fora: ['perna_so_ida'] });
    const q = qualidade(o, cfg);
    if (q.length) return saida({ fora: q });
    const ae = aeroportos(o, cfg);
    if (ae) return saida({ fora: [ae] });

    const agora = new Date(ctx.agora).getTime();
    const idade = (agora - new Date(o.coletado_em).getTime()) / 3600000;
    if (!(idade >= 0) || idade > cfg.idade_max_veredito_horas) {
      return saida({ so_historico: true, idade_horas: isNaN(idade) ? null : Math.round(idade * 10) / 10,
        motivos: ['preço com mais de ' + cfg.idade_max_veredito_horas + 'h: só histórico'] });
    }

    const preco = num(o.preco_total);
    const sep = regraSeparado(o, cfg);
    const avisos = sep.separado ? [AVISO_SEPARADO] : [];
    const base = { idade_horas: Math.round(idade * 10) / 10, avisos };
    const f = fase(ctx.hoje, cfg);

    // 🔴 antes de tudo: teto e mediana
    const med = est ? num(est.mediana) : null;
    if (preco > cfg.teto_total) return saida(Object.assign(base, { cor: COR.VERMELHO, motivos: ['acima do teto de ' + reais(cfg.teto_total)] }));
    if (med !== null && preco > med) return saida(Object.assign(base, { cor: COR.VERMELHO, motivos: ['acima da mediana da rota (' + reais(med) + ')'] }));

    const conf = confirmada(o.confirmacao, cfg);
    const dias = est ? num(est.dias_historico_valido) || 0 : 0;
    const p25 = est ? num(est.p25) : null;
    const historicoOk = dias >= cfg.dias_minimos_historico;
    const abaixoP25 = p25 !== null && preco <= p25;

    // Item 8: na observação, confirmado <= R$ 7.500 vira 🟢 mesmo sem histórico (a regra de separado vale).
    if (f === 'observacao' && conf && sep.ok && preco <= cfg.observacao_excecao_total) {
      return saida(Object.assign(base, { cor: COR.VERDE, excecao_observacao: true,
        motivos: ['fase de observação: exceção de total <= ' + reais(cfg.observacao_excecao_total) + ' confirmado'] }));
    }

    if (conf && historicoOk && abaixoP25 && sep.ok) {
      if (f === 'compra') return saida(Object.assign(base, { cor: COR.VERDE }));
      return saida(Object.assign(base, { cor: COR.AMARELO, motivos: ['fase de observação até ' + cfg.fase_observacao_ate.split('-').reverse().join('/') + ' (máximo 🟡)'] }));
    }

    // 🟡: motivos em ordem fixa
    const m = [];
    if (!conf) m.push('preço não confirmado (falta simular a compra)');
    if (!historicoOk) m.push('histórico insuficiente (' + dias + ' de ' + cfg.dias_minimos_historico + ' dias)');
    else if (!abaixoP25) m.push(p25 === null ? 'sem percentil 25 da rota' : 'acima do percentil 25 da rota (' + reais(p25) + ')');
    for (const x of sep.motivos) m.push(x);
    if (f === 'observacao') m.push('fase de observação até ' + cfg.fase_observacao_ate.split('-').reverse().join('/') + ' (máximo 🟡)');
    return saida(Object.assign(base, { cor: COR.AMARELO, motivos: m }));
  }

  return { COR, AVISO_SEPARADO, percentil, estatisticas, fase, qualidade, aeroportos, confirmada, regraSeparado, avaliar };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = VereditoV14;
