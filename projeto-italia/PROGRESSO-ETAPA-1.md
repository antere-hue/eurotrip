# Etapa 1 — progresso

Registro do que já foi feito. A especificação é
`projeto-italia/ESPECIFICACAO-ETAPA-1.md` (v12) e continua sendo a fonte do
**que** construir; este documento diz **o que está pronto**. Se os dois divergirem
sobre uma decisão, a especificação vale.

As duas cópias — a do branch e a do Projeto do claude.ai — têm de ser iguais. As
sessões de Code leem a do branch.

Atualizado em 03/12/2026.

## Os 11 passos da seção 11

| # | Passo | Situação |
|---|---|---|
| 1 | Aplicar o `voos_schema.sql` | **Concluído em 02/12/2026** |
| 2 | Inserir as linhas de `voos.destinatarios` | **Concluído em 02/12/2026** |
| 3 | `workflows/src/` com `veredito.js`, fixtures e runner | **Concluído em 02/12/2026**, com as correções da v10 |
| 4 | Construir o W4 | **Concluído em 02/12/2026** |
| 5 | Construir o W1 inativo, com os envios desligados | **Concluído em 03/12/2026** |
| 6 | Ativar o W1, coletar 48h | **6a, 6a.2, decisão 44 e 6a.3 concluídos em 03/12/2026** (W1 ativo, chave fora das execuções, "sem resultados" vira `sem_tarifa`, W4 publicado e provado); janela de 48h desde 03:09:32 UTC de 03/12; 6b pendente |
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

**48 testes, 48 passaram, saída 0** depois das correções da v10 (eram 42). Dos 29 itens da seção 10.1:

| Situação | Itens |
|---|---|
| Passou no runner | 1 a 5c, 6 a 19, 23, 24, 25 |
| Provado no passo 1, depende do banco | 20, 21 |
| Parcial até o passo 7 (manifesto de sha256) | 22 |
| Provado em operação real (passo 6a.3, 03/12/2026, com o W4 publicado) | 26 |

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

`veredito.js`: `ad47019b…bd975c7`. Manifesto: `8c704928…cba91f69b`. (Antes das correções: `e2ecffa8…a98e917` e `37f9468e…d70a0bd3`.)

Commits: **91599e5** (especificação v9), **f25629c**, **5d5534b**, **9bbb205**, **54fe97f** (especificação v10 e este registro), **f7c36f1** (correções).

### Correções da v10 — feitas

A revisão do relatório achou um erro e três lacunas. As quatro foram corrigidas, e
para cada uma a sessão desfez a correção e confirmou que o teste dela falha.

| Correção | O que mudou | Teste |
|---|---|---|
| **Formato do calendário** (5.8) | Fixtures e `normalizar_serpapi.js` passam a ler `prices`, `outbound_date` e `return_date` (este só em `type=1`). Resposta com `calendar` no lugar de `prices` vira `status = 'erro'` em `voos.buscas`, com o motivo e a cota contada; `prices: []` continua `sem_tarifa` | falha se desfeita |
| **`stops=2`** (5.2) | Nas 9 requisições SerpApi montadas (calendários, detalhes de bilhete único e as duas pernas da confirmação), gravado na `requisicao` | falha se desfeita |
| **Fallback da comparação** (5.6) | Mesma rota, senão `GRU⇄FCO`, senão nenhuma. Testes 10 e 11 repetidos numa rota open-jaw: R$ 150 não confirma; R$ 600 confirma e sai `vs 1 bilhete GRU⇄FCO R$ 9.000 (economia R$ 600)` | falha se desfeita |
| **Negação do painel** (7.5) | As quatro respostas são iguais byte a byte; os motivos ficam só na saída interna | falha se desfeita |

**Achado a mais, que teria custado caro:** o planejamento montava o calendário com
`outbound_date_start` e `outbound_date_end`, parâmetros que esse engine não
reconhece. O certo é `date_range_start` e `date_range_end` (5.8). Sem a correção, a
SerpApi provavelmente usaria o intervalo padrão — de hoje até o fim do mês
seguinte — e nenhuma data de outubro de 2027 seria coletada. O teste do `stops=2`
também confere isso, e que `round_trip_days` só aparece em `type=1`.

**Rótulo novo:** `sem bilhete único para comparar` entrou no `veredito.js` como o
**quinto** da ordem fixa da seção 6, depois de `bagagem não confirmada`. Aceito e
registrado na especificação v11 (decisão 40).

