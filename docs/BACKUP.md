# Política de Backup — Portal Conexão na Cidade

> Backup não é backup até a restauração ser testada (seção 66).

## O que é coberto

| Item | Método | Frequência | Retenção |
|---|---|---|---|
| PostgreSQL | `pg_dump` automatizado + WAL/point-in-time | diário (dump) + contínuo (WAL) | 30 dias diários · 12 meses mensais |
| Mídia (originais) | Versionamento/versioned bucket no storage S3-compatível | contínuo | indefinida (originais nunca são apagados) |
| Configuração/segredos | Cofre de segredos do ambiente | contínuo | indefinida |

## Restauração testável

- Teste de restauração **mensal obrigatório** em ambiente isolado:
  restaurar dump + mídia e validar integridade (contagens, amostras,
  checksum de arquivos).
- Resultado registrado; falha no teste = incidente de prioridade alta.

## Procedimentos de restauração

1. Banco: `pg_restore` do dump diário (+ WAL até o ponto desejado).
2. Mídia: re-sincronizar do bucket versionado.
3. Validar com smoke tests antes de devolver o ambiente.

## Migração de versão

Antes de qualquer migration destrutiva: backup + teste de restauração +
plano de rollback da migration.
