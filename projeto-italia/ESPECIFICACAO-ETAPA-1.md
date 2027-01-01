# Etapa 1 — Especificação: passagens com histórico, resumos e painel

Projeto Viagem Itália · Out/2027. **Versão 14, 27/12/2026.**

Complementa o `projeto-italia/CONTEXTO.md`; onde divergir, **este documento vale para a Etapa 1**. Não existe versão mais nova do CONTEXTO: ele é de 29/11 e tudo decidido depois está aqui.

A v6 incorporou 14 achados da primeira rodada de construção. Três mudaram o desenho: a migração da v5 **não rodava**, a SerpApi **não tem campo de bagagem**, e o `eurotrip` é **público**.

A v7 incorporou 5 achados da segunda rodada, dois deles de desenho: o `preco_suspeito_pp` como piso **suprimiria a tarifa ótima** que o sistema existe para achar, e o slot adaptativo das 01:00 **não tem pernas frescas** para confirmar 2 bilhetes.

A v8 resolveu o deploy sem chave da API do n8n (decisão 33 e seção 9.1), explicitou as pontas da faixa do `preco_suspeito_pp` e marcou o teste 26 como não testável em laboratório.

A v9 corrige uma contradição interna achada na preparação do passo 3: **a seção 6 não dizia como os rótulos do 🟡 se combinam, e o teste 16 esperava `a confirmar` numa oferta já confirmada.** Agora os rótulos acumulam em ordem fixa (6) e o teste 16 espera o rótulo certo (10.1).

A v10 incorpora o fim do passo 3. A forma da resposta do `google_flights_calendar`, que a lógica tinha presumido, foi conferida na documentação oficial e **estava errada** (5.8). Os calendários passam a pedir `stops=2` (5.2). A comparação de 2 bilhetes ganha um fallback, sem o qual ela não funcionaria em 3 das 4 rotas (5.6). E as decisões de implementação do passo 3 ficam registradas.

A v11 incorpora o passo 4 e prepara o passo 5. **A cota da SerpApi passa a ser lida da própria SerpApi**, pela Account API (5.1): o monitor antigo usa a mesma chave, e o ciclo da cota renova na data do plano, não no dia 1. O W1 nasce com os envios desligados, porque o passo 6 coleta 48h sem mensagem (7.3). E o rótulo `sem bilhete único para comparar` ganha posição na ordem fixa (6). **O `voos_schema.sql` não muda desde a v7.**

A v12 incorpora os passos 5, 5b e 6a. **O `json_restrictor` não vale para a Account API**: a resposta inteira, com a `api_key`, ficou guardada numa execução do W1. A leitura da cota passa para um sub-workflow novo, o **W5 `Voos_Italia_Cota`**, que não guarda execução nenhuma e devolve só os números (decisão 43, 5.1). E **"sem resultados" da SerpApi vira `sem_tarifa`**, sem retry e sem erro (decisão 44, 5.1).

A v13 incorpora os passos 6b e 7. **O W4 fica publicado**, porque o n8n 2.20.11 só chama o workflow de erro publicado (decisão 45, 8.7). O roteiro passa a ter **duas opções**, as duas monitoradas pelas mesmas 4 rotas (decisão 46). O detalhe das 09:00 e das 15:00 deixa de repetir combinação: sai da fila a que voltou `sem_tarifa` (decisão 47) e a que já foi detalhada com `ok` há menos de 2 dias (decisão 49). A chamada de ida e volta do Aviasales passa a levar `return_at` (decisão 48, 5.5). E quatro presunções foram corrigidas com dado real: os `extensions` não trazem bagagem (4.3), o `type=3` não roda no desenho atual (5.4), o limite do Aviasales é de 600 requisições por minuto (5.5) e o `low_price` só vem quando é verdadeiro (5.8). **O `voos_schema.sql` não muda desde a v7.**

A v14 tira a duração fixa da viagem. **O período é escolhido pelo Rodrigo, com mais ou menos dias, e o painel e a coleta seguem a escolha** (decisões 50 a 57 e seção 13, que valem onde outro trecho ainda citar 9, 10, 11 ou 15). **A seção 13 é desenho: nada dela está no ar.**

> **Regras de 14/12/2026.** Âncoras, mediana e P25, resumo só às 7h, plano das 7 buscas e formulário (W6) estão no `PLANO-V14.md`, já em produção, e valem sobre as seções 5.2, 5.3, 5.7, 6, 7.2, 7.3 e 7.5 deste documento. O estado de cada workflow está no `PROGRESSO-ETAPA-1.md`.

Sem prazos nem estimativas. Os únicos tempos declarados são as 48h do passo 6 e os 14 dias de histórico exigidos pelo veredito.

---

## 0. Decisões

| # | Decisão | Quando |
|---|---|---|
| 1 | Fontes: **SerpApi** (`google_flights` + `google_flights_calendar`) e **Aviasales Data API** | 29/11 |
| 2 | Descartadas: Amadeus Self-Service (portal desativado em 17/07/2026), Kiwi/Tequila (só convite), Duffel (US$ 0,005 por busca sem emissão), Sky Scrapper (20 req/mês) | 29/11 |
| 3 | RapidAPI Google Flights Live fica fora — mesma fonte da SerpApi | 01/12 |
| 4 | **7 buscas SerpApi/dia** (desde 27/12: 6 de voo e 1 de hotel, 13.5) | 29/11 |
| 5 | ~~Tolerância de ±1 dia na volta: 9, 10 e 11 noites~~ **Substituída pela decisão 50** | 01/12 |
| 6 | **Teto de R$ 10.000** (total para 2), igual para 1 e 2 bilhetes. Barreira dura | 01/12 |
| 7 | Oferta de 2 bilhetes sai sem link único, com os dois links de só ida por query | 01/12 |
| 8 | Os workflows nascem vazios e inativos (ids em 8.1) | 01/12 |
| 9 | Branch `claude/sweet-brown-139kou` do `antere-hue/eurotrip` | 01/12 |
| 10 | Gráficos do painel: SVG inline, sem biblioteca externa | 01/12 |
| 11 | Convenção de node: `NN_nome_em_snake_case` | 01/12 |
| 12 | Aviasales **de hora em hora**, intervalo configurável | 02/12 |
| 13 | 🟢 só em oferta confirmada por busca detalhada, com 14 dias de histórico na rota | 02/12 |
| 14 | Camada de validade e de qualidade antes do ranking; dado sujo marcado, não apagado | 02/12 |
| 15 | Mínimo histórico só com dias anteriores; média de 7 dias por rota, duração e tipo de bilhete | 02/12 |
| 16 | Alerta imediato, no máximo 1 por rota por dia | 02/12 |
| 17 | Trava de cota em 225 buscas/mês (90% de 250) | 02/12 |
| 18 | 🟡 "forte candidato" nos primeiros 14 dias (6.1) | 02/12 |
| 19 | Token do painel no Postgres (`voos.painel_tokens`), não na planilha compartilhada (7.5) | 02/12 |
| 20 | Tag `VIAGEM` nos workflows | 02/12 |
| 21 | A sessão de construção roda no `eurotrip`, nunca no `antere-automacao` (8.8) | 02/12 |
| 22 | **`ofertas.perna`**: os preços de só ida do calendário são gravados, mas ficam fora de mínimos, médias e ranking (3.2) | 02/12 |
| 23 | **A SerpApi não tem campo de bagagem.** A regra de qualidade inverte: reprova só o que está provado excluído (4.3) | 02/12 |
| 24 | **2 bilhetes só é confirmado por 2 buscas detalhadas**, e só quando economiza ao menos R$ 300 contra o melhor bilhete único (5.6) | 02/12 |
| 25 | **Aviasales por código de aeroporto** (GRU, FCO, NAP, BRI, BDS), 6 chamadas por rodada (5.5) | 02/12 |
| 26 | **`voos.destinatarios`**: os telefones saem do código, porque o `eurotrip` é público (3.5) | 02/12 |
| 27 | **`Voos_Italia_Erro` (W4)** é o workflow de erro dos três, no lugar do `Mission_Control_Error_Handler` (8.7) | 02/12 |
| 28 | **Avisos de cota e "nada mudou" sem estado novo**; coletor parado vira conferência diária às 7h mais a verificação externa (7.4) | 02/12 |
| 29 | **Deploy e commit ao fim de cada etapa**, não no fim de tudo (11) | 02/12 |
| 30 | **`recebe_operacional`** no lugar de `recebe_aviso_vazio`: cota, coletor parado, erros e "sem tarifas" são avisos operacionais, de um destinatário só (3.5) | 02/12 |
| 31 | **O `preco_suspeito_pp` passa a ser uma faixa em torno da metade**, não um piso. Um piso de 60% suprimiria justamente a tarifa ótima que o sistema existe para achar (4.1) | 02/12 |
| 32 | **O slot adaptativo das 01:00 confirma só bilhete único.** A confirmação de 2 bilhetes usa os slots das 09:00 e 15:00, depois de as pernas da noite rodarem (5.3) | 02/12 |
| 33 | **O deploy vai pelo conector Cloudfy (`n8n_update_workflow`), com o clique do Rodrigo, não pelo `n8n_workflow_put.sh`.** Nenhuma chave da API do n8n entra na sessão nem no ambiente (9.1) | 02/12 |
| 34 | **O 🟡 traz todos os rótulos que se aplicam, em ordem fixa** (6). `a confirmar` quer dizer uma coisa só: a oferta não passou por busca detalhada. O forte candidato é destaque, não falta, e substitui os rótulos de falta de histórico (6.1) | 02/12 |
| 35 | **Formato do `google_flights_calendar` conferido na documentação oficial** em 02/12/2026: array `prices`, com `outbound_date`, `return_date`, `price` e `low_price` (5.8) | 02/12 |
| 36 | **Toda busca SerpApi leva `stops=2`** (no máximo 1 escala), para o calendário medir o mesmo que o filtro de qualidade de 4.3 (5.2) | 02/12 |
| 37 | **Comparação de 2 bilhetes com fallback**: mesma rota, data e noites; se não houver, `GRU⇄FCO` com a mesma data e noites, dizendo a rota na mensagem; se nenhum, não confirma (5.6) | 02/12 |
| 38 | **A negação do painel é idêntica em todos os casos.** O motivo (`sem_token_cadastrado`, errado, vencido) fica só na saída interna, nunca na resposta (7.5) | 02/12 |
| 39 | **A cota da SerpApi é lida da própria SerpApi**, pela Account API, gratuita e fora da cota. O monitor antigo usa a mesma chave, e o ciclo renova na data do plano. A `v_cota_mes` fica como registro e como plano B (5.1) | 02/12 |
| 40 | **`sem bilhete único para comparar` é o 5º rótulo** da ordem fixa do 🟡, depois de `bagagem não confirmada` (6) | 02/12 |
| 41 | **O W1 nasce com os envios desligados** (`ENVIAR_ALERTAS: false` no `00_config`). O passo 6 coleta 48h sem mensagem; o passo 8 liga. O W4 continua avisando (7.3) | 02/12 |
| 42 | **O conector Cloudfy grava credencial em nó HTTP**, confirmado no W4. A descrição do workflow só grava pela ferramenta do n8n, com `availableInMCP: true` durante a gravação (9.1) | 02/12 |
| 43 | **A cota é lida pelo W5 `Voos_Italia_Cota`**, sub-workflow chamado pelo `02a` do W1, com `saveDataSuccessExecution` e `saveDataErrorExecution` em `none`. Ele devolve só `total_searches_left`, `this_month_usage`, `plan_renewal_date` e `searches_per_month`. O W5 fica **publicado**, porque o n8n recusa chamar sub-workflow não publicado; o único gatilho dele é a chamada do W1. Se o W5 falhar, vale a `v_cota_mes` (5.1). Motivo: o `json_restrictor` não limita a Account API, e a resposta crua com a `api_key` ficou guardada na execução 159058 | 02/12 |
| 44 | **"Sem resultados" da SerpApi é `sem_tarifa`.** A resposta `... hasn't returned any results for this query` (calendário ou detalhe, inclusive dentro de um HTTP 400) é gravada como `sem_tarifa`, com o texto em `erro_detalhe`, **sem retry e sem terminar a execução com erro**. Conta 1 na cota, porque a SerpApi cobra. Qualquer outro erro segue a regra de 1 retry e erro. Motivo: no passo 6a, 5 de 8 chamadas voltaram assim, todas com datas do fim de outubro de 2027, e cada retry gastava uma busca a mais | 03/12 |
| 45 | **O W4 fica publicado.** O n8n 2.20.11 só chama o workflow de erro publicado (passo 6a.3). Substitui o "fica inativo" da seção 8.7 | 09/12 |
| 46 | **Duas opções de roteiro, as duas monitoradas.** A opção 1 é Roma e Sul, o roteiro atual, com volta por Roma, Nápoles, Bari ou Brindisi. A opção 2 é Roma, Veneza e Florença, só de trem, com ida e volta por Roma. As 4 rotas continuam. A GRU⇄FCO serve às duas opções, e as rotas com volta pelo Sul servem só à opção 1 | 09/12 |
| 47 | **D1 aprovada:** uma combinação cujo último detalhe veio `sem_tarifa` sai da fila por 2 dias, depois 4, depois 7 (teto). Um `ok` zera a contagem, e erro de rede não bloqueia | 09/12 |
| 48 | **D2 aprovada:** a chamada de ida e volta do Aviasales leva `return_at=2027-10` | 09/12 |
| 49 | **Alvo do detalhe sem repetição:** uma combinação (rota, ida, volta) já detalhada com `ok` nos últimos 2 dias não volta a ser alvo das 09:00 nem das 15:00, mesmo que a linha do Aviasales dela siga sem confirmação | 09/12 |
| 50 | **A duração da viagem não é fixa.** O Rodrigo define o período: saída de/até, duração mínima e máxima e a duração principal. O valor inicial é o que está no ar (saída de 01 a 21/10, 9 a 15 dias, principal 10), e nenhum desses números fica embutido em lógica, consulta ou texto de tela (13.1) | 27/12 |
| 51 | **Escolher no painel muda a tela na hora; salvar no formulário muda a coleta.** O painel continua só leitura (13.2) | 27/12 |
| 52 | **O período não invalida dado.** A sanidade usa só o limite técnico (3 a 30 dias); o período é filtro de leitura (13.3) | 27/12 |
| 53 | **O histórico é por duração** e nunca se perde ao trocar: conta desde a primeira coleta válida daquela rota, data e duração (13.4) | 27/12 |
| 54 | **Os voos usam 6 buscas por dia** (eram 7; a das 06:00 foi para os hotéis em 27/12). A duração principal é diária; as outras do período entram em rodízio, da mais desatualizada para a mais recente (13.5) | 27/12 |
| 55 | **O mapa do roteiro entra no painel**, na aba nova `roteiro`, e redistribui as paradas pela duração escolhida (13.6) | 27/12 |
| 56 | **As telas dizem "dias"** (data da volta menos data da ida). No banco, a coluna continua `noites` (13.1) | 27/12 |
| 57 | O resumo das 7h ganha uma linha quando outra duração do período está mais barata que a principal (13.7) | 27/12 |

