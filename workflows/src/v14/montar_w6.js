// v14/montar_w6.js — gera workflows/Voos_Italia_Confirmacao.json (W6, o formulário de confirmação de preço) e
// workflows/ZZ_Voos_Token_Confirmacao.json (o ZZ que grava o token de escrita). Decisão D1 de 14/12/2026: o Rodrigo
// simula a compra para 2 até a tela de pagamento e registra aqui; só uma linha de voos.confirmacoes vira 🟢.
// Uso: node workflows/src/v14/montar_w6.js
//
// W6, webhook /webhook/voos-italia-confirmar?token=…
//   01_webhook_get / 01p_webhook_post  GET mostra o formulário; POST (o próprio formulário) grava
//   00_config        regras (config.js + v14/config_extra.js + v14/config_dias.js) e a entrada do webhook
//   02_ler_token     o token vigente do serviço voos_italia_confirmacao (separado do token do painel)
//   03_decidir       compara o token (painel_token.js) e valida o formulário (v14/confirmacao.js); nada sai com o token
//   04_qual_acao     negar / formulario / gravar
//   05_gravar        o único insert: uma linha em voos.confirmacoes (falha não derruba: a página diz que não gravou)
//   05b_pagina       "registrado" ou "não consegui gravar"
//   05d_nega_acesso  401 "Acesso negado", igual em todos os casos (decisão 38)
//   06_responde      a página
// Sem SerpApi, sem WhatsApp. O alerta 🟢 sai do W1, que lê as confirmações da última hora.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const SRC = path.join(__dirname, '..');
const RAIZ = path.join(SRC, '..');
const ler = (n) => fs.readFileSync(path.join(SRC, n), 'utf8');
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');

const W3 = require(path.join(RAIZ, 'Voos_Italia_Painel_GET.json'));
const CRED_PG = W3.nodes.find((n) => n.name === '02_ler_token').credentials;
const CAMINHO = 'voos-italia-confirmar';
const SERVICO = 'voos_italia_confirmacao';

