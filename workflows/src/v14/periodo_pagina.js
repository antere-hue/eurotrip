// v14/periodo_pagina.js — a página "Período da viagem" do W6 (seção 13.2): o único lugar que muda o período salvo, que
// vale para a coleta, o resumo das 7h, os alertas e o padrão do painel. Dois passos: conferir (mostra as voltas e o ritmo
// da coleta) e salvar. O banco guarda sozinho o período anterior (gatilho de voos.config_range). Colado no 03_decidir e no
// 19b_pagina_periodo. Precisa de Periodo e de Ancoras. F é o PaginaBase. Sem require; a página nunca escreve o token.

const PeriodoPagina = (function () {
  const TITULO = ['🗓️ Período da viagem · Itália Out/2027', 'Vale para a coleta, o resumo das 7h e o painel. Link pessoal de escrita: não repasse.'];
  const oculto = (p, acao) => '<input type="hidden" name="acao" value="' + acao + '">' +
    Object.entries(p ? Periodo.parametros(p) : {}).map((x) => '<input type="hidden" name="' + x[0] + '" value="' + x[1] + '">').join('');
  const maiuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const voltar = '<p><a href="">Ir para a pesquisa de voos</a></p>';

  // Na página inicial do link: o período salvo, o botão para mudar e o caminho da pesquisa de hotéis (mesmo host; o script
  // troca só o caminho e leva o token que já está no endereço).
  function acesso(cfg, salvo, F) {
    return '<section><h2>Período da viagem</h2><p>' + F.esc(maiuscula(Periodo.texto(salvo))) + ' dias.</p>' +
      '<form method="post">' + oculto(null, 'periodo') + '<button class="claro" type="submit">Mudar o período da viagem</button></form>' +
      '<h2 style="margin-top:16px">Hotéis</h2><p><a href="#" id="hoteis">Pesquisar hotéis para este período</a></p></section>' +
      '<script id="hoteis-js">document.getElementById("hoteis").addEventListener("click",function(e){e.preventDefault();var u=new URL(location.href),p=' + JSON.stringify(Periodo.parametros(salvo)) +
      ';u.pathname=' + JSON.stringify(cfg.caminho_hoteis) + ';Object.keys(p).forEach(function(k){u.searchParams.set(k,p[k]);});location.href=u.toString();});</script>';
  }

  // O ritmo da coleta para um período, antes de salvar.
  function ritmo(p, cfg) {
    const e = Ancoras.estimativaRodizio(p, cfg), v = Periodo.voltas(p);
    return ['Voltas possíveis: de ' + Periodo.br(v.de) + ' a ' + Periodo.br(v.ate) + '.',
      'Veredito, histórico do resumo e roteiro: ' + Periodo.duracao(p.dias_principal) + '.',
      e.outras
        ? (e.outras === 1 ? 'A outra duração se renova' : 'As outras ' + e.outras + ' durações se renovam') + ' em ' + (e.dias <= 1 ? '1 dia' : 'cerca de ' + e.dias + ' dias') + '. A principal, todo dia.'
        : 'Só esta duração, todo dia.',
      'A coleta continua com ' + e.buscas_dia + ' buscas de voo por dia. Nada do histórico é apagado.'];
  }

  // entrada: os campos do formulário (vazio na primeira vez); v: o resultado de Periodo.validar.
  function pagina(cfg, salvo, entrada, v, F) {
    const L = cfg.limites_duros, e = entrada || {}, s = Periodo.parametros(salvo), v0 = v || { ok: true, pediu: false, periodo: salvo, erros: [], avisos: [] };
    // Com tudo certo, os campos mostram o período já ajustado; com erro, o que foi digitado.
    const val = (k) => F.esc(v0.ok ? Periodo.parametros(v0.periodo)[k] : (e[k] === undefined || e[k] === null || String(e[k]).trim() === '' ? s[k] : e[k]));
    const data = (k, r) => '<div><label>' + r + '</label><input type="date" name="' + k + '" min="' + L.ida_de + '" max="' + L.ida_ate + '" value="' + val(k) + '" required></div>';
    const num = (k, r) => '<div><label>' + r + '</label><input type="number" name="' + k + '" min="' + L.noites_min + '" max="' + L.noites_max + '" value="' + val(k) + '" required></div>';
    const lista = (xs) => '<ul>' + xs.map((x) => '<li>' + F.esc(x) + '</li>').join('') + '</ul>';
    let h = '<section><h2>Período salvo hoje</h2><p>' + F.esc(maiuscula(Periodo.texto(salvo))) + ' dias.</p>' + lista(ritmo(salvo, cfg)) + '</section>';
    if (!v0.ok) h += '<section class="erro" id="erros"><b>Nada foi salvo. Corrija:</b><br>' + v0.erros.map(F.esc).join('<br>') + '</section>';
    if (v0.ok && v0.pediu) {
      const igual = Periodo.igual(v0.periodo, salvo);
      h += '<section id="conferir"><h2>' + (igual ? 'É o período que já está salvo' : 'Confira antes de salvar') + '</h2>' +
        v0.avisos.map((a) => '<p class="aviso">' + F.esc(a) + '</p>').join('') +
        (igual ? '' : '<p><b>' + F.esc(maiuscula(Periodo.texto(v0.periodo))) + ' dias.</b></p>' + lista(ritmo(v0.periodo, cfg)) +
          '<form method="post">' + oculto(v0.periodo, 'salvar_periodo') + '<button type="submit">Salvar este período</button></form>') + '</section>';
    }
    h += '<section><h2>Escolher outro período</h2><form method="post">' + oculto(null, 'periodo') +
      '<div class="lado">' + data('ida_de', 'Primeira saída') + data('ida_ate', 'Última saída') + '</div>' +
      '<div class="lado">' + num('dias_min', 'Duração mínima (dias)') + num('dias_max', 'Duração máxima (dias)') + '</div>' +
      '<div class="lado">' + num('dias', 'Duração principal (dias)') + '<div></div></div>' +
      '<button class="claro" type="submit">Conferir</button></form>' +
      '<p><small>"Dias" é a data da volta menos a da ida: 10 dias são 9 noites de hotel, porque a primeira noite é no avião. A saída vai de ' + F.esc(Periodo.br(L.ida_de)) + ' a ' + F.esc(Periodo.br(L.ida_ate)) +
      ', e a duração, de ' + L.noites_min + ' a ' + L.noites_max + ' dias. Para uma duração exata, repita o número na mínima e na máxima.</small></p></section>' + voltar;
    return F.moldura(h, TITULO[0], TITULO[1]);
  }

  // Depois de gravar. linha: o que o banco devolveu; anterior: o período que valia, para voltar com um toque.
  function salvo(cfg, periodo, anterior, F) {
    return F.moldura('<section><p class="ok"><b>✅ Período salvo: ' + F.esc(Periodo.texto(periodo)) + ' dias.</b></p><ul>' + ritmo(periodo, cfg).map((x) => '<li>' + F.esc(x) + '</li>').join('') +
      '</ul><p>O painel já mostra este período. A coleta e o resumo seguem ele a partir da próxima rodada.</p></section>' +
      (Periodo.igual(periodo, anterior) ? '' : '<section><p>Antes era: ' + F.esc(Periodo.texto(anterior)) + ' dias.</p><form method="post">' + oculto(anterior, 'salvar_periodo') +
        '<button class="claro" type="submit">Voltar ao período anterior</button></form></section>') + voltar, TITULO[0], TITULO[1]);
  }
  const falhou = (F) => F.moldura('<section class="erro"><b>Não consegui salvar.</b> O período anterior continua valendo. Tente de novo em alguns minutos.</section>' + voltar, TITULO[0], TITULO[1]);

  return { acesso, ritmo, pagina, salvo, falhou };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PeriodoPagina;