**Alvo:** 4 rotas — `GRU⇄FCO`, `GRU→FCO / NAP→GRU`, `GRU→FCO / BRI→GRU`, `GRU→FCO / BDS→GRU`. Saídas e durações do **período salvo** (13.1). As voltas são calculadas: da primeira saída mais a duração mínima até a última saída mais a duração máxima. 2 adultos, BRL.

---

## 1. Como a cobertura realmente funciona

| Camada | O que dá | Como | Revisita |
|---|---|---|---|
| **Preço de rastreio** (calendário) | Só o número: preço por data. Sem companhia, escalas, bagagem ou link | `google_flights_calendar`, 5 buscas/noite | 11 datas por busca: **1 a 2 dias** |
| **Oferta confirmada** (detalhe) | Companhia, escalas, duração, bagagem, link verificado, faixa típica do Google | `google_flights`, 2 a 3 buscas/dia | campeã **~1 dia**; top 10 **a cada 5 ou 6 dias** |

A camada de preço **aponta** onde gastar as buscas detalhadas e alimenta histórico, mapa de calor e médias. A camada confirmada é a única que gera 🟢 ou 🟡 "forte candidato".

Nenhuma tela afirma cobertura diária. Tudo mostra **a idade do dado**. Médias nunca misturam datas de ida diferentes sem dizer.

**Os primeiros 14 dias:** nenhum 🟢. O top 5 vem quase todo `a confirmar`. A exceção é o 🟡 "forte candidato" (6.1).

---

## 2. O que está errado no monitor atual

| Achado | Onde | Correção |
|---|---|---|
| **`adultos: 1`** — preços por pessoa com teto de 2 | `Montar Buscas`, `CONFIG.adultos` | `adults: 2`; total para 2 com o por pessoa entre parênteses |
| **Falta a rota BDS** | `CONFIG.rotas` | 4 rotas |
| **Cron `0 8,13,19 * * *`** | `Agendamento 8h, 13h e 19h` | Resumos às 7h/12h/19h; coleta separada |
| **Histórico só no staticData** | `Ranking e Mensagem` | Postgres, append-only |
| **Rodízio cego** (`st.ponteiroGoogle`) | `Montar Buscas` | Calendário rastreia, fila escolhe o detalhe |
| **Top 10 na mensagem** | `Ranking e Mensagem` | Até 5 opções + veredito |
| **Nenhuma validação do dado** | todo o fluxo | Camada de validade e qualidade (4) |
| **Telefones no código do node** | `Ranking e Mensagem` | `voos.destinatarios` (3.5) |
| **Schema `public` é o banco do Evolution** | Postgres raregoat | Schema `voos` |

---

## 3. Banco de dados

`voos_schema.sql`: **4 tabelas, 15 índices e 7 views** no schema `voos`.

**Aplicado em produção em 02/12/2026**, no banco `db` da raregoat (PostgreSQL 17.6): 4 tabelas, 7 views e 19 índices (15 nomeados e 4 chaves primárias), nada criado no `public`. O arquivo (sha256 `3b82a115…c78f79f`) foi antes aplicado e exercitado em Postgres 16.15 descartável por duas sessões independentes, com o mesmo resultado, e uma impressão md5 do schema resultante bate entre os dois servidores. O histórico do passo está no `PROGRESSO-ETAPA-1.md`.

**A credencial `postgres_cloudfy` (id `ESsOJiJVbTZ5O5Ux`) e o conector Cloudfy chegam ao mesmo banco `db`**, confirmado pelos dois lados. O schema está onde os workflows vão ler.

> **Erro corrigido da v5.** O `ofertas_dedupe_idx` usava `array_to_string`, que o Postgres classifica como STABLE e recusa em expressão de índice. A migração inteira falhava e nada era criado. Agora é `coalesce(cias, '{}'::text[])`, que é imutável e ainda distingue `{Iberia,TAP}` de `{"Iberia,TAP"}` — coisa que o `array_to_string` colidia.

> **Os CHECK são só de domínio.** A janela de datas e a regra de noites **não** entram como CHECK: dado fora da janela tem de poder ser gravado com `valido = false`, nunca recusado pelo banco.

### 3.1 `voos.buscas` — uma linha por chamada, inclusive as que falharam

`id`, `fonte`, `modo`, `rota`, `perna`, `data_ida`, `data_volta`, `noites`, `adultos`, `buscado_em`, `periodo`, `status`, `erro_detalhe`, `cota_consumida`, `retry`, `latencia_ms`, `intervalo_pedido`, `datas_recebidas`, `requisicao` (jsonb, **sem `api_key` e sem `token`**).

`cota_consumida` é 0 para cache da SerpApi e para Aviasales, 1 quando gastou busca; **retry conta como 1**. `intervalo_pedido` contra `datas_recebidas` detecta truncamento do calendário.

Cinco índices: `tempo`, `rota`, `cota` (parcial), `periodo`, `detalhe` (parcial — é a fila de prioridade).

### 3.2 `voos.ofertas` — e o que `perna` resolve

A soma dos 2 bilhetes junta buscas de slots e até de dias diferentes, então os preços de só ida do calendário **precisam** estar gravados. Mas um preço de só ida é cerca de metade de uma viagem: se entrasse nas views, destruiria o mínimo da rota.

| `perna` | O que é | `rota` | Janela de sanidade | `noites` | Entra no ranking? |
|---|---|---|---|---|---|
| `rt` | Viagem completa: 1 bilhete, ou os 2 bilhetes somados | uma das 4 rotas | `data_ida` em 01–21/10/2027 e `noites` no limite técnico, 3–30 (13.3) | obrigatório | **Sim** |
| `ida` | Só ida GRU→FCO, do calendário | `GRU→FCO` | `data_ida` em 01–21/10/2027 | nulo | Não |
| `volta` | Só ida X→GRU, do calendário | `FCO→GRU`, `NAP→GRU`, `BRI→GRU`, `BDS→GRU` | `data_ida` (a data da perna) entre a primeira saída + 3 e a última saída + 30 dias | nulo | Não |

Em `ida` e `volta`, `preco_total` é o total para 2 **daquela perna**. Numa oferta de 2 bilhetes, `busca_id` aponta para a busca da perna mais recente, e `busca_ida_id` e `busca_volta_id` guardam as duas.

Outras colunas: `bilhetes`, `preco_total`, `preco_pp`, `moeda`, `cias`, `escalas`, `via`, `duracao_min`, `espera_conexao_min`, `pernoite_conexao`, `bagagem_despachada`, `link`, `link_volta`, `confirmada`, `valido`, `motivo_invalido`, `regra_normalizacao`, `nivel_google`, `tipico_min`, `tipico_max`, `low_price`, `encontrado_em`, `expira_em`, `criado_em`.

Oito índices, incluindo `pernas` (parcial, `perna <> 'rt'`) e o único de deduplicação, que agora inclui `perna`.

### 3.3 `voos.painel_tokens`

`servico`, `segredo`, `valido_ate`, `revogado_em`. Índice único parcial garante **um vigente por serviço**; rotação é inserir o novo e revogar o antigo. O token não entra na migração nem em arquivo versionado.

### 3.4 As 7 views

`v_min_diario`, `v_referencias` (`min_hist_anterior` e `media_7d`, **ambos excluindo hoje**), `v_historico_rota`, `v_tipico_rota`, `v_cota_mes`, `v_execucoes_dia`, e `v_horas_coletadas_24h` (base do alerta de coletor parado). **As quatro primeiras filtram `perna = 'rt'`.**

A exclusão do dia de hoje acontece **na view, em SQL**. O `veredito.js` recebe `min_hist_anterior` e `media_7d` já prontos e não recalcula nada disso: é por isso que essa regra se prova no banco, não no runner (10.1).

### 3.5 `voos.destinatarios` — porque o repositório é público

O `antere-hue/eurotrip` é **público**. As constantes `RODRIGO` e `TODOS` do monitor atual carregam dois telefones reais: commitar o JSON de um workflow com elas publica os dois números na internet aberta. O `antere-automacao` já trata isso como regra ("as cópias do repositório são sanitizadas, ex. `[telefone removido]`").

A solução não é marcador no repositório: é **tirar os números do código**. Tabela `voos.destinatarios`, com três marcas que separam o que cada pessoa quer receber:

| Marca | O que entrega | Quem costuma ter |
|---|---|---|
| `recebe_resumo` | Os 3 resumos diários | os dois |
| `recebe_alerta` | Alerta imediato de preço (7.3) | os dois |
| `recebe_operacional` | Cota em 80% e na trava, coletor parado, erro do W4 e o aviso de "nenhuma tarifa" | só quem opera |

Assim o node não tem dado pessoal nenhum, o JSON versionado é limpo por construção, não há montagem de payload na hora do deploy, e "aviso operacional só para o Rodrigo" passa a ser dado em vez de código. As linhas são inseridas fora da migração.

**Inseridas em 02/12/2026** (passo 2): Rodrigo com as três marcas, Fabi sem `recebe_operacional`. Os números foram **copiados por SQL dentro do banco**, a partir das constantes do monitor atual, sem passar por prompt, conversa, texto de nó ou repositório. Guardados no formato que o monitor já envia à Evolution: 13 dígitos, sem sufixo.

A marca `recebe_operacional` substitui o `recebe_aviso_vazio` da v6: misturar aviso de cota com aviso de "sem tarifas" num campo chamado "vazio" era nome errado para a mesma coisa — notificação de operação, que a outra pessoa não quer.

---

## 4. Validade e qualidade

### 4.1 Sanidade — marca `valido = false` e registra `motivo_invalido`

| Motivo | Regra |
|---|---|
| `preco_zero` | `preco_total` nulo, zero ou negativo |
| `moeda_errada` | `moeda <> 'BRL'` |
| `passageiros_errados` | Busca de origem com `adultos <> 2` |
| `preco_suspeito_pp` | `0,45 × min <= preco_total <= 0,55 × min`, onde `min` é o menor `preco_total` válido já visto na rota **com a mesma `perna`**. **As duas pontas entram** |
| `preco_implausivel` | `preco_total < 0,45 × min` |
| `data_fora_janela` | Fora da janela da `perna` (3.2) |
| `noites_fora_janela` | `perna='rt'` com `noites` fora do limite técnico (3–30), ou nulo. **Fora do período salvo não é motivo** (13.3) |

O `preco_suspeito_pp` é a rede contra o erro que o monitor atual comete: preço por pessoa tratado como total. Ele compara dentro da mesma `perna`, senão toda perna de só ida cairia nele.