As outras decisões da sessão foram aceitas na v10: `soma_2_bilhetes`, o maior valor
entre as pernas para escalas e duração, os textos da mensagem, o
`[token mascarado]`, a bagagem mista como `nao_incluida` (provisória até o passo 6)
e o aviso de coletor só abaixo da metade.

## Passo 4 — o W4

**`Voos_Italia_Erro`** (`FMJxBOdhzPi7e74h`), versão `000922af-4f1f-414e-bd59-d9f42def9669`,
inativo de propósito, tag `VIAGEM` (criada neste passo). Conferido por fora pelo
conector em 02/12/2026: `01_gatilho_erro` → `02_montar_aviso` →
`03_ler_destinatarios` → `04_enviar_whatsapp`; `postgres_cloudfy` no `03`,
`Header Auth - Evolution Camburí` no `04`; `saveDataSuccessExecution: none`,
`saveDataErrorExecution: all`, fuso de São Paulo, sem workflow de erro,
`availableInMCP: false`. Nenhum número no texto dos nós.

**O conector grava credencial em nó HTTP.** Era a pergunta que decidia o caminho do
W1, e a resposta é sim, lida na definição gravada. O W1 vai pelo conector, sem
plano B.

O `02_montar_aviso` é o `workflows/src/aviso_erro.js` inteiro (sha256
`b46b3083…062ff8a`, idêntico ao gravado) mais duas linhas de código do nó. Ele
**limpa a mensagem de erro antes de montar o aviso**: a chave da SerpApi vai na URL,
e um erro de nó HTTP pode trazer a URL inteira. Troca o valor de `api_key`, `key`,
`token`, `apikey`, `access_token` e `secret` por `***`, mascara os cabeçalhos
`Authorization` e `X-Access-Token`, corta a URL na `?` e limita o texto a 300
caracteres.

O nó de envio copia o do monitor atual, lido com dígitos mascarados: `httpRequest`
4.4, corpo `{number, text}`, um envio a cada 2 s, 2 tentativas a cada 2 s.

Runner: **55 de 55**, saída 0. Um teste novo confere a cópia do `02` no JSON contra o
manifesto. A varredura de dados sensíveis passou a ignorar sequências dentro de um
sha256 de 64 caracteres, e continua pegando um telefone e um cabeçalho plantados.

Snapshots: `mws_ePbjaMFEhNbY`, `mws_g2ANeuvu4Uva`, `mws_Sj3UmsYoRs9C`. No branch:
**0dbdac0** (o `.gitignore` passou a ignorar o arquivo local da chave do n8n) e
**41afa6d** (W4, `aviso_erro.js`, testes, manifesto).

**Lacuna pequena, anotada:** a Evolution autentica por um cabeçalho `apikey`, e a
limpeza cobre `apikey=` mas não `apikey:`. Risco baixo — o n8n raramente imprime
cabeçalhos numa mensagem de erro —, mas a correção é acrescentar `apikey` à lista de
cabeçalhos do `aviso_erro.js` e regravar o `02`.

## Passo 5 — o W1

**`Voos_Italia_Coleta`** (`5yXBvFrm6PBBm77w`), versão `613cf52f-9956-48b9-ab39-f19ffc778976`,
**inativo e nunca executado**, tag `VIAGEM`, workflow de erro W4
(`FMJxBOdhzPi7e74h`), fuso de São Paulo, `saveDataSuccessExecution: none`,
`saveDataErrorExecution: all`, `availableInMCP: false`. 39 nós: 33 de fluxo, o título
e 5 notas de etapa. `ENVIAR_ALERTAS: false` no `00_config`.

Gerado por `workflows/src/montar_w1.js` (JSON em `workflows/Voos_Italia_Coleta.json`).
Conferido em 03/12/2026 pelo conector, no schema interno do n8n: os 39 nós e as
conexões têm o mesmo md5 (forma canônica do jsonb) que o JSON do repositório;
credenciais as da 8.2; nenhuma sequência de 10+ dígitos fora de sha256, nenhum
`@s.whatsapp.net`, `api_key=` ou cabeçalho de autenticação com valor.

- **Toda hora grava, sem Merge:** as duas saídas do `04` vão ao `05f`, e as duas do
  `05g` vão ao `07`; todo nó desse caminho devolve ao menos um item.
- **Falha da SerpApi chega ao W4:** `05a` falha → `05c` decide 1 retry → `05e` → as
  duas tentativas são gravadas → depois do alerta, `11b`/`11c` param com erro.
