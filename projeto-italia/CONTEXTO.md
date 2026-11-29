# Projeto Viagem Itália · Out/2027 — contexto e especificação

Documento de contexto do projeto. Serve de base para as próximas conversas: o que já existe, o que está ruim e o que vamos construir, em etapas.

## 1. A viagem

- **Quem:** 2 adultos (Rodrigo e Fabi), saindo de São Paulo (GRU).
- **Quando:** outubro de 2027, 10 dias na Itália. Idas monitoradas entre 01 e 21/10/2027.
- **Roteiro base** (`roteiro-italia-roma-sul_10.html`):

| Dias | Onde | Noites | Como chega |
|---|---|---|---|
| 1–3 | Roma | 3 | Voo GRU → FCO |
| 4 | Nápoles | 1 | Trem Roma → Nápoles (1h10) |
| 5–7 | Sorrento (Pompeia, Capri, Positano, Amalfi, Ravello) | 3 | Circumvesuviana, ferry e ônibus SITA |
| 8 | Matera (passando por Paestum) | 1 | Carro retirado em Salerno |
| 9 | Polignano a Mare (Alberobello) | 1 | Carro |
| 10 | Bari → voo de volta | — | Devolve o carro em BRI |

- **Desenhos de voo comparados:** ida e volta por Roma (GRU⇄FCO), chegada em Roma e volta por Nápoles (GRU→FCO / NAP→GRU) e chegada em Roma e volta por Bari (GRU→FCO / BRI→GRU).
- **Variações do roteiro:** só trem e barco (sem Puglia, volta por Nápoles) e ida e volta por Roma (Orvieto e Tivoli no lugar de Matera e Puglia).

## 2. O que já existe

| Peça | Onde | Situação |
|---|---|---|
| Roteiro dia a dia, fontes de passagens e checklist | `roteiro-italia-roma-sul_10.html` | Pronto (versão 1) |
| Monitor de passagens → WhatsApp | n8n (instância raregoat na Cloudfy), workflow "Monitor Passagens Itália Out/2027 → WhatsApp" | Ativo |
| Radar por e-mail (protótipo) | `workflows/Radar_Voos_Italia_Out2027.json` | Não usado; substituído pelo monitor |

**Como o monitor funciona hoje**

- Roda às 8h, 13h e 19h (America/Sao_Paulo).
- **Google Voos via SerpApi (plano Free):** 2 buscas por rodada, em rodízio entre 33 combinações (11 datas de ida × 3 rotas). O resultado fica em cache no static data do workflow.
- **Aviasales via Travelpayouts (Data API grátis):** 5 buscas por rodada, mês inteiro, SAO ⇄ ROM e voltas de NAP e BRI. São preços em cache de buscas de outros usuários, não preço ao vivo.
- **Envio:**
  - Sem tarifas: 1 aviso por dia, só para o Rodrigo.
  - Com tarifas: top 10, melhor por rota e variação contra a rodada anterior, para os dois.
- **Histórico:** só o último preço por combinação (`st.ultimo`) e o mínimo por rota (`st.minRota`). Não há série histórica.

## 3. Problemas a resolver

1. **Poucas fontes.** Só 2, e o Google Voos cobre cada combinação a cada ~5 dias por causa do limite do plano grátis.
2. **Alertas ineficazes.** Mensagens 3x ao dia com top 10 que ninguém consegue analisar na hora. Faltam o veredito ("compra ou espera?") e a comparação com o histórico.
3. **Não sabemos se é o mais barato.** Não há comparação entre fontes, nem referência de preço típico, nem histórico para dizer se o preço está bom.
4. **Sem histórico real.** Só o último valor fica guardado, então não dá para saber os melhores dias e horários para comprar.
5. **Sem painel.** Tudo vive no WhatsApp e no static data do n8n.

## 4. Etapa 1 — Pesquisa de passagens com histórico e dashboard

### 4.1 Levantar fontes e limites (primeira tarefa)

