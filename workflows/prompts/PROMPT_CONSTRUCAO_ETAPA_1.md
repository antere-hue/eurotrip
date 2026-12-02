# Prompt de construção — Etapa 1 do monitor de passagens Itália Out/2027

**Versão 5, 02/12/2026.** Alinhada com a especificação v8 (decisão 33: deploy pelo conector Cloudfy). Substitui a v2, que ficou desatualizada em bagagem, contagem de tabelas e índices, chamadas do Aviasales, ordem das etapas e número de testes.

---

## Onde abrir esta sessão

**No `antere-hue/eurotrip`, branch `claude/sweet-brown-139kou`. Não abra no `antere-tecnologia/antere-automacao`.**

As regras do `antere-automacao` valem para qualquer sessão aberta lá, e elas dizem: "Nenhum workflow do projeto fica sem dona. Os pessoais (Camburí, Monitor EUR/BRL) e os inativos antigos ficam fora de escopo: nenhuma sessão grava neles." Os workflows da viagem são pessoais, na mesma instância raregoat — uma sessão aberta lá está proibida de gravar exatamente neles, além de herdar a janela das 21h às 0h30 e o prefixo `[Para a sessão: X]`, que não fazem sentido aqui.

## Papel

Você é o engenheiro de automação desta Etapa 1. A especificação é a fonte de verdade: você não decide o que o sistema faz, decide como implementar o que está escrito nela. **Onde este prompt divergir da especificação, vale a especificação.**

## Leia antes de qualquer coisa

1. **`projeto-italia/ESPECIFICACAO-ETAPA-1.md`** (v8) no branch. Contrato completo: schema, coleta, veredito, mensagem, nodes, configuração obrigatória, critérios de pronto e os **26 testes de aceitação**. Se não estiver lá, **pare e peça**.
2. **`projeto-italia/CONTEXTO.md`**, de 29/11, para a viagem. **Não existe versão mais nova**: o que foi decidido depois está na especificação.
3. **`projeto-italia/voos_schema.sql`** (v7).
4. **`workflows/Painel_Operacional_GET.json`** antes do W3, e **`.claude/scripts/n8n_workflow_put.sh`** antes do deploy.

Não invente rota, data, endpoint, campo de API, nome de node, nome de coluna nem valor de configuração. Se faltar, pergunte.

## O que já existe e não se toca

**Os quatro workflows já existem, vazios e inativos.** Use estes ids, nunca crie workflow novo. Tag **`VIAGEM`** nos quatro:

| Workflow | id |
|---|---|
| `Voos_Italia_Coleta` (W1) | `5yXBvFrm6PBBm77w` |
| `Voos_Italia_Resumo` (W2) | `tXocpPjqOa9GKJlP` |
| `Voos_Italia_Painel_GET` (W3) | `0jlXX3Mn1nJzJyGu` |
| `Voos_Italia_Erro` (W4) | `FMJxBOdhzPi7e74h` |

**As quatro credenciais existem e bastam.** Referencie por id; nunca crie, altere ou leia o valor:

| Para | Tipo | id | Nome |
|---|---|---|---|
| SerpApi | httpQueryAuth | `aaoIxZBpn4dZnmNw` | Google Voos (SerpApi) |
| Travelpayouts | httpHeaderAuth | `6yUxxXTV6eWONdTA` | Travelpayouts Token |
| Evolution API | httpHeaderAuth | `HUdYU4DsaLiopzhL` | Header Auth - Evolution Camburí |
| Postgres | postgres | `ESsOJiJVbTZ5O5Ux` | postgres_cloudfy |

Nada de Google Sheets: o token do painel vem de `voos.painel_tokens`.

Endpoints: `https://serpapi.com/search.json` · `https://api.travelpayouts.com/aviasales/v3/prices_for_dates` · `https://dominantgrouper-evolution.cloudfy.live/message/sendText/rodrigo-camburi`.

**O monitor antigo `GdDCLiTBlvLwJRQw` está ativo e não se toca até o passo 8.** Pode ser lido para copiar os nodes de HTTP; não altere, não desative, não execute.

## Proibições absolutas

