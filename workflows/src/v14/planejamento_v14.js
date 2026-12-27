// v14/planejamento_v14.js — corpo do 03_planejar_slot do W1 na v14: traduz o plano do dia (Ancoras.planoDoDia) para
// o pedido da hora, no mesmo formato que o 05a/06a da v13 já entendem ({ serpapi, motivo, aviasales, pulados, ptax }).
// Depende de Periodo (periodo.js), Ancoras (ancoras.js) e AlvoDetalhe (alvo_detalhe.js), colados antes no mesmo node. Sem require.

const PlanejamentoV14 = (function () {
  const { soma, diasEntre } = Periodo;

  // 5.4: a perna que voltou truncada é pedida em metades, uma por dia, até o intervalo inteiro caber.
  function intervaloDoDia(de, ate, truncada, hoje) {
    if (!truncada) return { de, ate };
    const metade = Math.floor((diasEntre(de, ate) + 1) / 2);
    // A mesma perna volta a cada 5 dias (número ímpar), então o dia par ou ímpar alterna as metades.
    return Math.floor(Date.parse(hoje) / 86400000) % 2 === 0 ? { de, ate: soma(de, metade - 1) } : { de: soma(de, metade), ate };
  }

  // 13.5: as chamadas do Aviasales da hora. As do mês seguinte só entram se o período tiver volta nele, e só em
  // algumas horas do dia, para o total do mês ficar abaixo do aviso de cota.
  function chamadasAviasales(hora, range, cfg) {
    const pedido = (c, mes, mesVolta) => Object.assign({ fonte: 'aviasales_dates', modo: 'varredura', origem: c.origem, destino: c.destino,
      ida_e_volta: c.ida_e_volta, departure_at: mes }, mesVolta ? { return_at: mesVolta } : {});
    const fixas = cfg.aviasales_chamadas.map((c) => pedido(c, cfg.aviasales_mes));
    const x = cfg.aviasales_mes_extra;
    if (!x || x.horas.indexOf(hora) < 0 || Periodo.voltas(range).ate.slice(0, 7) < x.mes) return fixas;
    return fixas.concat([pedido({ origem: 'GRU', destino: 'FCO', ida_e_volta: true }, cfg.aviasales_mes, x.mes)],
      x.aeroportos_volta.map((a) => pedido({ origem: a, destino: 'GRU', ida_e_volta: false }, x.mes)));
  }

  function calendario(b, cfg) {
    const [origem, destino] = b.rota === 'GRU⇄FCO' ? ['GRU', 'FCO'] : b.rota.split('→');
    const extra = b.type === 1 ? { round_trip_days: b.round_trip_days } : {};
    const requisicao = Object.assign({ engine: 'google_flights_calendar', type: String(b.type), departure_id: origem, arrival_id: destino,
      date_range_start: b.de, date_range_end: b.ate }, extra, cfg.serpapi_fixos);
    return { fonte: 'serpapi_calendar', modo: 'calendario', engine: 'google_flights_calendar', type: b.type, rota: b.rota,
      perna: b.type === 1 ? 'rt' : b.perna, intervalo: { de: b.de, ate: b.ate }, intervalo_pedido: '[' + b.de + ',' + b.ate + ']',
      round_trip_days: b.round_trip_days, requisicao };
  }

  // Volta pelo Sul: type=3 (multi-city), um bilhete só. GRU⇄FCO: type=1.
  function detalhe(a, cfg) {
    const rt = a.rota === 'GRU⇄FCO';
    const volta = rt ? 'FCO' : a.rota.split(' / ')[1].split('→')[0];
    const requisicao = rt
      ? Object.assign({ engine: 'google_flights', type: '1', departure_id: 'GRU', arrival_id: 'FCO', outbound_date: a.data_ida, return_date: a.data_volta }, cfg.serpapi_fixos)
      : Object.assign({ engine: 'google_flights', type: '3', multi_city_json: JSON.stringify([
        { departure_id: 'GRU', arrival_id: 'FCO', date: a.data_ida }, { departure_id: volta, arrival_id: 'GRU', date: a.data_volta }]) }, cfg.serpapi_fixos);
    return { fonte: 'serpapi_flights', modo: 'detalhe', engine: 'google_flights', type: rt ? 1 : 3, rota: a.rota, perna: 'rt',
      data_ida: a.data_ida, data_volta: a.data_volta, noites: a.noites, bilhetes: 1, requisicao };
  }

  // e: { data, hora, dow, agora, cota (Cota.estado), range (o período salvo), promovidas, calendario_00h, detalhes_recentes,
  //      ultimos_calendarios: { [duração]: ISO }, pernas_truncadas: { [rota]: bool },
  //      cota_fontes: { travelpayouts: { travado }, bcb: { travado } }, tem_cambio_hoje }
  function planejar(e, cfg) {
    const travado = (p) => !!(e.cota_fontes && e.cota_fontes[p] && e.cota_fontes[p].travado === true);
    const range = Periodo.salvo(e.range, cfg);
    const aviasales = e.hora % cfg.intervalo_aviasales_horas === 0 && !travado('travelpayouts') ? chamadasAviasales(Number(e.hora), range, cfg) : [];
    const ptax = e.tem_cambio_hoje !== true && !travado('bcb');
    const sai = (serpapi, motivo, pulados) => ({ serpapi, motivo, aviasales, ptax, pulados: pulados || [] });

    if (!e.cota || typeof e.cota.travado !== 'boolean') return sai(null, 'cota_desconhecida');
    if (e.cota.travado) return sai(null, 'trava');

    const plano = Ancoras.planoDoDia(e.data, Number(e.dow), range, e.promovidas || [], cfg, e.ultimos_calendarios);
    const b = plano.buscas.find((x) => x.hora === Number(e.hora));
    if (!b) return sai(null, 'sem_slot_serpapi');
    if (b.perna) Object.assign(b, intervaloDoDia(b.de, b.ate, (e.pernas_truncadas || {})[b.rota] === true, e.data));
    if (b.modo === 'calendario') return sai(calendario(b, cfg), plano.tipo + ': ' + b.motivo);

    let alvo = b.rota ? { rota: b.rota, data_ida: b.data_ida, data_volta: b.data_volta, noites: b.noites } : null;
    if (!alvo) {
      // 06:00 sem âncora promovida: reconfirma a âncora de GRU⇄FCO mais barata do calendário das 00:00.
      const anc = Ancoras.ancorasDoRange(range, cfg);
      const c = (e.calendario_00h || []).filter((o) => anc.datas.indexOf(o.data_ida) >= 0 && Number(o.noites) === anc.noites && o.valido !== false)
        .sort((x, y) => Number(x.preco_total) - Number(y.preco_total))[0];
      if (!c) return sai(null, 'sem_ancora_no_calendario');
      alvo = { rota: 'GRU⇄FCO', data_ida: c.data_ida, data_volta: soma(c.data_ida, Number(c.noites)), noites: Number(c.noites) };
    }
    // Decisão 47 continua: combinação que voltou sem_tarifa há pouco não gasta a busca.
    const esc = AlvoDetalhe.escolher([alvo], e.detalhes_recentes || [], e.agora || new Date().toISOString(), cfg, { sem_repetir_ok: false });
    if (!esc.alvo) return sai(null, 'ancora_bloqueada_sem_tarifa', esc.pulados);
    return sai(detalhe(alvo, cfg), plano.tipo + ': ' + b.motivo, esc.pulados);
  }

  return { planejar, calendario, detalhe, chamadasAviasales };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PlanejamentoV14;
