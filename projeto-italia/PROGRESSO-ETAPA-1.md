# Etapa 1 — progresso

Registro do que já foi feito. A especificação é
`projeto-italia/ESPECIFICACAO-ETAPA-1.md` (v13) e continua sendo a fonte do
**que** construir; este documento diz **o que está pronto**. Se os dois divergirem
sobre uma decisão, a especificação vale.

As duas cópias — a do branch e a do Projeto do claude.ai — têm de ser iguais. As
sessões de Code leem a do branch.

Atualizado em 09/12/2026.

## Os 11 passos da seção 11

| # | Passo | Situação |
|---|---|---|
| 1 | Aplicar o `voos_schema.sql` | **Concluído em 02/12/2026** |
| 2 | Inserir as linhas de `voos.destinatarios` | **Concluído em 02/12/2026** |
| 3 | `workflows/src/` com `veredito.js`, fixtures e runner | **Concluído em 02/12/2026**, com as correções da v10 |
| 4 | Construir o W4 | **Concluído em 02/12/2026** |
| 5 | Construir o W1 inativo, com os envios desligados | **Concluído em 03/12/2026** |
| 6 | Ativar o W1, coletar 48h | **6a, 6a.2, decisão 44 e 6a.3 concluídos em 03/12/2026** (W1 ativo, chave fora das execuções, "sem resultados" vira `sem_tarifa`, W4 publicado e provado); **6b concluído em 09/12/2026** (A1 a A9 respondidos, respostas reais no repositório, repositório igual ao que está no ar). **Passo 6 concluído.** Ressalva: a documentação do Aviasales (A5) foi lida pelo resumo da busca, não pela página |
| 7 | Construir o W2 inativo | **Concluído em 09/12/2026** (W1 ajustado pelas decisões 47 a 49, W2 inativo, `saveDataSuccessExecution` do W1 em `none`, nota do W4) |
| 8 | Ativar o W2, desativar o monitor antigo | **Concluído 12/12/2026** |
| 9 | Inserir o token e construir o W3 | **Concluído 12/12/2026** |
| 10 | Verificação externa (UptimeRobot) | **Concluído em 21/12/2026**: o monitor já existia e estava certo, e o e-mail de teste chegou |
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
| `workflows/fixtures/*.json` (5) | Desde a 6b, respostas reais sanitizadas (`"_real": true`); as inventadas (`"_sintetico": true`) foram para `workflows/fixtures/sinteticas/` |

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
  `recebe_operacional`. Em 09/12/2026 o Rodrigo registrou: "a Fabi confirmou em
  08/12/2026 que não recebeu nenhum aviso no teste de 03/12 às 8h05. Isso confirma o
  filtro recebe_operacional no W4."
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
**Feita na 6b (09/12/2026): provada.** 8 buscas "sem resultados" depois da gravação (ids 168,
182, 189, 333, 340, 484, 491, 522), todas `sem_tarifa`, `retry = false`, `cota_consumida` 1;
136 execuções do W1 desde 10:32:50 UTC de 03/12, todas `success`.

**Fontes do repositório ainda atrás do W1 vivo:** `workflows/src/montar_w1.js` e
`workflows/Voos_Italia_Coleta.json` estão na versão do passo 5. Falta incorporar o `02a`
chamando o W5 (6a.2) e a decisão 44 (05c e 06a), e rodar de novo o teste do repositório.
**Resolvido na 6b (commit 6c798f7):** o JSON gerado bate com a versão `ad92977f` em 39 de 39
nós e nas conexões.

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
  **Visto na 6b (A3):** FCO e BRI também voltaram vazios até 06/12 e as 4 rotas vieram a
  partir de 07/12. Era a data, não a rota.

## Passo 6b — análise da coleta, respostas reais e repositório em dia

Feito em 09/12/2026, só com leitura (banco `voos` e metadados `raregoat`) e repositório.
**Nada foi gravado no n8n nem executado à mão.** Janela de 48h: 03/12 03:09:32 UTC a 05/12
03:09 UTC; os números abaixo usam a janela e os dias seguintes, até 08/12 (fim do dia SP).
Datas e horas em São Paulo, salvo indicação.

### A. Conferências

| # | Pergunta | Resposta (números do banco) |
|---|---|---|
| A1 | SerpApi por dia e por slot; Aviasales por dia; cota | **SerpApi: 7 por dia de 04/12 a 08/12**, sempre nas horas 00, 01, 02, 03, 04, 09 e 15. Em 03/12 foram **10** (3 retries antes da decisão 44: ids 15, 30, 38). **Aviasales: 144 por dia** de 03/12 a 08/12 (6 chamadas × 24 h; 6 em 02/12, a primeira hora). Cota nossa por dia (`cota_consumida`): 10, 7, 7, 7, 7, 7 = **45**. Não há retry depois da decisão 44. Desde a gravação dela (10:32:50 UTC de 03/12), **136 execuções do W1, todas `success`, nenhuma com erro**. O gasto do monitor antigo não aparece no banco: a conta da SerpApi não foi lida nesta etapa. |
| A2 | `ida`/`volta` fora das views | **Confirmado.** `v_min_diario`, `v_referencias` e `v_historico_rota` só têm as 4 rotas de ida e volta (`GRU⇄FCO` e as 3 open-jaw). Nenhuma linha de `GRU→FCO`, `FCO→GRU`, `NAP→GRU`, `BRI→GRU` ou `BDS→GRU` (395 + 216 ofertas de perna). |
| A3 | Calendários de volta por rota e dia; 2 bilhetes | Tabela abaixo. **A hipótese vale para o calendário type=2:** todas as voltas pedem 10/10 a 01/11 e voltaram vazias enquanto 01/11 estava a **330 dias ou mais** (03 a 06/12), nas 4 rotas. A partir de 07/12 (329 dias) as 4 voltaram com as 23 datas. Logo, era a data, não a rota. **Ressalvas:** o calendário type=1 trouxe volta até 31/10 e 01/11 mesmo a 331–333 dias (03 e 05/12); e o detalhe 08/10→17/10 voltou vazio em 06/12, bem dentro da janela, depois de 3 dias com tarifa, então "sem resultados" também acontece por acaso. **2 bilhetes: nenhuma confirmada.** 378 ofertas (GRU⇄FCO 63, NAP 126, BRI 63, BDS 126), **nenhuma mais barata que o bilhete único** GRU⇄FCO da mesma ida e noites. A menor diferença foi **+R$ 1.021** (NAP), +1.050 (FCO), +1.759 (BRI) e +4.503 (BDS). A regra de 5.6 só persegue a campeã do dia que economiza ao menos R$ 300; nenhuma chegou perto, então nenhuma cota foi gasta nisso. |
| A4 | `regra_normalizacao` | **Preenchida nas 1.756 ofertas:** `nenhuma` 511 (calendário 428 + detalhe 83), `soma_2_bilhetes` 378, `aviasales_x2_adultos` 867. |
| A5 | Aviasales `noites_fora_janela` | **250 de 474** linhas de ida e volta (**52,7%**). São só duas combinações, as duas voltando em **01/11**: 09/10→01/11 (**23 noites**, 125 linhas) e 08/10→01/11 (**24 noites**, 125). As válidas também são só duas: 08/10→17/10 (9 noites, 145) e 07/10→17/10 (10 noites, 79). Média de 3,3 linhas por chamada, 1,7 fora da janela. **A chamada não aceita noites.** A documentação do `prices_for_dates` não tem parâmetro de duração; tem `return_at` ("YYYY-MM or YYYY-MM-DD"). Pedir 9 a 11 noites exatas custaria uma chamada por data de volta. Consulta em **09/12/2026** pela busca na web (support.travelpayouts.com); a página em si não abriu nesta sessão, porque a rede bloqueia o host. Proposta D2. |
| A6 | `datas_recebidas` × `intervalo_pedido` | **Nenhum truncamento.** Todo calendário `ok` trouxe o intervalo inteiro: type=1 **21 de 21** (11 buscas), ida **21 de 21** (6), volta **23 de 23** (4). `pernas_truncadas` não liga. |
| A7 | `price_insights` em type=3 | **Nenhuma busca type=3 rodou** (0 de 45). Motivo: o alvo do detalhe (`alvo_manha` e `fila_detalhe`) só pega oferta de **bilhete único**, e a única fonte de bilhete único nas rotas open-jaw é o próprio detalhe type=3. Os calendários só dão bilhete único em GRU⇄FCO. Sem a semente, o type=3 nunca é escolhido. A confirmação de 2 bilhetes (type=2) também não rodou (A3). A incerteza de 5.4 continua aberta para type=3. No type=1 o `price_insights` veio nas **11 de 11** respostas com tarifa (em 08/12: `typical`, faixa 9.600–14.000, `lowest_price` 10.361). |
| A8 | `price` com adults=2 é total? | **É total. Certeza alta.** Mesmas datas e noites, mesmo dia de busca: 08/10→17/10 (9 noites) SerpApi **11.354** × Aviasales ×2 **10.518** (05 e 06/12) e 11.483 × 10.608 (08/12); 07/10→17/10 (10 noites) **11.595** e 11.466 × 10.788 (06 e 07/12). A SerpApi fica **6% a 8% acima**. Se fosse por pessoa, ficaria em ~50%. Calendário e detalhe dão o mesmo número no mesmo dia (11.354; 11.595). O `lowest_price` do `price_insights` é o preço da primeira oferta. Não é 100% porque a documentação não diz; são 4 comparações independentes e coerentes. |
| A9 | Frases de bagagem nos `extensions` | **Nenhuma.** Nas 11 respostas de detalhe com tarifa (83 ofertas confirmadas), os `extensions` de cada voo só trazem conforto e emissão: "Average legroom (79 cm)", "Below average legroom (71 cm)", "Wi-Fi for a fee", "In-seat power & USB outlets", "In-seat USB outlet", "On-demand video", "Carbon emissions estimate: N kg". O `bagagem.js` classificou as **83 como `nao_informada`**. "Wi-Fi for a fee" não dispara a bagagem paga, porque a regra exige "checked bag"; agora há teste disso. Os textos vêm em inglês mesmo com `hl=pt`. |