function uuid(nome) {
  for (let sal = 0; ; sal++) {
    const h = sha256('Voos_Italia_Confirmacao/' + nome + (sal ? '#' + sal : ''));
    const id = [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-');
    if (!/[0-9]{10,}/.test(id.replace(/-/g, ''))) return id;
  }
}

const PROPRIO = {
  '00_config': `// A entrada vem do GET ou do POST (o mesmo caminho). Só o POST traz corpo.
const e = $input.first().json;
const corpo = e.body && typeof e.body === 'object' ? e.body : {};
const metodo = Object.keys(corpo).length ? 'POST' : 'GET';
return [{ json: Object.assign({}, CONFIG_PADRAO, CONFIG_V14_EXTRA, CONFIG_DIAS, { _entrada: { metodo, query: e.query || {}, corpo } }) }];`,

  '03_decidir': `// Token de escrita separado do painel. Negado: sempre a mesma resposta. Nenhuma saída leva o token.
const cfg = $('00_config').first().json;
const ent = cfg._entrada;
const linhas = $input.all().map((i) => i.json).filter((l) => l && l.segredo);
const t = PainelToken.validar(ent.query.token, linhas[0] || null, new Date());
if (!t.token_valido) return [{ json: { acao: 'negar', motivo: t.motivo } }];
const agora = new Date().toISOString();
if (ent.metodo !== 'POST') return [{ json: { acao: 'formulario', status: 200, html: ConfirmacaoForm.form(cfg, agora, null, []) } }];
const v = ConfirmacaoForm.validar(ent.corpo, cfg, agora);
if (!v.ok) return [{ json: { acao: 'formulario', status: 422, html: ConfirmacaoForm.form(cfg, agora, ent.corpo, v.erros) } }];
// As duas páginas de resultado já saem prontas daqui (o nº do registro entra no 05b), para o 05b não repetir o módulo.
return [{ json: { acao: 'gravar', linha: v.linha, avisos: v.avisos,
  html_ok: ConfirmacaoForm.registrado('__ID__', v.linha, v.avisos), html_falhou: ConfirmacaoForm.falhou() } }];`,

  '05b_pagina': `// O 03_decidir já montou as duas páginas; aqui só entra o nº que o banco devolveu.
const d = $('03_decidir').first().json;
const r = $input.first().json;
const id = r && Number(r.id) > 0 ? String(Number(r.id)) : null;
if (id) return [{ json: { status: 200, html: d.html_ok.split('__ID__').join(id) } }];
return [{ json: { status: 503, html: d.html_falhou } }];`,
};
const MODULOS = {
  '00_config': ['config.js', 'v14/config_extra.js', 'v14/config_dias.js'],
  '03_decidir': ['painel_token.js', 'v14/confirmacao.js'],
  '05b_pagina': [],
};
function codigo(no) {
  const mods = MODULOS[no];
  if (!mods.length) return PROPRIO[no] + '\n';
  return mods.map(ler).join('') + '\n// ---- código do node ' + no + ' (W6). Acima: ' + mods.join(', ') + ' inteiros, sem mudança. ----\n' + PROPRIO[no] + '\n';
}

const SQL_TOKEN = `-- 02_ler_token (W6): o token de escrita do formulário. Só leitura. Nada desta saída vai para a página.
select segredo, valido_ate from voos.painel_tokens where servico = '${SERVICO}' and revogado_em is null;`;

const SQL_GRAVAR = `insert into voos.confirmacoes (rota, data_ida, data_volta, aeroporto_ida_origem, aeroporto_ida_destino,
  aeroporto_volta_origem, aeroporto_volta_destino, bilhetes, retorno_separado, conexao_separada_min, passageiros,
  inclui_taxas, bagagem_23kg_pp, preco_total, onde, coletado_em, observacao)
select r.rota, r.data_ida, r.data_volta, r.aeroporto_ida_origem, r.aeroporto_ida_destino, r.aeroporto_volta_origem,
  r.aeroporto_volta_destino, r.bilhetes, r.retorno_separado, r.conexao_separada_min, r.passageiros, r.inclui_taxas,
  r.bagagem_23kg_pp, r.preco_total, r.onde, r.coletado_em, r.observacao
from jsonb_populate_record(null::voos.confirmacoes, $1::jsonb) r
returning id;`;

const code = (nome, pos) => ({ id: uuid(nome), name: nome, type: 'n8n-nodes-base.code', typeVersion: 2, position: pos,
  parameters: { mode: 'runOnceForAllItems', jsCode: codigo(nome) } });
const webhook = (nome, metodo, pos) => ({ id: uuid(nome), name: nome, type: 'n8n-nodes-base.webhook', typeVersion: 2, position: pos,
  parameters: { httpMethod: metodo, path: CAMINHO, responseMode: 'responseNode', options: {} }, webhookId: uuid(nome + '/webhook') });
const regra = (valor) => ({ conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
  conditions: [{ id: uuid('regra/' + valor), leftValue: "={{ $('03_decidir').first().json.acao }}", rightValue: valor, operator: { type: 'string', operation: 'equals' } }],
  combinator: 'and' }, renameOutput: true, outputKey: valor });
const nota = (nome, pos, w, h, cor, texto) => ({ id: uuid(nome), name: nome, type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: pos,
  parameters: { color: cor, width: w, height: h, content: texto } });

