// v14/ancoras.js — âncoras, plano diário das 6 buscas de voo e varredura de domingo (item 10 e seção 13.5).
// Depende de Periodo (periodo.js), colado antes no mesmo node.
//
// Decisão de 27/12/2026: os voos usam 6 buscas por dia (00:00 a 05:00) e a das 06:00 fica livre para a pesquisa de
// hotéis. 6 de voo + 1 de hotel = 7 × 31 = 217 no mês, abaixo da trava de 225.
// Segunda a sábado:
//   00:00 calendário GRU⇄FCO na duração principal
//   01:00 dia sim, dia não, calendário de outra duração do período; nos demais, uma perna de só ida (somas de 2 bilhetes)
//   02:00–05:00 detalhe das âncoras: uma data por dia, as 4 rotas de volta (Sul em type=3, bilhete único)
// Domingo (só calendário): 00:00 a duração principal, 01:00–03:00 até 3 outras durações, 04:00 a ida e 05:00 a volta
//   por FCO. Vaga que sobrar vai para as voltas por NAP, BRI e BDS.
// A soma de 2 bilhetes precisa da ida e da volta com até 48 h entre elas. Por isso a perna da semana segue esta ordem:
//   segunda ou terça uma volta pelo Sul (casa com a ida de domingo), quarta ou quinta a ida, sexta ou sábado outra volta.
// A vez é da duração com o calendário mais antigo (nunca buscada primeiro); no empate, a mais próxima da principal.
// Com âncora promovida, ela fica com a vez de sexta ou sábado. Com uma duração só, a vez é sempre de um detalhe.