> **Por que faixa e não piso.** A v6 reprovava tudo abaixo de 60% do mínimo. Mas o preço por pessoa é exatamente **metade** do total para 2: a assinatura do erro está em 50%, não em 60%. Um piso de 60% reprovaria uma queda real de 40% — ou seja, suprimiria justamente a tarifa excepcional que este sistema existe para encontrar. Detectar a assinatura (faixa de 45% a 55%) acerta o erro sem calar o achado. Abaixo de 45% não há tarifa crível: vira `preco_implausivel`.
>
> **Só essas duas** dependem de existir um mínimo válido na rota e na perna, e nenhuma delas dispara antes disso. As outras cinco valem sempre. Para as primeiras ofertas, a rede é a conferência cruzada do passo 6 contra o Aviasales ×2.

### 4.2 Normalização obrigatória

O `aviasales/v3/prices_for_dates` devolve preço **por 1 adulto**: o node `06b` multiplica por 2 e grava `regra_normalizacao = 'aviasales_x2_adultos'`.

A documentação da SerpApi **não diz** se o `price` com `adults=2` é total ou por pessoa. A premissa é **total** (`regra_normalizacao = 'nenhuma'`), porque é o que o Google Voos mostra na tela. A premissa é verificada no passo 6, comparando com o Aviasales ×2 da mesma data, e o `preco_suspeito_pp` é a rede caso esteja errada. Toda oferta tem `regra_normalizacao` preenchida, mesmo quando é `nenhuma` — é isso que torna o erro auditável.

### 4.3 Qualidade — e a bagagem, que mudou de regra

**A SerpApi não tem campo de bagagem.** A documentação não traz campo de bagagem, de mão ou de franquia: a informação aparece só como texto nos `extensions`, com frases como "Checked baggage for a fee" e "Bag and fare conditions depend on the return flight". O parâmetro `bags` é filtro de entrada para bagagem de mão, não campo de resposta.

A regra da v5 exigia `bagagem_despachada = 'incluida'` para 🟢. Com esses dados isso é **impossível de provar**, e o 🟢 nunca sairia. A regra inverte:

| Estado | Como é obtido | Efeito |
|---|---|---|
| `nao_incluida` | O texto dos `extensions` diz que a bagagem é paga | **Reprova.** Fora do ranking |
| `incluida` | O texto diz que está incluída | Passa |
| `nao_informada` | Nenhum texto sobre bagagem | **Passa**, com o rótulo `bagagem não confirmada` na mensagem |

Se o mesmo texto disser que a bagagem está incluída **e** que é paga, vale `nao_incluida`.

**Conferido no passo 6b: os `extensions` reais não trazem bagagem.** Nas 11 respostas de detalhe com tarifa (83 ofertas confirmadas), eles só falam de conforto e emissão ("Average legroom", "Wi-Fi for a fee", "In-seat USB outlet", "Carbon emissions estimate"), em inglês mesmo com `hl=pt`. As 83 ficaram `nao_informada`. **`nao_informada` é o caso normal**, e o rótulo `bagagem não confirmada` sai em quase toda oferta. "Wi-Fi for a fee" não é bagagem paga: a regra exige que o texto fale de bagagem. A bagagem só aparece nas opções de reserva da SerpApi, que custam uma busca a mais por oferta, e isso fica fora do desenho.

Em vez de exigir prova de inclusão, reprova-se prova de exclusão. Mantém a intenção — não recomendar tarifa que vai custar mais R$ 400 em bagagem — sem travar o veredito. O rótulo avisa que a conferência fica para a hora da compra.

| Outros filtros | Padrão | Observação |
|---|---|---|
| Máximo de escalas | **1 por perna** | GRU–Itália direto praticamente não existe |
| Duração máxima | **1320 min (22h) por perna** | O típico com 1 escala fica entre 15h e 20h |
| Espera máxima na conexão | **480 min (8h)** | Acima marca `pernoite_conexao = true` e sai do ranking |

Valores num node `00_config`, não em coluna, para que mudar o limite não invalide o histórico. **A lógica do veredito não embute nenhum desses números**: eles entram por configuração, porque o texto dela é copiado para dois Code nodes (8.5).

---

## 5. Plano de coleta

### 5.1 Controle de cota

**A fonte da cota é a própria SerpApi.** Antes de planejar o slot, o W1 consulta a Account API (`https://serpapi.com/account.json`), que é gratuita e não conta na cota, e lê `total_searches_left`, `this_month_usage` e `plan_renewal_date`.

Por que não basta contar as nossas buscas:

1. **O monitor antigo usa a mesma chave** e continua ativo até o passo 8. Nas 48h de operação paralela os dois gastam das mesmas 250, e uma contagem só nossa não veria o gasto dele.
2. **O ciclo renova na `plan_renewal_date`** da conta, não no dia 1. A `v_cota_mes` agrupa por mês de calendário.
3. **Busca manual de conferência também gasta.**

A `v_cota_mes` continua existindo: é o registro do que **nós** gastamos, para a aba `saude`, para auditoria e como plano B.

| Situação | Regra |
|---|---|
| Aviso | `total_searches_left <= 50` (80% de 250 usados), uma vez, na execução em que cruza |
| Trava | `total_searches_left <= 25` (90% usados): a coleta SerpApi para, o Aviasales continua, 1 aviso |
| Account API falhou ou respondeu fora do formato | Vale a `v_cota_mes`, com aviso em 200 e trava em 225, e a aba `saude` mostra que a fonte foi a contagem própria |

> **A resposta da Account API traz a chave da API em texto** (campo `api_key`), e o `json_restrictor` **não** limita essa resposta (conferido no passo 6a, execução 159058). Como o n8n guarda a saída de todo nó, a chamada fica no **W5 `Voos_Italia_Cota`** (decisão 43), que não guarda execução nenhuma e devolve ao W1 só os quatro números. A resposta crua nunca chega ao W1, a `voos.buscas`, mensagem, aviso ou log.

Toda chamada registra consumo. **No máximo 1 retry por busca**, contando na cota. **"Sem resultados" não tem retry**: vira `sem_tarifa` e a execução não termina com erro (decisão 44). As 25 buscas abaixo da trava ficam de reserva para conferência manual.

### 5.2 Os 7 slots SerpApi do dia

| Hora (SP) | Período | Busca |
|---|---|---|
| 00:00 | madrugada | `google_flights_calendar` type=1, GRU→FCO, `round_trip_days=10`, 01–21/10/2027 |
| 01:00 | madrugada | idem com `round_trip_days=9` (dia par) ou `11` (ímpar) — **ou busca detalhada**, ver 5.3 |
| 02:00 | madrugada | `google_flights_calendar` type=2, GRU→FCO, 01–21/10 |
| 03:00 | madrugada | `google_flights_calendar` type=2, volta A→GRU, 10/10–01/11 (A = FCO par, NAP ímpar) |
| 04:00 | madrugada | `google_flights_calendar` type=2, volta B→GRU, mesmo intervalo (B = BRI par, BDS ímpar) |
| 09:00 | manhã | `google_flights` detalhado na melhor combinação da madrugada |
| 15:00 | tarde | `google_flights` detalhado no próximo alvo da fila |

Fixos: `adults: 2`, `currency: BRL`, `hl: pt`, `gl: br`, **`stops: 2`**. **Nunca `no_cache=true`**. Consumo: 7/dia = **217/mês** (87% de 250).

**`stops: 2` quer dizer no máximo 1 escala** (0 = qualquer, 1 = só direto, 2 = até 1 escala, 3 = até 2). Sem ele, o calendário devolve o preço mais barato do dia mesmo quando esse preço tem 2 escalas; o slot adaptativo gastaria uma busca detalhada perseguindo uma tarifa que o filtro de 4.3 reprovaria em seguida. Com ele, calendário e filtro medem a mesma coisa, sem custo a mais. O passo 6 confere que o filtro é respeitado nos três tipos de busca.

"Par" e "ímpar" são o **dia do mês no fuso de São Paulo**.

### 5.3 Slot adaptativo

O slot das 01:00 **vira busca detalhada** quando o calendário das 00:00 marcar preço abaixo do `min_hist_anterior` da rota, **ou, nos primeiros 14 dias, qualquer preço dentro do teto**. Continua 7 buscas/dia.

> **Esse slot confirma só bilhete único.** Às 01:00 os calendários de só ida ainda não rodaram — eles são os slots das 02:00, 03:00 e 04:00. Uma campeã de 2 bilhetes vista às 01:00 sairia das pernas da **noite anterior**, com até 24h de idade, e gastaria 2 buscas confirmando um preço que já pode ter mudado. Então o slot das 01:00 só confirma candidata de bilhete único, que vem do calendário fresco das 00:00.
>
> A confirmação de 2 bilhetes usa os slots das **09:00 e 15:00**, que rodam depois das pernas da noite: um para a ida, outro para a volta. Nos dias em que isso acontece, o orçamento de detalhe do dia vai inteiro para essa confirmação — o que é coerente com a regra de só persegui-la quando economiza ao menos R$ 300 (5.6).

### 5.4 As duas incertezas de API

| Incerteza | Como o desenho absorve |
|---|---|
| `price_insights` pode não vir em `type=3` | `nivel_google`, `tipico_min` e `tipico_max` ficam nulos. A condição (c) do 🟢 não dispara; (a) e (b) bastam. **O "forte candidato" depende dela** — nota em 6.1 |
| `google_flights_calendar` type=2 pode truncar o intervalo de 23 dias | `06a` grava `intervalo_pedido` e `datas_recebidas`. Se truncar, `03_planejar_slot` passa a pedir em duas metades em noites alternadas: a primeira metade do intervalo nas noites de dia par, a segunda nas de dia ímpar. A aba `saude` mostra a cobertura |

**Passo 6b:** em `type=1` o `price_insights` veio nas 11 respostas com tarifa. **Em `type=3` não há resposta, porque o `type=3` não roda no desenho atual** (0 de 45 buscas). O alvo do detalhe só pega oferta de bilhete único, e nas rotas com volta pelo Sul a única fonte de bilhete único é o próprio `type=3`: sem essa semente, ele nunca é escolhido, e essas rotas só têm ofertas de 2 bilhetes. A busca `type=3` com volta pelo Sul fica para depois do passo 8.

### 5.5 Aviasales — 6 chamadas, por código de aeroporto

A v5 dizia "7 chamadas" e listava 6. **São 6**, e o número 7 era erro de contagem: 1 ida e volta, 1 ida de só ida e 4 voltas de só ida.

E por código de **aeroporto**, não de cidade: `SAO` traz VCP e CGH, `ROM` traz CIA junto com FCO, e nenhum dos dois é a nossa rota. Comparar um voo de VCP com um mínimo de GRU é o que arruinaria a aba `fontes`. Então: `GRU⇄FCO`, `GRU→FCO`, `FCO→GRU`, `NAP→GRU`, `BRI→GRU`, `BDS→GRU`, com `departure_at=2027-10`. A chamada de ida e volta leva também **`return_at=2027-10`** (decisão 48). Ela não aceita número de noites: sem o `return_at`, mais da metade das linhas de ida e volta voltava em 01/11, com 23 ou 24 noites, e caía em `noites_fora_janela` (passo 6b). Com ele, só a volta de 01/11 fica de fora; a sanidade (4.1) descarta só o que sair do limite técnico, e o período filtra na leitura (13.3). Período com volta em novembro pede também as chamadas de novembro (13.5).

**De hora em hora**, intervalo no `00_config`. 144 chamadas/dia, ~4.400/mês. Sem cota mensal; a documentação do Travelpayouts lista **600 requisições por minuto** para o `prices_for_dates` (consulta de 09/12/2026, pelo resumo da busca na web), e 6 chamadas no mesmo minuto ficam muito abaixo disso. Cache de até 7 dias com tarifas das últimas 48h: serve de varredura e de referência, **nunca** como oferta confirmada, e **nunca** gera 🟢 nem "forte candidato".

### 5.6 Ofertas de 2 bilhetes, e como uma delas fica confirmada

Dos calendários de só ida, sem gastar busca:

```
para cada data_ida D em 01..21/10/2027:
  para cada volta V em {FCO, NAP, BRI, BDS} com calendário do dia:
    para cada duração N do período salvo (13.1):
      preco_total = melhor_ida(GRU→FCO, D) + melhor_volta(V→GRU, D+N)
      grava perna='rt', bilhetes=2, confirmada=false, bagagem='nao_informada'
```

Sempre marcadas **"bilhetes separados"**, com o aviso de que perdem bagagem, proteção de conexão e remarcação conjuntas, e somam preços de datas diferentes vindas de cache. Sempre comparadas com o melhor bilhete único do mesmo período, mostrando a diferença.

**Qual é o "melhor bilhete único do mesmo período"**, nesta ordem:

1. **Mesma rota, mesma data de ida, mesmo número de noites.**
2. Se não houver, **`GRU⇄FCO` com a mesma data de ida e o mesmo número de noites.** A mensagem diz a rota da comparação.
3. Se nenhum dos dois existir, **não há comparação**: a oferta não vai à confirmação e sai com o rótulo `sem bilhete único para comparar`.

