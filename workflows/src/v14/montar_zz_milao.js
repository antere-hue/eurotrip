// v14/montar_zz_milao.js — gera workflows/ZZ_Voos_Milao.json: o ZZ temporário que aplica a migracao_v15.sql.
// Roda uma vez, com o clique do Rodrigo, e é arquivado. Uso: node workflows/src/v14/montar_zz_milao.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const RAIZ = path.join(__dirname, '..', '..');
const zz = JSON.parse(JSON.stringify(require(path.join(RAIZ, 'ZZ_Voos_Token.json'))));
zz.name = 'ZZ_Voos_Milao';
for (const k of ['id', 'versionId', 'isArchived', 'description']) delete zz[k];
zz.active = false;
const de = { '01 Inserir token': '01 Aplicar', '02 Conferir': '02 Conferir' };
const troca = (n) => de[n] || n;
for (const n of zz.nodes) {
  n.name = troca(n.name);
  const h = crypto.createHash('sha256').update(zz.name + '/' + n.name).digest('hex');
  n.id = [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-');
}
zz.connections = Object.fromEntries(Object.entries(zz.connections).map(([k, v]) => [troca(k),
  { main: v.main.map((s) => s.map((c) => Object.assign({}, c, { node: troca(c.node) }))) }]));
const acha = (nome) => zz.nodes.find((n) => n.name === nome);
acha('01 Aplicar').parameters.query = fs.readFileSync(path.join(RAIZ, '..', 'projeto-italia', 'migracao_v15.sql'), 'utf8').trim();
acha('01 Aplicar').alwaysOutputData = true;
acha('02 Conferir').parameters.query = `select r.ida_de, r.ida_ate, r.noites_min, r.noites_max, r.dias_principal,
  (select jsonb_agg(distinct a.rota) from voos.ancoras_do_periodo(r.ida_de, r.ida_ate, r.dias_principal) a) as rotas,
  (select count(*)::int from voos.custos_roteiro where roteiro = 'milao_capri') as custos,
  (select count(*)::int from voos.config_range_historico) as periodos_anteriores,
  (select count(*)::int from voos.ofertas) as ofertas
from voos.config_range r where r.id = 1;`;
acha('Nota').parameters.content = `## ZZ_Voos_Milao (temporário)
Aplica \`projeto-italia/migracao_v15.sql\`: 2 rotas com chegada por Milão, além das 4 atuais, duração principal de 14 dias e custos do roteiro de Milão a Capri. Nenhuma linha de histórico muda. Desfazer: \`migracao_v15_desfazer.sql\`. Roda uma vez, com o clique do Rodrigo, e é arquivado.`;
fs.writeFileSync(path.join(RAIZ, 'ZZ_Voos_Milao.json'), JSON.stringify(zz, null, 2) + '\n');
console.log(zz.nodes.map((n) => n.name).join(' | '), JSON.stringify(zz.connections));