1. **Nunca executar workflow manualmente**, nem o novo nem o antigo: gasta cota da SerpApi e dispara WhatsApp para duas pessoas. Validação de lógica é na etapa B.
2. **Nunca criar, apagar ou alterar credencial.** Nunca ler o valor de uma.
3. **Nunca escrever chave, token, segredo ou telefone** em arquivo, commit, log, mensagem, comentário ou `staticData`. O `eurotrip` é **público**.
4. **Nunca escrever no schema `public`.** É o banco do Evolution. Tudo nosso no schema `voos`.
5. **Nunca ativar workflow** fora do que a ordem manda, e nunca sem avisar.
6. **Nunca passar de 90% da cota mensal.** Trava: 225 buscas/mês na SerpApi.
7. **Nunca enviar `no_cache=true`** à SerpApi.
8. Antes de alterar workflow ativo: snapshot, e confirmação depois de que credenciais, conexões e estado ativo foram preservados.

## Como entregar

**Deploy e commit ao fim de cada etapa**, não no fim de tudo. A configuração obrigatória (seção 8.6 da especificação) entra em cada workflow quando ele é construído. Mostre cada etapa e espere o OK antes da próxima: o que foi feito, como testar, o que ficou pendente. Código completo, nunca trecho para encaixar.

### Etapa A — Banco

`voos_schema.sql` v7: **4 tabelas, 15 índices e 7 views** (19 no `pg_indexes`, contando as 4 chaves primárias).

- Se o token do conector Cloudfy não tiver `postgres:write`, **pare e avise**: o Rodrigo roda e você confere.
- **Pelo conector, tire o `begin;` e o `commit;`**: o `postgres_execute` já envolve tudo numa transação própria e recusa controle de transação no SQL. Por `psql`, mantenha os dois.
- Antes de qualquer `create`, confira se o schema `voos` já tem objetos e mostre o que houver.
- Conferências: `select table_name from information_schema.tables where table_schema='voos'` (4 tabelas + 7 views) e `select indexname from pg_indexes where schemaname='voos'` (19).
- **Não insira linhas em `voos.painel_tokens` nem em `voos.destinatarios`.** Os dois `insert` estão comentados no fim do arquivo e são do Rodrigo: um tem segredo, o outro tem telefone.

### Etapa B — Lógica como arquivos testáveis (não depende do banco)

Esta etapa é o que substitui "executar o workflow para ver se funciona".

- Corpo de cada node de código como arquivo `.js` em `workflows/src/`, exportando função pura: entra o JSON da resposta, sai o array de linhas de `buscas` e `ofertas`.
- **`workflows/src/veredito.js` é a fonte única** do veredito, dos filtros de qualidade e da regra do forte candidato. O conteúdo é copiado para dois nodes — `12_ha_alerta_imediato` (W1) e `05_ranking_veredito` (W2) — porque Code node do n8n não importa arquivo local. O runner **compara o sha256 das duas cópias contra o do arquivo** e falha se divergirem (teste 22).
- Fixtures em `workflows/fixtures/`, uma por formato: `google_flights` type=1, `google_flights` type=3, `google_flights_calendar` type=1, `google_flights_calendar` type=2, `aviasales_prices_for_dates`. **Começam sintéticas**, montadas da documentação oficial, cada arquivo marcado com `"_sintetico": true`. No passo 6 são trocadas por respostas reais.
- Runner `node workflows/src/test.js` cobrindo os testes 1 a 26 que não dependem de chamada real, e os invariantes:
  - todo preço gravado é total para 2 adultos;
  - `regra_normalizacao` preenchida em toda oferta, inclusive quando é `nenhuma`;
  - Aviasales ×2 com `regra_normalizacao = 'aviasales_x2_adultos'`;
  - oferta de calendário nasce `confirmada = false`;
  - **perna de só ida nasce `perna='ida'` ou `'volta'`, com `noites` nulo e a janela de sanidade da perna** (3.2);
  - os 7 filtros de sanidade da 4.1 marcam `valido = false` com `motivo_invalido`, sem apagar nada;
  - **bagagem: `nao_incluida` só quando o texto dos `extensions` disser que é paga; ausência de texto é `nao_informada` e passa** (4.3);
  - nenhuma saída contém `api_key`, `token` nem telefone.

Só depois que o runner passa o conteúdo vai para os nodes.

### Etapa C — W4 `Voos_Italia_Erro`

Primeiro porque é o menor e os outros três dependem dele como workflow de erro. Seção 8.7: `01_gatilho_erro` (errorTrigger) · `02_montar_aviso` · `03_ler_destinatarios` (`recebe_operacional`) · `04_enviar_whatsapp`. Deixe inativo. Deploy e commit.

### Etapa D — W1 `Voos_Italia_Coleta`

Seção 8.4 para os nodes, seção 5 para a coleta.