- **Banco fora no início:** espera 20 s (`02e`), lê de novo (`02f`), e `02g` para com erro.
- A Account API é lida **toda hora** (não gasta cota); a resposta crua só passa pelo `02b`.

Descrição do workflow encurtada para "(7 h/dia)" pelo limite de 255 caracteres do
MCP do n8n.

Snapshots: `mws_BhDszdTobopw` (antes do `availableInMCP` temporário) e
`mws_uBwogZReuER3` (antes da gravação completa). Runner: **81 de 81**, saída 0;
24 mutações de desfazer-a-correção, todas pegas. No branch: **04e53c2** (parte A) e
**70ab14b** (parte B).

**Riscos para o passo 6:** a forma de lista do `queryReplacement` foi provada no
passo 5b (abaixo); o `cache` da SerpApi
é tratado como falso (cada busca conta 1); o cruzamento de cota só vê o que esta
execução gastou; o `json_restrictor` e as frases reais de bagagem ficam para o passo 6.

## Passo 5b — teste do parâmetro do Postgres

Prova de que `options.queryReplacement = ={{ [ JSON.stringify($json.lote) ] }}`, a
forma usada no `08`, `09` e `11` do W1, chega inteira ao Postgres: sem partir nas
vírgulas e sem estragar as aspas.

**`ZZ_Voos_Teste_Parametro`** (`POqbIFD1GJ7FApn6`). Tinha 3 nós: gatilho manual, Code
com um lote de 3 textos e um nó Postgres 2.6 com `postgres_cloudfy`, que só lia. Foi
criado pelo conector, com a tag `VIAGEM`, **sem workflow de erro** e com
`availableInMCP: true` para poder ser disparado. Executado **uma única vez**, com
aprovação: execução **158984**, `success`, em 03/12/2026 às 01:14:15 UTC (02/12/2026,
22:14:15 de São Paulo). Arquivado logo depois, não apagado. Nada foi gravado no banco.

| Campo | Esperado | Obtido |
|---|---|---|
| tipo | `array` | `array` |
| qtd | `3` | `3` |
| t1 | `a, b, c` | `a, b, c` |
| t2 | `aspas "duplas" e 'simples'` | `aspas "duplas" e 'simples'` |
| t3 | `vírgula,no,fim,` | `vírgula,no,fim,` |

Tudo igual ao esperado. O W1 não foi tocado.

## Passo 6a — W1 ativado e a primeira hora conferida

**Gravação** (uma só, com aprovação), pelo conector: snapshot **`mws_JTXGyg74Zr6n`**.
Versão `613cf52f-9956-48b9-ab39-f19ffc778976` → **`91645799-508e-413e-b78b-4f477cf02fbe`**.
Duas mudanças, nada mais:

- `02a_ler_conta_serpapi`: parâmetro de consulta
  `json_restrictor=total_searches_left,this_month_usage,plan_renewal_date,searches_per_month`
  (`sendQuery: true`, `specifyQuery: keypair`). O `02b` usa só os três primeiros campos.
- Settings: `saveDataSuccessExecution: all` (antes `none`).

Conferido por SQL no `raregoat.workflow_entity`: md5 de cada um dos 39 nós igual ao
montado localmente, e só o `02a` difere do passo 5 (novo md5 `1fe7c28d…192d3e`);
conexões `b316b820…bc819ded8f1540a22630dbec`, iguais; as 11 credenciais nos mesmos nós
com os mesmos ids; `ENVIAR_ALERTAS: false` no `00_config`; `errorWorkflow` = W4
(`FMJxBOdhzPi7e74h`); demais settings iguais ao 8.6.

**Ativação** (com aprovação): snapshot **`mws_zoqzq1ScD1qd`**, em 03/12/2026 às
01:43 UTC (02/12, 22:43 de São Paulo). Leitura direta: `active: true`,
`activeVersionId` = `91645799…`, tag `VIAGEM`, 0 execuções. Nenhuma execução manual.

**Primeira execução agendada: 159058**, `success`, gatilho, de 02:00:00 a 02:00:06 UTC
(23:00 de São Paulo). Hora sem slot SerpApi: só Aviasales e a leitura da conta.