**Calendários de volta (type=2, 10/10 a 01/11), por dia:**

| Dia (SP) | 03:00 (A) | 04:00 (B) | Dias até 01/11 |
|---|---|---|---|
| 03/12 | NAP `erro` + retry (antes da decisão 44) | BDS `erro` + retry | 333 |
| 04/12 | FCO `sem_tarifa` | BRI `sem_tarifa` | 332 |
| 05/12 | NAP `sem_tarifa` | BDS `sem_tarifa` | 331 |
| 06/12 | FCO `sem_tarifa` | BRI `sem_tarifa` | 330 |
| 07/12 | NAP `ok`, 23 datas | BDS `ok`, 23 datas | 329 |
| 08/12 | FCO `ok`, 23 datas | BRI `ok`, 23 datas | 328 |

Os demais calendários vieram todos os dias: ida GRU→FCO `ok` 21 datas (6 de 6) e ida e volta das 00h `ok` 21 datas (6 de 6). O das 01h só falhou em 04/12 (9 noites, `sem_tarifa`, id 168).

**Prova da decisão 44** (pendente do 03/12): depois da gravação, 8 buscas voltaram "sem
resultados" (ids 168, 182, 189, 333, 340, 484, 491, 522). Todas foram gravadas `sem_tarifa`,
`retry = false`, `cota_consumida` 1, e nenhuma execução terminou com erro.

**Outros achados, sem correção nesta etapa:**
- **O alvo das 09:00 repetiu uma combinação que já tinha tarifa.** 08/10→17/10 foi detalhado
  em 03/12 às 15h e às 09h de 04, 05 e 06/12. O `alvo_manha` é a oferta de bilhete único mais
  barata da madrugada que não está confirmada. A linha do Aviasales (10.518) nunca fica
  confirmada, então volta todo dia. A D1 trata só o caso `sem_tarifa`; este fica para decisão.
- **Open-jaw nunca tem bilhete único** (A7). Pede decisão: semear o type=3 a partir dos
  calendários de volta, ou aceitar que as open-jaw só têm 2 bilhetes.
- **O Aviasales achou GRU⇄FCO mais barato que a SerpApi** (Air China CA 898 via Madri, cache):
  10.518 contra 11.327 no mesmo voo de ida e volta.
- **`low_price` só vem quando é verdadeiro.** A especificação (5.8) diz booleano em todo item;
  o normalizador grava nulo quando o campo falta. Não muda o veredito.
- **Cota:** a nossa parte é 7 por dia (~217 por mês, como planejado). O monitor antigo gasta da
  mesma chave e não foi medido aqui: com ele ligado, a trava de 25 pode chegar antes da
  renovação. Desligá-lo é o passo 8.
- **Execuções do W1 guardam dados de sucesso** (`saveDataSuccessExecution: all`, temporário),
  inclusive a saída do `14_ler_destinatarios`. Volta para `none` no passo 7.

### B. Respostas reais no lugar das fixtures

O `n8n_get_execution` não filtra por nó, então não foi usado. A leitura foi por SQL em
`raregoat.execution_data`: uma consulta recursiva parte da saída de **um** nó (05a ou 05b)
no formato flatted do n8n e só devolve o que é alcançável dali. Antes de trazer conteúdo,
uma consulta só de contagem conferiu cada caso: quantidade de elementos, nenhuma sequência de
10 ou mais dígitos e nenhuma chave. O 14, o 02a e o 15 nunca foram lidos.

| Fixture (`workflows/fixtures/`) | Origem | Busca |
|---|---|---|
| `google_flights_calendar_type1.json` | 172953, 05a | 765, 08/12 00:00, GRU⇄FCO 10 noites |
| `google_flights_calendar_type2.json` | 173103, 05a | 779, 08/12 02:00, GRU→FCO |
| `google_flights_calendar_type2_sem_resultados.json` | 167971, 05a | 484, 06/12 03:00, FCO→GRU, "Fully empty" |
| `google_flights_type1.json` | 173871, 05a | 824, 08/12 09:00, 02/10→11/10, 10 ofertas |
| `aviasales_prices_for_dates.json` | 173343, 05b (1º item, ida e volta) | 08/12 05:00, 4 linhas |

Cada uma tem `"_real": true`, `_buscado_em`, a execução e o id da busca. **Sanitização:**
`search_metadata` reduzido a `status` e `created_at` (as URLs da SerpApi têm caminho da
conta); `departure_token`, logos e imagens viram `"<removido>"`; os links do Aviasales perdem
a query string (`t=`, uuid de preço, chave de itinerário). O runner falha se aparecer chave,
token, link de conta ou sequência de 10 ou mais dígitos fora de preço.

As sintéticas foram para `workflows/fixtures/sinteticas/`. Continuam necessárias aos cenários
que a coleta real não produziu: truncamento, resultado de VCP descartado, tarifa abaixo do
teto, type=3 e os valores exatos dos testes de veredito. O caso que falha com `calendar` no
lugar de `prices` continua no runner.

### C. Repositório igual ao que está no ar

- **W1:** `montar_w1.js` agora gera o `02a` chamando o W5 (6a.2), o 05c e o 06a da decisão 44
  e `saveDataSuccessExecution: 'all'`. O `Voos_Italia_Coleta.json` gerado bate com a versão
  **`ad92977f`** nos **39 de 39 nós** e nas conexões (`b316b820…`), por md5 da forma canônica
  do jsonb, como no passo 5. Lido de novo em 09/12: `activeVersionId` continua `ad92977f…`.