const nos = [
  webhook('01_webhook_get', 'GET', [0, 0]),
  webhook('01p_webhook_post', 'POST', [0, 200]),
  code('00_config', [240, 100]),
  { id: uuid('02_ler_token'), name: '02_ler_token', type: 'n8n-nodes-base.postgres', typeVersion: 2.6, position: [480, 100],
    parameters: { resource: 'database', operation: 'executeQuery', query: SQL_TOKEN, options: {} }, credentials: CRED_PG, alwaysOutputData: true },
  code('03_decidir', [720, 100]),
  { id: uuid('04_qual_acao'), name: '04_qual_acao', type: 'n8n-nodes-base.switch', typeVersion: 3.2, position: [960, 100],
    parameters: { mode: 'rules', rules: { values: [regra('negar'), regra('formulario'), regra('gravar')] }, options: { fallbackOutput: 0 } } },
  { id: uuid('05d_nega_acesso'), name: '05d_nega_acesso', type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.1, position: [1200, -80],
    parameters: { respondWith: 'text', responseBody: 'Acesso negado', options: { responseCode: 401, responseHeaders: { entries: [
      { name: 'Content-Type', value: 'text/plain; charset=utf-8' }, { name: 'Cache-Control', value: 'no-store' }] } } } },
  { id: uuid('05_gravar'), name: '05_gravar', type: 'n8n-nodes-base.postgres', typeVersion: 2.6, position: [1200, 280],
    parameters: { resource: 'database', operation: 'executeQuery', query: SQL_GRAVAR, options: { queryReplacement: '={{ [ JSON.stringify($json.linha) ] }}' } },
    credentials: CRED_PG, alwaysOutputData: true, onError: 'continueRegularOutput', executeOnce: true },
  code('05b_pagina', [1440, 280]),
  { id: uuid('06_responde'), name: '06_responde', type: 'n8n-nodes-base.respondToWebhook', typeVersion: 1.1, position: [1680, 100],
    parameters: { respondWith: 'text', responseBody: '={{ $json.html }}', options: { responseCode: '={{ $json.status }}', responseHeaders: { entries: [
      { name: 'Content-Type', value: 'text/html; charset=utf-8' }, { name: 'Cache-Control', value: 'no-store' }, { name: 'Referrer-Policy', value: 'no-referrer' }] } } } },
  nota('Titulo', [-80, -420], 1000, 300, 4, `## Voos_Italia_Confirmacao (W6) · viagem Itália Out/2027
Formulário de confirmação de preço (decisão D1 de 14/12/2026, \`projeto-italia/PLANO-V14.md\`, item 2).

- **GET** \`/webhook/${CAMINHO}?token=…\` mostra o formulário; o **POST** do próprio formulário grava uma linha em \`voos.confirmacoes\`.
- **Token de escrita** só em \`voos.painel_tokens\` (serviço \`${SERVICO}\`), separado do token do painel. Negação sempre igual. A página nunca escreve o token.
- Validação: 2 passageiros, taxas, mala de 23 kg por pessoa, aeroportos exatos (ida de GRU/VCP/CGH, volta para GRU/VCP/CGH), datas (volta de 9 a 20 dias depois da ida), preço total para 2. No topo da página: como preencher e a legenda dos aeroportos.
- Não envia nada: o **W1** lê as confirmações da última hora e manda o alerta 🟢 se passar nas regras. Sem SerpApi.
- Falhou de verdade? O n8n chama o **Voos_Italia_Erro** (W4).

Os Code nodes são cópias dos arquivos de \`workflows/src/\` e \`workflows/src/v14/\` (eurotrip).`),
];

const lig = {
  '01_webhook_get': { main: [[{ node: '00_config', type: 'main', index: 0 }]] },
  '01p_webhook_post': { main: [[{ node: '00_config', type: 'main', index: 0 }]] },
  '00_config': { main: [[{ node: '02_ler_token', type: 'main', index: 0 }]] },
  '02_ler_token': { main: [[{ node: '03_decidir', type: 'main', index: 0 }]] },
  '03_decidir': { main: [[{ node: '04_qual_acao', type: 'main', index: 0 }]] },
  '04_qual_acao': { main: [
    [{ node: '05d_nega_acesso', type: 'main', index: 0 }],
    [{ node: '06_responde', type: 'main', index: 0 }],
    [{ node: '05_gravar', type: 'main', index: 0 }]] },
  '05_gravar': { main: [[{ node: '05b_pagina', type: 'main', index: 0 }]] },
  '05b_pagina': { main: [[{ node: '06_responde', type: 'main', index: 0 }]] },
};

const wf = {
  name: 'Voos_Italia_Confirmacao',
  nodes: nos,
  connections: lig,
  settings: Object.assign({}, W3.settings),
  active: true,
  tags: ['VIAGEM'],
  description: 'Formulário de confirmação de preço da viagem Itália Out/2027 (D1): simulação de compra para 2 até a tela de pagamento, gravada em voos.confirmacoes. Token de escrita separado do painel.',
};