const Ancoras = (function () {
  const DIA = 86400000;
  const { soma, diasEntre } = Periodo;
  const SUL = ['NAP', 'BRI', 'BDS'];

  // Âncoras do período: início, meio e fim da saída × duração principal × 4 rotas. O banco faz a mesma conta em
  // voos.ancoras_do_periodo.
  function ancorasDoRange(range, cfg) {
    const n = diasEntre(range.ida_de, range.ida_ate);
    const datas = Array.from(new Set([range.ida_de, soma(range.ida_de, Math.floor(n / 2)), range.ida_ate]));
    const noites = range.dias_principal;
    const out = [];
    for (const d of datas) for (const rota of cfg.rotas) out.push({ rota, data_ida: d, noites, tipo: 'fixa' });
    return { datas, noites, ancoras: out };
  }

  // ultimos: { [duração]: ISO do último calendário antes de hoje }. O dia de hoje fica de fora para a fila não mudar
  // entre uma hora e outra do mesmo domingo.
  function filaDeDuracoes(range, ultimos) {
    const quando = (d) => { const t = Date.parse((ultimos || {})[d]); return isNaN(t) ? 0 : t; };
    const perto = (d) => Math.abs(d - range.dias_principal);
    return Periodo.duracoes(range).filter((d) => d !== range.dias_principal)
      .sort((a, b) => quando(a) - quando(b) || perto(a) - perto(b) || a - b);
  }

  // ---------------------------------------------------------------- plano do dia
  // hoje: 'AAAA-MM-DD' (SP); diaSemana: 0..6; promovidas: [{ rota, data_ida, noites }] dentro do período
  function planoDoDia(hoje, diaSemana, range, promovidas, cfg, ultimos) {
    const { datas, noites } = ancorasDoRange(range, cfg);
    const seq = Math.floor(Date.parse(hoje) / DIA);
    const outras = filaDeDuracoes(range, ultimos);
    const volta = Periodo.voltas(range);
    const buscas = [];
    const cal = (hora, tipo, extra) => buscas.push(Object.assign({ hora, fonte: 'serpapi_calendar', modo: 'calendario', type: tipo }, extra));
    const calDuracao = (hora, d, motivo) => cal(hora, 1, { rota: 'GRU⇄FCO', round_trip_days: d, de: range.ida_de, ate: range.ida_ate, motivo });
    const calPerna = (hora, aeroporto, motivo) => cal(hora, 2, aeroporto === 'GRU'
      ? { rota: 'GRU→FCO', perna: 'ida', de: range.ida_de, ate: range.ida_ate, motivo }
      : { rota: aeroporto + '→GRU', perna: 'volta', de: volta.de, ate: volta.ate, motivo });
    const det = (hora, a, motivo) => buscas.push({ hora, fonte: 'serpapi_flights', modo: 'detalhe', type: a.rota === 'GRU⇄FCO' ? 1 : 3,
      rota: a.rota, data_ida: a.data_ida, data_volta: soma(a.data_ida, a.noites), noites: a.noites, motivo });

    if (diaSemana === cfg.dia_varredura_semanal) {
      const motivo = 'varredura semanal';
      calDuracao(0, noites, motivo);
      const vagas = [1, 2, 3];
      outras.slice(0, cfg.varredura_outras_duracoes).forEach((d) => calDuracao(vagas.shift(), d, motivo));
      for (const a of SUL) if (vagas.length) calPerna(vagas.shift(), a, motivo);
      calPerna(4, 'GRU', motivo);
      calPerna(5, 'FCO', motivo);
      return { tipo: 'varredura_semanal', buscas: buscas.slice(0, cfg.serpapi_buscas_dia) };
    }

    calDuracao(0, noites, 'vitrine diária das âncoras');
    if (seq % 2 === 0) {
      // Duas voltas pelo Sul por semana, em rodízio; a ida no meio da semana.
      const vez = 2 * Math.floor(seq / 7) + (diaSemana >= 5 ? 1 : 0);
      calPerna(1, diaSemana === 3 || diaSemana === 4 ? 'GRU' : SUL[vez % SUL.length], 'perna para 2 bilhetes (rodízio)');
    } else {
      const promo = (promovidas || [])[Math.floor(seq / 7) % Math.max(1, (promovidas || []).length)];
      if (promo && (!outras.length || diaSemana >= 5)) det(1, promo, 'âncora promovida');
      else if (outras.length) calDuracao(1, outras[0], 'viagem de ' + outras[0] + ' dias (dia sim, dia não)');
      else buscas.push({ hora: 1, fonte: 'serpapi_flights', modo: 'detalhe', alvo: 'ancora_mais_barata_da_madrugada', motivo: 'reconfirma a mais barata' });
    }
    const dataDoDia = datas[seq % datas.length];
    cfg.rotas.forEach((rota, i) => det(2 + i, { rota, data_ida: dataDoDia, noites }, 'âncora do dia'));
    return { tipo: 'diario', buscas: buscas.slice(0, cfg.serpapi_buscas_dia), data_ancora_do_dia: dataDoDia };
  }

  // Quanto o rodízio leva para renovar todas as outras durações, na semana de 1 domingo e 6 dias comuns.
  function estimativaRodizio(range, cfg) {
    const outras = Periodo.duracoes(range).length - 1;
    const porSemana = cfg.varredura_outras_duracoes + 3;
    return { outras, por_semana: porSemana, dias: Math.ceil(7 * outras / porSemana), buscas_dia: cfg.serpapi_buscas_dia };
  }

  // ---------------------------------------------------------------- promoção
  // mapa: [{ data_ida, noites, rota, preco_total, eh_ancora }]; refAncora: { [rota]: menor preço nas âncoras }
  function sugerirPromocao(mapa, refAncora, ativasPromovidas, range, cfg) {
    if (ativasPromovidas >= cfg.max_ancoras_promovidas) return [];
    return mapa
      .filter((c) => !c.eh_ancora && c.data_ida >= range.ida_de && c.data_ida <= range.ida_ate &&
        c.noites >= range.noites_min && c.noites <= range.noites_max && refAncora[c.rota] &&
        Number(c.preco_total) <= refAncora[c.rota] * (1 - cfg.promover_se_mais_barato_pct))
      .sort((a, b) => a.preco_total - b.preco_total)
      .slice(0, cfg.max_ancoras_promovidas - ativasPromovidas)
      .map((c) => ({ rota: c.rota, data_ida: c.data_ida, noites: c.noites, tipo: 'promovida',
        motivo: 'mapa de calor ' + Math.round(100 * (1 - c.preco_total / refAncora[c.rota])) + '% abaixo da âncora; histórico começa do zero' }));
  }

  // Cota do mês com o plano: buscas por dia × dias restantes.
  function cabeNaCota(cfg, diasNoMes) {
    const total = cfg.serpapi_buscas_dia * diasNoMes;
    return { total, limite: cfg.cota_limite_mes, pct: Math.round(1000 * total / cfg.cota_limite_mes) / 10, cabe: total <= cfg.cota_trava };
  }

  return { ancorasDoRange, filaDeDuracoes, planoDoDia, estimativaRodizio, sugerirPromocao, cabeNaCota };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Ancoras;