| Tabela | Fonte | Status | Linhas |
|---|---|---|---|
| `voos.buscas` | `aviasales_dates` | `ok` | 3 (GRU⇄FCO rt, GRU→FCO ida, FCO→GRU volta) |
| `voos.buscas` | `aviasales_dates` | `sem_tarifa` | 3 (NAP→GRU, BRI→GRU, BDS→GRU) |
| `voos.buscas` | `serpapi_*` | — | 0 (hora sem slot) |
| `voos.ofertas` | `aviasales_dates` | `valido` | 4 |

Cota SerpApi gasta: 0. Sem erro, então o W4 não foi acionado.

**`api_key` nos dados da execução 159058: SIM.** Consulta só booleana
(`position('api_key' in data) > 0`) na coluna `data` do `raregoat.execution_data`; o
conteúdo não foi lido nem mostrado. A coluna `workflowData` não entrou (ela tem o texto
`api_key` nos comentários do código e daria falso positivo).

**Decisão (tabela do 6a):** sucesso com `api_key` presente → **W1 continua ativo**,
Rodrigo avisado. Como o `02a` roda toda hora e agora toda execução com sucesso é
guardada, **cada execução do W1 a partir da 159058 deve ter o mesmo problema** até a
correção.

**Proposta, não aplicada:** o `02a` só roda nas 7 horas de slot SerpApi (00, 01, 02, 03,
04, 09 e 15h); nas outras horas, `conta = null` e o `03` não precisa da conta. Isso
reduz de 24 para 7 execuções por dia com a resposta da Account API guardada, mas não
zera. Para zerar, a 6b decide entre: descobrir, sem ler a chave, se o `json_restrictor`
foi aplicado (por exemplo, um booleano para um campo que ele deveria cortar) ou se a
chave vem de outro lugar da execução; ou voltar `saveDataSuccessExecution` para `none`
nas horas sem necessidade. Testar localmente antes de qualquer gravação.

**Repositório:** `workflows/Voos_Italia_Coleta.json` e `montar_w1.js` continuam na
versão do passo 5 (o 6a só grava este arquivo). A 6b leva para o montador a mudança do
`02a` e das settings descritas acima.

**Fica para a 6b:** o Rodrigo apagar as execuções com a chave; decidir e testar a
correção do `02a`; acompanhar as 48h (slots SerpApi das 00h às 04h, 09h e 15h, cota,
truncamento, formatos reais de resposta); ler os nós de resposta de fonte só se a
ferramenta filtrar por nó sem trazer o `02a` nem o `14`.

## Passo 6a.2 — tirar a chave da SerpApi das execuções salvas

**Parte 1 — feita e conferida (03/12/2026, 02:13 UTC = 23:13 de 02/12 em SP).**
Uma gravação no W1 (`5yXBvFrm6PBBm77w`), com o clique do Rodrigo, depois do snapshot
`mws_SgMv39VqbZBM`: só `saveDataSuccessExecution: none` (o resto das settings igual).
Conferido por leitura direta: `active: true`, nós e conexões iguais aos da `91645799…`,
settings com `none`. Uma gravação só de settings **não muda** `versionId` nem
`activeVersionId` no n8n (as settings ficam em `workflow_entity`): a versão ativa seguiu
`91645799…`, comportamento do n8n e não falha.

**Execuções que guardaram a chave:** só a **159058** (W1, 02:00 UTC de 03/12). Não houve
outra execução do W1 entre ela e a parte 1.

**Parte 2 — primeira tentativa (parada às 02:26 UTC).**

1. **W5 `Voos_Italia_Cota` criado:** id **`JX6ApsdKEzU9vlim`**, versão
   `e03b71d3-d79f-4b12-8f55-3962c6fd0a44`, **inativo**, tag VIAGEM. Nós:
   `01_chamado_pelo_w1` (gatilho de sub-workflow) → `02_ler_conta_serpapi` (HTTP
   `account.json`, a mesma credencial da SerpApi do `02a`, por referência; erro segue
   como dado) → `03_so_quatro_campos` (Code: devolve só `total_searches_left`,
   `this_month_usage`, `plan_renewal_date`, `searches_per_month`; com erro ou formato
   inesperado, devolve objeto vazio). Settings: `saveDataSuccessExecution` e
   `saveDataErrorExecution` `none`, sem workflow de erro, fuso de SP, `callerPolicy`
   `workflowsFromSameOwner`. Desvios: `saveManualExecutions: false` a mais (para nem
   execução manual guardar a resposta); o comentário do Code diz `02_so_quatro_campos`,
   o nó se chama `03_so_quatro_campos`.
