// v14/quando_comprar.js — a aba "Quando comprar" (seção 15): a meta, o dia da semana e a hora da compra, e o que mais mexe no
// preço. Colado no 05_montar_html do W3, depois de Periodo, LinkOferta e PainelV14. Sem require; os números vêm de cfg.
//
// Só conta preço lido na hora (calendário do Google). O Aviasales devolve preço guardado, que fica dias igual: serve para
// achar oferta, não para medir dia nem hora. Cada leitura é comparada com a MESMA saída, duração e rota:
//   dia da semana: contra as leituras de até 3 dias antes e depois, para a tendência do mês não virar "dia bom";
//   hora: contra a leitura da madrugada do mesmo dia.
// A medida é o dia (n = dias), não a oferta: 21 saídas lidas juntas são uma medição só.

const QuandoComprar = (function () {
  const { ddmm, br, soma } = Periodo;
  const esc = PainelV14.esc;
  const reais = (v) => 'R$ ' + Math.round(Number(v)).toLocaleString('pt-BR');
  const pct = (r) => { const x = Math.round((r - 1) * 1000) / 10; return (x > 0 ? '+' : '') + String(x).replace('.', ',') + '%'; };
  const DIAS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

  function resumir(valores) {
    const n = valores.length;
    if (!n) return { n: 0, media: null, erro: null };
    const media = valores.reduce((s, x) => s + x, 0) / n;
    const dp = n > 1 ? Math.sqrt(valores.reduce((s, x) => s + (x - media) * (x - media), 0) / (n - 1)) : null;
    return { n, media, erro: dp === null ? null : dp / Math.sqrt(n) };
  }

  // grupos: [{ nome, valores }]. Devolve { estado, linhas, melhor, faltam }:
  //   'insuficiente' enquanto algum grupo tiver menos medições que o mínimo; 'melhor' quando o mais barato passa do ruído e
  //   da diferença mínima; senão 'sem_diferenca'.
  function comparar(grupos, minimo, q) {
    const linhas = grupos.map((g) => Object.assign({ nome: g.nome }, resumir(g.valores)));
    const menorN = Math.min.apply(null, linhas.map((l) => l.n));
    if (menorN < minimo) return { estado: 'insuficiente', linhas, melhor: null, menor_n: menorN };
    const melhor = linhas.slice().sort((a, b) => a.media - b.media)[0];
    const ganho = 1 - melhor.media;
    const claro = ganho >= q.diferenca_minima && ganho > q.fator_ruido * melhor.erro;
    return { estado: claro ? 'melhor' : 'sem_diferenca', linhas, melhor, menor_n: menorN };
  }
  const semana = (dias, cfg) => comparar(DIAS.map((nome, i) => ({ nome, valores: (dias || []).filter((d) => Number(d.dow) === i + 1).map((d) => Number(d.r)) })),
    cfg.quando_comprar.dias_min_por_dia_da_semana, cfg.quando_comprar);
  const horas = (hs, cfg) => comparar(cfg.termometro_horas.map((h) => ({ nome: h + 'h', valores: (hs || []).filter((x) => Number(x.hora) === h).map((x) => Number(x.r)) })),
    cfg.quando_comprar.medicoes_min_por_hora, cfg.quando_comprar);

  function tabela(c, titulo, minimo) {
    return '<table><tr><th>' + titulo + '</th><th>Contra a referência</th><th>Medições</th></tr>' + c.linhas.map((l) =>
      '<tr><td>' + esc(l.nome) + '</td><td>' + (l.n ? esc(pct(l.media)) : '—') + '</td><td>' + l.n + ' de ' + minimo + '</td></tr>').join('') + '</table>';
  }

  function secaoMeta(d, cfg, agora) {
    const meta = cfg.teto_total, ofertas = d.ofertas || [], dias = d.menor_por_dia || [];
    const o = ofertas[0];
    if (!o) return '<section><h2>Dá para comprar agora?</h2><p class="vazio">Nenhum preço do período nos últimos 7 dias.</p></section>';
    const falta = Number(o.preco_total) - meta, ate = dias.filter((x) => Number(x.menor) <= meta).length;
    const velho = (x) => { const n = Math.floor((Date.parse(agora) - Date.parse(x.coletado_em)) / 86400000); return n >= 1 ? 'visto há ' + n + (n === 1 ? ' dia' : ' dias') : 'visto nas últimas 24h'; };
    const linha = (x) => '<tr><td><b class="' + (Number(x.preco_total) <= meta ? 'abaixo' : 'acima') + '">' + esc(reais(x.preco_total)) + '</b></td><td>' + esc(ddmm(x.data_ida) + ' → ' + ddmm(x.data_volta) + ' · ' + x.noites + ' dias') +
      '<br><small>' + esc(x.rota + ' · ' + (LinkOferta.voo(x) || 'companhia não informada pela fonte') + ' · ' + velho(x)) + '</small></td><td>' +
      LinkOferta.links(x).map((k) => '<a class="abrir" href="' + esc(k.url) + '" rel="noreferrer noopener" target="_blank">' + esc(k.nome) + '</a>').join('') + '</td></tr>';
    return '<section><h2>Dá para comprar agora?</h2><p><b>' + esc(falta <= 0 ? 'Há preço dentro da meta: ' + reais(o.preco_total) + ', ' + reais(-falta) + ' abaixo de ' + reais(meta) + '.'
      : 'Ainda não: o menor preço é ' + reais(o.preco_total) + ', faltam ' + reais(falta) + ' para a meta de ' + reais(meta) + '.') + '</b> ' +
      (falta <= 0 ? 'Simule a compra até a tela de pagamento antes de contar com ele: o preço pode ter mudado e a mala de 23 kg pode não estar incluída.' : '') + '</p>' +
      '<p class="nota">Total para 2. A meta apareceu em ' + ate + ' de ' + dias.length + ' dias com coleta nos últimos ' + cfg.quando_comprar.dias_meta + ' dias.</p>' +
      '<table><tr><th>Preço</th><th>Viagem</th><th></th></tr>' + ofertas.map(linha).join('') + '</table></section>';
  }

  function secaoSemana(d, cfg) {
    const c = semana(d.dias, cfg), min = cfg.quando_comprar.dias_min_por_dia_da_semana;
    const texto = c.estado === 'insuficiente' ? 'Ainda não dá para dizer. O dia com menos medições tem ' + c.menor_n + ' de ' + min + '.'
      : c.estado === 'melhor' ? 'Até aqui, ' + c.melhor.nome + ' saiu mais barato: ' + pct(c.melhor.media) + ', cerca de ' + reais((1 - c.melhor.media) * cfg.teto_total) + ' numa passagem de ' + reais(cfg.teto_total) + '.'
        : 'O dia da semana não fez diferença. Compre no dia em que o preço bater a meta.';
    return '<section><h2>Melhor dia da semana para comprar</h2><p><b>' + esc(texto) + '</b></p>' + tabela(c, 'Dia da compra', min) +
      '<p class="nota">Cada dia é comparado com os 3 dias antes e depois, na mesma saída, duração e rota. Negativo é mais barato.</p></section>';
  }

  function secaoHora(d, cfg) {
    const c = horas(d.horas, cfg), min = cfg.quando_comprar.medicoes_min_por_hora;
    const texto = c.estado === 'insuficiente' ? 'Ainda não dá para dizer. A hora com menos medições tem ' + c.menor_n + ' de ' + min + '.'
      : c.estado === 'melhor' ? 'Até aqui, ' + c.melhor.nome + ' saiu mais barato que a madrugada: ' + pct(c.melhor.media) + '.'
        : 'Nenhuma hora saiu mais barata que a madrugada. Compre na hora em que o preço bater a meta.';
    return '<section><h2>Melhor hora para comprar</h2><p><b>' + esc(texto) + '</b></p>' + tabela(c, 'Hora da compra', min) +
      '<p class="nota">Comparação com a leitura da meia-noite do mesmo dia, nas mesmas viagens. Três vezes por semana o monitor repete a leitura em uma destas horas. Horário de São Paulo.</p></section>';
  }

  function secaoPesa(d, cfg, periodo) {
    const l = d.leque, A = cfg.quando_comprar.antecedencia;
    const de = soma(periodo.ida_de, -A.ate_dias), ate = soma(periodo.ida_ate, -A.de_dias), alvo = [soma(periodo.ida_de, -A.melhor_dias), soma(periodo.ida_ate, -A.melhor_dias)];
    return '<section><h2>O que mais mexe no preço</h2><ul>' +
      (l && Number(l.maior) > Number(l.menor) ? '<li><b>A data da viagem.</b> Na leitura de ' + esc(ddmm(l.dia)) + ', com ' + esc(l.noites) + ' dias, sair em ' + esc(ddmm(l.menor_ida)) + ' custava ' + esc(reais(l.menor)) + ' e em ' + esc(ddmm(l.maior_ida)) + ', ' + esc(reais(l.maior)) +
        ': diferença de ' + esc(reais(l.maior - l.menor)) + ' na mesma hora. ' + PainelV14.irPara({ aba: 'mapa' }, 'Ver o mapa de calor') + '</li>' : '') +
      '<li><b>A antecedência.</b> Num estudo do Google, voos internacionais ficaram mais baratos cerca de ' + A.melhor_dias + ' dias antes da saída, com preço baixo de ' + A.ate_dias + ' a ' + A.de_dias + ' dias antes. Para esta viagem, seria de ' +
        esc(br(de)) + ' a ' + esc(br(ate)) + ', com o melhor ponto entre ' + esc(ddmm(alvo[0])) + ' e ' + esc(ddmm(alvo[1])) + '. É média geral, não desta rota: se a meta aparecer antes, vale comprar. ' +
        '<a href="' + esc(A.fonte) + '" rel="noreferrer noopener" target="_blank">Fonte</a></li></ul></section>';
  }

  const pagina = (d, cfg, agora, periodo) => secaoMeta(d, cfg, agora) + secaoSemana(d, cfg) + secaoHora(d, cfg) + secaoPesa(d, cfg, periodo);
  return { comparar, semana, horas, pagina };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = QuandoComprar;
