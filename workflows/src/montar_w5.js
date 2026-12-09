// montar_w5.js — gera workflows/Voos_Italia_Cota.json (W5, decisão 43) a partir de w5_so_quatro_campos.js.
// Uso: node workflows/src/montar_w5.js
//
// O Code node 03_so_quatro_campos é o texto INTEIRO de w5_so_quatro_campos.js, sem módulo colado. Ids, posições e
// configuração são os da versão publicada e03b71d3-d79f-4b12-8f55-3962c6fd0a44, conferida nó a nó no passo 6b.
// Credencial: só o id e o nome (tabela 8.2). Nenhuma chave, token ou telefone aqui.

const fs = require('fs');
const path = require('path');

const SRC = __dirname;
const SAIDA = path.join(SRC, '..', 'Voos_Italia_Cota.json');
const CODIGO = fs.readFileSync(path.join(SRC, 'w5_so_quatro_campos.js'), 'utf8');

const TITULO = '## Voos_Italia_Cota (W5) · decisão 43\n' +
  'Sub-workflow chamado pelo `02a_ler_conta_serpapi` do W1. Lê a conta da SerpApi (grátis, não gasta cota) e devolve **só 4 campos**: `total_searches_left`, `this_month_usage`, `searches_per_month`, `plan_renewal_date`.\n\n' +
  'A resposta crua traz a chave da API: por isso este workflow **não salva execução** (nem sucesso, nem erro) e o Code descarta todo o resto. Falhou? Sai um objeto vazio e o W1 usa a contagem própria (200/225).\n\n' +
  'Não precisa estar ativo. **Nunca executar à mão.**';

const wf = {
  id: 'JX6ApsdKEzU9vlim',
  name: 'Voos_Italia_Cota',
  active: true,
  tags: ['VIAGEM'],
  settings: {
    callerPolicy: 'workflowsFromSameOwner',
    executionOrder: 'v1',
    saveDataErrorExecution: 'none',
    saveDataSuccessExecution: 'none',
    saveManualExecutions: false,
    timezone: 'America/Sao_Paulo',
  },
  nodes: [
    { id: '4b1e2c9a-7d3f-4e61-9a2b-5c8d0e1f2a31', name: '01_chamado_pelo_w1', parameters: { inputSource: 'passthrough' },
      position: [0, 0], type: 'n8n-nodes-base.executeWorkflowTrigger', typeVersion: 1.1 },
    { credentials: { httpQueryAuth: { id: 'aaoIxZBpn4dZnmNw', name: 'Google Voos (SerpApi)' } }, executeOnce: true,
      id: '8c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e52', name: '02_ler_conta_serpapi', onError: 'continueRegularOutput',
      parameters: { authentication: 'genericCredentialType', genericAuthType: 'httpQueryAuth', options: { timeout: 20000 }, url: 'https://serpapi.com/account.json' },
      position: [220, 0], type: 'n8n-nodes-base.httpRequest', typeVersion: 4.4 },
    { id: 'd3e4f5a6-b7c8-4d9e-8f0a-1b2c3d4e5f63', name: '03_so_quatro_campos', parameters: { jsCode: CODIGO, mode: 'runOnceForAllItems' },
      position: [440, 0], type: 'n8n-nodes-base.code', typeVersion: 2 },
    { id: 'e4f5a6b7-c8d9-4e0f-9a1b-2c3d4e5f6a74', name: 'Titulo', parameters: { color: 4, content: TITULO, height: 260, width: 700 },
      position: [-80, -300], type: 'n8n-nodes-base.stickyNote', typeVersion: 1 },
  ],
  connections: {
    '01_chamado_pelo_w1': { main: [[{ index: 0, node: '02_ler_conta_serpapi', type: 'main' }]] },
    '02_ler_conta_serpapi': { main: [[{ index: 0, node: '03_so_quatro_campos', type: 'main' }]] },
  },
};

if (require.main === module) {
  fs.writeFileSync(SAIDA, JSON.stringify(wf, null, 2) + '\n');
  console.log('gravado ../Voos_Italia_Cota.json com ' + wf.nodes.length + ' nodes');
}
module.exports = wf;