- **W5:** `workflows/Voos_Italia_Cota.json`, gerado por `workflows/src/montar_w5.js` a partir
  de `workflows/src/w5_so_quatro_campos.js` (o Code inteiro). Bate com a versão publicada
  **`e03b71d3`** nos 4 de 4 nós e nas conexões (`c09ad0f2…`).
- **W4 fica publicado:** `active: true` no `Voos_Italia_Erro.json`, e o teste que exigia
  inativo agora exige publicado. Os 6 nós e as conexões batem com a versão `000922af`,
  tirando o `id` que o n8n gerou em cada nó. A `Nota` do W4 no ar ainda diz "inativo é o
  estado certo"; corrigir pede gravação no n8n e fica para outro prompt.
- **Runner** (`node workflows/src/test.js`): **92 testes, 92 passaram, saída 0** (eram 81).
  Entraram as 5 fixtures reais, o "sem resultados" real passando pelo 05c e pelo 06a, a
  decisão 44 (5 casos e a resposta boa), o W5 (os 4 campos; vazio, sem item, erro HTTP com
  chave, fora do formato, erro com números) e o 02a chamando o W5.
- **Mutações** (`python3 workflows/src/mutacoes.py`, agora no repositório): **33 de 33
  pegas**, as 24 antigas e 9 novas. As novas cobrem a decisão 44 desfeita no 05c, no 06a e na
  regex; o W5 deixando passar a chave, aceitando erro, salvando execução e com o JSON sem
  regenerar; o 02a de volta à Account API; e uma fixture real com token.

### D. Propostas, não aplicadas

Código e teste em `workflows/src/propostas/` (`node workflows/src/propostas/test_propostas.js`:
**7 de 7**). Nada disso está no W1 nem no manifesto.

- **D1 — pular combinação com `sem_tarifa` recente** (`d1_pular_sem_tarifa.js`). Regra para o
  `03_planejar_slot`: se o último detalhe de (rota, ida, volta) foi `sem_tarifa`, a combinação
  fica de fora por **2 dias**. Passado o prazo, volta **uma vez**. Se vier vazia de novo, o
  prazo vai para **4** e depois **7** dias, e fica em 7. Um `ok` zera a contagem, e erro de rede
  não bloqueia. Se todas as candidatas estiverem bloqueadas, o slot fica sem alvo e não gasta
  busca. Precisa de um campo novo no `02_ler_fila` (detalhes dos últimos 15 dias), sem custo de
  cota. Por que 2 dias: a ponta da janela abre ~1 dia por dia (A3). **Economia medida no
  replay das 14 buscas reais:** só a das 09:00 de 03/12 (id 69) teria ido para outro alvo. É
  **1 de 12 detalhes** (~8%), e a busca é redirecionada, não economizada. A economia real
  aparece quando todas as candidatas estão bloqueadas.
- **D2 — `return_at=2027-10` na chamada de ida e volta do Aviasales**
  (`d2_aviasales_return_at.js`). Não há parâmetro de noites (A5). Com o mês da volta, somem
  as voltas de 01/11, que são exatamente as 23 e 24 noites. Na resposta real de 08/12, as
  linhas que sairiam são as duas `noites_fora_janela`. Custo: zero chamada. Perda: 21/10→01/11
  (11 noites) sai do Aviasales, e o calendário de 11 noites da SerpApi continua cobrindo.
  Conferir em 24h depois de aplicar.
- **D3 — bagagem mista:** **não proponho mudança.** Os textos reais não falam de bagagem (A9).
  A regra provisória de 4.3 nunca foi exercida, e o rótulo "bagagem não confirmada" vai sair
  em toda oferta confirmada. A bagagem só aparece nas opções de reserva da SerpApi, que custam
  uma busca a mais por oferta. Fica um teste de regressão: "Wi-Fi for a fee" não é bagagem paga.

### Para a especificação v13 (não mudei: tem de ser igual à do Projeto)

- 8.7: o W4 fica **publicado** (6a.3).
- 5.8: `low_price` aparece só quando é verdadeiro.
- 4.3: os `extensions` reais não trazem bagagem; `nao_informada` é o caso normal.
- 5.4: type=3 não roda com o desenho atual (A7).
- 5.5: a documentação do Travelpayouts lista 600 requisições por minuto para o
  `prices_for_dates` (a v12 fala em 60 como menor limite relevante).

Commits desta etapa: **585a875** (B), **6c798f7** (C) e o deste registro.

## Passo 7 — ajustes do coletor e o W2 inativo

Em 09/12/2026. Decisões 45 a 49 tomadas pelo Rodrigo em 09/12 (texto na especificação v13).

### A. W1: alvo do detalhe e `return_at`

- `alvo_detalhe.js` novo (decisões 47 e 49) e `aviasales_mes_volta` no `config.js` (decisão 48). Gravado no W1
  (versão `9d1933ae`), commit **f63a754**.
- **Prova 1** (01:00 de 09/12, execução **175921**, `success`, 01:00:00 a 01:00:08): 7 buscas, nenhuma com erro.
  A ida e volta do Aviasales foi com `departure_at=2027-10` e `return_at=2027-10`; as voltas de só ida, sem
  `return_at`. As 2 ofertas dela são válidas, com volta até 17/10/2027: nenhuma `noites_fora_janela`
  (eram 52,7% na 6b).
- **Prova 2** (09:00 de 09/12, execução **176746**, `success`, 09:00:00 a 09:00:16): o detalhe foi
  GRU⇄FCO **13/10→24/10/2027**, `ok`. Nunca tinha sido detalhada: não é 02/10→11/10 (ok em 08/12 09:00) nem
  01/10→10/10 (ok em 08/12 15:00), e não tinha `sem_tarifa` anterior (regra 47).

### B. W2 `Voos_Italia_Resumo` (`tXocpPjqOa9GKJlP`), inativo

13 nós (9 de trabalho e 4 notas), tag `VIAGEM`, configuração de 8.6 com `saveDataSuccessExecution: none`.
Gerado por `workflows/src/montar_w2.js`; módulos novos `ranking_resumo.js` e `resumo.js` (janela e mensagens).

| Nó | O que faz |
|---|---|
| `01_agendamento_resumo` | Dispara às 7h, 12h e 19h (São Paulo) |
| `00_config` | `config.js` inteiro, o mesmo do W1 |
| `02_definir_janela` | `resumo.js` + a hora de São Paulo: começo, fim e janela anterior, em dia e hora |
| `03_ler_ofertas_janela` | Ofertas de ida e volta da janela e da anterior, buscas da janela. Só leitura, parâmetro `$1::jsonb` |
| `04_ler_referencias` | Mínimo anterior, média de 7 dias, histórico, faixa típica, cota e horas com busca, contados até o fim da janela |
| `05_ranking_veredito` | `veredito.js`, `dois_bilhetes.js`, `mensagem.js`, `resumo.js` e `ranking_resumo.js` inteiros: Top 5, Melhor por rota com a opção de roteiro (decisão 46), status. Sem a linha 📊 até o passo 9 |
| `06_vale_enviar` | Regra de silêncio de 7.4; o único estado é o dia do último aviso de janela vazia |
| `07_ler_destinatarios` | Junta cada mensagem a `voos.destinatarios` (`recebe_resumo` ou `recebe_operacional`) |
| `08_enviar_whatsapp` | Evolution, uma por vez (2 s), 2 tentativas |

Conferido no banco depois de gravar: inativo, descrição, configuração, os 13 nós e as conexões iguais por md5 ao
JSON do repositório, credenciais pela tabela 8.2, nenhum telefone nem chave no texto. A nota provisória que
falava em `RODRIGO` e `TODOS` saiu. Testado com as ofertas reais de 08/12 (fixture
`w2_janelas_2026-12-08.json`, conferida por md5 contra o banco), sem executar o W2: as 3 mensagens saem
completas, 🔴 caro (todo preço passa do teto de R$ 10.000), sem forte candidato. Forte candidato, rótulos do 🟡
e 2 bilhetes ficam cobertos pelos testes sintéticos. Commit **fdb967e**.