O passo 2 é necessário, não opcional. Bilhete único nas rotas open-jaw (`NAP`, `BRI`, `BDS` na volta) só aparece em busca detalhada `type=3`, que no desenho atual não roda (5.4). Sem o fallback, quase nunca haveria comparação nessas três rotas, e a regra dos R$ 300 travaria todas as ofertas de 2 bilhetes nelas. O `GRU⇄FCO` tem calendário todo dia (5.2), então a comparação quase sempre existe.

Gravação: `regra_normalizacao = 'soma_2_bilhetes'`. `escalas` e `duracao_min` guardam **o maior valor entre as duas pernas**, porque o filtro de 4.3 é por perna.

**Confirmação custa 2 buscas**, porque são duas reservas: uma `google_flights` type=2 para a ida e outra para a volta. Com 2 a 3 detalhes por dia, isso consome o orçamento quase todo. Então só vale a pena perseguir quando o ganho paga o incômodo:

> Uma oferta de 2 bilhetes só é levada à confirmação quando é a campeã do dia **e** economiza ao menos **R$ 300** (`MIN_ECONOMIA_2_BILHETES`, no `00_config`) contra o melhor bilhete único do mesmo período. Fora disso, nenhuma cota é gasta confirmando 2 bilhetes, e ela segue 🟡 `a confirmar` no ranking.
>
> As duas buscas são as dos slots das **09:00 e 15:00**, nunca a das 01:00 (5.3).

O Aviasales é chamado com `departure_at=2027-10`, então as voltas de **01/11** ficam fora dele. Quem cobre essa data é o calendário de só ida da SerpApi, cujo intervalo vai até 01/11. Se o passo 6 mostrar que 01/11 importa de fato no ranking, a saída é acrescentar as 4 chamadas de volta com `departure_at=2027-11`.

Sem as duas pernas confirmadas, uma oferta de 2 bilhetes nunca chega a 🟢 nem a "forte candidato".

### 5.7 Revisita por alvo

| Alvo | Camada | Revisita |
|---|---|---|
| Todas as saídas do período × GRU⇄FCO, duração principal | preço | **1 dia** |
| Todas as saídas do período × GRU⇄FCO, demais durações | preço | **cerca de 1 semana com até 8 durações** (13.5) |
| 11 datas de ida GRU→FCO | preço | **1 dia** |
| Datas de volta do período × FCO, NAP, BRI, BDS | preço | **2 dias** |
| Combinações de 2 bilhetes | preço, calculado | **1 a 2 dias** |
| Campeã da rota | **confirmada** | **~1 dia** |
| Top 10 | **confirmada** | **5 a 6 dias** |
| Varredura mês inteiro | preço, Aviasales | **1 hora** |

### 5.8 Formato das respostas da SerpApi

**`google_flights_calendar`**, conferido na documentação oficial em 02/12/2026 (`serpapi.com/google-flights-calendar-api`):

```json
{ "prices": [
    { "outbound_date": "2027-10-01", "return_date": "2027-10-11", "price": 9400, "low_price": true }
] }
```

| Campo | Tipo | Observação |
|---|---|---|
| `prices` | array | Um item por data do intervalo pedido |
| `outbound_date` | texto `AAAA-MM-DD` | |
| `return_date` | texto `AAAA-MM-DD` | **Só em ida e volta** (`type=1`). Ausente em `type=2` |
| `price` | inteiro | Na moeda pedida (`currency=BRL`) |
| `low_price` | booleano | **Só vem quando é verdadeiro** (preço a até 5% do mínimo do intervalo); nos outros itens o campo falta (passo 6b), e o normalizador grava nulo. É o único indicador de preço baixo |

Parâmetros do calendário: `date_range_start` e `date_range_end` definem o intervalo de datas de ida; `round_trip_days` é a duração e **só vale com `type=1`**. Não existe `outbound_date` como parâmetro deste engine.

> **Erro corrigido no fim do passo 3.** Sem acesso à rede, a lógica e as fixtures do passo 3 presumiram `calendar: [{departure, return, price, low_price}]`. Com essa forma, o `06a` não acharia nenhum preço numa resposta real e o W1 coletaria vazio **sem acusar erro**. A forma correta é a da tabela acima.

O formato do `google_flights` detalhado (`best_flights`, `other_flights`, `price_insights`, `extensions`) segue a seção 4.3 e o que o passo 6 colher.

---

## 6. Veredito 🟢 / 🟡 / 🔴

Referências da rota + noites + bilhetes: `min_hist_anterior`, `media_7d` (ambos sem hoje), `nivel_google`, `dias_de_historico` da rota.

**🟢 só se TODAS valerem:**

1. `preco_total <= 10.000`
2. `confirmada = true`
3. `valido = true`, `perna = 'rt'` e passa nos filtros de qualidade (4.3), ou seja `bagagem_despachada <> 'nao_incluida'`
4. `dias_de_historico >= 14` na rota
5. E pelo menos uma: **(a)** `preco_total < min_hist_anterior`; **(b)** `preco_total <= media_7d × 0,90`; **(c)** `nivel_google = 'low'`
6. Se `bilhetes = 2`, a mensagem traz a comparação com o melhor bilhete único do mesmo período

**🔴 se:** `preco_total > 10.000` **ou** `preco_total >= media_7d × 1,10`.

**🟡 em todo o resto**, com os rótulos do que falta. Pode faltar mais de uma coisa, e nesse caso **aparecem todos os que se aplicam**, nesta ordem fixa:

| Ordem | Rótulo | Quando |
|---|---|---|
| 1 | `a confirmar` | `confirmada = false` |
| 2 | `histórico insuficiente (X de 14 dias)` | `dias_de_historico < 14` na rota |
| 3 | `sem referência` | não há `min_hist_anterior` nem `media_7d` para a combinação, **e** `dias_de_historico >= 14` |
| 4 | `bagagem não confirmada` | `bagagem_despachada = 'nao_informada'` |
| 5 | `sem bilhete único para comparar` | oferta de 2 bilhetes sem comparação possível (5.6) |

**`a confirmar` quer dizer uma coisa só: a oferta não passou por busca detalhada.** Não é rótulo guarda-chuva. Numa oferta já confirmada ele nunca aparece — faltar a faixa típica do Google não é "a confirmar", é só não haver condição (c) para o 🟢.

Os rótulos 2 e 3 são **mutuamente exclusivos** de propósito: antes dos 14 dias o que falta é histórico, e dizer as duas coisas é ruído. O `sem referência` serve ao caso em que a rota já tem 14 dias mas aquela combinação de noites e bilhetes é nova.

O **forte candidato** (6.1) não entra nessa lista: ele é destaque, não falta. Quando se aplica, o rótulo dele **substitui** os de ordem 1 a 3 — já diz que o histórico é insuficiente e quantos dias há — e o `bagagem não confirmada` pode continuar aparecendo ao lado.

🔴 é avaliado antes de 🟢 e antes do "forte candidato". O teto é barreira dura. Toda linha mostra a **idade do dado**.

### 6.1 Regra dos primeiros 14 dias: o 🟡 "forte candidato"

Enquanto `dias_de_historico < 14` na rota, **nenhuma oferta recebe 🟢**. Mas uma oferta que reúne tudo o que se pode saber sem histórico é destacada.

**Sai 🟡 `forte candidato` quando TODAS valerem:**

1. `confirmada = true`
2. `bagagem_despachada <> 'nao_incluida'`
3. `preco_total <= 10.000`
4. `nivel_google = 'low'`
5. `valido = true`, `perna = 'rt'` e passa nos demais filtros de qualidade
6. Se `bilhetes = 2`, com a comparação contra bilhete único na mensagem

O texto do rótulo é **`forte candidato (histórico insuficiente: X de 14 dias)`**, a grafia da seção 7.2, usada também na mensagem (em maiúsculas e com ⭐ no bloco do topo). As grafias mais curtas que apareceram nas v5 a v8 ficam sem efeito.

Ela **vai ao topo da mensagem** com preço total e por pessoa, companhia, escalas, duração e link; **dispara o alerta imediato** respeitando 1 por rota por dia; e **continua 🟡**. Passados os 14 dias o rótulo deixa de ser emitido e vale a regra normal.

> **Desvio registrado.** A regra de 02/12 pedia "bagagem despachada incluída". Como a SerpApi não informa bagagem em campo próprio (4.3), exigir inclusão provada faria o forte candidato nunca disparar. A condição 2 virou "não provadamente excluída", e a mensagem traz `bagagem não confirmada` quando o dado falta. Para voltar à exigência original, basta dizer — o efeito é que o rótulo praticamente não sairá.

> **Dependência.** A condição 4 depende do `price_insights`, não observado em `type=3`. Para `GRU⇄FCO` (`type=1`) o campo vem. Para as 3 rotas open-jaw, se não vier, **o forte candidato não dispara nelas** até o 14º dia. Alternativa: comparar `preco_total < tipico_min` da mesma rota (`v_tipico_rota`). **Só implementar se o passo 6 confirmar a falta.**

---

## 7. Mensagens, alertas e painel

### 7.1 Decisão sobre os gráficos

O `Painel_Operacional_GET.json` versionado tem o `08_monta_html` com 9.840 caracteres de HTML puro com tabelas e `<style>` — **nenhum `svg`, `canvas` ou biblioteca** — e nenhuma aba `?aba=`. A versão em produção tem 247.651 caracteres e excede o limite de leitura da API do n8n. **Decisão:** SVG inline escrito à mão no `05_montar_html`, sem CDN. As abas `?aba=` permanecem, por decisão do `CONTEXTO.md`.

### 7.2 Os 3 resumos

```
✈️ *Monitor Itália · Out/2027*
🕗 <dd/mm hh:mm> · <período> (<janela>)

<linha do veredito>

[bloco do forte candidato, só quando houver — 6.1]
⭐ *FORTE CANDIDATO* (histórico insuficiente: <X> de 14 dias)
*R$ <total>* (R$ <pp>/pp) · <rota> · <1 bilhete | bilhetes separados>
📅 <dd/mm> → <dd/mm> · <N> noites · <cias> · <escalas (via)> · <duração>
🧳 <bagagem> · Google: abaixo da faixa típica (<faixa>)
<link>
[fim do bloco]

*Top <N>* (total para 2 · ida e volta)
<i>. *R$ <total>* (R$ <pp>/pp) · <rota> · <1 bilhete | bilhetes separados>
   📅 <dd/mm> → <dd/mm> · <N> noites · <cias> · <escalas (via)> · <duração>
   <bagagem> · <variação> · mín. anterior <min_hist_anterior> · média 7d <media_7d> · <idade>
   <link, só se confirmada>

*Melhor por rota*
• <rota>: *R$ <total>* (<dd/mm>) <· mín. anterior | 🔥 novo mínimo> <· típico Google <faixa>> · <idade>

*Status*
<ok/sem tarifa/erro na janela> · coletor: <X> de 24 horas com busca · cota SerpApi <usadas>/250 (<pct>%)
<avisos de dado antigo e de ofertas inválidas>

📊 <link do painel>  ⚠️ não compartilhe
```

A comparação de 2 bilhetes sai como `vs 1 bilhete R$ <x> (economia R$ <y>)`, ou `vs 1 bilhete GRU⇄FCO R$ <x> (economia R$ <y>)` quando veio do fallback de 5.6. A linha do veredito é a cor seguida dos rótulos da melhor oferta. Com dois fortes candidatos, saem dois blocos ⭐.

Destinatários vêm de `voos.destinatarios` (`recebe_resumo`). Até 5 opções deduplicadas; link só em oferta confirmada; `bilhetes separados` sempre explícito e sempre com a comparação; idade do dado em toda linha; faixa típica desaparece quando o campo não veio. O forte candidato aparece no bloco do topo **e** na sua posição no Top 5, sem contar duas vezes.

**O link do painel carrega o token**, então o W2 também lê `voos.painel_tokens`. Enquanto não houver token vigente, a linha 📊 simplesmente não sai. O token fica no histórico do WhatsApp: é o custo aceito, e é para isso que ele tem validade e rotação.

### 7.3 Alerta imediato

Disparado pelo W1 após gravar as ofertas, em dois casos: **🟢 confirmado e novo mínimo histórico** (14+ dias) ou **🟡 forte candidato** (menos de 14). **Limite de 1 por rota por dia, compartilhado entre os dois gatilhos**, no staticData do W1. Destinatários de `voos.destinatarios` (`recebe_alerta`).

**O W1 nasce com `ENVIAR_ALERTAS: false`** no `00_config` (decisão 41). Desligado, ele decide tudo normalmente — veredito, limite por rota, destinatários, aviso de cota — e registra a decisão, mas o `15_enviar_alerta` não envia nada. É o que permite ao passo 6 coletar 48h sem mensagem. O passo 8 liga, no mesmo dia em que o W2 é ativado. O W4 não depende dessa chave: falha do W1 avisa sempre, e é assim que o teste 26 se prova no passo 6.