2. **Teste local passou** (dados simulados, chave falsa): só os 4 campos saem, em
   nenhum caso a chave vaza (nem com erro HTTP trazendo a URL); resposta completa →
   fonte `account_api`; vazio, sem item, erro e fora do formato → `extrairConta` nulo →
   plano B `contagem_propria` com 200/225 (decisão 39). O `02b` fica igual.
3. **Gravação no W1 recusada pelo n8n e desfeita.** Às 02:24 UTC a gravação (só o `02a`
   trocado por Execute Workflow chamando o W5, settings com `none`; snapshot
   `mws_jaykr7pdaMwt`) voltou com HTTP 400: *"references workflow JX6ApsdKEzU9vlim
   (Voos_Italia_Cota) which is not published. Please publish all referenced
   sub-workflows first."* Mesmo com o 400, o n8n deixou salva e marcada como ativa a
   versão `5c1334a6-3854-417d-95ca-2e3e0b81607f` com o `02a` novo — estado ambíguo.
   Às 02:26 UTC o W1 voltou ao snapshot `mws_jaykr7pdaMwt` (o estado da parte 1;
   snapshot do rollback `mws_asyLonYxED8A`). Conferido por leitura direta: `active:
   true`, versão ativa `2555bf5d-7b16-4284-a5cc-6a3c711930a0` (nova por causa do
   rollback), **39 de 39 nós iguais aos da 6a**, conexões `b316b820…`,
   `saveDataSuccessExecution: none`, workflow de erro W4. Nenhuma execução rodou
   enquanto a versão `5c1334a6` esteve salva (02:24–02:26 UTC).

**Por que parou:** o n8n exige o W5 **publicado (ativo)** para o W1 referenciá-lo, e o
prompt pedia o W5 inativo. Publicar o W5 não faz ele rodar sozinho (o único gatilho é
ser chamado pelo W1), mas é desvio do combinado: decisão do Rodrigo.

**Estado entre 02:26 e 02:46 UTC:** W1 ativo com o `02a` antigo e `saveDataSuccessExecution: none` —
execuções de sucesso não guardam dados, então a chave não é gravada nelas. Execuções
**com erro** ainda guardam dados (`saveDataErrorExecution: all`) e podem trazer a
resposta do `02a`. O item 5 (contagem por SQL) e o item 6 (voltar a `all`, início das
48h) não foram feitos.

**Decisão 43 (alterada pelo Rodrigo em 03/12/2026):** o W5 fica **publicado**, porque o
n8n exige isso para um sub-workflow chamado pelo W1; o único gatilho dele é a chamada do W1.

**Parte 2 — concluída.**

4. **W5 publicado** (clique): snapshot `mws_4ZXGF9oSTHHn`. Conferido às 02:36:46 UTC:
   ativo, `versionId` = `activeVersionId` = `e03b71d3…`, tag VIAGEM, settings intactas.
5. **W1 gravado** (clique) às **02:46:21 UTC** com o mesmo payload recusado antes, depois
   do snapshot **`mws_j2pCiSRx29U2`**. Sem erro. Versão nova
   **`5b405d6f-5460-4d9a-b8a2-9aae5e7de0b6`** (= versão ativa). Conferido por leitura
   direta: `active: true`; **39 de 39 nós iguais ao esperado**, só o `02a` difere da 6a
   (Execute Workflow chamando o W5, md5 `7fce0f7c…`); conexões `b316b820…`; credenciais
   dos outros nós iguais (md5 dos nós iguais); `saveDataSuccessExecution: none`; a linha do
   `workflow_history` da versão ativa tem o `02a` como `executeWorkflow`.
6. **Teste ajustado pelo Rodrigo** (com `none` no W1 e o W5 sem salvar nada, contar na
   execução das 00h00 não provaria nada):
   - **Execução das 00h00 SP (03:00 UTC):** sem erro (nenhuma execução guardada do W1 ou
     do W5; o W1 guarda as de erro) e `voos.buscas` cresceu do id 6 ao 13 às 03:00:07 UTC
     (1 calendário SerpApi GRU⇄FCO ok + 6 Aviasales).
   - **W1 religado** para `saveDataSuccessExecution: all` (clique) às **03:09:32 UTC**
     (00:09 SP), snapshot **`mws_LuYigNzVa8YU`**. Conferido: ativo, versão ativa
     `5b405d6f…`, `02a` novo, settings completas. **A janela de 48h conta daqui.**
   - **Contagem** (só a coluna `data`, execuções do W1 e do W5 depois da religação): a
     da 01h00 SP (**159251**) e as seguintes (159327, 159399, 159476, 159558, até 05h00
     SP) → **0** com `api_key`. Nenhuma execução do W5 guardada (como previsto).
   - Correção de premissa: a hora 00h00 já tem busca SerpApi (calendário RT); a 01h00
     é a primeira **guardada** com o `02a` novo.