### C. Ajustes no ar

- **C.1:** `saveDataSuccessExecution: none` no W1, gravado depois das duas provas, com a configuração inteira.
  Snapshot `mws_rTcQfCmtoyNn`. W1 ativo, mesma versão `9d1933ae`, nós e conexões iguais por md5. Commit **cb0fc60**.
- **C.2:** a `Nota` do W4 diz que ele fica publicado (decisão 45). Snapshot `mws_xZR3egDNdTJR`. O n8n republicou
  ao gravar: versão `6fb05a09` (antes `000922af`), com os 4 nós de trabalho e as conexões iguais por md5. A tag
  `VIAGEM` já estava. **A descrição do W4 ainda diz "Fica inativo de propósito"**: ela só muda pela ferramenta
  do n8n, com `availableInMCP` ligado, e isso não foi feito num workflow publicado. Commit **5d26ede**.

### D. Registro

Especificação v13 e este registro. `workflows/src/propostas/` (D1, D2 e o teste delas) saiu do repositório:
virou as decisões 47 e 48 e o `alvo_detalhe.js`.

## Passo 8 — resumos e alertas ligados, monitor antigo desligado

**Em andamento.** Só vira concluído depois das provas 1 e 2 das 19h05 de 12/12/2026 (parte D).

### A. W2: duas correções antes de ligar (commit **4242005**)

- **Melhor por rota com as últimas 48h.** Cada rota mostra a melhor oferta válida das 48h antes do fim
  da janela, com a idade. O aviso virou "⚠️ sem oferta válida nas últimas 48h", e só aparece quando a rota
  não tem nada nesse período. Empate de preço: fica a mais nova. Para o dado chegar ao `05`, o `03_ler_ofertas_janela`
  ganhou a coluna `ofertas_48h` (as 20 mais baratas por rota). **Mudou o `03` também**, não só o `05`.
- **Oferta não confirmada sem traços.** No lugar de "cia — · escalas — · duração —" sai
  "só preço (calendário), a confirmar", inclusive nas 🔴. Oferta não confirmada com detalhe (Aviasales) mostra
  o detalhe e termina com "· a confirmar".
- As 3 mensagens de 11/12 refeitas com os dados reais: `/mnt/project-files/passo8/mensagens_exemplo_11-12.md`.
  Fixture `w2_janelas_2026-12-11.json`.
- W2 gravado com o clique: snapshot `mws_bh9A1BamD2F5`, versão `60aefbec` → `67428097`. Conferido no banco:
  inativo, só `03` e `05` diferentes da versão anterior, conexões e configuração iguais.

### B. Ligar tudo (commit **67eaf14**), terminado às 12h42 de 12/12/2026

- **Decisão do Rodrigo:** o `mensagem.js` também está no `12_ha_alerta_imediato` do W1, então o W1 gravou
  **`00_config` e `12`** (e não só o `00`). O texto do alerta não muda na prática: alerta só sai de oferta confirmada.
- **W1:** `ENVIAR_ALERTAS: true`. Snapshot `mws_97uoZnSNz1pD`. Versão `9d1933ae` → **`4f644d93`**, publicada
  (`versionId = activeVersionId`). Conferido no banco: os 39 nós iguais ao repositório por md5, só `00` e `12`
  diferentes da versão anterior, conexões iguais (`b316b820…`), credenciais as mesmas, ativo.
- **W2:** publicado às 12h42. Snapshot `mws_rKAdxRhmV9CA`. `active: true`, `activeVersionId = 67428097`.
- **Monitor antigo** (`GdDCLiTBlvLwJRQw`): só desativado, às **12h42** (15:42 UTC). Snapshot `mws_uKBzy5gfokaP`.
  Conferido só pela coluna `active` (false). Definição não lida, nada editado nem arquivado.
- **Diferença conhecida:** depois do `config.js` com `true`, o JSON do W2 no repositório difere do que está no ar
  só na linha `ENVIAR_ALERTAS` do `00_config`. O W2 não lê essa chave. Fica para a próxima gravação do W2.
- Runner **109 de 109**, saída 0; todas as mutações pegas.

### C. Descrição do W4: gravada

- `availableInMCP` ligado (snapshot `mws_kqZRGB8hUKkT`) e desligado de novo (snapshot `mws_bkkMcF9Bn1wK`).
- A ferramenta do n8n só grava a descrição reconstruindo o workflow a partir de código (troca nós e pode trocar
  credenciais), então não foi usada. Por escolha do Rodrigo, a descrição foi gravada por `PUT /api/v1/workflows/{id}`
  com o W4 igual ao que estava no ar e só a descrição nova, às **12h45 de 12/12/2026** (`updatedAt` 15:45:29Z).
- Descrição nova: "Avisa no WhatsApp, só para quem tem recebe_operacional, quando o W1, o W2 ou o W3 falham. Fica
  publicado: o n8n só chama workflow de erro publicado (decisão 45)."
- Conferido por SQL depois do PUT: W4 publicado, `versionId` = `activeVersionId` = `6fb05a09`, `availableInMCP: false`,
  conexões `5c58a84a…` e os 6 nós iguais por md5 (01 `28bc1a48…`, 02 `d5aac456…`, 03 `a4c4e926…`, 04 `412cbb2e…`,
  Titulo `fd5ccec7…`, Nota `2f7e8b44…`). O PUT não gerou snapshot do Cloudfy; o último antes dele é `mws_bkkMcF9Bn1wK`.

### D. Provas (conferidas às 19h05 de 12/12/2026)

1. **Resumo das 19h recebido pelo Rodrigo e pela Fabi**, confirmado pelo Rodrigo às 20h00 (ele colou o texto recebido:
   "12/12 19:00 · tarde (12h→19h)", 🔴, Top 3, melhor por rota com as 4 rotas). O W2 não guarda execução com sucesso
   (`saveDataSuccessExecution: none`), então a lista de execuções fica vazia; nenhuma execução de erro do W2, e o W4 não
   foi chamado. W2 seguia publicado na versão `67428097`.
2. **Monitor antigo parado:** a última execução é a 185315, de 12/12 às 08h00 (11:00 UTC). Nenhuma às 13h nem às 19h.
   `active: false`, `activeVersionId` nulo. Lido só pela lista de execuções (metadados) e pelo banco, sem abrir a definição.
3. **Alertas imediatos:** nenhum enviado. O `staticData` do W1 não tem nenhum limite de rota gasto (o limite só conta
   alerta enviado) e não há execução de erro do W1 desde a gravação. Esperado: todas as ofertas estão acima do teto.

**Passo 8 concluído em 12/12/2026.**

## Passo 9 — painel (W3) e a linha 📊 no resumo

Pedido do Rodrigo: o link do painel passa a valer em 12/12/2026, depois da confirmação do resumo das 19h (passo 8 D).

### A. Repositório (commits **ac3327d** e **166b540**)

- `workflows/src/painel.js` (novo): a página das 5 abas (resumo, gráfico, quando comprar, fontes, saúde) e a página de
  erro. `montar_w3.js` gera `workflows/Voos_Italia_Painel_GET.json` com 21 nós (18 de trabalho e 3 notas).
- W3: webhook GET `voos-italia`. O token não aparece na página (links de aba relativos, `no-referrer`); negado é sempre
  401 "Acesso negado". Leitura do banco com 1 nova tentativa depois de 1 s, senão página 503. Não guarda execução
  (`saveDataSuccessExecution` e `saveDataErrorExecution` = `none`). "Quando comprar" e "fontes" ficam fechadas até
  14 dias de histórico.
