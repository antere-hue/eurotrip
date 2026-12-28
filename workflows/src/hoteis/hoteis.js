// hoteis/hoteis.js — a lógica da coleta de hospedagem: datas de cada cidade, vez no rodízio, pedido à SerpApi
// (engine google_hotels) e normalização da resposta. Colado nos Code nodes das duas metades (coleta e página), depois de Periodo e RoteiroDias. Sem require.
//
// O pedido vai em ordem de preço, com nota mínima e cancelamento grátis. O teto da faixa NÃO vai no pedido: a documentação da
// SerpApi não diz se max_price é por noite ou pelo total, e errar isso esconderia hotel bom. O piso vai, porque errar nele
// só traz hotéis a mais. Quem aplica a faixa é a leitura, pela diária: mudar a faixa vale também para o histórico.

const Hoteis = (function () {
  const DIA = 86400000;
  const soma = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * DIA).toISOString().slice(0, 10);
  const diasEntre = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DIA);
  const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

  // A saída de referência: o meio do período. Fixa enquanto o período não muda, para o histórico comparar as mesmas datas.
  const saidaRef = (p) => soma(p.ida_de, Math.floor(diasEntre(p.ida_de, p.ida_ate) / 2));

  // As estadias de uma saída e duração, pelos dois roteiros (RoteiroDias). O check-in já conta o voo noturno. Cidade que
  // aparece mais de uma vez (Roma) vale a primeira estadia, da opção 1. "Dias livres" não tem cidade: fica de fora.
  function estadias(saida, dias, cfg) {
    const achadas = {};
    for (const opcao of [1, 2]) for (const p of RoteiroDias.montar(opcao, dias, saida, 'FCO').paradas) {
      const c = cfg.hoteis.cidades.find((x) => x.cidade === p.cidade || x.parada === p.cidade);
      if (c && Number(p.noites) > 0 && !achadas[c.cidade]) achadas[c.cidade] = { cidade: c.cidade, check_in: p.checkin, check_out: p.checkout, noites: Number(p.noites) };
    }
    return cfg.hoteis.cidades.map((c) => achadas[c.cidade]).filter(Boolean);
  }

  function requisicao(est, faixa, cfg) {
    const h = cfg.hoteis, c = h.cidades.find((x) => x.cidade === est.cidade);
    const r = { engine: 'google_hotels', q: c.consulta, check_in_date: est.check_in, check_out_date: est.check_out,
      adults: h.adultos, currency: h.moeda, hl: 'pt-br', gl: 'br', sort_by: 3, rating: h.nota_busca.codigo, free_cancellation: 'true' };
    if (faixa && Number(faixa.preco_min) > 0) r.min_price = Math.floor(Number(faixa.preco_min));
    return r;
  }

  // e: { cota (Cota.estado), gastas_hoje, estadias, ultimas: { cidade: ISO da última tentativa }, faixas: [linhas] }
  // Um pedido por dia, para a cidade há mais tempo sem busca. Sem retry: a vez perdida volta na rodada seguinte.
  function planejar(e, cfg) {
    if (!e.cota || typeof e.cota.travado !== 'boolean') return { pedido: null, motivo: 'cota_desconhecida' };
    if (e.cota.travado) return { pedido: null, motivo: 'trava' };
    if (Number(e.gastas_hoje) >= cfg.hoteis.buscas_dia) return { pedido: null, motivo: 'ja_buscou_hoje' };
    if (!e.estadias.length) return { pedido: null, motivo: 'sem_estadia' };
    const vez = (x) => (e.ultimas && e.ultimas[x.cidade] ? Date.parse(e.ultimas[x.cidade]) : 0);
    const est = e.estadias.slice().sort((a, b) => vez(a) - vez(b))[0];   // sort estável: no empate, a ordem da configuração
    const faixa = (e.faixas || []).find((f) => f.cidade === est.cidade) || null;
    return { pedido: Object.assign({}, est, { requisicao: requisicao(est, faixa, cfg) }), motivo: 'rodizio' };
  }

  const linkSeguro = (u) => (typeof u === 'string' && /^https?:\/\/[^\s"'<>]+$/i.test(u) && u.length <= 1000 ? u : null);
  const COMPARTILHADO = /\b(hostel|hostels|ostello|albergue|dorm|dormit[oó]rio)\b/i;
  const SEM_RESULTADOS = /hasn['’]t returned any results for this query/i;
  const textoErro = (e) => (typeof e === 'string' ? e : (e && (e.message || e.description)) || JSON.stringify(e));

  // r: a resposta crua (ou { error }). Devolve { status, erro_detalhe, consumiu, hoteis }. Só entra linha com nome e diária.
  function normalizar(r, pedido, cfg) {
    if (!r || typeof r !== 'object') return { status: 'erro', erro_detalhe: 'resposta vazia', hoteis: [] };
    if (r.error) {
      const t = textoErro(r.error);
      return SEM_RESULTADOS.test(t) ? { status: 'sem_tarifa', erro_detalhe: null, hoteis: [] } : { status: 'erro', erro_detalhe: t, hoteis: [] };
    }
    // Quando o Google entende a busca como um hotel só, não há lista: não é resposta para a cidade.
    if (!Array.isArray(r.properties)) return { status: 'erro', erro_detalhe: 'resposta sem a lista de hotéis (properties)', hoteis: [] };
    const vistos = {};
    const hoteis = [];
    for (const p of r.properties) {
      const nome = p && typeof p.name === 'string' ? p.name.trim().slice(0, 200) : '';
      const dia = num(((p || {}).rate_per_night || {}).extracted_lowest);
      const tot = num(((p || {}).total_rate || {}).extracted_lowest);
      const diaria = dia !== null ? dia : (tot !== null ? tot / pedido.noites : null);
      if (!nome || diaria === null) continue;
      const chave = typeof p.property_token === 'string' && p.property_token ? p.property_token.slice(0, 300) : nome.toLowerCase();
      if (vistos[chave]) continue;
      vistos[chave] = true;
      const total = tot !== null ? tot : diaria * pedido.noites;
      let motivo = null;
      if (diaria <= 0 || diaria > cfg.hoteis.preco_max_aceito) motivo = 'preco_implausivel';
      // Total e diária têm de contar a mesma história (folga para taxa cobrada uma vez só).
      else if (total < diaria * pedido.noites * 0.9 || total > diaria * pedido.noites * 1.5) motivo = 'total_nao_bate_com_diaria';
      else if (COMPARTILHADO.test(nome)) motivo = 'hostel';
      const g = p.gps_coordinates || {};
      hoteis.push({ chave, hotel: nome, tipo: typeof p.type === 'string' ? p.type.slice(0, 60) : null,
        classe: num(p.extracted_hotel_class), nota: num(p.overall_rating), avaliacoes: num(p.reviews),
        diaria: Math.round(diaria * 100) / 100, total: Math.round(total * 100) / 100, link: linkSeguro(p.link),
        lat: num(g.latitude), lng: num(g.longitude), valido: motivo === null, motivo_invalido: motivo });
    }
    return { status: hoteis.length ? 'ok' : 'sem_tarifa', erro_detalhe: null, hoteis };
  }

  function distanciaKm(lat, lng, c) {
    if (lat === null || lng === null || lat === undefined || lng === undefined) return null;
    const g = Math.PI / 180, dLat = (Number(lat) - c.lat) * g, dLng = (Number(lng) - c.lng) * g;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(c.lat * g) * Math.cos(Number(lat) * g) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371 * Math.asin(Math.sqrt(a));
  }

  return { soma, diasEntre, saidaRef, estadias, requisicao, planejar, normalizar, distanciaKm, textoErro };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Hoteis;