**Achado para a 6b — "sem resultados" da SerpApi vira falha.** As execuções 159251
(01h SP), 159399 (03h) e 159476 (04h) terminaram com **erro**: a SerpApi respondeu *"Google
Flights [Calendar] hasn't returned any results for this query."* (detalhe RT GRU⇄FCO;
calendário de volta NAP→GRU; calendário de volta BDS→GRU). O `06a` trata isso como erro, o
`05c` gasta o retry (mais 1 busca de cota, mesma resposta) e o `11c` para o W1 com erro
(o W4 é chamado). Custo: 2 buscas por slot em vez de 1 (ids 14–15, 29–30, 37–38). As buscas
e o Aviasales foram gravados normalmente. O W4 está inativo e não guardou execução; não
foi verificado se mandou mensagem. Resolvido na decisão 44 (abaixo).

## Passo 6a.3 — o aviso de erro (W4) não disparava

**Diagnóstico.** O W1 terminou com erro 3 vezes na madrugada de 03/12 (execuções 159251,
159399 e 159476, `mode: trigger`), e nenhum WhatsApp chegou. O W1 aponta para o W4
(`errorWorkflow` = `FMJxBOdhzPi7e74h`). O W4 estava `active: false` e com
`activeVersionId` nulo: **nunca tinha sido publicado**. O n8n desta instância é o
**2.20.11**, que trabalha com versão publicada.

**O que achei nos metadados, sem ler dados:** nenhuma evidência direta de chamada recusada.
As três execuções não têm linhas em `execution_metadata`, `event_destinations` está vazio e
o log de eventos do n8n fica em arquivo, fora do alcance do conector. A
`workflow_publish_history` não tinha nenhuma linha do W4; o W1 e o W5 têm as deles. Uma
ressalva: o W4 não guarda execução bem-sucedida, então "nenhuma execução" só prova que ele
não falhou. O que prova que ele não foi chamado é o WhatsApp que não chegou. A seção 8.7 da
especificação ("o W4 fica inativo") partiu de um comportamento de versões antigas do n8n.

**W4 publicado** (clique do Rodrigo), 03/12/2026 às 10:51:48 UTC. Snapshot
`mws_UfaQWJp7v9AB`. Leitura direta: `active: true`, `activeVersionId` =
`000922af-4f1f-414e-bd59-d9f42def9669`, **a mesma versão do passo 4**. Nós (md5
`59a6f492…`), conexões e settings iguais aos de antes de publicar. Primeira linha do W4 na
`workflow_publish_history`: `activated`.

**Prova com falha real e controlada:**
- `ZZ_Voos_Teste_Erro`, id **`lac8oHeVfPH5G9hg`**, tag `VIAGEM`. Dois nós: Schedule Trigger
  `5 8 3 12 *` (só 08:05 SP de 03/12) e Stop and Error com `teste do W4, pode ignorar`.
  Settings: `errorWorkflow` = W4, `saveDataErrorExecution: all`,
  `saveDataSuccessExecution: none`. Nenhuma credencial nem chamada externa.
- Ativado (snapshot `mws_C8UPaJfRiDyQ`). Rodou às 11:05:00 UTC: execução **159953**,
  `status: error`, 26 ms.
- **O n8n chamou o W4 no mesmo instante:** execução **159955**, `mode: error`, início
  11:05:00.089 UTC. Ficou `running` por alguns minutos, junto com duas execuções de outros
  workflows iniciadas no mesmo minuto (lentidão da instância, não do W4). Às 11:21 UTC a
  linha já não existia. Como o W4 apaga execução bem-sucedida e guarda a com erro, ele
  terminou **sem erro**. A Evolution `rodrigo-camburi` estava `open`.
- **O Rodrigo confirmou que o aviso chegou no WhatsApp.** A Fabi não tem
  `recebe_operacional`; ela não confirmou se deixou de receber.
- ZZ desativado (snapshot `mws_ycEcmpvVgVjZ`). Para arquivar foi preciso ligar
  `availableInMCP` nas settings dele (snapshot `mws_Mmt5Kv5YKaKL`). Depois, arquivado. A
  execução 159953 continua guardada.

