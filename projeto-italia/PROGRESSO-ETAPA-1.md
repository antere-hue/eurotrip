# Etapa 1 — progresso

Registro do que já foi feito. A especificação é
`projeto-italia/ESPECIFICACAO-ETAPA-1.md` (v10) e continua sendo a fonte do
**que** construir; este documento diz **o que está pronto**. Se os dois divergirem
sobre uma decisão, a especificação vale.

As duas cópias — a do branch e a do Projeto do claude.ai — têm de ser iguais. As
sessões de Code leem a do branch.

Atualizado em 02/12/2026.

## Os 11 passos da seção 11

| # | Passo | Situação |
|---|---|---|
| 1 | Aplicar o `voos_schema.sql` | **Concluído em 02/12/2026** |
| 2 | Inserir as linhas de `voos.destinatarios` | **Concluído em 02/12/2026** |
| 3 | `workflows/src/` com `veredito.js`, fixtures e runner | **Concluído em 02/12/2026**; correções da v10 pendentes |
| 4 | Construir o W4 | Em andamento |
| 5 | Construir o W1 inativo | Esperando as correções do 3 e o 4 |
| 6 | Ativar o W1, coletar 48h | Não começado |
| 7 | Construir o W2 inativo | Não começado |
| 8 | Ativar o W2, desativar o monitor antigo | Não começado |
| 9 | Inserir o token e construir o W3 | Não começado |
| 10 | Verificação externa (UptimeRobot) | Não começado |
| 11 | Esperar 14 dias de histórico | Não começado |

## Passo 1 — schema aplicado

O schema `voos` está no banco **`db`** da raregoat (`infra_nHAJvbYgtrDk`),
PostgreSQL 17.6, com **4 tabelas, 7 views e 19 índices** (15 nomeados e 4 chaves
primárias). Confirmado por leitura direta pelo conector. Nada foi criado no schema
`public`.

**A dúvida do banco está fechada.** O conector Cloudfy e a credencial
`postgres_cloudfy` (id `ESsOJiJVbTZ5O5Ux`) chegam ao mesmo banco: os dois
devolveram `db` / `postgres`. A suspeita vinha do `ZZ_Supabase_Fase0_Aplica`
(`8jLUNvCN2CWJzhtM`), cuja descrição diz que aplica "no Supabase (antere-funil)"
com essa mesma credencial — aquele workflow nunca rodou contra este banco. A
raregoat também não tem Supabase provisionado.

A migração foi testada em Postgres 16.15 descartável, e uma impressão md5 do schema
resultante bate entre os dois servidores.

Aplicado pelo **`ZZ_Voos_Schema_Aplica`** (`23IZTablC2LmmsgR`), arquivado, em duas
gravações: enquanto a conferência do banco não passava, o nó que grava não existia
no workflow.

| Gravação | Versão | Execução | Resultado |
|---|---|---|---|
| 1 | `468f781f` | 158023 | `00`: `db`, `voos_existe` 0. `01 Simular`: `db / 4 / 7 / 19`, desfeito |
| 2 | `b833062f` | 158031 | `02 Aplicar`: success. `03 Conferir`: `db / 4 / 7 / 19` |

Snapshots do conector: `mws_UdYkBMRc4HLS` e `mws_zK3SGBSsuxmG`. Commit **32f0f81**.

## Passo 2 — destinatários inseridos

Duas linhas em `voos.destinatarios`, conferidas por fora pelo conector só com
contagens:

| total | resumo | alerta | operacional | ativos | distintos | formato |
|---|---|---|---|---|---|---|
| 2 | 2 | 2 | 1 (Rodrigo) | 2 | 2 | 13 dígitos, sem sufixo |

**Os números nunca passaram por ninguém.** Foram copiados por SQL dentro do banco,
a partir das constantes `RODRIGO` e `TODOS` do monitor atual (`GdDCLiTBlvLwJRQw`),
lidas no schema interno do n8n. A forma das constantes foi inspecionada com os
dígitos trocados por `#`. Nenhum número apareceu em prompt, conversa, texto de nó
ou repositório. Cada número gravado foi comparado com o da constante devolvendo só
verdadeiro ou falso: iguais. Formato: o que o monitor já envia à Evolution, só
dígitos, sem `@s.whatsapp.net`.

Aplicado pelo **`ZZ_Voos_Destinatarios`** (`lU4Rz2MqoDjmTsvF`, versão `71534719`),
arquivado, com `saveManualExecutions: false` e uma trava no `insert`: só grava se
encontrar exatamente 2 números distintos e válidos. Snapshot `mws_VMz3YQbZa7PX`.
Commit **fa9d866**.

## Passo 3 — a lógica testável

**42 testes, 42 passaram, saída 0.** Dos 29 itens da seção 10.1:

| Situação | Itens |
|---|---|
| Passou no runner | 1 a 5c, 6 a 19, 23, 24, 25 |
| Provado no passo 1, depende do banco | 20, 21 |
| Parcial até o passo 7 (manifesto de sha256) | 22 |
| Depende de operação real | 26 |

