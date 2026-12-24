// v14/ancoras.js — range de datas, âncoras, plano diário das 7 buscas e varredura semanal (item 10).
//
// O plano cabe sempre em cfg.serpapi_buscas_dia (7) por dia: 7 × 31 = 217 no mês, abaixo da trava de 225.
// Dia comum (todas as buscas até 06:00, para o resumo das 07:00 ter preço com menos de 6h):
//   00:00 calendário ida e volta GRU⇄FCO, noites da âncora (vitrine das 11+ datas de uma vez)
//   01:00 calendário de só ida, em rodízio: ida GRU→FCO, depois FCO, NAP, BRI e BDS → GRU (somas de 2 bilhetes)
//   02:00–05:00 detalhe das âncoras: uma data de âncora por dia, as 4 rotas de volta (Sul em type=3, bilhete único)
//   06:00 detalhe extra: âncora promovida, se houver; senão a âncora mais barata da madrugada. Dia sim, dia não, o
//         slot é do calendário GRU⇄FCO de cfg.noites_base_extra (15), se estiver no range
// Domingo (varredura semanal do mapa de calor, só calendário): ida e volta nas outras noites do range
// (só as de cfg.noites_varredura, se houver),
// a perna de ida e as 4 voltas. As âncoras não têm detalhe nesse dia.