Para cada fonte: tipo de dado (ao vivo ou cache), cobertura (GRU, FCO, NAP e BRI; open-jaw), limite grátis, custo do próximo plano e termos de uso. **Os números abaixo são o ponto de partida e precisam ser confirmados nos sites oficiais.**

| Fonte | Tipo | Limite / custo conhecido | Status |
|---|---|---|---|
| SerpApi — Google Voos | Ao vivo (raspagem do Google Voos) | Free: 250 buscas/mês (conforme a nota do workflow); planos pagos por volume | Em uso |
| Travelpayouts — Aviasales Data API | Cache (até ~48h) | Grátis com token; limite de requisições por minuto | Em uso |
| SerpApi — outros motores (Google Travel Explore) | Ao vivo | Mesma cota da SerpApi | Avaliar |
| Duffel | Ao vivo (GDS/NDC) | Busca sem custo fixo; cobra por emissão; verificar limite de buscas sem compra | Avaliar |
| Amadeus Self-Service | Ao vivo | Verificar se o portal self-service ainda aceita cadastro | Avaliar |
| Kiwi.com (Tequila) | Ao vivo | Cadastro de novos parceiros restrito | Avaliar |
| Skyscanner / Kayak | — | API só para parceiros | Só manual |
| APIs no RapidAPI (Sky Scrapper, Booking.com Flights e outras) | Ao vivo, não oficial | Planos por cota mensal | Avaliar risco e estabilidade |
| Companhias (ITA, TAP, Iberia, Air France-KLM) e milhas (Smiles, LATAM Pass, Azul, Flying Blue, TAP Miles&Go) | Site | Sem API pública | Conferência manual na hora da compra |

**Entrega:** tabela final com a cota mensal de cada fonte e o **orçamento de buscas por dia**, dividido entre os 3 períodos.

### 4.2 Coleta contínua com histórico

- **Coleta distribuída no dia,** dentro da cota, em vez de 3 rodadas fixas.
- **Períodos de coleta** (cobrem as 24h):
  - **Madrugada/noite:** 19h → 7h.
  - **Manhã:** 7h → 12h.
  - **Tarde:** 12h → 19h.
- **Banco de dados:** Postgres da própria infraestrutura Cloudfy (raregoat). Cada busca vira uma linha, e nada é sobrescrito.
- **Tabela `buscas`:** id, fonte, rota, data de ida, data de volta, adultos, quando buscou (UTC), período, status (ok / sem tarifa / erro) e detalhe do erro.
- **Tabela `ofertas`:** id da busca, preço total, preço por pessoa, moeda, companhias, escalas, aeroportos de conexão, duração, link e nível de preço do Google (`price_insights`), quando houver.
- **Cache de vários dias** (como o rodízio de hoje): o painel mostra a idade de cada preço.

### 4.3 Mensagens: 3 resumos por dia, com veredito

| Horário | Conteúdo |
|---|---|
| ~7h | Melhores preços coletados na madrugada/noite (19h → 7h) |
| ~12h | Melhores da manhã (7h → 12h) |
| ~19h | Melhores da tarde (12h → 19h) |

Cada resumo:

- Até **5 opções**, ordenadas pelo preço total para 2 pessoas, deduplicadas entre fontes.
- Para cada opção: **comparação** com o mínimo histórico da rota, com a média dos últimos 7 dias e com a faixa típica do Google.
- **Veredito em uma linha:** 🟢 abaixo do histórico, 🟡 dentro do normal ou 🔴 caro.
- **Um link** para comprar ou conferir, e um link para o dashboard.
- Regras que valem da Etapa 0 (sem tarifas: 1 aviso por dia, só para o Rodrigo):
  - Período sem nenhuma busca bem-sucedida: não envia nada.
  - Nada de novo e sem variação: uma linha curta, sem lista.

### 4.4 Dashboard

- **Gráficos e indicadores:**
  - Evolução do menor preço por rota (linha do tempo).
  - Mapa de calor do preço por data de ida e por rota (quais datas de outubro estão mais baratas).
  - Preço por dia da semana e por período da busca, para descobrir os melhores dias e horários para comprar.
  - Comparação entre fontes, para mostrar quem acha mais barato e com que frequência.
  - Cobertura e saúde: buscas por dia, cota usada, erros e idade dos dados.
