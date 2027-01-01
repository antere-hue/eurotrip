// v14/pagina_base.js — o que as duas páginas do W6 (pesquisa e registro de preço) têm em comum: moldura, estilo, legenda dos
// aeroportos e formatação. Colado nos Code nodes do W6 antes de confirmacao.js e de pesquisa.js. Sem require, sem segredo.

const PaginaBase = (function () {
  // Legenda do topo da página: [sigla, aeroporto, o que fica perto]. Os de volta aceitos vêm de cfg.rotas_retorno.
  const SAO_PAULO = [['GRU', 'Guarulhos', 'São Paulo'], ['VCP', 'Viracopos', 'Campinas'], ['CGH', 'Congonhas', 'São Paulo']];
  const ITALIA = [
    ['FCO', 'Roma Fiumicino', 'Roma (o aeroporto principal)'],
    ['NAP', 'Nápoles', 'Nápoles, Pompeia, Sorrento, Capri e Costa Amalfitana'],
    ['MXP', 'Milão Malpensa', 'Milão, Como e os lagos (o dos voos de longa distância)'],
    ['BRI', 'Bari', 'Polignano a Mare, Alberobello e Matera'],
    ['BDS', 'Brindisi', 'Ostuni, Lecce e o sul da Puglia'],
  ];
  const OUTROS = [
    ['CIA', 'Roma Ciampino', 'Roma (voos dentro da Europa)'],
    ['QSR', 'Salerno', 'Costa Amalfitana e Paestum'],
    ['FLR', 'Florença', 'Florença'],
    ['PSA', 'Pisa', 'Pisa e Florença'],
    ['VCE', 'Veneza Marco Polo', 'Veneza'],
    ['LIN', 'Milão Linate', 'Milão, perto do centro (voos dentro da Europa)'],
  ];
  const nomeDe = (sigla) => { const x = SAO_PAULO.concat(ITALIA, OUTROS).find((l) => l[0] === sigla); return x ? x[1] : sigla; };
  const esc = (t) => String(t === null || t === undefined ? '' : t)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const reais = (v) => 'R$ ' + Math.round(Number(v)).toLocaleString('pt-BR');

  const CSS = 'body{margin:0;background:#F7F5F1;color:#1B1E27;font:15px/1.45 -apple-system,Segoe UI,Roboto,sans-serif}' +
    'header{background:#3A34D6;color:#fff;padding:14px 18px}header h1{margin:0;font-size:19px}header p{margin:2px 0 0;opacity:.85;font-size:13px}' +
    'main{max-width:640px;margin:0 auto;padding:6px 14px 30px}section{background:#fff;border-radius:10px;padding:12px 14px;margin:12px 0}' +
    'label{display:block;margin:8px 0 2px;font-size:14px}input,select,textarea{font:inherit;padding:6px;border:1px solid #ccc;border-radius:6px;width:100%;box-sizing:border-box}' +
    'input[type=checkbox]{width:auto;margin-right:6px}.lado{display:flex;gap:10px}.lado>div{flex:1}button{margin-top:14px;font:inherit;padding:10px 16px;border:0;border-radius:8px;background:#3A34D6;color:#fff}' +
    '.erro{color:#DC2626}.aviso{color:#D9822B}.ok{color:#12786B}small{color:#666}' +
    'h2{font-size:16px;margin:4px 0 6px}h3{font-size:14px;margin:14px 0 4px}ol{margin:0;padding-left:20px}li{margin:4px 0}' +
    'ul{margin:0;padding-left:18px}a{color:#3A34D6}summary{cursor:pointer;font-weight:600}button.claro{background:#fff;color:#3A34D6;border:1px solid #3A34D6}' +
    'table{border-collapse:collapse;width:100%;font-size:14px}td{padding:5px 8px 5px 0;border-top:1px solid #eee;vertical-align:top}td:first-child{font-weight:700;width:44px}';

  function moldura(corpo, titulo, sub) {
    const t = titulo || '✍️ Registrar um preço · Itália Out/2027';
    return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><title>' + esc(t.replace(/^\S+ /, '')) + '</title><style>' + CSS + '</style></head><body>' +
      '<header><h1>' + esc(t) + '</h1><p>' + esc(sub || 'Simulação de compra para 2, até a tela de pagamento. Link pessoal de escrita: não repasse.') + '</p></header><main>' + corpo + '</main></body></html>';
  }

  const tabela = (ls) => '<table>' + ls.map((l) => '<tr><td>' + esc(l[0]) + '</td><td>' + esc(l[1]) + '<br><small>' + esc(l[2]) + '</small></td></tr>').join('') + '</table>';
  // A legenda de uma lista de siglas, na ordem pedida (usada pela página de pesquisa).
  const legenda = (siglas) => tabela(siglas.map((s) => SAO_PAULO.concat(ITALIA, OUTROS).find((l) => l[0] === s)).filter(Boolean));

  return { SAO_PAULO, ITALIA, OUTROS, nomeDe, esc, reais, moldura, tabela, legenda };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = PaginaBase;