**Teste 26 provado:** uma falha real de um workflow que aponta para o W4 disparou o W4, e o
aviso chegou ao destinatário operacional. Condição: **o W4 tem de estar publicado.** A
especificação v12 (8.7) ainda diz "fica inativo" e precisa mudar na v13.

**Achado lateral:** o passo 4 registra a tag `VIAGEM` no W4, mas a leitura de 03/12 mostra o
W4 sem tag. Não mexi: fica para quando o W4 for regravado.

## Decisão 44 — "sem resultados" da SerpApi é `sem_tarifa`

**Regra (Rodrigo, 03/12/2026):** quando a SerpApi responder *"hasn't returned any results
for this query"* (calendário ou detalhe), a busca é gravada com `status = sem_tarifa`, o
texto vai para `erro_detalhe`, **não há retry** e a execução **não termina com erro**.
Qualquer outro erro segue como antes: 1 retry e, se falhar de novo, o `11c` para o W1 com
erro e o W4 avisa.

**O que mudou no W1** (só dois Code nodes; os módulos colados acima de cada um não mudaram):
- `05c_conferir_serpapi`: reconhece o texto (regex `hasn['’]t returned any results for this
  query`, sem diferenciar maiúsculas, aceita o erro como texto ou como objeto) e não conta
  como falha → `tentar_de_novo = false`. Sai também `sem_resultados`.
- `06a_normalizar_serpapi`: com esse texto, a linha de `voos.buscas` sai `sem_tarifa`,
  `erro_detalhe` = o texto limpo por `AvisoErro.limpar`, `datas_recebidas` nula, nenhuma
  oferta. Como o status não é `erro`, `serpapi_falhou` = false e o `11b` não manda ao `11c`.
- `cota_consumida` continua **1** nessas linhas (a SerpApi cobra a busca).

**Teste local** (`test_44.js`, simula `$` e `$input` e roda o código dos dois nodes) — tudo passou:

| Caso | Resultado |
|---|---|
| Mensagem real do calendário (*"Google Flights Calendar hasn't returned…"*) | `sem_tarifa`, 1 tentativa, sem retry, `serpapi_falhou` false, texto em `erro_detalhe` |
| Mensagem real do detalhe (*"Google Flights hasn't returned…"*) | idem |
| Mesmo texto dentro de um objeto de erro HTTP 400 | `sem_tarifa` |
| "Invalid API key" | `erro` + retry (`erro`), `serpapi_falhou` true |
| HTTP 500 com URL contendo chave fictícia | `erro` + retry; a URL é cortada, a chave não aparece |
| Resposta com preços | `ok`, 1 oferta |

**Gravação** (com o clique do Rodrigo), 03/12/2026 às **10:32:50 UTC**: snapshot antes da
gravação `mws_Qa7Nojb8gSoN`; versão nova `ad92977f-7fb1-438b-bf10-98be8813d200`.

**Conferência por leitura direta** (`raregoat.workflow_entity`): `active` true,
`activeVersionId` = `versionId` = `ad92977f…`, 39 nós, conexões `b316b820…` (iguais), settings
`saveDataSuccessExecution: all` e `saveDataErrorExecution: all` (sem mudança). Por md5 de
cada nó, só dois diferem da versão do 6a.2: `05c_conferir_serpapi` `84ca817d…` e
`06a_normalizar_serpapi` `3a75c171…`, os dois iguais ao montado localmente. Os outros 37
iguais, inclusive o `02a` (`7fce0f7c…`).

**Prova combinada:** na próxima hora com busca SerpApi (09h ou 15h SP de 03/12), a execução
não pode terminar com erro por "sem resultados", e não pode haver linha `retry = true` com
esse texto em `voos.buscas`. **Por pedido do Rodrigo, não acompanhei as 9h nem as 15h**:
a conferência fica para a 6b.

**Fontes do repositório ainda atrás do W1 vivo:** `workflows/src/montar_w1.js` e
`workflows/Voos_Italia_Coleta.json` estão na versão do passo 5. Falta incorporar o `02a`
chamando o W5 (6a.2) e a decisão 44 (05c e 06a), e rodar de novo o teste do repositório.

**Duas frases da v12 que não batem com `voos.buscas`** (lido em 03/12/2026, só SerpApi,
ids 7 a 38). Não mudei a especificação: ela tem de ser igual à do Projeto.
- Decisão 44, "5 de 8 chamadas voltaram assim": foram **6 de 8** chamadas (ids 14, 15, 29,
  30, 37, 38), ou **3 de 5** buscas sem contar o retry.
