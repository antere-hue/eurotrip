# mutacoes.py — desfaz cada correção numa cópia descartável de workflows/ e confere que o teste dela falha.
# Uso: python3 workflows/src/mutacoes.py   (sai 0 só se todas as mutações forem pegas)
# '+' no fim do arquivo = edita e regenera os JSON (montar_w1.js e montar_w5.js) antes do teste; '=' = edita sem regenerar.
import shutil, subprocess, os, sys, tempfile
SRC = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = os.path.join(tempfile.mkdtemp(prefix='mut_'), 'workflows')
MUT = [
 ('A1 extrai devolve a resposta crua', 'cota.js',
  "return { total_searches_left: left, this_month_usage: uso, plan_renewal_date: renova.slice(0, 10) };",
  "return Object.assign({}, resposta, { plan_renewal_date: renova.slice(0, 10) });", ['A1 —']),
 ('A1 ignora a Account API (só contagem própria)', 'cota.js',
  "    if (conta) {", "    if (false) {", ['10.1 #6']),
 ('A1 limiar da Account API errado (< em vez de <=)', 'cota.js',
  "travado: restantes <= cfg.cota_trava_restantes", "travado: restantes < cfg.cota_trava_restantes", ['10.1 #6']),
 ('A1 plano B não usa 200/225', 'cota.js',
  "aviso: u >= cfg.cota_aviso,", "aviso: u >= cfg.cota_trava,", ['10.1 #6']),
 ('A1 planejamento ignora a trava', 'planejamento.js',
  "    if (e.cota.travado) return sai(null, 'trava');", "", ['10.1 #6', 'A3 — dia simulado com a trava']),
 ('A2 desligado gasta o limite', 'alertas.js',
  "estado: ligado ? simulado : (estado || null),", "estado: simulado,", ['A2 — desligado: o limite']),
 ('A2 desligado grava o staticData', 'alertas.js',
  "gravar_estado: ligado && permitidos.length > 0,", "gravar_estado: permitidos.length > 0,", ['A2 — desligado: o limite']),
 ('A2 desligado envia', 'alertas.js',
  "if (ligado) for (const d of para)", "for (const d of para)", ['A2 — desligado: nada']),
 ('A2 desligado não decide', 'alertas.js',
  "(l.enviar ? permitidos : bloqueados).push(a);", "if (cfg.ENVIAR_ALERTAS === true) (l.enviar ? permitidos : bloqueados).push(a);", ['A2 — desligado: a decisão']),
 ('A2 config nasce ligado', 'config.js', "ENVIAR_ALERTAS: false,", "ENVIAR_ALERTAS: true,", ['A2 — o W1 nasce']),
 ('A3 Aviasales de 2 em 2 horas', 'config.js', "intervalo_aviasales_horas: 1,", "intervalo_aviasales_horas: 2,", ['A3 — dia simulado: 24 horas']),
 ('A3 slot adaptativo nunca vira detalhe', 'planejamento.js',
  "if (qualifica.length) return sai(", "if (false) return sai(", ['A3 — dia simulado: 24 horas']),
 ('5.6 duas pernas: confirma com uma só', 'dois_bilhetes.js',
  "ida.confirmada === true && volta.confirmada === true", "ida.confirmada === true || volta.confirmada === true", ['5.6 — 2 bilhetes: confirmada']),
 # W1 (passo 5): '+' no fim do arquivo = edita montar_w1.js e regenera o JSON antes do teste; '=' = edita sem regenerar.
 ('W1 módulo editado sem regenerar o JSON', 'veredito.js=', "const Veredito", "// mudança\nconst Veredito", ['W1 — 22 completo']),
 ('W1 02b deixa a resposta crua passar', 'montar_w1.js+', "return [{ json: { conta, conta_lida: conta !== null } }];",
  "return [{ json: { conta, conta_lida: conta !== null, crua: $input.first().json } }];", ['W1 simulado — a resposta da Account API']),
 ('W1 hora sem SerpApi não segue para o Aviasales', 'montar_w1.js+', "liga('04_tem_busca_serpapi', '05f_pedidos_aviasales', 1);", "", ['W1 — cuidado 1']),
 ('W1 hora sem Aviasales não chega ao 07', 'montar_w1.js+', "liga('05g_tem_aviasales', '07_juntar', 1);", "", ['W1 — cuidado 1']),
 ('W1 retry nativo na SerpApi', 'montar_w1.js+', "serpapi('05a_buscar_serpapi', DX, L2);",
  "serpapi('05a_buscar_serpapi', DX, L2); nos[nos.length - 1].retryOnFail = true;", ['W1 — cuidado 2']),
 ('W1 07 esquece a falha da SerpApi', 'montar_w1.js+', "serpapi_falhou: serp.serpapi_falhou === true", "serpapi_falhou: false", ['W1 simulado — SerpApi falha duas vezes']),
 ('W1 08 engole erro de gravação', 'montar_w1.js+', "SQL_GRAVAR_BUSCAS, '={{ [ JSON.stringify($json.buscas) ] }}', { alwaysOutputData: true }",
  "SQL_GRAVAR_BUSCAS, '={{ [ JSON.stringify($json.buscas) ] }}', { alwaysOutputData: true, onError: 'continueRegularOutput' }", ['W1 — cuidado 3']),
 ('W1 11b acima do 12 (parada antes do alerta)', 'montar_w1.js+', "se('11b_serpapi_falhou', 0, L5 + 300", "se('11b_serpapi_falhou', 0, L5 - 300", ['W1 — cuidado 3']),
 ('W1 ofertas sem on conflict', 'montar_w1.js+', "on conflict do nothing", "", ['W1 — cuidado 4']),
 ('W1 credencial SerpApi trocada', 'montar_w1.js+', "id: 'aaoIxZBpn4dZnmNw'", "id: 'outraCredencial0'", ['W1 — configuração de 8.6']),
 ('W1 13 grava o limite com envio desligado', 'montar_w1.js+', "if (lim.gravar_estado) sd.limite_alerta", "if (true) sd.limite_alerta", ['W1 simulado — forte candidato']),
 # Passo 6b: decisão 44, W5 (decisão 43) e 02a chamando o W5 (6a.2).
 ('44: 05c volta a repetir "sem resultados"', 'montar_w1.js+', "const falhou = Boolean(r.error) && !semResultados;", "const falhou = Boolean(r.error);", ['decisão 44', '6b real — calendário type=2 sem resultados']),
 ('44: 06a volta a gravar "sem resultados" como erro', 'montar_w1.js+', "const semResultados = erro !== null && SEM_RESULTADOS.test(erro);", "const semResultados = false;", ['decisão 44', '6b real — calendário type=2 sem resultados']),
 ('44: regex só pega o calendário', 'montar_w1.js+', "const SEM_RESULTADOS = /hasn['’]t returned any results for this query/i;", "const SEM_RESULTADOS = /Calendar hasn['’]t returned any results for this query/i;", ['decisão 44']),
 ('W5 deixa a chave passar', 'w5_so_quatro_campos.js+', "const out = {};", "const out = { api_key: r.api_key };", ['W5 — resposta completa', 'W5 — vazio']),
 ('W5 aceita erro', 'w5_so_quatro_campos.js+', "if (!r.error) {", "if (true) {", ['W5 — vazio']),
 ('W5 passa a salvar execução de sucesso', 'montar_w5.js+', "saveDataSuccessExecution: 'none',", "saveDataSuccessExecution: 'all',", ['W5 — o JSON']),
 ('W5 JSON editado sem regenerar', 'w5_so_quatro_campos.js=', "const out = {};", "const out = {}; // mudança", ['W5 — o JSON']),
 ('02a volta a chamar a Account API direto', 'montar_w1.js+', "no('02a_ler_conta_serpapi', 'n8n-nodes-base.executeWorkflow', 1.2,", "no('02a_ler_conta_serpapi', 'n8n-nodes-base.executeWorkflow', 1.2, 3 * DX, L1, { url: 'https://serpapi.com/account.json' }); if (0) no('x', 'y', 1.2,", ['W1 — 02a chama o W5']),
 ('6b: fixture real com token', 'aviasales_prices_for_dates.json@', '"link": "/search/GRU0810FCO17101"', '"link": "/search/GRU0810FCO17101?t=CA1822"', ['invariantes — fixtures']),
]
ok = True
for nome, arq, de, para, esperados in MUT:
    shutil.rmtree(TMP, ignore_errors=True)
    shutil.copytree(SRC, TMP)
    regen = arq.endswith('+'); fixture = arq.endswith('@'); arq = arq.rstrip('+=@')
    f = os.path.join(TMP, 'fixtures' if fixture else 'src', arq)
    t = open(f).read()
    assert de in t, (nome, de)
    open(f, 'w').write(t.replace(de, para, 1))
    if regen:
        for m in ('montar_w1.js', 'montar_w5.js'):
            g = subprocess.run(['node', os.path.join(TMP, 'src', m)], capture_output=True, text=True)
            assert g.returncode == 0, (nome, g.stderr[-500:])
    r = subprocess.run(['node', os.path.join(TMP, 'src', 'test.js')], capture_output=True, text=True)
    falhou = [l[len('  falhou: '):] for l in r.stdout.splitlines() if l.startswith('  falhou: ')]
    pegos = all(any(x.startswith(e) for x in falhou) for e in esperados)
    ok = ok and r.returncode == 1 and pegos
    print(('PEGO ' if (r.returncode == 1 and pegos) else 'NÃO PEGO ') + nome + ' → ' + '; '.join(x[:60] for x in falhou))
shutil.rmtree(TMP, ignore_errors=True)
sys.exit(0 if ok else 1)