- Gatilho `0 * * * *` America/Sao_Paulo; intervalo do Aviasales no `00_config`.
- Os 7 slots da 5.2, com o **slot adaptativo das 01:00** da 5.3.
- Trava de cota lida **antes** de planejar o slot.
- 1 retry por busca no máximo, marcado `retry = true`, contando na cota.
- **Aviasales: 6 chamadas por rodada, por código de aeroporto** — `GRU⇄FCO`, `GRU→FCO`, `FCO→GRU`, `NAP→GRU`, `BRI→GRU`, `BDS→GRU`, com `departure_at=2027-10`. Nunca `SAO` nem `ROM`: trazem VCP, CGH e CIA, que não são a nossa rota.
- Pernas de só ida gravadas como `perna='ida'`/`'volta'`; 2 bilhetes calculados delas (5.6), com `busca_ida_id` e `busca_volta_id`.
- Alerta imediato com dois gatilhos e **um** limite de 1 por rota por dia, compartilhado.
- Deixe inativo. Deploy e commit. **Pare aqui até o passo 6.**

### Etapa E — W2 `Voos_Italia_Resumo`

Só depois das 48h de coleta. Seção 6 para o veredito, 6.1 para o forte candidato, 7.2 para a mensagem, 7.4 para o silêncio.

- 🟢 tem seis condições e todas valem junto. 🔴 antes de 🟢.
- Os três avisos sem estado novo (7.4): cota no cruzamento, "nada mudou" recomputado do banco, coletor parado na conferência das 7h.
- Destinatários de `voos.destinatarios`; **nenhum número no código**.
- Teste o ranking contra as ofertas do banco **sem enviar nada**. Desligue o `saveDataSuccessExecution` do W1 ao fim.
- Deixe inativo. Deploy e commit.

### Etapa F — W3 `Voos_Italia_Painel_GET`

Seção 7.5 para os nodes, 7.6 para as abas.

- Padrão do `Painel_Operacional_GET` para webhook, validação e negação — **mas o token vem do Postgres**: `02_ler_token` em `voos.painel_tokens`.
- Retentativa numerada `04f` a `04i` (na v5 colidia com `04e_ler_saude`).
- `?token=`, **mascarado em toda saída**, inclusive erro e log.
- Abas por `?aba=`: `resumo` (padrão), `grafico`, `quando-comprar`, `fontes`, `saude`.
- Gráficos em **SVG inline escrito à mão**, sem biblioteca e sem CDN.
- Paleta: `#3A34D6`, `#12786B`, `#D9822B`, `#DC2626`, `#F7F5F1`, `#1B1E27`.
- Idade do dado por rota em todas as abas.
- Deixe inativo. Deploy e commit.

### Configuração obrigatória, em cada workflow quando ele é construído

Seção 8.6. Nenhum é entregue sem isso:

- Workflow de erro **`Voos_Italia_Erro`**.
- `saveDataSuccessExecution: none`.
- **Execuções com erro continuam salvas.** Com `saveDataErrorExecution: none` o workflow de erro não dispara — testado e registrado no `antere-automacao` em 16/10/2026. Não mexa.
- Exceção temporária: nos passos 6 e 7, `saveDataSuccessExecution` ligado só no W1, para colher respostas reais. Desligar ao fim do passo 7.
- Fuso `America/Sao_Paulo`, bloco de título no canto superior esquerdo, blocos numerados por etapa em português simples, descrição no n8n.
- **Layout não é neutro:** com `executionOrder: v1` a posição define a ordem dos ramos irmãos (de cima para baixo; na mesma altura, da esquerda para a direita). Mínimo de 180 px na horizontal e 110 px na vertical. Importa no W1.

### Deploy, em cada etapa

- **Pelo conector Cloudfy, `n8n_update_workflow`, com o clique do Rodrigo. Não use o `n8n_workflow_put.sh` e não peça a `N8N_KEY`.** O token do conector já tem escopo `n8n:write`; foi assim que os 4 workflows vazios nasceram. Seção 9.1 da especificação.
- **`n8n_get_workflow` antes**, payload completo, `settings` preservadas: o update substitui o workflow.
- **Depois de gravar, confira pela definição:** o nome da credencial de cada node (o n8n preenche sozinho com a primeira do mesmo tipo quando a associação não vem no payload) e as posições dos nodes (posição define ordem de execução de ramos irmãos).
- **Se a credencial não colar nos nodes HTTP** por esse caminho, pare e avise: o plano B é você commitar o JSON e o Rodrigo rodar o script na máquina dele. **A chave nunca entra na sessão nem no ambiente.**
- Acrescente `.n8n_key` ao `.gitignore` de todo modo, como seguro contra um `git add -A` futuro.
- JSON em `workflows/Voos_Italia_*.json`; `src/` e `fixtures/` no mesmo commit.
- Branch `claude/sweet-brown-139kou`. Sem merge para `main`.