// ------------------------------------------------------------------ ZZ do token (roda uma vez, com o clique do Rodrigo)
const ZZ_BASE = require(path.join(RAIZ, 'ZZ_Voos_Token.json'));
const zz = JSON.parse(JSON.stringify(ZZ_BASE));
zz.name = 'ZZ_Voos_Token_Confirmacao';
const zuuid = (n) => uuid('ZZ/' + n);
for (const n of zz.nodes) n.id = zuuid(n.name);
const zacha = (nome) => zz.nodes.find((n) => n.name === nome);
zacha('01 Inserir token').parameters.query = `-- ZZ_Voos_Token_Confirmacao (etapa 5 da v14): grava o token de escrita do formulário de confirmação (W6)
-- em voos.painel_tokens, separado do token do painel. O segredo é gerado dentro do banco (gen_random_uuid) e não volta
-- na saída: a resposta é só a contagem. Trava: só grava se não houver token vigente deste serviço.
with i as (
  insert into voos.painel_tokens (servico, segredo, valido_ate)
  select '${SERVICO}', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), now() + interval '90 days'
  where not exists (
    select 1 from voos.painel_tokens v
    where v.servico = '${SERVICO}' and v.revogado_em is null and (v.valido_ate is null or v.valido_ate > now())
  )
  returning id
)
select count(*)::int as inseridos from i;`;
zacha('02 Conferir').parameters.query = `-- Conferência só por contagem: o segredo nunca sai.
select servico,
       count(*) filter (where revogado_em is null and (valido_ate is null or valido_ate > now()))::int as vigentes,
       min(length(segredo))::int as tamanho_segredo,
       to_char(max(valido_ate) at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as valido_ate
from voos.painel_tokens group by servico order by servico;`;
zacha('Nota').parameters.content = `## ZZ_Voos_Token_Confirmacao (temporário)
Grava o token de escrita do formulário de confirmação (W6) em \`voos.painel_tokens\` (serviço \`${SERVICO}\`), válido por 90 dias. O token do painel não muda.

**O segredo nasce dentro do banco** (\`gen_random_uuid\`) e não aparece neste texto nem na saída: **01** devolve só quantas linhas gravou, **02** só contagens. Trava: não grava se já houver token vigente.

Roda uma vez, com o clique do Rodrigo, e é arquivado em seguida. O link chega no resumo das 7h (W2).`;

// ------------------------------------------------------------------ conferências
const PainelAcesso = require('./painel_acesso.js');
for (const w of [wf, zz]) {
  const texto = JSON.stringify(w);
  if (/[0-9]{11,}/.test(texto.replace(/"id":"[^"]+"/g, ''))) throw new Error(w.name + ': sequência de 11+ dígitos no JSON: parece telefone');
  for (const n of w.nodes.filter((x) => x.type === 'n8n-nodes-base.postgres')) {
    if (/\$['&`]/.test(n.parameters.query)) throw new Error(n.name + ': cifrão antes de aspa ou & (o n8n faz replace do JavaScript)');
  }
}
for (const n of nos.filter((x) => x.type === 'n8n-nodes-base.postgres')) {
  const sql = n.parameters.query.replace(/^\s*--.*$/gm, '').trim();
  const permitido = PainelAcesso.consultaPermitida(sql) || /^insert into voos\.confirmacoes\b/.test(sql.toLowerCase());
  if (!permitido) throw new Error(n.name + ': o W6 só lê o token e só grava em voos.confirmacoes');
}
const nomes = new Set(nos.map((n) => n.name));
for (const [de, v] of Object.entries(lig)) for (const s of v.main) for (const c of s) {
  if (!nomes.has(de) || !nomes.has(c.node)) throw new Error('conexão com nó que não existe: ' + de + ' → ' + c.node);
}

if (require.main === module) {
  fs.writeFileSync(path.join(RAIZ, 'Voos_Italia_Confirmacao.json'), JSON.stringify(wf, null, 2) + '\n');
  fs.writeFileSync(path.join(RAIZ, 'ZZ_Voos_Token_Confirmacao.json'), JSON.stringify(zz, null, 2) + '\n');
  console.log('gravado workflows/Voos_Italia_Confirmacao.json com ' + nos.length + ' nodes e workflows/ZZ_Voos_Token_Confirmacao.json');
}
module.exports = { wf, zz, MODULOS, codigo, PROPRIO, SQL_TOKEN, SQL_GRAVAR, CAMINHO, SERVICO };
