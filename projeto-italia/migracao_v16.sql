-- migracao_v16.sql — quem recebe o link de escrita do formulário no resumo das 7h (01/01/2027).
-- Só acrescenta. Quem já recebe o resumo continua recebendo o link; quem entrar depois nasce sem ele.
-- Rodar ANTES de gravar o W2 novo.
begin;
alter table voos.destinatarios add column recebe_formulario boolean not null default false;
update voos.destinatarios set recebe_formulario = true where recebe_resumo;
commit;