- W2: o `04_ler_referencias` lê o token vigente (`painel_segredo`, não revogado e dentro da validade no fim da janela);
  o `05_ranking_veredito` monta o link; sem token, a linha 📊 não sai. O `00_config` entra com o `ENVIAR_ALERTAS: true`
  (a diferença conhecida do passo 8 B; o W2 não lê essa chave).
- Runner 118 de 118, saída 0; mutações 64 de 64 pegas.

### B. Gravações no ar (12/12/2026, com a janela de aprovação do Rodrigo)

- **W3** (`0jlXX3Mn1nJzJyGu`): gravado às 20h08 (snapshot `mws_fsW1PSnxe1Ro`; antes: 1 nó, inativo, versão `90648439`)
  e publicado logo depois (snapshot `mws_jJzaYDPZSHAg`). Conferido no banco: os 21 nós com md5 igual ao repositório,
  conexões `bd4a7e0e…`, configurações acima, só a credencial `postgres_cloudfy` em 6 nós (02 e 04a a 04e),
  `active: true`, `versionId = activeVersionId = fbf9f85a`.
- **W2** (`tXocpPjqOa9GKJlP`): gravado às 20h14 (snapshot `mws_cCK8Md6jfDG7`), só o array de nós. Mudaram
  `00_config` (`5e9d9e86` → `ad82743c`), `04_ler_referencias` (`a0997651` → `6d00a101`) e `05_ranking_veredito`
  (`71ba6382` → `98e4ee2e`); os outros 10 nós iguais. Conexões iguais (`bbf82998…`), credenciais as mesmas
  (Postgres no 03, 04 e 07; Evolution no 08), configurações iguais, `active: true`, versão `67428097` → **`5024ec0b`**,
  publicada.
- Nenhuma execução manual.

### C. Token gravado pelo `ZZ_Voos_Token` (12/12/2026, 20h47)

O Rodrigo não tinha psql à mão e pediu o mesmo caminho do passo 2. **`ZZ_Voos_Token`** (`YMXrZI6651lqyp96`, versão
`4f315b0c`), tag VIAGEM, sem workflow de erro, `saveDataSuccessExecution: none`, `saveManualExecutions: false`.
Gatilho manual, **01** faz o `insert` com o segredo gerado no banco (`gen_random_uuid`, 64 caracteres) e uma trava
(não grava se já houver token vigente), devolvendo só `inseridos`; **02** devolve só contagens. Conferido igual ao
repositório (md5 dos parâmetros e das conexões) antes de rodar. Executado **uma vez**, com o clique do Rodrigo
(execução 186626), e **arquivado** logo depois.

- Conferência só por contagem: **1 token vigente**, 1 no total, 64 caracteres, válido até 12/03/2027 20h47.
- A consulta do 04 do W2, com o fim da janela das 7h de 13/12, acha o token (conferido só como verdadeiro/falso).
- A execução 186626 ficou no banco com status `running` (a chamada pelo MCP do n8n não a fechou); os dados dela não
  contêm o segredo (conferido dentro do banco, só verdadeiro/falso). Não apaguei.
- O segredo não apareceu em nenhuma saída, mensagem ou arquivo.

### D. Resumo extra com a linha 📊 (12/12/2026, 21h49)

O Rodrigo pediu o link ainda hoje, para ele e para a Fabi, e escolheu no cartão "Rodar o W2 agora, uma vez". A execução
pelo MCP do n8n foi bloqueada primeiro pelo modo automático (precisou do cartão) e depois porque o W2 tinha
`availableInMCP: false`. Por isso: `availableInMCP` ligado (snapshot `mws_w8uMf4HGVcDp`), **uma** execução da versão
publicada (186779, modo `trigger`, às 21h49, janela das 19h reenviada com a linha 📊) e `availableInMCP` desligado logo
depois (snapshot `mws_Q7aRGC7qLkm7`). A versão continuou `5024ec0b`, publicada; as outras configurações não mudaram.

- O W4 não foi chamado. A execução 186779 ficou no banco com status `running`, como a 186626; os dados dela não
  contêm o segredo (conferido dentro do banco, só verdadeiro/falso).
- **Confirmado pelo Rodrigo às 21h52:** o resumo chegou com a linha 📊 e o link abriu o painel.

### E. Os dois roteiros no painel (12/12/2026, 22h03, com a janela de aprovação do Rodrigo)

O Rodrigo lembrou que tínhamos combinado dois roteiros (decisão 46). A aba Resumo do W3 passa a abrir com a seção
**"Os dois roteiros"**: a melhor oferta válida das últimas 48h para a opção 1 (Roma e Sul, volta por FCO, NAP, BRI ou
BDS) e para a opção 2 (Roma, Veneza e Florença, só GRU⇄FCO). Na tabela "Distância do teto", cada rota diz a qual opção
serve. Código no `painel.js` e no `05_montar_html`, commit 6fcb189; runner 118 de 118, saída 0.

- **W3** (`0jlXX3Mn1nJzJyGu`): gravado só o array de nós (snapshot `mws_Mbu5MoEphhy7`). Antes, conferido no banco: os
  20 outros nós iguais ao repositório e o `05_montar_html` em `91af17d4…`. Depois: os **21 nós iguais ao repositório**
  por md5, só o `05_montar_html` mudou (`91af17d4…` → **`2fb511dc…`**); conexões `bd4a7e0e…` (iguais); credenciais
  as mesmas (dentro do md5 de cada nó); `active: true`; versão `fbf9f85a` → **`be59c323`**, com
  `versionId = activeVersionId`.
- Nenhuma execução manual.

**Conferência do resumo das 7h de 13/12/2026 (feita às 7h10):** nenhuma execução de erro do W2 e nenhuma chamada do W4 desde as 7h; W2 ativo, `versionId = activeVersionId = 5024ec0b`; 1 token vigente (só contagem); o `05_montar_html` do W3 no ar com o md5 do repositório (`2fb511dc…`).

**Passo 9 concluído em 12/12/2026.**

## Passo 10 — novas regras (v14), preparação local (14/12/2026)

Pedido do Rodrigo de 14/12/2026: 10 alterações e a regra de custo zero. **Nada gravado em produção**; o plano
está em `projeto-italia/PLANO-V14.md` e espera aprovação.

- `projeto-italia/migracao_v14.sql`: só acrescenta (fontes, câmbio, confirmações, âncoras, range, acessos,
  custos dos roteiros, 8 views novas; colunas novas em `ofertas`). Aplicada num Postgres 16 local com dados
  sintéticos: impressão md5 de `ofertas` e `buscas` igual antes e depois; 2.490 ofertas migradas com carimbo,
  fonte e aeroportos, câmbio `retroativo_nulo`. As 7 views da v7 continuam.
- `workflows/src/v14/`: veredito por mediana e P25, fontes com interface comum, câmbio PTAX, âncoras e plano
  das 7 buscas, alertas, custo dos roteiros, acesso ao painel e peças do HTML. `node workflows/src/v14/test.js`:
  28 de 28. `node workflows/src/test.js` (v13): 118 de 118, sem mudança.
- `node workflows/src/v14/demo.js`: um 🟢, um 🟡, um 🔴 e a exceção da observação com dados simulados.
- Consulta só leitura no banco: nenhum preço coletado até hoje ficou abaixo de R$ 10.000.

### Passo 10 em produção (14/12/2026, aprovado pelo Rodrigo com "ok")