**O limite de 1 por rota por dia só conta alerta enviado.** Com `ENVIAR_ALERTAS: false`, nada é contado no `staticData`; senão o passo 8 começaria com o limite já gasto.

### 7.4 Silêncio, e os três avisos sem estado novo

O `staticData` guarda **só dois** contadores de supressão: o limite de alerta por rota/dia no W1 e o aviso vazio por dia no W2. Os outros três avisos são resolvidos sem estado:

| Aviso | Como funciona sem estado |
|---|---|
| Cota em 80% e na trava (5.1) | Sai na execução do W1 em que a cota **cruza** o limite. Não precisa lembrar: o cruzamento acontece uma vez. Vai para quem tem `recebe_operacional`, pelo mesmo node de envio do alerta (`15_enviar_alerta`), com o filtro de destinatário trocado |
| "Nada mudou" | Calculado do banco, recomputando o top 5 da janela anterior e comparando. Sobrevive à perda do `staticData` e é auditável |
| Coletor parado | **Conferência diária às 7h**, no W2, por `v_horas_coletadas_24h`. Deixa de ser "imediato": o imediato de verdade é a verificação externa (7.7), que é a única que funciona quando o n8n está fora do ar |

| Situação | O que acontece |
|---|---|
| Nenhuma busca bem-sucedida na janela | Não envia nada |
| Nenhuma oferta em nenhuma fonte | 1 aviso por dia, só para quem tem `recebe_operacional` |
| Nada mudou desde o resumo anterior | Uma linha curta. **Forte candidato novo conta como mudança** |
| Qualquer outro caso | Mensagem completa para quem tem `recebe_resumo` |
| Menos da metade das horas esperadas com busca em 24h | Aviso na conferência das 7h |

### 7.5 W3 — painel

| Node | Tipo | O que faz |
|---|---|---|
| `00_config` | code | Paleta, abas, limites |
| `01_webhook_get` | webhook | GET, path `voos-italia`, `responseMode: responseNode` |
| `02_ler_token` | postgres | `select segredo, valido_ate from voos.painel_tokens where servico='voos_italia_painel' and revogado_em is null` |
| `02b_compara_token` | code | Compara com `query.token` e confere `valido_ate`; **mascara o token em qualquer saída** |
| `02c_valida_token` | if | `token_valido` |
| `02d_nega_acesso` | respondToWebhook | Nega, sem pista do token. **A resposta é a mesma** sem token, com token errado, vencido ou sem token cadastrado: o motivo fica só na saída interna |
| `03_qual_aba` | switch | `resumo` (padrão), `grafico`, `quando-comprar`, `fontes`, `saude` |
| `04a..04e_ler_<aba>` | postgres | Uma consulta agregada por aba |
| `04f_leitura_falhou` / `04g_nova_tentativa` / `04h_desistir` / `04i_esperar_1s` | if / code / if / wait | Retentativa. **Renumerados**: na v5 o `04e` colidia com `04e_ler_saude` |
| `05_montar_html` | code | Página e SVG inline |
| `06_responde_webhook` | respondToWebhook | |

Em toda saída, o token aparece como `[token mascarado]`.

Parâmetro **`?token=`**. Paleta: `#3A34D6`, `#12786B`, `#D9822B`, `#DC2626`, `#F7F5F1`, `#1B1E27`.

### 7.6 As abas

**O período escolhido vale em todas elas**, e a aba `roteiro` entra com ele (13.2 e 13.6).

`resumo` (melhor por rota, veredito, forte candidato em destaque, distância do teto, selo de bilhetes), `grafico` (linha do tempo e mapa de calor, separando as duas camadas), `quando-comprar` (dia da semana × período; só com 14+ dias), `fontes` (quem acha mais barato), `saude` (cota, execuções, erros, inválidas por motivo, cobertura por rota, horas sem coleta). **Em todas, a idade do dado por rota.**

### 7.7 Verificação externa

A conta UptimeRobot já tem o monitor `raregoat-n8n.cloudfy.live`, que verifica o `/healthz` do n8n a cada 5 minutos e avisa por fora quando ele cai — é o único alerta que funciona com o n8n fora do ar. **O alvo é o `/healthz`, não a aba `saude`** (21/12/2026): o link do painel levaria o token a um serviço externo, cada verificação gravaria uma linha em `voos.painel_acessos` e o vencimento do token pareceria uma queda. Nada é configurado sem o OK do Rodrigo.

---

## 8. Workflows

### 8.1 Criados, vazios e inativos

| Workflow | id |
|---|---|
| `Voos_Italia_Coleta` (W1) | `5yXBvFrm6PBBm77w` |
| `Voos_Italia_Resumo` (W2) | `tXocpPjqOa9GKJlP` |
| `Voos_Italia_Painel_GET` (W3) | `0jlXX3Mn1nJzJyGu` |
| `Voos_Italia_Erro` (W4) | `FMJxBOdhzPi7e74h` |
| `Voos_Italia_Cota` (W5, sub-workflow, publicado) | `JX6ApsdKEzU9vlim` |

Instância `raregoat-n8n.cloudfy.live`, projeto pessoal do n8n, **tag `VIAGEM`**.

Os dois ZZ temporários dos passos 1 e 2 — `ZZ_Voos_Schema_Aplica` (`23IZTablC2LmmsgR`) e `ZZ_Voos_Destinatarios` (`lU4Rz2MqoDjmTsvF`) — estão arquivados e não fazem parte da Etapa 1 em operação. O mesmo vale para o `ZZ_Voos_Teste_Parametro` (`POqbIFD1GJ7FApn6`) do passo 5b.

### 8.2 Credenciais — as 4 bastam

| Para | Tipo | id | Nome |
|---|---|---|---|
| SerpApi | httpQueryAuth | `aaoIxZBpn4dZnmNw` | Google Voos (SerpApi) |
| Travelpayouts | httpHeaderAuth | `6yUxxXTV6eWONdTA` | Travelpayouts Token |
| Evolution API | httpHeaderAuth | `HUdYU4DsaLiopzhL` | Header Auth - Evolution Camburí |
| Postgres | postgres | `ESsOJiJVbTZ5O5Ux` | postgres_cloudfy |

Nenhuma credencial de Google Sheets é necessária. Nenhuma é criada, alterada ou lida.

### 8.3 Destino de cada node do monitor atual

| Node atual | Destino |
|---|---|
| `Agendamento 8h, 13h e 19h` | Aposentado. Vira `01_agendamento_slot` (W1, `0 * * * *`) e `01_agendamento_resumo` (W2) |
| `Montar Buscas` | Reescrito como `03_planejar_slot` (W1) |
| `Buscar Google Voos (SerpApi)` | Migrado como está para `05a_buscar_serpapi` |
| `Normalizar Google Voos (cache)` | Reescrito como `06a_normalizar_serpapi` |
| `Montar Buscas Aviasales` | Absorvido por `03_planejar_slot` |
| `Buscar Aviasales (Travelpayouts)` | Migrado como está para `05b_buscar_aviasales` |
| `Normalizar Aviasales` | Reescrito como `06b_normalizar_aviasales` |
| `Juntar Fontes` | Migrado como `07_juntar` |
| `Ranking e Mensagem` | Dividido: ranking e veredito em `05_ranking_veredito` (W2). **As constantes `RODRIGO` e `TODOS` não migram: viraram linhas de `voos.destinatarios`** (passo 2) |
| `Enviar WhatsApp (Evolution API)` | Migrado para `07_enviar_whatsapp` (W2), reusado no W1 e no W4 |

O monitor atual **não é editado** até o passo 8.

### 8.4 W1 e W2

**W1:** `00_config` · `01_agendamento_slot` (`0 * * * *`) · `02_ler_fila` · `02e..02h` retentativa · `03_planejar_slot` · `04_tem_busca_serpapi` · `05a_buscar_serpapi` · `05b_buscar_aviasales` · `06a_normalizar_serpapi` · `06b_normalizar_aviasales` · `07_juntar` · `08_gravar_buscas` · `09_gravar_ofertas` · `10_montar_2_bilhetes` · `11_gravar_2_bilhetes` · `12_ha_alerta_imediato` · `13_limite_1_por_rota_dia` · `14_ler_destinatarios` · `15_enviar_alerta`.

**W2:** `00_config` · `01_agendamento_resumo` (`0 7,12,19 * * *`) · `02_definir_janela` · `03_ler_ofertas_janela` · `04_ler_referencias` · `05_ranking_veredito` · `06_vale_enviar` · `07_ler_destinatarios` · `08_enviar_whatsapp`.

### 8.5 O veredito é um módulo só, copiado em dois nodes

O alerta imediato do W1 precisa do veredito, dos filtros de qualidade e da regra do forte candidato, que vivem no W2. Code nodes do n8n não importam arquivo local, então a duplicação é inevitável — o que não é inevitável é ela divergir.

`workflows/src/veredito.js` é a fonte única. O conteúdo é copiado para `12_ha_alerta_imediato` (W1) e `05_ranking_veredito` (W2), e um teste do runner **compara o sha256 das duas cópias contra o do arquivo** e falha se divergirem. É o mesmo mecanismo que o `antere-automacao` usa (`sha_dist.js`).

Por isso o arquivo não usa `require` nem `import`, não depende de API só de Node e **não embute limite numérico nenhum** (4.3): tudo entra por configuração, vinda do `00_config`. A lógica que aqueles dois nodes não usam fica em módulos irmãos em `workflows/src/`, não dentro dele.

### 8.6 Configuração obrigatória dos quatro

- **Workflow de erro: `Voos_Italia_Erro`** (8.7).
- **`saveDataSuccessExecution: none`.**
- **Execuções com erro continuam salvas.** Com `saveDataErrorExecution: none` o workflow de erro não dispara — testado e registrado no `antere-automacao` em 16/10/2026.
- **Exceção permanente: o W5** não guarda execução nenhuma (`saveDataErrorExecution: none` também) e não tem workflow de erro. Ele carrega a resposta crua da Account API; a falha dele aparece no W1, que cai na `v_cota_mes` (decisão 43).
- **Exceção temporária:** nos passos 6 e 7, ligar `saveDataSuccessExecution` só no W1 para colher respostas reais e trocar as fixtures sintéticas. Desligar ao fim do passo 7.
- Fuso `America/Sao_Paulo`. Bloco de título no canto superior esquerdo, blocos numerados por etapa em português simples, descrição preenchida no n8n.
- **Layout não é neutro:** com `executionOrder: v1` a posição define a ordem dos ramos irmãos (de cima para baixo; na mesma altura, da esquerda para a direita). Mínimo de 180 px na horizontal e 110 px na vertical. Importa no W1, que tem ramos paralelos.

### 8.7 W4 — por que não o `Mission_Control_Error_Handler`

O `Mission_Control_Error_Handler` grava na `log_erros_producao` da Antere, lê a aba `tokens` compartilhada e avisa por e-mail e Slack da Antere. Usá-lo colocaria erros de um projeto pessoal nos canais da empresa, faria os workflows da viagem dependerem de um handler que lê exatamente a aba de onde acabamos de tirar o token, e nos faria alimentar um workflow de outra dona.

**`Voos_Italia_Erro`** resolve: `01_gatilho_erro` (errorTrigger) · `02_montar_aviso` (code: workflow, node, mensagem, hora) · `03_ler_destinatarios` (postgres, **`recebe_operacional`**) · `04_enviar_whatsapp`. Só Postgres e Evolution. Nenhum segredo de terceiro entra.

**O W4 não tem workflow de erro, e fica publicado** (decisão 45). Apontá-lo para si mesmo entraria em laço. A v12 dizia que o n8n chama o workflow de erro mesmo inativo; no n8n 2.20.11 isso não vale. No passo 6a.3 o aviso não saía com o W4 inativo, e passou a sair depois de publicado. O único gatilho dele é a falha de outro workflow.

As duas consequências, assumidas: se o W4 falhar, a falha aparece só na lista de execuções do n8n (por isso ele também tem `saveDataErrorExecution` ligado); e se a Evolution estiver fora do ar, o aviso de erro se perde, porque o caminho do aviso é o mesmo que quebrou. Nos dois casos quem cobre é a verificação externa (7.7) — que é, de novo, o único alerta que não depende da coisa que pode estar quebrada.

### 8.8 Onde a sessão de construção roda

**No `antere-hue/eurotrip`, branch `claude/sweet-brown-139kou`. Nunca no `antere-tecnologia/antere-automacao`.**

O `CLAUDE.md` de lá diz: "Nenhum workflow do projeto fica sem dona. Os pessoais (Camburí, Monitor EUR/BRL) e os inativos antigos ficam fora de escopo: nenhuma sessão grava neles." Os workflows da viagem são pessoais, na mesma instância. Uma sessão aberta lá está sujeita àquelas regras, e elas proíbem exatamente esta gravação — além de impor a janela de 21h às 0h30 e o prefixo `[Para a sessão: X]`, que não fazem sentido aqui.