const Ancoras = (function () {
  const DIA = 86400000;
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const soma = (d, n) => iso(Date.parse(d + 'T00:00:00Z') + n * DIA);
  const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DIA);

  // ---------------------------------------------------------------- range (limites duros)
  // Qualquer pedido fora dos limites é cortado para dentro deles, nunca aceito.
  function limitarRange(pedido, cfg) {
    const L = cfg.limites_duros, p = pedido || {};
    const r = {
      ida_de: p.ida_de && p.ida_de >= L.ida_de && p.ida_de <= L.ida_ate ? p.ida_de : L.ida_de,
      ida_ate: p.ida_ate && p.ida_ate <= L.ida_ate && p.ida_ate >= L.ida_de ? p.ida_ate : L.ida_ate,
      noites_min: Math.max(L.noites_min, Math.min(L.noites_max, Number(p.noites_min) || L.noites_min)),
      noites_max: Math.min(L.noites_max, Math.max(L.noites_min, Number(p.noites_max) || L.noites_max)),
    };
    if (r.ida_de > r.ida_ate) { r.ida_de = L.ida_de; r.ida_ate = L.ida_ate; }
    if (r.noites_min > r.noites_max) { r.noites_min = L.noites_min; r.noites_max = L.noites_max; }
    return r;
  }

  // Âncoras do range: início, meio e fim × noites padrão (ou o meio do range de noites) × 4 rotas.
  function ancorasDoRange(range, cfg) {
    const n = diasEntre(range.ida_de, range.ida_ate);
    const datas = Array.from(new Set([range.ida_de, soma(range.ida_de, Math.floor(n / 2)), range.ida_ate]));
    const noites = cfg.ancora_noites_padrao >= range.noites_min && cfg.ancora_noites_padrao <= range.noites_max
      ? cfg.ancora_noites_padrao : Math.round((range.noites_min + range.noites_max) / 2);
    const out = [];
    for (const d of datas) for (const rota of cfg.rotas) out.push({ rota, data_ida: d, noites, tipo: 'fixa' });
    return { datas, noites, ancoras: out };
  }

  // ---------------------------------------------------------------- plano do dia
  // hoje: 'AAAA-MM-DD' (SP); diaSemana: 0..6; promovidas: [{ rota, data_ida, noites }] dentro do range
  function planoDoDia(hoje, diaSemana, range, promovidas, cfg) {
    const { datas, noites } = ancorasDoRange(range, cfg);
    const seq = Math.floor(Date.parse(hoje) / DIA);
    const buscas = [];
    const cal = (hora, tipo, extra) => buscas.push(Object.assign({ hora, fonte: 'serpapi_calendar', modo: 'calendario', type: tipo }, extra));
    const det = (hora, a, motivo) => buscas.push({ hora, fonte: 'serpapi_flights', modo: 'detalhe', type: a.rota === 'GRU⇄FCO' ? 1 : 3,
      rota: a.rota, data_ida: a.data_ida, data_volta: soma(a.data_ida, a.noites), noites: a.noites, motivo });

    if (diaSemana === cfg.dia_varredura_semanal) {
      const outrasNoites = [];
      for (let k = range.noites_min; k <= range.noites_max; k++) {
        if (k !== noites && (!cfg.noites_varredura || cfg.noites_varredura.indexOf(k) >= 0)) outrasNoites.push(k);
      }
      let h = 0;
      cal(h++, 1, { rota: 'GRU⇄FCO', round_trip_days: noites, de: range.ida_de, ate: range.ida_ate, motivo: 'varredura semanal' });
      for (const k of outrasNoites) cal(h++, 1, { rota: 'GRU⇄FCO', round_trip_days: k, de: range.ida_de, ate: range.ida_ate, motivo: 'varredura semanal' });
      cal(h++, 2, { rota: 'GRU→FCO', perna: 'ida', de: range.ida_de, ate: range.ida_ate, motivo: 'varredura semanal' });
      const voltaDe = soma(range.ida_de, range.noites_min), voltaAte = soma(range.ida_ate, range.noites_max);
      for (const a of ['FCO', 'NAP', 'BRI', 'BDS']) {
        if (buscas.length >= cfg.serpapi_buscas_dia) break;
        cal(h++, 2, { rota: a + '→GRU', perna: 'volta', de: voltaDe, ate: voltaAte, motivo: 'varredura semanal' });
      }
      return { tipo: 'varredura_semanal', buscas: buscas.slice(0, cfg.serpapi_buscas_dia) };
    }

    cal(0, 1, { rota: 'GRU⇄FCO', round_trip_days: noites, de: range.ida_de, ate: range.ida_ate, motivo: 'vitrine diária das âncoras' });
    const pernas = [['GRU→FCO', 'ida'], ['FCO→GRU', 'volta'], ['NAP→GRU', 'volta'], ['BRI→GRU', 'volta'], ['BDS→GRU', 'volta']];
    const [rotaPerna, perna] = pernas[seq % pernas.length];
    cal(1, 2, perna === 'ida'
      ? { rota: rotaPerna, perna, de: range.ida_de, ate: range.ida_ate, motivo: 'perna para 2 bilhetes (rodízio)' }
      : { rota: rotaPerna, perna, de: soma(range.ida_de, range.noites_min), ate: soma(range.ida_ate, range.noites_max), motivo: 'perna para 2 bilhetes (rodízio)' });
    const dataDoDia = datas[seq % datas.length];
    cfg.rotas.forEach((rota, i) => det(2 + i, { rota, data_ida: dataDoDia, noites }, 'âncora do dia'));
    // Viagem mais longa na pesquisa base: reveza o slot das 06:00, sem aumentar as buscas do dia.
    const longa = cfg.noites_base_extra;
    const reveza = longa >= range.noites_min && longa <= range.noites_max && longa !== noites;
    const vez = reveza ? Math.floor(seq / 2) : seq;
    const extra = (promovidas || [])[vez % Math.max(1, (promovidas || []).length)];
    if (reveza && seq % 2 === 1) cal(6, 1, { rota: 'GRU⇄FCO', round_trip_days: longa, de: range.ida_de, ate: range.ida_ate, motivo: 'viagem de ' + longa + ' dias (dia sim, dia não)' });
    else if (extra) det(6, extra, 'âncora promovida');
    else buscas.push({ hora: 6, fonte: 'serpapi_flights', modo: 'detalhe', alvo: 'ancora_mais_barata_da_madrugada', motivo: 'reconfirma a mais barata' });
    return { tipo: 'diario', buscas: buscas.slice(0, cfg.serpapi_buscas_dia), data_ancora_do_dia: dataDoDia };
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

  return { limitarRange, ancorasDoRange, planoDoDia, sugerirPromocao, cabeNaCota };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Ancoras;
