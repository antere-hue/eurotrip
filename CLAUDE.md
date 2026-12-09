# Viagem Itália · Out/2027 — regras para as sessões de construção

Repositório `antere-hue/eurotrip`, branch **`claude/sweet-brown-139kou`**. Trabalhe sempre nesse branch.

## Onde está o quê

- **O que construir:** `projeto-italia/ESPECIFICACAO-ETAPA-1.md`. É a fonte das decisões. Se algo pedido contrariar uma decisão dela, pare e avise.
- **O que já está pronto:** `projeto-italia/PROGRESSO-ETAPA-1.md`. Leia antes de começar e atualize ao terminar cada passo.
- **Contexto da viagem:** `projeto-italia/CONTEXTO.md`.
- **Workflows e lógica testável:** `workflows/`, `workflows/src/` e o runner `node workflows/src/test.js`, que tem de terminar com saída 0.
- **n8n:** `raregoat-n8n.cloudfy.live`. Os workflows da viagem são W1 `5yXBvFrm6PBBm77w`, W2 `tXocpPjqOa9GKJlP`, W3 `0jlXX3Mn1nJzJyGu`, W4 `FMJxBOdhzPi7e74h` e W5 `JX6ApsdKEzU9vlim`.
- **Banco:** Postgres `db` da raregoat, schema `voos`.

## Regras fixas

1. **Nunca execute workflow manualmente.** Isso gasta a cota da SerpApi e dispara WhatsApp. A única exceção é um ZZ de teste que o prompt peça explicitamente, sem SerpApi.
2. **Nunca crie, altere ou leia credenciais.** Nenhuma chave, token ou número de telefone em arquivo, mensagem ou commit. O repositório é público.
3. **Toda gravação no n8n** (criar, alterar, publicar, ativar, desativar ou arquivar) só acontece **com a janela de aprovação (clique) do Rodrigo**. Sem o clique, pare e avise.
4. **Antes de alterar um workflow ativo:** snapshot, teste local com dados simulados ou reais e, depois de gravar, conferência por leitura direta de credenciais, conexões, estado ativo e versão.
5. **Altere só o que foi pedido.** Mostre o que mudou em cada nó.
6. **Cota:** nunca planeje mais de 90% do limite mensal de nenhuma API.
7. **Não leia o monitor antigo** (`GdDCLiTBlvLwJRQw`) pelo `n8n_get_workflow`: ele tem telefones no código. Nunca traga uma execução inteira do W1; leia só os nós de resposta das fontes.
8. **Nunca trabalhe no repositório `antere-tecnologia/antere-automacao`.** As regras dele proíbem gravar nos workflows da viagem.
9. **Não espere dentro da sessão** com `sleep`. Para conferir uma execução futura, marque um lembrete para a hora certa.
10. **Ao terminar:** um commit por parte, no branch, e um relatório curto com o que mudou, as provas e o que espera decisão do Rodrigo.

## Estilo

Português do Brasil, direto. Preços em R$, sempre o total para 2 pessoas, com o valor por pessoa entre parênteses. Datas em dd/mm/aaaa, horários no fuso de São Paulo.