---

## 9. Versionamento e deploy

| O quê | Como |
|---|---|
| Branch | `claude/sweet-brown-139kou` do `eurotrip`. **Repositório público** — ver 3.5 |
| Deploy | Conector Cloudfy, `n8n_update_workflow`, com o clique do Rodrigo. Ver 9.1 |
| Quando | **Ao fim de cada etapa**, não no fim de tudo (11) |
| `N8N_KEY` | **Não é usada.** O `.n8n_key` continua fora do `.gitignore` do eurotrip (que só ignora `.claude/settings.local.json`): acrescente de todo modo, como seguro contra um `git add -A` futuro |
| JSON | `workflows/Voos_Italia_*.json` |
| Lógica testável | `workflows/src/`, `workflows/fixtures/`, runner `node workflows/src/test.js`, sem dependência externa |
| Este documento | `projeto-italia/ESPECIFICACAO-ETAPA-1.md`. **A cópia do branch tem de ser a mesma do Projeto do claude.ai**: as sessões de Code leem a do branch |
| Dados pessoais e segredos | Telefones em `voos.destinatarios`, token em `voos.painel_tokens`, chaves nas credenciais do n8n. **Nunca** em código, arquivo, prompt, log, commit ou `staticData` |

### 9.1 O deploy não usa a chave da API do n8n

O `n8n_workflow_put.sh` precisa da `N8N_KEY`, e a sessão de construção roda na nuvem: não há como o Rodrigo exportar a chave no shell dela. As duas saídas óbvias são ruins. Injetar a chave no ambiente por proxy a torna válida para toda sessão daquele ambiente, e a chave da API do n8n dá **controle total da instância raregoat** — inclusive dos workflows de produção da Antere, que o `antere-automacao` protege com disciplina de dona, simulação e sha256. E o Rodrigo rodar os 4 deploys à mão funciona, mas é fricção sem necessidade.

**A saída é que já existe um caminho autenticado que não envolve chave nenhuma:** o conector Cloudfy, cujo token já tem escopo `n8n:write`. O `n8n_update_workflow` grava o workflow a partir de nodes e conexões, e o clique de aprovação do Rodrigo é o portão. Foi assim que os 4 workflows vazios nasceram, e assim que os ZZ dos passos 1 e 2 foram gravados.

Regras de uso, herdadas do que o `antere-automacao` aprendeu na prática e confirmadas nos passos 1 e 2:

- **Ler antes de gravar.** `n8n_get_workflow`, montar o payload completo, gravar. O update substitui o workflow.
- **Mandar o campo inteiro.** Um update que mexe nas settings manda `settings` completo; um que mexe nos nodes manda `nodes` e `connections`. Mandar settings pela metade apaga as chaves que ficaram de fora.
- **Conferir a credencial pela definição depois de gravar.** O n8n preenche sozinho com a primeira credencial do mesmo tipo quando a associação não vem no payload — em 26/09 isso pôs um token do Chatwoot num node que chamava outro serviço. Leia os nomes de credencial por node na definição gravada e compare com a tabela de 8.2.
- **Conferir posições depois de gravar.** Se a gravação mexer nas posições, a ordem de execução dos ramos irmãos muda (8.6). Releia e compare com o payload.
- **Credencial em nó HTTP pelo conector: funciona.** Confirmado no W4 em 02/12/2026, lido na definição gravada: `Header Auth - Evolution Camburí` ficou no `04_enviar_whatsapp`.
- **Descrição do workflow:** o `n8n_update_workflow` do conector não grava a descrição. Ela vai pela ferramenta do n8n, que só enxerga o workflow com `availableInMCP: true`. Ligue para gravar, desligue em seguida e confira na releitura.
- **Se a credencial não colar** num nó HTTP por esse caminho, aí sim cai no plano B: a sessão commita o JSON e o Rodrigo roda o `n8n_workflow_put.sh` na máquina dele. Nunca a chave no ambiente.

### 9.2 O token do conector não escreve no banco

O token do conector Cloudfy tem `postgres:read`, `n8n:read` e `n8n:write`. **Não tem `postgres:write`.** Toda escrita no banco passa por um nó Postgres de um workflow do n8n, ou pelo psql do Rodrigo. Foi assim nos passos 1 e 2, e vale para o `insert` do token no passo 9.

---

## 10. Critérios de pronto

1. Cota lida da Account API; trava com 25 buscas restantes, aviso com 50, contagem própria como plano B; 1 retry no máximo; consumo registrado em toda chamada.
2. Toda busca gravada, inclusive as que falharam, sem chave em `requisicao`.
3. Preços para 2 pessoas, com `regra_normalizacao` sempre preenchida.
4. Dado sujo marcado com `motivo_invalido`, visível na aba `saude`.
5. As 4 rotas e **todas as durações do período salvo** cobertas, com a idade de cada uma à vista; pernas de só ida gravadas e fora das views; nenhuma tela afirmando cobertura diária.
6. 2 bilhetes sempre marcados e comparados com bilhete único; confirmação só pela regra de 5.6.
7. 🟢 só em oferta confirmada, dentro do teto, com 14 dias e aprovada na qualidade. Nos primeiros 14 dias, o forte candidato aparece no topo e alerta.
8. Os 3 resumos às 7h, 12h e 19h, com veredito e idade do dado; alerta imediato respeitando 1 por rota por dia.
9. Painel com 5 abas, token com validade, rotacionável, mascarado em toda saída.
10. Saúde: conferência diária, aviso de coletor parado, verificação externa apresentada.
11. **Nenhum telefone e nenhum token em arquivo versionado.**
12. Os quatro com `Voos_Italia_Erro`, sem salvar execução bem-sucedida, com execução de erro salva, e layout aprovado.
13. Versionado conforme a seção 9.
14. Monitor antigo desativado só depois de 48h de operação paralela.

### 10.1 Testes de aceitação

São **29 itens**: 26 números, com o 5 desdobrado em 5a, 5b e 5c.

**Os testes conferem que o rótulo esperado está entre os emitidos, não que seja o único.** Desde a v9 o 🟡 pode trazer mais de um rótulo (6), então a asserção é de conteúdo, não de igualdade.

| # | Teste | Esperado |
|---|---|---|
| 1 | Dia 1, histórico vazio | Nenhum 🟢. `histórico insuficiente (1 de 14 dias)` |
| 2 | Oferta barata, dentro do teto, só do calendário | 🟡 `a confirmar`. Nunca 🟢, nunca forte candidato |
| 3 | Confirmada a R$ 10.400, novo mínimo histórico | 🔴. O teto vence o mínimo |
| 4 | Aviasales devolve preço de 1 adulto | Gravado ×2, `regra_normalizacao = 'aviasales_x2_adultos'` |
| 5 | Preço zero, ou em EUR | `valido = false` com `motivo_invalido`; fora de tudo; visível na aba `saude` |
| 5a | Preço a **50%** do mínimo válido da rota e perna | `valido = false`, `motivo_invalido = 'preco_suspeito_pp'` |
| 5b | Preço a **60%** do mínimo (queda real de 40%) | **Válido.** Entra no ranking e pode virar 🔥 novo mínimo. É o caso que um piso de 60% suprimiria |
| 5c | Preço a **30%** do mínimo | `valido = false`, `motivo_invalido = 'preco_implausivel'` |
| 6 | A conta chega a 50 buscas restantes, depois a 25 | Aviso em 80%; na trava a SerpApi para, o Aviasales continua. Com a Account API fora do ar, vale a contagem própria, com 200 e 225 |
| 7 | Busca falha | 1 retry, `retry = true`, consumo registrado; nunca 2. "Sem resultados" não é falha: `sem_tarifa`, sem retry, sem erro (decisão 44) |
| 8 | 8 de 24 horas com busca | Aviso na conferência das 7h |
| 9 | Painel sem token, com token errado e com token vencido | Nega nos três; o token não aparece na resposta nem no log |
| 10 | 2 bilhetes campeão, economia de R$ 150 contra bilhete único | **Não** vai à confirmação; segue 🟡 `a confirmar`; nenhuma cota gasta |
| 11 | 2 bilhetes campeão, economia de R$ 600 | Duas buscas detalhadas confirmam as pernas; só então pode 🟢, com a comparação na mensagem |
| 12 | Calendário devolve menos datas que o intervalo pedido | `datas_recebidas < intervalo`; passa a duas metades; cobertura cai na aba `saude` |
| 13 | Dois resumos seguidos sem mudança | O segundo é uma linha curta |
| 14 | Dia 5. Confirmada, bagagem não excluída, R$ 9.400, `nivel_google = 'low'` | 🟡 `forte candidato (histórico insuficiente: 5 de 14 dias)`, no topo com cia, escalas, duração e link; 1 alerta; nunca 🟢 |
| 15 | Dia 5. Dois fortes candidatos na mesma rota em horas diferentes | Os dois na mensagem; **1 alerta só** |
| 16 | Dia 5. Confirmada, R$ 9.400, **sem** `nivel_google` | 🟡 `histórico insuficiente (5 de 14 dias)`. **Não é forte candidato e não alerta**, porque falta a condição 4 de 6.1. **Nunca `a confirmar`**: a oferta está confirmada |
| 17 | Dia 15, a oferta do teste 14 | Sai 🟢; `forte candidato` não é mais emitido |
| 18 | Oferta com `extensions` dizendo bagagem paga | `bagagem_despachada = 'nao_incluida'`; fora do ranking |
| 19 | Oferta sem texto de bagagem | `nao_informada`; entra no ranking com `bagagem não confirmada` |
| 20 | Perna de só ida a R$ 4.200 gravada | Não altera `v_min_diario`, `v_referencias` nem `v_historico_rota`. **Prova no banco** |
| 21 | Rotação do token | O antigo passa a ser negado; o índice único impede dois vigentes. **Prova no banco** |
| 22 | `veredito.js` alterado sem recopiar nos dois nodes | O runner falha na comparação de sha256. **Parcial até o passo 7**: enquanto os nodes não existem, o runner confere o arquivo contra um manifesto versionado |
| 23 | Qualquer JSON de workflow no repositório | Nenhum telefone, nenhum token. Varredura real de `workflows/*.json` |
| 24 | Slot das 01:00 com uma campeã de 2 bilhetes vinda das pernas da noite anterior | **Não confirma.** O slot das 01:00 só confirma bilhete único; a de 2 bilhetes espera as 09:00 e 15:00 |
| 25 | Aviso de cota em 80% | Vai só para quem tem `recebe_operacional`, não para quem tem só `recebe_resumo` |
| 26 | W1 falha com o W4 publicado (decisão 45) | O n8n dispara o W4 e o aviso sai. **Não é testável em laboratório**: sem execução manual, a prova é a primeira falha real. Entra na tabela final como "depende de operação real", e deve aparecer sozinho durante as 48h do passo 6 — a SerpApi vai falhar em algum momento, por tempo-limite ou por limite de taxa |

As fixtures do calendário seguem o formato de 5.8. Um teste que passa com o formato errado não prova nada: o runner tem de ter ao menos um caso que **falha** quando a resposta vem com `calendar` no lugar de `prices`.

**Onde cada teste se prova.** 24 deles são lógica pura e rodam no runner: 1 a 5c, 6 a 19, 24 e 25. O 20 e o 21 dependem do banco e foram exercitados no Postgres descartável do passo 1 — reimplementá-los em JS testaria o dublê, não o banco. O 22 é parcial até o passo 7. O 23 é varredura de repositório. O 26 depende de operação real.

Três casos de borda valem teste próprio, além da lista: o 🔴 vencendo o 🟢 quando as duas condições batem ao mesmo tempo; **nenhuma das duas regras de faixa de 4.1 disparando antes de existir um mínimo válido** na rota e na perna (as outras cinco de 4.1 valem sempre); e a exclusão do dia de hoje em `min_hist_anterior` e `media_7d`, que se prova **no banco** (3.4), não no runner.

---

## 11. Ordem de implementação

Deploy e commit ao fim de cada etapa; a configuração de 8.6 entra em cada workflow quando ele é construído. O estado de cada passo fica no `PROGRESSO-ETAPA-1.md`.