- **Opções de implementação** (decidir na especificação):
  1. Página estática na Netlify (como o site atual) lendo uma API do n8n.
  2. Metabase ou Grafana apontando para o Postgres.
  3. Google Sheets com Looker Studio.

### 4.5 Critérios de pronto da Etapa 1

- Cota de cada fonte documentada e respeitada (nunca passa de 90% do limite mensal).
- Toda busca gravada no Postgres com período e status.
- Os 3 resumos diários chegam com o veredito e respeitam as regras de silêncio.
- O dashboard mostra pelo menos 2 semanas de histórico.
- Código e workflows versionados neste repositório (`workflows/`).

## 5. Etapa 2 — Hospedagem

- **Cidades e noites:** Roma (3), Nápoles (1), Sorrento (3), Matera (1), Polignano a Mare ou Monopoli (1). Para a variação com mais Puglia, avaliar uma masseria.
- **Critérios:**
  - Localização: a pé do centro histórico; em Roma, perto de Termini ou de Monti por causa do trem; em Matera, hotel-caverna nos Sassi; em Polignano, estacionamento fora da ZTL.
  - Cancelamento grátis e nota mínima de 8,5.
  - Faixa de preço por noite a definir.
- **Fontes:** Booking.com, Airbnb, Hotels.com/Expedia, Google Hotels (SerpApi `google_hotels`) e sites dos próprios hotéis.
- **Entrega:** shortlist de 3 opções por cidade, com preço, política de cancelamento e link. Reservar cedo com cancelamento grátis e monitorar queda de preço, reaproveitando a infraestrutura da Etapa 1.

## 6. Etapa 3 — Passeios e ingressos

- **Ingressos com horário marcado:**
  - Coliseu, Fórum e Palatino (site oficial).
  - Museus Vaticanos e Capela Sistina.
  - Galeria Borghese (reserva obrigatória).
  - Pompeia e Herculano.
  - Napoli Sotterranea e Cappella Sansevero.
- **Experiências:**
  - Barco em Capri (volta da ilha e Gruta Azul).
  - Sentiero degli Dei.
  - Aula de massa ou pizza em Nápoles.
  - Fazenda de mozzarella em Paestum.
  - Visita guiada aos Sassi de Matera.
- **Fontes:** sites oficiais primeiro, depois GetYourGuide, Viator, Civitatis (em português) e Tiqets.
- **Entrega:** lista por dia do roteiro com preço, duração, quando abre a venda e o que precisa ser reservado com antecedência.

## 7. Etapa 4 — Transporte terrestre e documentos

- Trens Roma → Nápoles e Sorrento → Salerno: Trenitalia e Italo abrem a venda ~4 meses antes.
- Carro Salerno → Bari: devolução em outra cidade, seguro com franquia zero, Permissão Internacional para Dirigir (PID) e atenção às ZTL.
- Ferries na Costa Amalfitana: a frequência cai no fim de outubro.
- Documentos: passaporte, ETIAS (verificar se já vale), seguro-viagem Schengen (mínimo de € 30 mil) e eSIM.

## 8. Decisões em aberto

1. Orçamento total e teto de preço por pessoa para a passagem.
2. Pagar plano da SerpApi ou de outra fonte, ou ficar só no grátis?
3. Ferramenta do dashboard (ver 4.4).
4. Roteiro final: base, só trem ou mais Puglia. Isso define as rotas monitoradas.
5. Aceitar duas passagens separadas (ida e volta em bilhetes diferentes), que é mais barato mas sem proteção de conexão?

## 9. Restrições

- Não executar o workflow manualmente (gasta cota e dispara WhatsApp).
- Nunca gravar chaves de API em arquivos ou no repositório; elas ficam nas credenciais do n8n.
- Antes de alterar o workflow em produção: backup ou snapshot, teste local da lógica e confirmação de que as credenciais foram preservadas.
