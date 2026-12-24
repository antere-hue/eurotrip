// v14/confirmacao.js — o formulário de confirmação (W6, decisão D1 de 14/12/2026): o Rodrigo simula a compra para 2
// até a tela de pagamento e registra o preço aqui. Só uma linha de voos.confirmacoes pode virar 🟢 (item 2); o W1
// lê as confirmações da última hora e manda o alerta, o W2 e o W3 mostram no resumo e no painel.
//
// Este arquivo é colado inteiro nos Code nodes do W6. Sem require; nenhum número de regra aqui (tudo vem de cfg);
// nenhum segredo. A página nunca escreve o token: o formulário manda o POST para a própria URL (sem action).

const ConfirmacaoForm = (function () {
  const SP = ['GRU', 'VCP', 'CGH'];
  // Legenda do topo da página: [sigla, aeroporto, o que fica perto]. Os de volta aceitos vêm de cfg.rotas_retorno.
  const SAO_PAULO = [['GRU', 'Guarulhos', 'São Paulo'], ['VCP', 'Viracopos', 'Campinas'], ['CGH', 'Congonhas', 'São Paulo']];
  const ITALIA = [
    ['FCO', 'Roma Fiumicino', 'Roma (o principal, onde o voo chega)'],
    ['NAP', 'Nápoles', 'Nápoles, Pompeia, Sorrento, Capri e Costa Amalfitana'],
    ['BRI', 'Bari', 'Polignano a Mare, Alberobello e Matera'],
    ['BDS', 'Brindisi', 'Ostuni, Lecce e o sul da Puglia'],
  ];
  const OUTROS = [
    ['CIA', 'Roma Ciampino', 'Roma (voos dentro da Europa)'],
    ['QSR', 'Salerno', 'Costa Amalfitana e Paestum'],
    ['FLR', 'Florença', 'Florença'],
    ['PSA', 'Pisa', 'Pisa e Florença'],
    ['VCE', 'Veneza Marco Polo', 'Veneza'],
  ];
  const nomeDe = (sigla) => { const x = SAO_PAULO.concat(ITALIA, OUTROS).find((l) => l[0] === sigla); return x ? x[1] : sigla; };
  const esc = (t) => String(t === null || t === undefined ? '' : t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const reais = (v) => 'R$ ' + Math.round(Number(v)).toLocaleString('pt-BR');
  const marcado = (v) => v === true || v === 'on' || v === 'sim' || v === '1' || v === 'true';
  const iata = (v) => String(v || '').trim().toUpperCase();
  const dia = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '').trim()) ? String(v).trim() : null);
  const dias = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);

  // "2026-12-14T09:30" (datetime-local, hora de São Paulo, UTC-3 sem horário de verão) -> ISO UTC
  function horaSP(v) {
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(String(v || '').trim());
    if (!m) return null;
    const t = Date.parse(m[1] + 'T' + m[2] + ':' + m[3] + ':00-03:00');
    return isNaN(t) ? null : new Date(t).toISOString();
  }
  function agoraSP(agora) {
    return new Date(new Date(agora).getTime() - 3 * 3600000).toISOString().slice(0, 16);
  }
  // "1.234,56", "1234,56", "1234.56", "R$ 9.800" -> número
  function valor(v) {
    let s = String(v === null || v === undefined ? '' : v).replace(/[R$\s]/g, '');
    if (!s) return null;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : null;
  }

  // corpo: o POST do formulário (x-www-form-urlencoded já lido pelo n8n). agora: ISO. cfg: 00_config.
  // Devolve { ok, erros: [texto], avisos: [texto], linha } — linha pronta para voos.confirmacoes.
  function validar(corpo, cfg, agora) {
    const b = corpo || {};
    const erros = [];
    const avisos = [];
    const L = cfg.limites_duros, N = cfg.confirmacao_noites;
    const rotas = Object.keys(cfg.rotas_retorno);

    const rota = String(b.rota || '');
    if (rotas.indexOf(rota) < 0) erros.push('Escolha uma das 4 rotas.');
    const ida = dia(b.data_ida), volta = dia(b.data_volta);
    if (!ida || ida < L.ida_de || ida > L.ida_ate) erros.push('A ida tem de ser entre ' + L.ida_de.split('-').reverse().join('/') + ' e ' + L.ida_ate.split('-').reverse().join('/') + '.');
    const noites = ida && volta ? dias(ida, volta) : null;
    if (!volta || noites === null || noites < N.min || noites > N.max) erros.push('A volta tem de ser de ' + N.min + ' a ' + N.max + ' dias depois da ida.');

    const a = { io: iata(b.aeroporto_ida_origem), id: iata(b.aeroporto_ida_destino), vo: iata(b.aeroporto_volta_origem), vd: iata(b.aeroporto_volta_destino) };
    for (const [k, nome] of [['io', 'origem da ida'], ['id', 'destino da ida'], ['vo', 'origem da volta'], ['vd', 'destino da volta']]) {
      if (!/^[A-Z]{3}$/.test(a[k])) erros.push('Aeroporto exato (3 letras) na ' + nome + '; cidade ou "todos os aeroportos" não vale. Veja a legenda no topo.');
    }
    if (/^[A-Z]{3}$/.test(a.io) && SP.indexOf(a.io) < 0) erros.push('A ida tem de sair de GRU, VCP ou CGH.');
    if (/^[A-Z]{3}$/.test(a.vd) && SP.indexOf(a.vd) < 0) erros.push('A volta tem de chegar em GRU, VCP ou CGH.');
    if (rotas.indexOf(rota) >= 0 && /^[A-Z]{3}$/.test(a.vo) && a.vo !== cfg.rotas_retorno[rota]) {
      erros.push('A rota ' + rota + ' volta por ' + cfg.rotas_retorno[rota] + ', não por ' + a.vo + '.');
    }

    const bilhetes = String(b.bilhetes || '1') === '2' ? 2 : 1;
    const separado = marcado(b.retorno_separado);
    let conexao = null;
    if (separado) {
      conexao = parseInt(b.conexao_separada_min, 10);
      if (!(conexao >= 0 && conexao <= 2880)) { erros.push('Bilhete separado no retorno: informe a conexão entre os bilhetes, em minutos.'); conexao = null; }
    }

    if (!marcado(b.passageiros_2)) erros.push('A simulação tem de ser para 2 passageiros.');
    if (!marcado(b.inclui_taxas)) erros.push('O preço tem de incluir todas as taxas.');
    if (!marcado(b.bagagem_23kg_pp)) erros.push('O preço tem de incluir 1 mala de 23 kg por pessoa.');

    const preco = valor(b.preco_total);
    if (preco === null || preco < 1000 || preco > 100000) erros.push('Preço total para 2, em reais, entre R$ 1.000 e R$ 100.000.');
    const onde = String(b.onde || '').trim().slice(0, 80);
    if (!onde) erros.push('Diga onde simulou (companhia ou agência).');

    const quando = horaSP(b.coletado_em) || null;
    const agoraMs = new Date(agora).getTime();
    if (!quando) erros.push('Informe a hora em que viu a tela de pagamento.');
    else if (Date.parse(quando) > agoraMs + 10 * 60000) erros.push('A hora da tela de pagamento está no futuro.');
    else if ((agoraMs - Date.parse(quando)) / 3600000 > cfg.idade_max_veredito_horas) {
      avisos.push('A tela de pagamento tem mais de ' + cfg.idade_max_veredito_horas + 'h: fica só como histórico, não gera 🟢.');
    }
    const observacao = String(b.observacao || '').trim().slice(0, 300) || null;

    const linha = erros.length ? null : {
      rota, data_ida: ida, data_volta: volta,
      aeroporto_ida_origem: a.io, aeroporto_ida_destino: a.id, aeroporto_volta_origem: a.vo, aeroporto_volta_destino: a.vd,
      bilhetes, retorno_separado: separado, conexao_separada_min: conexao,
      passageiros: 2, inclui_taxas: true, bagagem_23kg_pp: true,
      preco_total: preco, onde, coletado_em: quando, observacao,
    };
    if (linha && (bilhetes === 2 || separado)) avisos.push('Bilhetes separados: só vira 🟢 com 15% de economia sobre o bilhete único e conexão de 4h.');
    if (linha && preco > cfg.teto_total) avisos.push('Acima do teto de ' + reais(cfg.teto_total) + ' para 2: fica 🔴.');
    return { ok: erros.length === 0, erros, avisos, linha };
  }

  const CSS = 'body{margin:0;background:#F7F5F1;color:#1B1E27;font:15px/1.45 -apple-system,Segoe UI,Roboto,sans-serif}' +
    'header{background:#3A34D6;color:#fff;padding:14px 18px}header h1{margin:0;font-size:19px}header p{margin:2px 0 0;opacity:.85;font-size:13px}' +
    'main{max-width:640px;margin:0 auto;padding:6px 14px 30px}section{background:#fff;border-radius:10px;padding:12px 14px;margin:12px 0}' +
    'label{display:block;margin:8px 0 2px;font-size:14px}input,select,textarea{font:inherit;padding:6px;border:1px solid #ccc;border-radius:6px;width:100%;box-sizing:border-box}' +
    'input[type=checkbox]{width:auto;margin-right:6px}.lado{display:flex;gap:10px}.lado>div{flex:1}button{margin-top:14px;font:inherit;padding:10px 16px;border:0;border-radius:8px;background:#3A34D6;color:#fff}' +
    '.erro{color:#DC2626}.aviso{color:#D9822B}.ok{color:#12786B}small{color:#666}' +
    'h2{font-size:16px;margin:4px 0 6px}h3{font-size:14px;margin:14px 0 4px}ol{margin:0;padding-left:20px}li{margin:4px 0}' +
    'table{border-collapse:collapse;width:100%;font-size:14px}td{padding:5px 8px 5px 0;border-top:1px solid #eee;vertical-align:top}td:first-child{font-weight:700;width:44px}';

  function moldura(corpo) {
    return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><title>Confirmar preço · Itália Out/2027</title><style>' + CSS + '</style></head><body>' +
      '<header><h1>✍️ Confirmar preço · Itália Out/2027</h1><p>Simulação de compra para 2, até a tela de pagamento. Link pessoal de escrita: não repasse.</p></header><main>' + corpo + '</main></body></html>';
  }

  // Fica sempre no topo da página do formulário, também quando volta com erro.
  function explicacao(cfg, temErro) {
    const L = cfg.limites_duros, N = cfg.confirmacao_noites;
    const br = (d) => d.split('-').reverse().join('/');
    const tabela = (ls) => '<table>' + ls.map((l) => '<tr><td>' + esc(l[0]) + '</td><td>' + esc(l[1]) + '<br><small>' + esc(l[2]) + '</small></td></tr>').join('') + '</table>';
    return '<section id="como"><h2>Como preencher</h2>' +
      (temErro ? '<p class="erro"><b>O registro não foi feito.</b> <a class="erro" href="#erros">Veja o que corrigir</a>, logo abaixo da legenda.</p>' : '') +
      '<ol><li><b>Simule a compra</b> no site da companhia ou da agência, para 2 pessoas e com 1 mala de 23 kg para cada uma. Vá até a tela de pagamento e pare: não precisa pagar.</li>' +
      '<li><b>Rota:</b> escolha por qual cidade vocês voltam. A ida é sempre para Roma.</li>' +
      '<li><b>Datas:</b> ida de ' + esc(br(L.ida_de)) + ' a ' + esc(br(L.ida_ate)) + '; volta de ' + N.min + ' a ' + N.max + ' dias depois da ida.</li>' +
      '<li><b>Aeroportos:</b> use a sigla de 3 letras que aparece na passagem. A legenda está logo abaixo.</li>' +
      '<li><b>Preço:</b> o total para as 2 pessoas, em reais, com todas as taxas. Diga também em qual site viu.</li>' +
      '<li><b>Marque as 3 caixas</b> do fim (2 passageiros, taxas e mala). Sem elas o preço não é registrado.</li></ol>' +
      '<h2 style="margin-top:16px">Legenda dos aeroportos</h2>' +
      '<h3>Itália: os que o formulário usa</h3>' + tabela(ITALIA) +
      '<h3>São Paulo: saída e chegada</h3>' + tabela(SAO_PAULO) +
      '<h3>Outros por perto <small>(só para reconhecer a sigla; o monitor não pesquisa volta por eles)</small></h3>' + tabela(OUTROS) + '</section>';
  }

  // valores: o que já foi digitado (depois de um erro) ou nada; erros/avisos: textos
  function form(cfg, agora, valores, erros) {
    const v = valores || {};
    const L = cfg.limites_duros;
    const rotas = Object.keys(cfg.rotas_retorno);
    // ops: [valor, texto]
    const sel = (nome, ops, atual) => '<select name="' + nome + '">' + ops.map((o) => '<option value="' + esc(o[0]) + '"' + (o[0] === atual ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
    const comNome = (s) => [s, s + ' · ' + nomeDe(s)];
    const textoRota = (r) => [r, 'Volta por ' + nomeDe(cfg.rotas_retorno[r]) + ' (' + r + ')'];
    const voltas = rotas.map((r) => cfg.rotas_retorno[r]);
    const digitada = iata(v.aeroporto_volta_origem);
    const chk = (nome, txt) => '<label><input type="checkbox" name="' + nome + '"' + (marcado(v[nome]) ? ' checked' : '') + '>' + esc(txt) + '</label>';
    const txt = (nome, extra) => '<input name="' + nome + '" value="' + esc(v[nome] || '') + '"' + (extra || '') + '>';
    const rota = v.rota || rotas[0];
    const er = (erros || []).length ? '<section class="erro" id="erros"><b>Não registrei. Corrija:</b><br>' + erros.map(esc).join('<br>') + '</section>' : '';
    return moldura(explicacao(cfg, !!er) + er + '<section><form method="post">' +
      '<label>Rota</label>' + sel('rota', rotas.map(textoRota), rota) +
      '<div class="lado"><div><label>Ida</label><input type="date" name="data_ida" min="' + L.ida_de + '" max="' + L.ida_ate + '" value="' + esc(v.data_ida || '') + '"></div>' +
      '<div><label>Volta</label><input type="date" name="data_volta" value="' + esc(v.data_volta || '') + '"></div></div>' +
      '<div class="lado"><div><label>Ida: de</label>' + sel('aeroporto_ida_origem', SP.map(comNome), v.aeroporto_ida_origem || 'GRU') + '</div><div><label>Ida: para</label>' + '<input name="aeroporto_ida_destino" maxlength="3" value="' + esc(v.aeroporto_ida_destino === undefined ? 'FCO' : v.aeroporto_ida_destino) + '">' + '</div></div>' +
      '<div class="lado"><div><label>Volta: de</label>' + sel('aeroporto_volta_origem', [['', 'Escolha']].concat(voltas.map(comNome)), voltas.indexOf(digitada) >= 0 ? digitada : '') + '</div><div><label>Volta: para</label>' + sel('aeroporto_volta_destino', SP.map(comNome), v.aeroporto_volta_destino || 'GRU') + '</div></div>' +
      '<label>Bilhetes</label>' + sel('bilhetes', [['1', '1'], ['2', '2']], String(v.bilhetes || '1')) +
      chk('retorno_separado', 'Retorno com bilhetes separados (autotransferência)') +
      '<label>Conexão entre os bilhetes, em minutos <small>(só se separado)</small></label>' + txt('conexao_separada_min', ' inputmode="numeric"') +
      '<label>Preço total para 2, em reais, na tela de pagamento</label>' + txt('preco_total', ' inputmode="decimal" placeholder="9.850,00"') +
      '<label>Onde (companhia ou agência)</label>' + txt('onde', ' maxlength="80"') +
      '<label>Hora da tela de pagamento (São Paulo)</label><input type="datetime-local" name="coletado_em" value="' + esc(v.coletado_em || agoraSP(agora)) + '">' +
      chk('passageiros_2', '2 passageiros') + chk('inclui_taxas', 'Com todas as taxas') + chk('bagagem_23kg_pp', '1 mala de 23 kg por pessoa incluída') +
      '<label>Observação <small>(opcional)</small></label><textarea name="observacao" maxlength="300" rows="2">' + esc(v.observacao || '') + '</textarea>' +
      '<button type="submit">Registrar</button></form></section>' +
      '<section><small>O registro não compra nada. Se passar nas regras, o alerta 🟢 chega no WhatsApp na virada da hora; o veredito aparece no resumo das 7h e no painel. Na fase de observação (até ' +
      esc(cfg.fase_observacao_ate.split('-').reverse().join('/')) + '), só vira 🟢 confirmado de até ' + esc(reais(cfg.observacao_excecao_total)) + ' para 2.</small></section>');
  }

  function registrado(id, linha, avisos) {
    return moldura('<section class="ok"><h2>✅ Registrado (nº ' + esc(id) + ')</h2><p>' + esc(linha.rota) + ' · ' + esc(linha.data_ida.split('-').reverse().join('/')) + ' → ' +
      esc(linha.data_volta.split('-').reverse().join('/')) + ' · <b>' + esc(reais(linha.preco_total)) + '</b> (' + esc(reais(linha.preco_total / 2)) + '/pp) · ' + esc(linha.onde) + '</p>' +
      ((avisos || []).length ? '<p class="aviso">' + avisos.map(esc).join('<br>') + '</p>' : '') +
      '<p>Se passar nas regras, o alerta 🟢 chega no WhatsApp na virada da hora. Para registrar outra, recarregue a página.</p></section>');
  }

  function falhou() {
    return moldura('<section class="erro"><h2>Não consegui gravar agora</h2><p>Nada foi registrado. Tente de novo em um minuto.</p></section>');
  }

  return { validar, form, registrado, falhou, valor, horaSP };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = ConfirmacaoForm;