| # | Passo | Depende de | Situação |
|---|---|---|---|
| 1 | Aplicar `voos_schema.sql`: 4 tabelas, 15 índices, 7 views | — | **Concluído 02/12/2026** |
| 2 | Inserir as linhas de `voos.destinatarios` | 1 | **Concluído 02/12/2026** |
| 3 | `workflows/src/` com `veredito.js`, fixtures sintéticas e runner passando | — | **Concluído 02/12/2026** |
| 4 | Construir o **W4** (é o menor e os outros dependem dele como workflow de erro); deploy e commit | 1, 2 | **Concluído 02/12/2026** |
| 5 | Construir o **W1** inativo, com `ENVIAR_ALERTAS: false`; deploy e commit | 3, 4 | **Concluído 02/12/2026** |
| 6 | Ativar o W1, coletar **48h** sem mensagem (`ENVIAR_ALERTAS` desligado). Conferir se o `json_restrictor` limita a resposta da Account API. Colher respostas reais, trocar as fixtures. Conferir: 7 buscas/dia, 144 Aviasales/dia, pernas gravadas e fora das views, 2 bilhetes, `regra_normalizacao`, inválidas por motivo, `datas_recebidas`, **se `price_insights` vem em `type=3`**, **se o `price` com `adults=2` é total**, e **quais textos de bagagem aparecem nos `extensions`** | 5 | **Concluído 09/12/2026** (6a, 6a.2 e 6a.3 em 03/12; 6b em 09/12) |
| 7 | Construir o **W2** inativo; testar veredito e forte candidato com as ofertas do banco. Desligar o `saveDataSuccessExecution` do W1. Deploy e commit | 6 | **Concluído 09/12/2026** |
| 8 | Ativar o W2, ligar o `ENVIAR_ALERTAS` do W1 e desativar o monitor antigo, no mesmo dia | 7 | **Concluído 12/12/2026** |
| 9 | Inserir o token e construir o **W3**; deploy e commit | 1, 8 | **Concluído 12/12/2026** |
| 10 | Apresentar a verificação externa (UptimeRobot) e, com OK, configurar | 9 | **Concluído 22/12/2026** |
| 11 | Esperar **14 dias** de histórico: liberar `quando-comprar`, `fontes` e a possibilidade de 🟢 | 9 | |
| 12 | Duração flexível, nas etapas de 13.9 | 9 e a decisão sobre o PR #7 (13.9) | Desenho; nada gravado |

Restrições em todos os passos: não executar workflow manualmente; snapshot antes de alterar workflow ativo; teste local com dados simulados; nenhuma credencial criada, alterada ou lida; nenhum segredo nem telefone em arquivo, mensagem ou repositório.

---

## 12. Riscos e dependências externas

| Risco | Situação |
|---|---|
| **Termos da SerpApi sobre guardar resultados** | **Resolvido.** Os termos (08/04/2026, consultados em 01/12/2026) são silenciosos sobre armazenar, cachear ou persistir resultados, sem limite de retenção e sem distinção entre uso pessoal e comercial |
| **Plano Free sem U.S. Legal Shield** | Confirmado: vale para todos os planos recorrentes exceto Free, Starter e Developer |
| **Bagagem** | A SerpApi não tem campo; só texto nos `extensions`. Regra invertida em 4.3. O passo 6 levanta quais textos aparecem de fato |
| **`price` com `adults=2`** | A documentação não diz se é total ou por pessoa. Premissa: total. Rede: `preco_suspeito_pp` e a conferência do passo 6 |
| **`price_insights` em `type=3`** | Não observado. Se faltar, o forte candidato não dispara nas 3 rotas open-jaw nas duas primeiras semanas |
| **Continuidade da SerpApi** | Google v. SerpApi e Reddit v. SerpApi em curso. O Aviasales é plano B só na camada de preço: sem SerpApi não há oferta confirmada |
| **Acordo de parceria do Travelpayouts** | O Data API não tem cota nem exige tráfego mínimo, mas pede que o acordo seja observado. Abrir ticket em support@travelpayouts.com |
| **Painel de produção não lido** | 247.651 caracteres, acima do limite da API do n8n |
| **Datas do fim de outubro de 2027 ainda sem venda** | A confirmar. No passo 6a, só as buscas com datas do fim de outubro voltaram "sem resultados"; as de 01 a 21/10 vieram. Hipótese: as companhias ainda não abriram a venda. Tratado como `sem_tarifa` (decisão 44); a 6b mede por rota e por data |
| **Monitor antigo na mesma chave da SerpApi** | **Resolvido** pela Account API (5.1): a trava enxerga o saldo real da conta, inclusive o que o monitor antigo gastar até ser desligado no passo 8 |

---

## 13. Duração flexível: o período é do Rodrigo

**O pedido (27/12/2026).** A viagem não é cravada em 10 dias. O Rodrigo define o período, com mais ou menos dias, e o site se atualiza com base nele: mapa do roteiro, mapa de calor, datas e histórico de preços das passagens.

**Como está hoje**, conferido no código e no banco em 27/12/2026:

| Parte | Situação |
|---|---|
| Coleta (W1) | 9 a 15 dias, mas só 9, 10, 11 e 15 têm busca própria de ida e volta. De 12 a 14 vêm da soma de 2 bilhetes e do que o Aviasales trouxer |
| Veredito, resumo e gráfico das âncoras | Só 10 dias. A troca automática só ocorre se o 10 sair da faixa salva |
| Mapa de calor | Segue a faixa do banco, e o filtro da tela só estreita dentro dela. Vale só nessa aba e apaga células, sem recalcular cores nem histórico |
| Limites | 9 e 15 estão escritos no `config_dias.js` e nas travas (`CHECK`) de `config_range` e `ancoras`. Fora disso o banco recusa |
| Roteiro | Página à parte (`roteiro-italia-roma-sul_10.html`), fixa em 10 dias, só com a opção Roma e Sul. O "mapa" dela é uma sequência de paradas em texto. O painel só mostra custos |

**Por que importa:** a oferta válida mais barata já coletada é de **12 dias** (14 a 26/10, GRU⇄FCO, R$ 9.708 para 2, British Airways, Aviasales, ainda não confirmada). É a única abaixo do teto, e o veredito não a considera porque só olha 10 dias.

### 13.1 O período

| Campo | O que é | Valor inicial |
|---|---|---|
| `ida_de`, `ida_ate` | Primeira e última saída aceitas | 01/10 e 21/10/2027 |
| `dias_min`, `dias_max` | Duração mínima e máxima. Iguais quando ele quer uma duração exata | 9 e 15 |
| `dias_principal` | A duração que ele prefere: base do veredito, do resumo e do roteiro | 10 |

- **"Dias" é a data da volta menos a data da ida.** Com voo noturno na ida, 10 dias são 10 dias na Itália e **9 noites de hotel**. As telas mostram "10 dias (9 noites de hotel)", e não mais "10 noites".
- **A volta nunca é digitada:** a tela calcula e mostra as datas de volta possíveis.
- **Limite técnico: 3 a 30 dias**, só contra erro de digitação. Fica no `00_config` e no `CHECK` do banco e vale também para o formulário, no lugar de 9 a 20.
- **A saída continua presa a 01–21/10/2027**, porque o pedido foi sobre a duração.
- `dias_principal` fica dentro de `dias_min` e `dias_max`. Se a faixa mudar e ele ficar de fora, passa ao valor mais próximo, e a tela avisa.

### 13.2 Escolher na tela e salvar

| Ação | Onde | Efeito |
|---|---|---|
| **Ver** outro período | Barra no topo do painel, em todas as abas | Imediato, só naquela tela. Usa o histórico já coletado e não gasta busca |
| **Salvar** o período | Página "Período da viagem" do formulário (W6), com o token de escrita | Vira o padrão do painel e do resumo, e a coleta segue a partir da próxima rodada |

```
Saída de [01/10] a [21/10]   Duração de [ 9 ] a [ 15 ] dias   Principal [ 10 ]   [Atualizar]
Voltas de 10/10 a 05/11 · período salvo: 9 a 15 dias
```

- A escolha vai no endereço (`ida_de`, `ida_ate`, `dias_min`, `dias_max`, `dias`) e é mantida ao trocar de aba. Sem parâmetros, vale o período salvo.
- O servidor valida os cinco valores e os passa às consultas como parâmetro, nunca como texto de SQL. Valor inválido: vale o período salvo, com aviso.
- **O painel continua só leitura** e nunca mostra o link nem o token de escrita. Quando a escolha difere do período salvo, a barra diz que a coleta ainda segue o salvo e que, para mudar, se usa o link do formulário no resumo das 7h.
- Cada gravação guarda o período anterior e a hora, para poder voltar.

### 13.3 O período filtra, não invalida

Hoje a oferta fora da faixa é gravada com `valido = false`. Com período variável, estreitar a faixa jogaria fora dado bom, e alargar de novo não o recuperaria. Por isso:

1. `noites_fora_janela` passa a usar só o limite técnico.
2. O período entra nas consultas do painel, do resumo e das âncoras.
3. O W1 soma os 2 bilhetes só para as durações do período salvo. As pernas ficam gravadas.
4. Nenhuma linha antiga é alterada.

### 13.4 Histórico e veredito por duração

- Mediana, P25, menor preço e dias de histórico são **da duração principal**. Preços de durações diferentes nunca entram na mesma mediana.
- **O histórico conta desde a primeira coleta válida** daquela rota, data e duração. Hoje, uma âncora de duração nova começa do zero no dia em que é criada, mesmo com preços já gravados.
- Duração com menos de 14 dias de histórico mostra `histórico insuficiente (X de 14 dias)` e não recebe 🟢. Voltar a uma duração antiga recupera o histórico dela.
- Ao ver no painel uma duração principal diferente da salva, o veredito é recalculado para ela com a mesma regra. Alertas e resumo seguem só o período salvo.
- Referência em 27/12/2026, dias com preço de bilhete único GRU⇄FCO, em qualquer saída: 10 dias, 24; 9 dias, 15; 11 dias, 6; 12 dias, 3; de 13 a 15, nenhum. Nas âncoras a contagem é igual ou menor.

### 13.5 Coleta em 6 buscas de voo por dia

**Decisão do Rodrigo de 27/12/2026:** os voos passam de 7 para 6 buscas por dia, e a das 06:00 vai para a pesquisa de hotéis, sem plano pago.

| Hora | Segunda a sábado | Domingo |
|---|---|---|
| 00:00 | calendário GRU⇄FCO na duração principal | igual |
| 01:00 | dia ímpar: calendário de **outra duração**; dia par: uma perna de só ida | calendário de outra duração |
| 02:00 e 03:00 | detalhe das âncoras na duração principal | calendário de outras 2 durações |
| 04:00 | detalhe da 3ª rota | perna de ida |
| 05:00 | detalhe da 4ª rota | volta por FCO |
| 06:00 | livre para os hotéis | livre para os hotéis |

- São cerca de **6 buscas de "outra duração" por semana** (3 no domingo e 3 nos demais dias). A vez é da duração do período com o calendário mais antigo; no empate, a mais próxima da principal.
- Com 9 a 15 dias, as outras 6 durações se renovam em cerca de 7 dias. Com 5 a 20 dias, as outras 15 levam cerca de 18. A página de salvar mostra essa conta antes de gravar.
- Com uma duração só, a vez das outras vira detalhe, e as vagas de domingo passam às voltas por NAP, BRI e BDS.
- As pernas de só ida servem a qualquer duração, então a soma de 2 bilhetes cobre o período inteiro sem busca extra. Elas seguem uma ordem na semana, para sempre haver ida e volta com até 48 h entre si.
- O calendário de volta vai de `ida_de + dias_min` a `ida_ate + dias_max`. A regra das duas metades (5.4) continua, se a resposta vier truncada. A documentação da SerpApi, consultada em 27/12/2026, aceita até 200 dias de intervalo e não informa máximo para `round_trip_days`: os valores acima de 15 se conferem na primeira busca real.
- **Aviasales:** se o período tiver volta em novembro, entram 5 chamadas de novembro (ida e volta, e 4 voltas) **2 vezes por dia**. São 4.464 + 310 = 4.774 por mês, abaixo do aviso interno (4.800 de 6.000).
- **Cota SerpApi no pior mês:** 6 × 31 de voos + 31 de hotéis + 8 da página de pesquisa = 225, igual à trava (90% de 250).

### 13.6 O que muda em cada aba

| Aba | Com o período escolhido |
|---|---|
| `resumo` | Melhor por rota e estatística na duração principal; ao lado, a melhor de qualquer duração do período |
| `grafico` | Histórico de preços por rota na duração principal, com opção de ver uma linha por duração. Dia sem coleta fica sem ponto, nunca ligado como se houvesse preço |
| `mapa` | Linhas de `dias_min` a `dias_max`, colunas de `ida_de` a `ida_ate`, cores recalculadas só com o que está na tela, volta em cada célula. A barra do topo substitui o filtro antigo e **pode alargar**, não só estreitar |
| `roteiro` (nova) | Mapa das paradas e dia a dia com datas |
| `quando-comprar`, `fontes` | Só ofertas do período |
| `saude` | Não filtra; ganha a última coleta de cada duração |

**Sem dado não é erro.** Duração sem preço aparece cinza, com `sem preço ainda`; se estiver fora do período salvo, a tela diz que a coleta não a busca. Preço com mais de 7 dias aparece com a idade e em tom claro, até 14 dias; depois, só no histórico.

**Mapa do roteiro.** Desenho em SVG inline (decisão 10): as cidades na posição aproximada, as noites em cada parada, o transporte entre elas e o aeroporto de volta. O Rodrigo escolhe a opção de roteiro (decisão 46); a volta usa a rota mais barata que serve a ela. A saída é a da oferta escolhida no mapa de calor; sem escolha, a da mais barata na duração principal. O dia 1 é o seguinte ao da saída, e todos os dias saem com data.