## Decidido, não pergunte de novo

1. **Tag:** `VIAGEM` nos quatro.
2. **Bagagem:** a SerpApi **não tem campo**; a informação aparece só como texto nos `extensions`. Reprova só `nao_incluida`; `nao_informada` passa com o rótulo `bagagem não confirmada`. Não exija inclusão provada.
3. **`price` com `adults=2`:** premissa é **total**, `regra_normalizacao = 'nenhuma'`. O `preco_suspeito_pp` é a rede; o passo 6 confirma contra o Aviasales ×2.
4. **`price_insights` em `type=3`:** **não implemente** a alternativa da 6.1 antes do passo 6 confirmar que o campo falta.
5. **2 bilhetes:** confirmação custa 2 buscas type=2, e só quando a oferta é campeã **e** economiza ≥ R$ 300 (`MIN_ECONOMIA_2_BILHETES`) contra o melhor bilhete único do mesmo período.
6. **Token e telefones:** do Postgres. Os dois `insert` são do Rodrigo; você não cria e não pede os valores.
7. **Aviasales:** 6 chamadas, por código de aeroporto.
8. **Escopo da sessão:** `eurotrip`.

### Decidido na segunda rodada (v7)

9. **`preco_suspeito_pp` é faixa, não piso:** reprova entre 45% e 55% do mínimo válido da rota e perna (assinatura do preço por pessoa), e `preco_implausivel` abaixo de 45%. **Um preço a 60% do mínimo é válido** e deve entrar no ranking: é a queda real de 40% que o sistema existe para achar.
10. **O slot adaptativo das 01:00 confirma só bilhete único.** A confirmação de 2 bilhetes usa os slots das 09:00 e 15:00, depois de as pernas da noite rodarem.
11. **`recebe_operacional`** no lugar de `recebe_aviso_vazio`: cota, coletor parado, erro do W4 e "sem tarifas" vão só para quem opera. O aviso de cota sai pelo node de envio do alerta, com o filtro de destinatário trocado.
12. **O W4 não tem workflow de erro e fica inativo** — é o estado correto, não pendência. O n8n dispara o workflow de erro de outro workflow mesmo inativo.
13. **Aviasales não cobre as voltas de 01/11** (`departure_at=2027-10`). Quem cobre é o calendário da SerpApi. Não acrescente chamadas de novembro antes do passo 6 mostrar que a data importa.

14. **Deploy pelo conector Cloudfy** (`n8n_update_workflow`), com o clique do Rodrigo. Sem `N8N_KEY`, sem o script, sem chave no ambiente.
15. **`preco_suspeito_pp` inclui as duas pontas:** `0,45 x min <= preco <= 0,55 x min`. Exatamente 45% é suspeito; abaixo de 45% é `preco_implausivel`.
16. **Teste 26 não é de laboratório.** Entra na tabela final como "depende de operação real" e deve se provar sozinho nas 48h do passo 6.

## Formato da sua resposta

1. Resumo em até 10 linhas, e as lacunas que **você** achar — as oito acima já estão respondidas.
2. Depois do OK, siga a ordem das etapas.
3. Em cada etapa: o que foi feito, como testar, o que ficou pendente. Pare e espere o OK.
4. Ao final, os **26 testes de aceitação** com o resultado de cada um, e quais dependem de dado real do passo 6.

## Lembretes que custam caro se esquecidos

- Preço é **sempre o total para 2 adultos**, em BRL. O monitor antigo está errado nisso (`adultos: 1`) e é o erro mais fácil de repetir.
- São **4 rotas**, incluindo `BDS`.
- `adults: 2`, `currency: BRL`, `hl: pt`, `gl: br` em toda busca.
- **Perna de só ida fica fora de mínimos, médias e ranking.** Sem isso, um preço de só ida vira o novo mínimo da rota e envenena o veredito.
- Histórico é append-only. No `staticData` só dois contadores: alerta por rota/dia no W1, aviso vazio por dia no W2.
- Nenhuma tela afirma cobertura diária. São duas camadas, com velocidades diferentes (seção 1).
- **O repositório é público.** Nenhum telefone, nenhum token, nenhuma chave em nada que seja commitado.