Os três casos de borda passaram; a exclusão do dia de hoje foi provada num Postgres
descartável (`projeto-italia/prova_exclusao_hoje.sql`): um preço de hoje ficou fora
do mínimo anterior e da média de 7 dias.

**Os testes reprovam código errado.** A sessão rodou versões erradas de propósito —
pontas da faixa abertas, 🔴 avaliado depois do 🟢, link em oferta não confirmada,
limite de alerta que não bloqueia, retry sem limite, `veredito.js` mudado sem
atualizar o manifesto — e o teste certo falhou em cada uma.

| Arquivo | Para que serve |
|---|---|
| `workflows/src/veredito.js` | Sanidade, normalização, qualidade, veredito, forte candidato, regra dos R$ 300. Sem `require` e sem limite numérico |
| `workflows/src/config.js` | Os números da especificação, espelho do `00_config` |
| `workflows/src/bagagem.js` | Classifica a bagagem pelos `extensions` |
| `workflows/src/buscas.js` | Monta a linha de `voos.buscas`, com a requisição limpa de chaves |
| `workflows/src/cota.js` | Trava, aviso no cruzamento, 1 retry |
| `workflows/src/normalizar_serpapi.js` | Corpo do `06a` |
| `workflows/src/normalizar_aviasales.js` | Corpo do `06b` |
| `workflows/src/dois_bilhetes.js` | Corpo do `10` |
| `workflows/src/planejamento.js` | Corpo do `03` |
| `workflows/src/alertas.js` | Quem alerta, limite por rota e dia, destinatários |
| `workflows/src/resumo.js` | "Nada mudou", coletor parado, silêncio |
| `workflows/src/mensagem.js` | O resumo da 7.2 |
| `workflows/src/painel_token.js` | Valida e mascara o token |
| `workflows/src/manifesto_sha256.json` | sha256 do `veredito.js` para o teste 22 |
| `workflows/src/test.js` | O runner, Node puro |
| `workflows/fixtures/*.json` (5) | Respostas inventadas, todas `"_sintetico": true` |

`veredito.js`: `e2ecffa8…a98e917`. Manifesto: `37f9468e…d70a0bd3`.

Commits: **91599e5** (especificação v9), **f25629c**, **5d5534b**, **9bbb205**.

### Correções pedidas pela v10

A revisão do relatório achou um erro e três lacunas:

1. **Formato do calendário errado.** As fixtures e o `normalizar_serpapi.js`
   presumiram `calendar: [{departure, return, price, low_price}]`. A documentação
   oficial da SerpApi, consultada em 02/12/2026, diz `prices: [{outbound_date,
   return_date, price, low_price}]` (seção 5.8). Com o formato presumido, o W1
   coletaria vazio sem acusar erro.
2. **`stops=2`** em toda busca SerpApi (5.2).
3. **Fallback da comparação de 2 bilhetes** para `GRU⇄FCO` (5.6). Sem ele, a regra
   dos R$ 300 travaria as ofertas de 2 bilhetes nas três rotas open-jaw.
4. **Negação do painel idêntica em todos os casos** (7.5). A sessão expunha
   `sem_token_cadastrado` na resposta.

As outras decisões da sessão foram aceitas e entraram na v10: `soma_2_bilhetes`,
o maior valor entre as pernas para escalas e duração, os textos da mensagem, o
`[token mascarado]`, a bagagem mista como `nao_incluida` (provisória até o passo 6)
e o aviso de coletor só abaixo da metade.

## Repositório

Branch `claude/sweet-brown-139kou` do `antere-hue/eurotrip`.

| Arquivo | sha256 | Commit |
|---|---|---|
| `projeto-italia/voos_schema.sql` | `3b82a115…c78f79f` | 7d0a315 |
| `projeto-italia/voos_schema_sem_transacao.sql` (não usado) | `bc03dd62…cb3bb5ea` | c145afa |
| `projeto-italia/voos_schema_01_simular.sql` | `62f33fdc…bbad745` | 32f0f81 |
| `projeto-italia/voos_schema_03_conferir.sql` | `f8f7e617…c9c20fa` | 32f0f81 |
| `projeto-italia/ESPECIFICACAO-ETAPA-1.md` | v9 `c69eeab1…deda569`; **v10 `d5f860ec…6328c8a` a commitar** | 91599e5 |
| `workflows/ZZ_Voos_Schema_Aplica.json` | — | 32f0f81 |
| `workflows/ZZ_Voos_Destinatarios.json` | — | fa9d866 |
| lógica do passo 3 | ver acima | 9bbb205 |

## Pendente com o Rodrigo

1. **Decidir sobre o número de WhatsApp da Antere** em quatro JSON antigos do
   branch (`04_Regua_Followup`, `Captura_Inicial`, `Geração_de_Proposta`,
   `Sub_Criar_Lead_RDStation`), num link `wa.me/` da assinatura de e-mail. Fora do
   escopo deste projeto: o teste 23 só informa esses arquivos, sem falhar.
2. **O `insert` do `voos.painel_tokens`** — só antes do passo 9.

## Observação de escopo

O token do conector Cloudfy tem `postgres:read`, `n8n:read` e `n8n:write`. Sem
`postgres:write`, toda escrita no banco passa por um nó Postgres de um workflow do
n8n.
