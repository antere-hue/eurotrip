// v14/montar_zz_dias.js — gera workflows/ZZ_Voos_Dias_15.json: o ZZ temporário que aplica a migracao_v14c.sql.
// Roda uma vez, com o clique do Rodrigo, e é arquivado. Uso: node workflows/src/v14/montar_zz_dias.js
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const RAIZ = path.join(__dirname, '..', '..');
const zz = JSON.parse(JSON.stringify(require(path.join(RAIZ, 'ZZ_Voos_Token.json'))));
zz.name = 'ZZ_Voos_Dias_15';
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
acha('01 Aplicar').parameters.query = fs.readFileSync(path.join(RAIZ, '..', 'projeto-italia', 'migracao_v14c.sql'), 'utf8').trim();
acha('01 Aplicar').alwaysOutputData = true;
acha('02 Conferir').parameters.query = `select r.noites_min, r.noites_max, (select count(*)::int from voos.ancoras where ativa) as ancoras_ativas,
  (select pg_get_constraintdef(oid) from pg_constraint where conname = 'ancoras_noites_check') as trava_ancoras,
  (select pg_get_constraintdef(oid) from pg_constraint where conname = 'range_limites_ck') as trava_range
from voos.config_range r where r.id = 1;`;
acha('Nota').parameters.content = `## ZZ_Voos_Dias_15 (temporário)
Aplica \`projeto-italia/migracao_v14c.sql\`: a coleta passa a aceitar viagens de 9 a 15 noites (antes, 9 a 11). Nenhuma linha de histórico muda. Roda uma vez, com o clique do Rodrigo, e é arquivado.`;
fs.writeFileSync(path.join(RAIZ, 'ZZ_Voos_Dias_15.json'), JSON.stringify(zz, null, 2) + '\n');
console.log(zz.nodes.map((n) => n.name).join(' | '), JSON.stringify(zz.connections));