- Seção 12, "só as buscas com datas do fim de outubro voltaram sem resultados; as de 01 a
  21/10 vieram": os dois calendários de volta (NAP→GRU e BDS→GRU) pediram **10/10 a 01/11**
  e não trouxeram nenhuma data, nem as de meados de outubro. Só o detalhe (21/10 → 31/10)
  é de fim de outubro. Os que vieram (RT e ida GRU→FCO, 21 datas cada) são de 01 a 21/10.
  A hipótese da venda não aberta pode valer, mas falta separar data de rota: a 6b vê se o
  calendário FCO→GRU e o BRI→GRU (dias pares) voltam com datas.

## Repositório

Branch `claude/sweet-brown-139kou` do `antere-hue/eurotrip`.

| Arquivo | sha256 | Commit |
|---|---|---|
| `projeto-italia/voos_schema.sql` | `3b82a115…c78f79f` | 7d0a315 |
| `projeto-italia/voos_schema_sem_transacao.sql` (não usado) | `bc03dd62…cb3bb5ea` | c145afa |
| `projeto-italia/voos_schema_01_simular.sql` | `62f33fdc…bbad745` | 32f0f81 |
| `projeto-italia/voos_schema_03_conferir.sql` | `f8f7e617…c9c20fa` | 32f0f81 |
| `projeto-italia/ESPECIFICACAO-ETAPA-1.md` | v12 `7730721a…fe19491c` (v11 `a1581661…16b51673` em 486f550) | este commit |
| `projeto-italia/PROGRESSO-ETAPA-1.md` | **esta versão a gravar** | — |
| `workflows/ZZ_Voos_Schema_Aplica.json` | — | 32f0f81 |
| `workflows/ZZ_Voos_Destinatarios.json` | — | fa9d866 |
| lógica do passo 3 | ver acima | f7c36f1 |
| `.gitignore` | — | 0dbdac0 |
| `workflows/Voos_Italia_Erro.json`, `workflows/src/aviso_erro.js` | `aviso_erro.js` `b46b3083…062ff8a` | 41afa6d |
| `workflows/Voos_Italia_Coleta.json`, `workflows/src/montar_w1.js`, testes do W1 | ver `manifesto_sha256.json` | 70ab14b |

## Pendente com o Rodrigo

1. **Decidir sobre o número de WhatsApp da Antere** em quatro JSON antigos do
   branch (`04_Regua_Followup`, `Captura_Inicial`, `Geração_de_Proposta`,
   `Sub_Criar_Lead_RDStation`), num link `wa.me/` da assinatura de e-mail. Fora do
   escopo deste projeto: o teste 23 só informa esses arquivos, sem falhar.
2. **O `insert` do `voos.painel_tokens`** — só antes do passo 9.
3. **Apagar na interface do n8n a execução 159058 do W1**, a única que guarda a
   resposta da Account API com a chave (ver passos 6a e 6a.2). Avisado em 03/12/2026.
   Depois do 6a.2, nenhuma outra execução guardou a chave.
4. ~~Decidir se o W5 pode ser publicado~~ — decidido: publicado (decisão 43 alterada).
5. ~~"Sem resultados" da SerpApi derruba o W1 e gasta retry~~ — decidido (decisão 44) e
   gravado no W1 em 03/12/2026 às 10:32:50 UTC; a prova na hora seguinte com SerpApi fica
   para a 6b.

## Para os próximos passos

- A nota provisória do W2 (`tXocpPjqOa9GKJlP`) ainda diz que as constantes
  `RODRIGO` e `TODOS` ficam no `05_ranking_veredito`. Contradiz a especificação;
  reescrever no passo 7.
- O W2 e o W3 ainda não têm a tag `VIAGEM` (o W1 já tem); ela entra quando cada um for construído. Os três apontam para o W4 como workflow de erro.
- **A cota passa a vir da Account API da SerpApi** (especificação v11, 5.1). O monitor antigo usa a mesma chave, e o ciclo da cota não é o mês do calendário.
- **O W1 nasce com `ENVIAR_ALERTAS: false`** (v11, 7.3), para o passo 6 coletar 48h sem mensagem.

## Observação de escopo

O token do conector Cloudfy tem `postgres:read`, `n8n:read` e `n8n:write`. Sem
`postgres:write`, toda escrita no banco passa por um nó Postgres de um workflow do
n8n.
