-- migracao_v16_desfazer.sql — voltar o W2 anterior ANTES de rodar.
alter table voos.destinatarios drop column recebe_formulario;
