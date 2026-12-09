// planejamento.js — corpo do node 03_planejar_slot (W1): decide, para a hora atual, qual busca SerpApi fazer (ou
// nenhuma) e quais chamadas do Aviasales. Cobre a trava de cota lida antes de tudo (5.1), os 7 slots (5.2), o slot
// adaptativo das 01:00 que só confirma bilhete único (5.3), as metades depois de truncamento (5.4) e a confirmação de
// 2 bilhetes nos slots das 09:00 e 15:00 (5.6). Não chama nada: só devolve os pedidos.

const Planejamento = (function () {
  function diaDoMes(data) { return Number(String(data).slice(8, 10)); }
  const par = (data) => diaDoMes(data) % 2 === 0;
  function somaDias(data, n) {
    const [y, m, d] = data.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
  }
  function diasEntre(a, b) {
    const [ya, ma, da] = a.split('-').map(Number);
    const [yb, mb, db] = b.split('-').map(Number);
    return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
  }

  // 5.4: depois de truncamento, a primeira metade do intervalo nas noites de dia par, a segunda nas de dia ímpar.
  function intervaloDoDia(de, ate, truncado, data) {
    if (!truncado) return { de, ate };
    const total = diasEntre(de, ate) + 1;
    const metade = Math.floor(total / 2);
    return par(data) ? { de, ate: somaDias(de, metade - 1) } : { de: somaDias(de, metade), ate };
  }

  function calendario(type, rota, perna, origem, destino, intervalo, extra, cfg) {
    // 5.8: o intervalo vai em date_range_start/date_range_end; round_trip_days só existe em type=1 (vem em extra).
    const requisicao = Object.assign({ engine: 'google_flights_calendar', type: String(type), departure_id: origem, arrival_id: destino,
      date_range_start: intervalo.de, date_range_end: intervalo.ate }, extra || {}, cfg.serpapi_fixos);
    return { fonte: 'serpapi_calendar', modo: 'calendario', engine: 'google_flights_calendar', type, rota, perna,
      intervalo: intervalo, intervalo_pedido: '[' + intervalo.de + ',' + intervalo.ate + ']',
      round_trip_days: extra && extra.round_trip_days, requisicao };
  }

  function detalheUnico(alvo, cfg) {
    const rt = alvo.rota === 'GRU⇄FCO';
    const volta = rt ? 'FCO' : alvo.rota.split('/ ')[1].split('→')[0];
    const requisicao = rt
      ? Object.assign({ engine: 'google_flights', type: '1', departure_id: 'GRU', arrival_id: 'FCO', outbound_date: alvo.data_ida, return_date: alvo.data_volta }, cfg.serpapi_fixos)
      : Object.assign({ engine: 'google_flights', type: '3', multi_city_json: JSON.stringify([
        { departure_id: 'GRU', arrival_id: 'FCO', date: alvo.data_ida }, { departure_id: volta, arrival_id: 'GRU', date: alvo.data_volta }]) }, cfg.serpapi_fixos);
    return { fonte: 'serpapi_flights', modo: 'detalhe', engine: 'google_flights', type: rt ? 1 : 3, rota: alvo.rota, perna: 'rt',
      data_ida: alvo.data_ida, data_volta: alvo.data_volta, noites: alvo.noites, bilhetes: 1, requisicao };
  }

  function detalhePerna(oferta2, qual, cfg) {
    const ehIda = qual === 'ida';
    const volta = oferta2.rota === 'GRU⇄FCO' ? 'FCO' : oferta2.rota.split('/ ')[1].split('→')[0];
    const origem = ehIda ? 'GRU' : volta;
    const destino = ehIda ? 'FCO' : 'GRU';
    const data = ehIda ? oferta2.data_ida : oferta2.data_volta;
    return { fonte: 'serpapi_flights', modo: 'detalhe', engine: 'google_flights', type: 2, rota: origem + '→' + destino, perna: qual,
      data_ida: data, para_dois_bilhetes: { rota: oferta2.rota, data_ida: oferta2.data_ida, noites: oferta2.noites },
      requisicao: Object.assign({ engine: 'google_flights', type: '2', departure_id: origem, arrival_id: destino, outbound_date: data }, cfg.serpapi_fixos) };
  }

  // entrada: { data, hora, agora (ISO), detalhes_recentes (decisões 47 e 49), cota: Cota.estado(...), dias_historico_rt, min_hist_anterior_rt, calendario_00h: [ofertas rt de 1 bilhete],
  //            campea_2b: { oferta, perseguir } | null, alvo_manha, fila_detalhe: [alvos], pernas_truncadas: { rota: bool } }
  function planejar(e, cfg) {
    const h = cfg.horas_slots;
    const aviasales = e.hora % cfg.intervalo_aviasales_horas === 0
      ? cfg.aviasales_chamadas.map((c) => ({ fonte: 'aviasales_dates', modo: 'varredura', origem: c.origem, destino: c.destino,
        ida_e_volta: c.ida_e_volta, departure_at: cfg.aviasales_mes }))
      : [];
    const sai = (serpapi, motivo, pulados) => ({ serpapi, motivo, aviasales, pulados: pulados || [] });
    // Decisões 47 e 49: o alvo do detalhe passa pelo AlvoDetalhe (colado antes deste módulo no 03_planejar_slot).
    // No Node (runner), o test.js publica AlvoDetalhe como global. Sem ele, o planejamento não escolhe alvo às cegas.
    if (typeof AlvoDetalhe === 'undefined') throw new Error('planejamento.js: AlvoDetalhe (alvo_detalhe.js) não foi colado antes');
    const AD = AlvoDetalhe;
    const agora = e.agora || new Date().toISOString();
    const escolher = (cands, semRepetirOk) => AD.escolher(cands, e.detalhes_recentes || [], agora, cfg, { sem_repetir_ok: semRepetirOk });

    // 5.1 (v11): a cota é lida antes de planejar o slot (Account API, ou a contagem própria como plano B) e chega
    // pronta em e.cota (Cota.estado). Sem estado de cota, nenhuma busca SerpApi: na dúvida, não gasta.
    if (!e.cota || typeof e.cota.travado !== 'boolean') return sai(null, 'cota_desconhecida');
    if (e.cota.travado) return sai(null, 'trava');

    const jr = cfg.janelas.rt;
    const jv = cfg.janelas.volta;
    const truncada = (rota) => !!(e.pernas_truncadas && e.pernas_truncadas[rota]);

    switch (e.hora) {
      case h.cal_rt_10:
        return sai(calendario(1, 'GRU⇄FCO', 'rt', 'GRU', 'FCO', { de: jr.ida_de, ate: jr.ida_ate }, { round_trip_days: cfg.round_trip_days.base }, cfg), 'calendario_rt_10');
      case h.adaptativo: {
        // 5.3: vira detalhe se o calendário das 00:00 achou preço abaixo do mínimo anterior, ou, nos primeiros dias,
        // qualquer preço dentro do teto. SÓ bilhete único: a campeã de 2 bilhetes viria das pernas da noite anterior.
        const cal = (e.calendario_00h || []).filter((o) => Number(o.bilhetes || 1) === 1 && o.valido !== false);
        const min = e.min_hist_anterior_rt == null ? null : Number(e.min_hist_anterior_rt);
        const cedo = (Number(e.dias_historico_rt) || 0) < cfg.dias_minimos_historico;
        const qualifica = cal.filter((o) => (min !== null && Number(o.preco_total) < min) || (cedo && Number(o.preco_total) <= cfg.teto_total))
          .sort((a, b) => Number(a.preco_total) - Number(b.preco_total));
        // Decisão 47 vale aqui também: combinação que acabou de voltar sem_tarifa não gasta o slot.
        const esc = escolher(qualifica, false);
        if (esc.alvo) return sai(detalheUnico(esc.alvo, cfg), 'adaptativo_detalhe_unico', esc.pulados);
        const rtd = par(e.data) ? cfg.round_trip_days.par : cfg.round_trip_days.impar;
        return sai(calendario(1, 'GRU⇄FCO', 'rt', 'GRU', 'FCO', { de: jr.ida_de, ate: jr.ida_ate }, { round_trip_days: rtd }, cfg), 'calendario_rt_' + rtd, esc.pulados);
      }
      case h.cal_ida:
        return sai(calendario(2, 'GRU→FCO', 'ida', 'GRU', 'FCO', intervaloDoDia(jr.ida_de, jr.ida_ate, truncada('GRU→FCO'), e.data), null, cfg), 'calendario_ida');
      case h.cal_volta_a:
      case h.cal_volta_b: {
        const lado = e.hora === h.cal_volta_a ? cfg.volta_a : cfg.volta_b;
        const aero = par(e.data) ? lado.par : lado.impar;
        const rota = aero + '→GRU';
        return sai(calendario(2, rota, 'volta', aero, 'GRU', intervaloDoDia(jv.de, jv.ate, truncada(rota), e.data), null, cfg), 'calendario_volta_' + aero);
      }
      case h.detalhe_manha:
      case h.detalhe_tarde: {
        // 5.6: 2 bilhetes só quando é a campeã e economiza o mínimo; ida às 09:00, volta às 15:00.
        if (e.campea_2b && e.campea_2b.perseguir) {
          return sai(detalhePerna(e.campea_2b.oferta, e.hora === h.detalhe_manha ? 'ida' : 'volta', cfg), 'confirma_2_bilhetes');
        }
        // 09:00: o alvo da manhã primeiro, depois a fila; 15:00: a fila. Decisões 47 e 49 tiram quem não pode.
        const cands = (e.hora === h.detalhe_manha ? [e.alvo_manha] : []).concat(e.fila_detalhe || []).filter(Boolean);
        const esc = escolher(cands, true);
        if (esc.alvo) return sai(detalheUnico(esc.alvo, cfg), 'detalhe_unico', esc.pulados);
        return sai(null, cands.length ? 'alvos_bloqueados' : 'sem_alvo', esc.pulados);
      }
      default:
        return sai(null, 'sem_slot_serpapi');
    }
  }

  return { planejar, intervaloDoDia };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Planejamento;
