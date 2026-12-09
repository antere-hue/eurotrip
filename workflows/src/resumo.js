// resumo.js — as decisões do W2 sobre o que mandar (7.4): "nada mudou" recomputado das ofertas (sem estado), a
// conferência diária de coletor parado às 7h, a regra de silêncio, a janela de cada resumo e a lista de mensagens.
// Fica fora do veredito.js porque o W1 não usa.

const Resumo = (function () {
  const chave = (o) => [o.rota, o.data_ida, o.data_volta, o.bilhetes, Number(o.preco_total)].join('|');

  // anterior e atual: o top da janela anterior e o da atual, cada item com { rota, data_ida, data_volta, bilhetes,
  // preco_total, forte_candidato }. Forte candidato novo conta como mudança.
  function nadaMudou(anterior, atual) {
    const a = (anterior || []).map(chave).sort();
    const b = (atual || []).map(chave).sort();
    if (a.length !== b.length || a.some((k, i) => k !== b[i])) return false;
    const fortesAntes = (anterior || []).filter((o) => o.forte_candidato).map(chave);
    return !(atual || []).some((o) => o.forte_candidato && fortesAntes.indexOf(chave(o)) < 0);
  }

  // v = linha de voos.v_horas_coletadas_24h. Só na conferência das 7h.
  function coletorParado(v, hora, cfg) {
    if (Number(hora) !== cfg.hora_conferencia_coletor) return false;
    return Number(v.horas_com_busca) < Number(v.horas_esperadas) * cfg.fracao_minima_horas_coletor;
  }

  // 7.4: o que este resumo faz. aviso_vazio_ja_enviado_hoje vem do staticData do W2.
  function decidirEnvio(s) {
    if (!s.buscas_ok_na_janela) return { acao: 'nada', para: null };
    if (!s.total_ofertas) return s.aviso_vazio_ja_enviado_hoje ? { acao: 'nada', para: null } : { acao: 'aviso_vazio', para: 'operacional' };
    if (s.nada_mudou) return { acao: 'linha_curta', para: 'resumo' };
    return { acao: 'completa', para: 'resumo' };
  }

  // 7.2 e CONTEXTO 4.2: a janela de cada resumo, em hora de São Paulo. data = AAAA-MM-DD, hora = hora do disparo.
  // Devolve dias e horas (não instantes): o SQL do W2 converte com "at time zone 'America/Sao_Paulo'", sem supor fuso.
  const RESUMOS = [7, 12, 19];
  function somaDia(data, n) {
    const d = new Date(data + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function janela(data, hora) {
    let h = Number(hora);
    let dia = data;
    // Disparo atrasado (ou fora da hora): vale o último resumo que já deveria ter saído.
    const antes = RESUMOS.filter((r) => r <= h);
    if (antes.length) h = antes[antes.length - 1];
    else { h = 19; dia = somaDia(data, -1); }
    const ontem = somaDia(dia, -1);
    const tab = {
      7: { periodo: 'madrugada', rotulo: '19h→7h', inicio: { data: ontem, hora: 19 }, anterior: { data: ontem, hora: 12 } },
      12: { periodo: 'manhã', rotulo: '7h→12h', inicio: { data: dia, hora: 7 }, anterior: { data: ontem, hora: 19 } },
      19: { periodo: 'tarde', rotulo: '12h→19h', inicio: { data: dia, hora: 12 }, anterior: { data: dia, hora: 7 } },
    }[h];
    return {
      data: dia, hora: h, periodo: tab.periodo, rotulo: tab.rotulo,
      quando: dia.slice(8, 10) + '/' + dia.slice(5, 7) + ' ' + String(h).padStart(2, '0') + ':00',
      inicio: tab.inicio, fim: { data: dia, hora: h }, anterior_inicio: tab.anterior,
    };
  }

  // 7.4: das decisões às mensagens. r = saída do 05_ranking_veredito; ja_avisou_vazio vem do staticData do W2.
  // tipo 'resumo' vai a quem tem recebe_resumo; 'operacional' a quem tem recebe_operacional (07_ler_destinatarios).
  function mensagens(r, ja_avisou_vazio) {
    const d = decidirEnvio({
      buscas_ok_na_janela: r.buscas_ok > 0, total_ofertas: r.total_ofertas,
      aviso_vazio_ja_enviado_hoje: ja_avisou_vazio === true, nada_mudou: r.nada_mudou === true,
    });
    const lista = [];
    if (d.acao === 'completa') lista.push({ tipo: 'resumo', texto: r.texto });
    if (d.acao === 'linha_curta') lista.push({ tipo: 'resumo', texto: r.linha_curta });
    if (d.acao === 'aviso_vazio') lista.push({ tipo: 'operacional', texto: r.aviso_vazio });
    if (r.coletor_parado) lista.push({ tipo: 'operacional', texto: r.aviso_coletor });
    return { acao: d.acao, mensagens: lista.map((m, i) => Object.assign({ ordem: i + 1 }, m)), marcar_aviso_vazio: d.acao === 'aviso_vazio' };
  }

  return { nadaMudou, coletorParado, decidirEnvio, janela, mensagens };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Resumo;