Noites por parada (proposta; a soma é sempre dias − 1):

| Dias | Opção 1: Roma · Nápoles · Sorrento · Matera · Puglia | Opção 2: Roma · Veneza · Florença · Roma |
|---|---|---|
| 5 | 3 · 1 · 0 · 0 · 0 | 2 · 0 · 1 · 1 |
| 6 | 2 · 1 · 2 · 0 · 0 | 2 · 0 · 2 · 1 |
| 7 | 3 · 1 · 2 · 0 · 0 | 2 · 1 · 2 · 1 |
| 8 | 2 · 1 · 2 · 1 · 1 | 2 · 2 · 2 · 1 |
| 9 | 3 · 1 · 2 · 1 · 1 | 3 · 2 · 2 · 1 |
| **10** | **3 · 1 · 3 · 1 · 1** (o roteiro atual) | 3 · 2 · 3 · 1 |
| 11 | 3 · 1 · 3 · 1 · 2 | 3 · 3 · 3 · 1 |
| 12 | 3 · 2 · 3 · 1 · 2 | 3 · 3 · 3 · 2 |
| 13 | 3 · 2 · 3 · 1 · 3 | 3 · 3 · 4 · 2 |
| 14 | 4 · 2 · 3 · 1 · 3 | 4 · 3 · 4 · 2 |
| 15 | 4 · 2 · 4 · 1 · 3 | 4 · 3 · 5 · 2 |

- 3 e 4 dias: só Roma. Acima de 15: a distribuição de 15 mais "dias livres", sem inventar programa.
- **Até 7 dias a opção 1 não chega à Puglia:** a volta é por Nápoles ou Roma, e o painel não sugere Bari nem Brindisi para ela.
- Os dias a mais usam o que a página atual já sugere: Ostuni e Lecce, Museu Arqueológico ou Procida, Orvieto ou Tivoli.
- A opção 2 ainda não tem dia a dia escrito. A tabela define só as noites; o texto dela é parte da construção.
- As distribuições ficam numa tabela de configuração. A página `roteiro-italia-roma-sul_10.html` continua como está, como registro da versão de 10 dias.

### 13.7 Resumo das 7h

Segue o período salvo e a duração principal. Quando outra duração do período tem oferta mais barata que a melhor da principal, sai uma linha a mais:

`💡 Com 12 dias: R$ 9.708 (R$ 4.854/pp) · 14/10 → 26/10 · GRU⇄FCO · a confirmar`

É informação, não veredito: não recebe cor nem dispara alerta.

### 13.8 Critérios de pronto e testes

| # | Teste | Esperado |
|---|---|---|
| 27 | Período de 12 a 14 dias, principal 13 | Todas as abas (menos `saude`) mostram só 12 a 14, e o mapa tem 3 linhas |
| 28 | Período de 7 a 20 dias, com 9 a 15 salvo | O mapa **alarga** para 14 linhas; as durações sem dado ficam cinza e a barra avisa que a coleta segue 9 a 15 |
| 29 | Duração exata (mínimo = máximo) | Funciona em todas as abas; 6 buscas de voo no dia |
| 30 | Salvar 12 a 14 e depois voltar para 9 a 15 | Nenhuma linha de `ofertas` muda e o histórico de 10 dias volta inteiro. **Prova no banco** |
| 31 | Principal passa de 10 para 12 | A estatística usa só ofertas de 12 dias, contadas desde a primeira coleta; menos de 14 dias de histórico, nenhum 🟢 |
| 32 | Plano da semana para 1, 7 e 16 durações | Nunca mais de 6 buscas de voo por dia; nenhuma duração do período é esquecida |
| 33 | Oferta de 18 dias com período salvo de 9 a 15 | `valido = true`, fora das telas e do veredito; aparece se ele escolher 18 |
| 34 | Endereço com texto, data fora de 01–21/10, 2 dias, 40 dias ou mínimo maior que o máximo | Vale o período salvo, com aviso; nada disso chega ao SQL como texto |
| 35 | Roteiro de 3 a 30 dias, nas 2 opções | Noites somam dias − 1 (dias livres incluídos); a última data é a da volta |
| 36 | Opção 1 com 7 dias | Sem Matera nem Puglia, e sem volta por Bari ou Brindisi |
| 37 | Busca no código por duração fixa | Os números só existem na configuração, no valor inicial do banco e nos testes |
| 38 | Token do painel usado para salvar o período | Negado |
| 39 | Período com volta em novembro | As chamadas de novembro do Aviasales saem 2 vezes por dia; sem volta em novembro, nenhuma |

### 13.9 Ordem de construção

Cada gravação em produção espera o clique do Rodrigo, com snapshot antes e conferência depois (9.1).

1. **Lógica e testes** no repositório: período, rodízio, roteiro e telas, com dados simulados.
2. **Banco:** `dias_principal` e o registro das trocas em `config_range`; travas de `config_range` e `ancoras` no limite técnico; estatística contada desde a primeira coleta. Só acrescenta ou alarga, e os workflows atuais continuam funcionando.
3. **W1:** sanidade pelo limite técnico, rodízio das durações e chamadas de novembro.
4. **W3:** barra do período, consultas por parâmetro e aba `roteiro`.
5. **W2:** resumo pelo período salvo.
6. **W6:** página "Período da viagem". A pesquisa do PR #7, já no ar no mesmo workflow, continua igual.
7. **Hotéis:** depois dos passos 2 a 6. O menu do painel e a página do W6 já levam o link.

**Aprovado pelo Rodrigo em 27/12/2026:** pôr no ar a duração flexível e a pesquisa de hotéis, depois que as duas estiverem testadas. Cada gravação continua com o clique dele.

**Fora deste desenho:** mudar a saída para fora de 01–21/10, aumentar a cota da SerpApi, coletar Milão e Veneza e aplicar o período aos ingressos das próximas etapas.

## 14. Hospedagem: faixa de preço, período e histórico

**O pedido (27/12/2026).** Pesquisar hotéis no portal com a mesma lógica das passagens: faixa de preço, período e histórico guardado, a partir de 100 euros por noite para o quarto do casal. Os voos passam de 7 para 6 buscas por dia, e a busca liberada vai para os hotéis, sem plano pago.

| Parte | Como é |
|---|---|
| Coleta | `Voos_Italia_Hoteis_Coleta`, 1 busca por dia às 06:10 no Google Hotéis (SerpApi). Uma cidade por vez, a que está há mais tempo sem busca: as 7 se renovam em 1 semana |
| Cidades | Roma, Nápoles, Sorrento, Matera, Polignano a Mare, Veneza e Florença, com as noites do roteiro (13.6). Cidade com zero noite na duração escolhida não é buscada |
| Datas | A saída do **meio do período salvo** e a duração principal. Datas fixas para o histórico comparar sempre a mesma estadia; se o período mudar, começa outra série e a antiga fica |
| Pedido | 2 adultos, euros, nota 4,0 ou mais (de 5), cancelamento grátis, do mais barato para o mais caro |
| Faixa | Por cidade, em `voos.hotel_faixas`, começando em até 100 euros. Vale na leitura, pela diária, e por isso se aplica também ao que já foi coletado |
| Histórico | `voos.hotel_precos`: hotel, diária, total, nota, link e datas de cada busca. Só insert |
| Página | `/webhook/voos-italia-hoteis`. O token do painel vê e filtra; o de escrita do formulário também salva a faixa. Não gasta cota |
| Cota | (6 + 1) × 31 + 8 = 225 por mês, com a mesma trava de 25 restantes. Sem repetição quando a busca falha |

- **O teto da faixa não vai no pedido.** A documentação da SerpApi (consultada em 27/12/2026) não diz se `max_price` é por noite ou pelo total. Pedindo do mais barato para o mais caro, os hotéis da faixa vêm primeiro de qualquer jeito.
- **Limite conhecido:** cada busca traz só a primeira página, cerca de 20 hotéis. Se quase todos ficarem bem abaixo da faixa, subir o preço mínimo faz a próxima coleta começar dali.
- Hostel (pelo nome), preço absurdo e total que não bate com a diária são gravados como inválidos e ficam fora da página.
- **A conferir na primeira busca real:** o formato da resposta para outubro de 2027 e quantos hotéis já têm preço em cada cidade. As respostas usadas nos testes são sintéticas.
- **Fora desta parte:** alerta de queda no WhatsApp, Airbnb e a soma da hospedagem no custo do roteiro.

## 15. Quando comprar e chegada por Milão

**O pedido (30/12/2026).** Mostrar no site os melhores dias e horas para comprar, com meta de R$ 10.000, e montar uma viagem de 14 dias que chega em Milão e desce até Capri. **Aprovado pelo Rodrigo em 30/12/2026** ("Pode pôr no ar após os testes"), com os limites de antes: só fontes gratuitas, mesmas cotas e cópia de segurança. Vale sobre o "coletar Milão" que a seção 13 deixava de fora.

| Parte | Como é |
|---|---|
| Aba Quando comprar | A meta e os menores preços agora; dia da semana; hora; o que mais mexe no preço (data da viagem e antecedência) |
| O que conta como medição | Só o calendário do Google, lido na hora. O Aviasales devolve preço guardado, igual por dias: serve para achar oferta, não para medir dia nem hora |
| Dia da semana | Cada dia contra os 3 antes e os 3 depois, na mesma saída, duração e rota. A medida é o dia, não a oferta |
| Hora | O calendário das 00:00 repetido às 09:00, 15:00 ou 21:00, em rodízio, em dia par menos domingo, contra a madrugada do mesmo dia |
| Quando conclui | 4 dias por dia da semana ou 5 medições por hora, ganho acima de 0,5% e de 2 erros padrão. Antes disso, a tela diz que ainda não dá para dizer |
| Rotas | Entram `GRU→MXP / NAP→GRU` e `GRU→MXP / FCO→GRU`. As 4 de antes continuam: são 4 detalhes por dia entre 6 rotas |
| Roteiro | Terceira opção, "Milão a Capri", aberta por padrão. Em 14 dias: Milão 2 noites, Veneza 2, Florença 2, Roma 4, Sorrento 3, com Capri em bate-volta |
| Duração principal | 14 dias (era 10). O histórico de 10 dias fica e continua no rodízio |
| Cota | As mesmas 6 buscas de voo por dia. O termômetro usa a vaga da perna de só ida das 01:00 em dia par |

- **O que cede lugar:** cada rota e data é detalhada 2 vezes a cada 9 dias, em vez de 3; e as pernas de só ida do Google ficam só no domingo. A soma de 2 bilhetes perde leituras do Sul.
- Milão tem uma fonte só, o Google. A coleta do Aviasales não mudou.
- O histórico de 14 dias começa quase do zero. Não atrasa a compra: a fase de observação vai até 31/03/2027.
- A antecedência (89 dias, faixa de 50 a 133) é média do Google para voos internacionais, não desta rota.
- **Fora desta parte:** hotéis em Milão e alerta no WhatsApp quando um preço não confirmado bater a meta.

## 16. Roteiro norte: rascunho para mexer

**O pedido (01/01/2027).** Incluir no portal um roteiro pelo norte que dê para manipular: cidades, voos e trajetos. Não troca o roteiro atual (seção 15), não muda a coleta e não gasta cota.

| Parte | Como é |
|---|---|
| Aba | "Roteiro norte" (`?aba=norte`), no W3. As contas e a tela rodam no navegador (`workflows/src/v14/roteiro_norte.js`) |
| Ponto de partida | Milão 3 noites, Veneza 1 (parada em Verona), Florença 3 (parada em Bolonha, bate-volta a Siena), Cinque Terre 2 (dormindo em La Spezia), Roma 4. 14 dias, saída em 04/10/2027 (segunda), volta por Roma |
| Cidades | 17 para escolher. Cada uma é dormida, parada no caminho ou bate-volta; dá para mudar noites e ordem, tirar, incluir e inverter o sentido |
| Trajetos | Trem ou carro em cada trecho, com o tempo. Os trens principais foram consultados em sites de passagem em 01/01/2027; `≈` e todos os de carro são estimativa |
| Voo | Saída, chegada e volta. Mostra o menor preço já coletado (7 dias; sem ele, até 14), outras saídas e outros aeroportos, e abre a busca no Google Voos |
| Onde fica guardado | No endereço da página (`plano`) e, onde o navegador deixa, no aparelho. Nada no banco: cada pessoa tem o seu rascunho |

- `GRU→MXP / FCO→GRU`, o voo deste rascunho, já está na coleta desde 30/12/2026 (seção 15). Chegar por Roma e voltar por Milão não está.
- A barra do período não aparece nesta aba, porque o rascunho tem data e duração próprias.
- **Fora desta parte:** custo dos trens e do carro, hotéis das cidades novas e salvar o rascunho para todos.