| Etapa | O que | Versão no ar | Rollback |
|---|---|---|---|
| 1 | `migracao_v14.sql` + `migracao_v14b.sql` (`ofertas.fonte` passou a `fonte_coleta`) | — | só acrescenta; v14b é renomeação |
| 2 | W1 coleta v14 (47 nós), 01h29 | `e9a487b1` | snapshot `mws_YwjupchbXeuf` ou `workflows/v13/Voos_Italia_Coleta.json` |
| 3 | W2 resumo só às 7h, 01h42 | `982fd83b` | snapshot `mws_JjHQ6pG32B2i` ou `workflows/v13/Voos_Italia_Resumo.json` |
| 4 | W3 painel v14 (23 nós: abas mapa e saúde de fontes, câmbio, registro de acesso `02e`, leitura `04j`), 01h57 | `eb73a37b` | snapshot `mws_hLBZrytK48C1` ou `workflows/v13/Voos_Italia_Painel_GET.json` |
| 5a | W6 `Voos_Italia_Confirmacao` (`c3mfLgvMriYfbQr4`, 11 nós, novo, tag VIAGEM): formulário de simulação de compra, grava em `voos.confirmacoes` | `6c62e350` | desativar o W6 (nada mais depende dele) |
| 5b | ZZ_Voos_Token_Confirmacao (`NZzyRgI51UByeZDI`): rodou uma vez (execução 189632), criou 1 token `voos_italia_confirmacao` válido até 14/03/2027, conferido só por contagem; arquivado | — | revogar o token (`revogado_em`) |
| 5c | W2: `04_ler_referencias` lê também o token do formulário; `05_ranking_veredito` põe o link no rodapé (e o aviso de vencimento a 7 dias), 07h14 | `ab03c685` | snapshot `mws_ZtiB3H1J7b1R` ou o W2 da etapa 3 (`982fd83b`) |

Conferência de cada gravação: md5 por nó (só as chaves do nó do repositório) e das conexões igual ao
arquivo do repositório, `active` true, `versionId = activeVersionId`, credenciais e settings sem mudança.
Antes do W3, as consultas 04a, 04b, 04e e 04j rodaram só leitura no banco de produção sem erro.
Testes: `v14/test.js` 28/28, `v14/test_w1.js` 12/12, `v14/test_w2.js` 11/11, `v14/test_w3.js` 11/11, `v14/test_w6.js` 10/10, `test.js` (v13) 118/118.
Antes do W2 da etapa 5, a consulta nova do 04 rodou só leitura em produção (com o token trocado por `is not null`).
Não testado ao vivo: a chamada PTAX (`olinda.bcb.gov.br`) e os webhooks do painel e do formulário (host fora da rede da sessão).

## Passo 10 (seção 11) — verificação externa (UptimeRobot), 21/12/2026

Conferido no painel do UptimeRobot, no Chrome do Rodrigo, com o OK dele. **Nenhuma configuração foi alterada**, no
UptimeRobot nem no n8n.

- O monitor `raregoat-n8n.cloudfy.live` já existia. Verifica `https://raregoat-n8n.cloudfy.live/healthz` a cada 5 min e
  avisa o Rodrigo por e-mail (queda e volta).
- Conta no plano gratuito (Free 50, 9 de 50 monitores em uso), sem forma de pagamento cadastrada.
- 0 quedas nos últimos 30 dias. Últimos incidentes: 03/11/2026 01h58 (tempo esgotado, 5 min) e 21/10/2026 23h20 (404, 1h06).
- Teste: "Test Notification" enviado às 22h11, só para o Rodrigo, e aceito pelo UptimeRobot. **O e-mail chegou**
  (imagem enviada por ele). O teste reaproveita os dados do incidente de 03/11 e por isso mostra "1172 horas"; no painel,
  esse incidente durou 5min31s. Não foi preciso criar monitor temporário.
- A aba `saude` não é usada como alvo: o link levaria o token do painel a um serviço externo, geraria 288 registros por
  dia em `voos.painel_acessos` e acusaria queda falsa quando o token vencesse (7.7).
- Limite: o `/healthz` só diz que o n8n responde. Coletor parado segue na conferência das 7h, e falha de workflow no W4.

## Abrir a passagem pelo painel e pelo resumo (24/12/2026): **no ar**

- Causa: `voos.ofertas.link` existe, mas o 03 do W2 e as leituras do W3 não o liam; nenhum link chegava à tela.
- Novo `workflows/src/v14/link_oferta.js`: usa o link salvo; sem ele (calendário), monta a mesma busca do Google Voos
  (igual, letra por letra, à que a SerpApi salva). Bilhetes separados viram dois links, ida e volta.
- W2: muda 03, 05 e a nota do título. W3: muda 04j, 04a, 05 e a nota do título. Sem migração, sem chamada nova à SerpApi. W1 não muda.
- O link abre a busca (2 adultos, até 1 escala), não o voo exato. No bilhete único, companhia, escala e duração são as da ida.
- Gravado em 24/12/2026 com o clique do Rodrigo ("Sim, no painel e no resumo"):

| Workflow | Hora (São Paulo) | Versão no ar | Versão anterior | Desfazer (snapshot Cloudfy) |
|---|---|---|---|---|
| W2 `tXocpPjqOa9GKJlP` | 11h19 | `537e1500` | `ab03c685` | `mws_kEpLKhh5zeR2` |
| W3 `0jlXX3Mn1nJzJyGu` | 11h25 | `f308412d` | `eb73a37b` | `mws_aphH2xK2hWWT` |

- Conferido por leitura direta: md5 de cada nó (13 do W2, 23 do W3, com as credenciais) igual ao repositório; conexões e
  settings iguais às de antes; os dois ativos, `versionId` = `activeVersionId`. Nenhum workflow foi executado.
- As consultas 03 (W2), 04a e 04j (W3), lidas do texto gravado, rodaram no banco real só para leitura: 37 de 37 candidatas
  com link salvo, 63 de 63 células do mapa com os dados para montar o link.
- Falta ver ao vivo: o painel aberto no navegador e o resumo das 7h de 25/12.

## Formulário mais fácil e viagens de 15 dias (24/12/2026): **no ar**

- Pedido do Rodrigo: explicação sempre no topo do formulário, legenda dos aeroportos, volta de até 20 dias e viagens de
  15 dias na pesquisa base. "Dias" aqui é data da volta menos data da ida (a coluna `noites`).
- **W6:** muda 00, 03 e a nota do título. Explicação e legenda no topo, também na página de erro; listas com o nome da
  cidade; volta de 9 a 20 dias depois da ida.
- **W1:** muda 00, 03 e as notas `Titulo` e `Etapa 1`. A coleta aceita de 9 a 15 noites. Calendário GRU⇄FCO de 15 noites
  às 06:00, dia sim, dia não (reveza com a reconfirmação da âncora mais barata), e todo domingo (no lugar da volta por
  BRI, que segue no rodízio diário). Continuam 7 buscas por dia, 217 no mês.
- As de 12 a 14 noites só aparecem na soma de 2 bilhetes, sem busca extra. Âncoras, veredito e resumo das 7h: 10 noites.
- **Banco:** `migracao_v14c.sql` (testada em Postgres 16 local; `migracao_v14c_desfazer.sql` desfaz), pelo
  `ZZ_Voos_Dias_15`. Ordem: banco, depois W1. O W6 é independente. W2 e W3 não mudam (o mapa lê o range do banco).
- **Gravado em 24/12/2026 com o clique do Rodrigo** (horário de São Paulo):
  - W6, 14h18: versão `46c52ef6` (antes `6c62e350`), rollback `mws_MoB7CDw2PJvt`. Página não aberta ao vivo nesta sessão.
  - Banco, 14h18: `ZZ_Voos_Dias_15` (`jd890qRKqpwdGlR1`), execução 222597, uma vez, depois arquivado. Range 9 a 15; as 12
    âncoras ativas seguem em 10 noites.
  - W1, 14h29: versão `624f8f1e` (antes `e9a487b1`), rollback `mws_yaiD1jPp8h7c`.
  - Conferência por leitura direta: md5 de todos os nós igual ao repositório (11 no W6, 47 no W1), conexões, configurações e
    credenciais sem mudança, os dois ativos e publicados.
- Primeira busca de 15 dias: sábado 26/12 às 06:00; depois, a varredura de domingo 27/12.

## O formulário virou pesquisa (pedido de 26/12/2026): **no ar em 27/12/2026**

- **Gravado no n8n em 27/12/2026 às 15h16 (SP)**, com o ok do Rodrigo. W6 com 24 nós, versão `a97adb5a` (antes `46c52ef6`),
  rollback `mws_nrr82nKjMi3C`. Conferido por leitura direta: os 24 nós (com as credenciais) e as conexões têm o mesmo md5
  do repositório; ativo, versão publicada, configurações iguais.
- **Ainda não testado ao vivo:** nenhuma pesquisa foi feita pela página, e as chamadas ao Aviasales e ao Google a partir do W6 não rodaram.

O Rodrigo esperava que o link do W6 pesquisasse com os dados informados, e não que pedisse um preço já visto.

- **Página inicial = pesquisa:** ida, volta e aeroportos. Entram Milão (MXP, LIN), Veneza, Florença e Pisa, na chegada e na volta.
- **Pesquisar** (não gasta cota da SerpApi): histórico em `voos.ofertas` e consulta ao Aviasales, mais o link do Google Voos.
- **Botão do Google:** 1 busca da SerpApi, no máximo 8 por mês. Conta da regra dos 90%: 7 por dia x 31 = 217, + 8 = 225.
  Lê a cota no W5 e respeita a mesma trava do W1. A mesma pesquisa em menos de 6 h reaproveita a resposta.
- **Registrar um preço** continua, em segunda página; "onde viu" ficou opcional.
- O consumo é gravado em `voos.buscas` com a rota começando por "pesquisa", para a coleta não confundir. Nenhuma
  oferta da pesquisa entra em `voos.ofertas` nem no veredito. Efeito colateral: uma pesquisa conta como "hora com
  busca" na saúde do coletor.
- O W6 passa a usar as credenciais do Aviasales e da SerpApi que o W1 já usa (só a referência).
- **A coleta automática não mudou:** Milão e Veneza não ganham histórico.

Código: `workflows/src/v14/pesquisa.js`, `pagina_base.js`, `config_pesquisa.js`, `confirmacao.js`, `montar_w6.js`; testes em `test_w6.js` (20/20).

## Repositório

Branch `claude/sweet-brown-139kou` do `antere-hue/eurotrip`.

| Arquivo | sha256 | Commit |
|---|---|---|
| `projeto-italia/voos_schema.sql` | `3b82a115…c78f79f` | 7d0a315 |
| `projeto-italia/voos_schema_sem_transacao.sql` (não usado) | `bc03dd62…cb3bb5ea` | c145afa |
| `projeto-italia/voos_schema_01_simular.sql` | `62f33fdc…bbad745` | 32f0f81 |
| `projeto-italia/voos_schema_03_conferir.sql` | `f8f7e617…c9c20fa` | 32f0f81 |
| `projeto-italia/ESPECIFICACAO-ETAPA-1.md` | v13 com o passo 9 concluído na seção 11: `ab0afabc…150b9492` (v13 original `586a817b…7e13ca15`) | passo 9 C |
| `projeto-italia/PROGRESSO-ETAPA-1.md` | **esta versão a gravar** | — |
| `workflows/ZZ_Voos_Schema_Aplica.json` | — | 32f0f81 |
| `workflows/ZZ_Voos_Destinatarios.json` | — | fa9d866 |
| `workflows/ZZ_Voos_Token.json` | — | passo 9 C |
| lógica do passo 3 | ver acima | f7c36f1 |
| `.gitignore` | — | 0dbdac0 |
| `workflows/Voos_Italia_Erro.json`, `workflows/src/aviso_erro.js` | `aviso_erro.js` `b46b3083…062ff8a` | 41afa6d |
| `workflows/Voos_Italia_Coleta.json`, `workflows/src/montar_w1.js`, testes do W1 | ver `manifesto_sha256.json` | 70ab14b |
| fixtures reais, `workflows/fixtures/sinteticas/` | — | 585a875 |
| W1 = `ad92977f`; `Voos_Italia_Cota.json`, `montar_w5.js`, `w5_so_quatro_campos.js`; W4 `active: true`; `mutacoes.py` | — | 6c798f7 |
| `workflows/src/propostas/` (D1, D2, testes) | removido no passo 7 (virou as decisões 47 e 48) | passo 7 D |
| `workflows/Voos_Italia_Resumo.json`, `montar_w2.js`, `ranking_resumo.js`, fixture de 08/12 | ver `manifesto_sha256.json` | fdb967e |

## Pendente com o Rodrigo

1. **Decidir sobre o número de WhatsApp da Antere** em quatro JSON antigos do
   branch (`04_Regua_Followup`, `Captura_Inicial`, `Geração_de_Proposta`,
   `Sub_Criar_Lead_RDStation`), num link `wa.me/` da assinatura de e-mail. Fora do
   escopo deste projeto: o teste 23 só informa esses arquivos, sem falhar.
2. ~~O `insert` do `voos.painel_tokens`~~ — feito pelo `ZZ_Voos_Token` no passo 9 (C).
3. ~~Apagar a execução 159058 do W1~~ — apagada pelo Rodrigo em 03/12/2026; o orquestrador
   conferiu no banco.
4. ~~Decidir se o W5 pode ser publicado~~ — decidido: publicado (decisão 43 alterada).
5. ~~"Sem resultados" da SerpApi derruba o W1 e gasta retry~~ — decidido (decisão 44) e
   gravado no W1 em 03/12/2026 às 10:32:50 UTC; provado em operação na 6b.
6. ~~Decidir as propostas da 6b~~ — decisões 45 a 49 tomadas em 09/12/2026 e gravadas no passo 7.
   O `type=3` com volta pelo Sul fica para depois do passo 8.
7. ~~Corrigir a `Nota` do W4 no ar~~ — feito no passo 7. ~~Descrição do W4~~ — gravada no passo 8 (C).

8. **Duração flexível (especificação v14, seção 13): no ar em 27/12/2026.**
   Gravada com o clique do Rodrigo ("Gravar agora", 17h45 SP). Os hotéis entram em seguida, em outra conversa.

   | No ar | Versão | Antes | Rollback (Cloudfy) |
   |---|---|---|---|
   | Banco (`ZZ_Voos_Periodo` `q4guhVCX03DEq67Y`, execução 230494, arquivado) | `migracao_v14d` | — | `migracao_v14d_desfazer.sql` |
   | W1, 47 nós, 17h58 | `637863c5` | `624f8f1e` | `mws_11tZwJ3k7WP6` |
   | W3, 24 nós, 18h08 | `4888a34d` | `f308412d` | `mws_rHMbM3YLtBha` |
   | W2, 13 nós, 18h12 | `2b4c874f` | `537e1500` | `mws_Q3WNFeXmcLsZ` |
   | W6, 26 nós, 18h19 | `0556d1a9` | `a97adb5a` | `mws_7BR3jsarZZuR` |

   Conferido por leitura direta: md5 de todos os nós (com as credenciais) e das conexões igual ao repositório, os quatro
   ativos e com a versão publicada. A coleta das 18h já rodou na versão nova: 6 consultas ao Aviasales gravadas, W4 sem execução.
   **Primeira noite, conferida em 28/12/2026 às 07h10 (SP):** resumo das 7h com sucesso; painel aberto 2 vezes às 7h, com sucesso;
   Aviasales em todas as horas, com as chamadas de novembro às 04h; última execução do formulário às 01h39, com sucesso. Nenhum
   erro novo no W1, W2, W3 e W6, e o W4 não foi chamado. O visual das páginas não foi visto daqui (o host não abre da sessão).
   **SerpApi ainda parada** (nenhuma busca de voo desde 26/12 às 04h): o rodízio de durações pelo Google ainda não rodou.
   O "menor já visto" de GRU⇄FCO passou de R$ 9.708 (R$ 4.854/pp) para R$ 10.049 (R$ 5.025/pp), porque agora olha só a duração principal (10 dias).

   | Parte | Onde | Prova |
   |---|---|---|
   | Período, rodízio e roteiro | `v14/periodo.js`, `ancoras.js`, `roteiro_dias.js`, `config_dias.js` | `v14/test.js` 38 de 38 |
   | Banco | `migracao_v14d.sql`, `_desfazer.sql`, `ZZ_Voos_Periodo.json` | `prova_v14d.sql` num Postgres 16 local: `ofertas` intacta ao trocar o período; 2 dias recusado pelo `CHECK` |
   | W1 | 6 buscas de voo por dia, durações em rodízio, novembro no Aviasales | `v14/test_w1.js` 16 de 16 |
   | W2 | resumo pelo período salvo e linha 💡 | `v14/test_w2.js` 14 de 14 |
   | W3 | barra do período, histórico por duração, mapa novo, aba Roteiro, link de Hotéis | `v14/test_w3.js` 21 de 21; navegação num navegador local |
   | W6 | página "Período da viagem" (conferir, salvar, voltar ao anterior) | `v14/test_w6.js` 23 de 23; salvar e voltar no navegador local |

   `node workflows/src/test.js`: 118 de 118.

## Para os próximos passos

- Passo 8: ativar o W2, ligar o `ENVIAR_ALERTAS` do W1 e desativar o monitor antigo, no mesmo dia.
- O W3 ainda não tem a tag `VIAGEM`; ela entra quando ele for construído. W1, W2 e W3 apontam para o W4.
- **A cota passa a vir da Account API da SerpApi** (especificação v11, 5.1). O monitor antigo usa a mesma chave, e o ciclo da cota não é o mês do calendário.
- **O W1 nasce com `ENVIAR_ALERTAS: false`** (v11, 7.3), para o passo 6 coletar 48h sem mensagem.

## Observação de escopo

O token do conector Cloudfy tem `postgres:read`, `n8n:read` e `n8n:write`. Sem
`postgres:write`, toda escrita no banco passa por um nó Postgres de um workflow do
n8n.

## Pesquisa de hotéis (pedido de 27/12/2026): **no ar em 27/12/2026**

- Aprovado pelo Rodrigo em 27/12/2026: tirar 1 busca de voo, construir e pôr no ar depois de testar, junto com a duração flexível.
- Código em `workflows/src/hoteis/`; gera `Voos_Italia_Hoteis_Coleta`, `Voos_Italia_Hoteis_Pagina` e `ZZ_Voos_Hoteis_Tabelas`. Especificação: seção 14.
- Testes: `node workflows/src/hoteis/test_hoteis.js` (16/16) e um ensaio de 21 dias num Postgres 16 local (migração, coleta, falha, página, salvar a faixa, troca de período e desfazer).
- Ordem no ar: duração flexível (banco v14d, W1, W3, W2, W6); depois o ZZ das tabelas, a coleta e a página de hotéis.
- Gravada com o clique do Rodrigo ("Gravar agora", 17h45 SP), depois da duração flexível:

  | No ar | Versão | Desfazer |
  |---|---|---|
  | Banco (`ZZ_Voos_Hoteis_Tabelas` `wTwBFxtKnrcRwdFM`, execução 230554, 18h22, arquivado) | `migracao_hoteis` | `migracao_hoteis_desfazer.sql` |
  | `Voos_Italia_Hoteis_Coleta` `AtnkmJAGDXpXUDy1`, 12 nós, todo dia às 06:10 | `ce215ac4` | desativar |
  | `Voos_Italia_Hoteis_Pagina` `WGwKLHRsfXJ8kyxS`, 13 nós, `/webhook/voos-italia-hoteis` | `8e601586` | desativar |

- Conferido por leitura direta: md5 de todos os nós (com as credenciais) e das conexões igual ao repositório, os dois ativos com a
  versão publicada, W4 como aviso de erro, tag VIAGEM, GET e POST da página registrados; 7 cidades na faixa de até € 100, nota 4,0.
  As consultas da coleta e da página rodaram em modo só leitura no banco real.
- **Ainda não visto ao vivo:** a página aberta (o host não abre da sessão) e a primeira busca real de hotel. A SerpApi não registra
  busca desde 26/12; enquanto a trava da cota valer, a coleta das 06:10 termina sem buscar e sem erro.

## Quando comprar e chegada por Milão (pedido de 30/12/2026): **no ar em 30/12/2026**

- Aprovado pelo Rodrigo em 30/12/2026 (22h29 SP): "Pode pôr no ar após os testes". Especificação: seção 15.
- Código: `workflows/src/v14/quando_comprar.js` (novo), `ancoras.js`, `roteiro_dias.js` e as configurações; `montar_zz_milao.js` gera o `ZZ_Voos_Milao` com a `migracao_v15.sql`.
- Testes: v14 42/42, W1 17/17, W2 14/14, W3 22/22, W6 23/23, hotéis 16/16 e `test.js` 118/118. Migração, desfazer e nova migração num Postgres 16 local, com as ofertas iguais antes e depois. A consulta da aba nova rodou só em leitura no banco real.
- No ar em 30/12/2026, conferido por leitura (md5 de todos os nós, com as credenciais, e das conexões igual ao repositório; ativos e publicados; configurações iguais):
  - Banco: `ZZ_Voos_Milao` rodou uma vez (execução 240030), com o clique do Rodrigo, e foi arquivado. 6 rotas, duração principal 14 (era 10), 6.471 ofertas antes e depois.
  - W2 Resumo `436209f7` (era `2b4c874f`), snapshot `mws_R37RMmR6YAK4`.
  - W3 Painel `a3891690` (era `4888a34d`), snapshot `mws_VyHxyW3cGtsb`.
  - W6 Formulário `a5aba5f0` (era `0556d1a9`), snapshot `mws_8CJmjWUSomsM`.
  - W1 Coleta `1bfecaf4` (era `637863c5`), snapshot `mws_bFvAgx44Jspb`.
- Desfazer: voltar os 4 snapshots e rodar `migracao_v15_desfazer.sql`.
- Falta ver ao vivo: as páginas abertas (o endereço não abre da sessão), o resumo das 7h de 31/12 e a primeira busca por Milão, que depende da renovação da SerpApi em 02/01/2027.
- Os dois JSON de hotéis mudaram só porque levam cópia da configuração e do roteiro; a pesquisa de hotéis é a mesma e eles não serão gravados.
- Medido até 30/12: por dia da semana, de -0,1% a +0,3%, com 2 a 4 dias de cada (não conclui); por hora, nada, porque o Google só era lido de madrugada; a data da viagem mudou R$ 1.571 na mesma leitura.

## Roteiro norte para mexer (pedido de 01/01/2027): **no ar em 01/01/2027**

- Especificação: seção 16. Código novo: `workflows/src/v14/roteiro_norte.js`; muda só o W3 (`04l_ler_norte` novo; `02b`, `03`, `05` e as notas). Banco, coleta, resumo, formulário e hotéis não mudam.
- Testes: W3 27/27 e a aba aberta no Chromium, em tela de computador e de celular, com o cabeçalho `sandbox` que o n8n põe nas páginas. A consulta nova rodou só em leitura no banco real: 410 combinações, 29 KB.
- Gravado com o clique do Rodrigo ("Gravar agora"), às 16h23 SP: W3 `48066233` (era `a3891690`), snapshot `mws_4cJWHgFtYcBd`. Conferido por leitura: md5 dos 25 nós (com as credenciais) e das conexões igual ao repositório, ativo, publicado, W4 como aviso de erro.
- Falta ver ao vivo: a página aberta com o link do Rodrigo, e o primeiro preço por Milão (nenhum até 01/01/2027; a SerpApi está parada, com renovação prevista para 02/01/2027).
