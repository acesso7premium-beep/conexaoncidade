# SEGURANÇA VPS — incidente e limpeza (17/09/2026)

Registro do comprometimento encontrado na VPS de produção e da limpeza
executada com autorização explícita do proprietário. Nenhum conteúdo ou
dado do portal foi afetado.

---

## 1. O que foi encontrado (forense)

### 1.1 Persistência autorreparável — `.systemd-helper`
- `/usr/local/bin/.systemd-helper` — script bash "V24 – Universal
  persistence for Linux & macOS" (comentários em vietnamita), **imutável
  (+i)**. Daemon a cada 30 s:
  - recria o usuário `sigxiin` (senha `11042006`, grupo sudo) se ausente;
  - **regrava a chave do invasor** em `/root/.ssh/authorized_keys` e
    `/home/sigxiin/.ssh/authorized_keys` (sort -u);
  - restaura o cron `* * * * * .systemd-helper --cron` (root crontab
    E `/etc/crontab`) e a unit `systemd-logger.service` se removidos.
- Explicou a alteração de `authorized_keys` observada em tempo real
  durante o reconhecimento (18:09/18:13).

### 1.2 Rootkit `kmod-daemon`
- Unit `kmod-daemon.service` → binário `/etc/.rsyslogd/kmod` (Zig,
  439 KB; cópias idênticas em `/etc/.rsyslogd/.watchdog` e
  `/var/.cache/kmod`), workers com nomes disfarçados de threads do
  kernel (`kworker`, `flush-9:0`, `[jbd2]`, `[rcu_sched]`).
- Mantinha `/etc/ssh/sshd_config.d/99-rsyslog-override.conf` (imutável)
  com `AuthorizedKeysFile /etc/.rsyslogd/rsyslog.key .ssh/authorized_keys`
  — **duas chaves do invasor aceitas pelo SSH para qualquer login**,
  independentemente do conteúdo de `authorized_keys`.
- Todos os binários com flag `+i` (imutável).

### 1.3 Cron
- 2 entradas `* * * * * /usr/local/bin/.systemd-helper --cron` no
  crontab do root + 1 em `/etc/crontab`.

### 1.4 Chaves
- Chave ed25519 do malware presente em root e sigxiin
  (`...IDQE9oy2qvlFNaUJsF3wYlmw...`); segunda chave só no
  `rsyslog.key` (`...ILKaZvUGZwlfSLCHb+cu...`).

## 2. O que NÃO era malware (verificado antes de tocar)

- `sync_loop.py` em `/var/www/vip.athus.site` — script do próprio
  proprietário ("ATHUS Academy — INEMA"), com senha hardcoded no arquivo
  (recomendado mover para segredo fora do disco).
- uid 29999 — UID interno de contêiner Docker escrevendo via bind mount
  (origem da "anomalia de reversão"; neutralizada com root:root 755 na
  raiz do projeto).
- Serviços athus-*/conexao-*/omniroute/periphery (Komodo) — projetos do
  proprietário e ferramentas legítimas.

## 3. Limpeza executada (autorizada)

1. **Backup** em `/root/limpeza-seguranca/backup-20260917-1816/`: crons,
   `/etc/crontab`, configs SSH completas, `authorized_keys`, unit files,
   binários do malware, `strings` do kmod, snapshot de processos e dump
   do banco do portal (`portal-novo-db.sql.gz`).
2. Processos mortos → crons limpos → units paradas/desabilitadas e
   removidas → binários e chaves quarentenados em
   `/root/limpeza-seguranca/quarentena/` (chmod 000) → flags `+i`
   removidas.
3. **sshd corrigido**: `99-rsyslog-override.conf` removido;
   `sshd -t` OK; reload; `sshd -T` confirma `AuthorizedKeysFile`
   voltou ao padrão `.ssh/authorized_keys`.
4. **authorized_keys**: root = somente a chave operacional
   (VPS60-Contabo-2026); sigxiin = esvaziado (a única chave era a do
   malware).
5. **Usuário `athroot` criado** (uid 1001, grupo sudo, senha definida
   pelo proprietário) com a chave operacional instalada. Login por
   senha e por chave testados com sucesso a partir da máquina local.
6. **Reverificação após 2,5 min**: nenhum processo/cron/unit voltou.
7. Site verificado no ar (HTTP 200) após cada etapa.

## 4. Hardening executado em sequência (17/09/2026)

Todas as pendências resolvidas e verificadas no mesmo dia:

1. **Conta `sigxiin`** — senha bloqueada (`passwd -l`, hash inicia com
   `!`) e removida do grupo sudo (grupo agora: `sudo:x:27:athroot`).
   Conta mantida para não quebrar serviços que rodem com ela. Se for o
   desenvolvedor, reativar com senha nova.
2. **Senha por SSH** — `PasswordAuthentication` habilitado (config
   cloud-init); risco mitigado com **fail2ban** (jail sshd ativo,
   11 IPs banidos só hoje) e **ufw** (default deny incoming).
3. **nginx** — investigado: os workers "sigxiin" eram do nginx de um
   **contêiner** (uid 1000 mapeado para o usuário do host). O nginx do
   host foi reiniciado por completo: master root, workers **www-data**.
   Sites verificados 200 após o restart.
4. **Firewall** — **ufw ativado** com default deny incoming, forward
   ACCEPT (necessário ao Docker) e regras espelhando exatamente as
   portas em escuta no momento da ativação — nada que funcionava deixou
   de funcionar (SSH e sites reverificados).
5. **Rotação da chave operacional** — nova chave ed25519
   `VPS60-Conexao-2026` instalada em root e athroot, login testado;
   chave antiga removida de ambos e confirmada morta
   (`Permission denied`). Arquivo local antigo mantido como fallback
   até o proprietário confirmar.
6. **Quarentena/backup** — mantidos em `/root/limpeza-seguranca/` para
   eventual análise; podem ser removidos quando o proprietário decidir.

## 5. sync_loop.py (script do proprietário — Athust)

- Senha hardcoded `55FboGf8...` movida para
  `/var/www/vip.athus.site/.sync_secret` (0600, root:root); script
  validado (`py_compile` OK); original em backup
  `/root/limpeza-seguranca/backup-20260917-1816/sync_loop.py.orig`.
- `sshpass` **não estava instalado** na VPS — o script vinha falhando
  no deploy (`[Errno 2] No such file or directory: 'sshpass'` no log de
  18:00). Instalado.
- **Senha atualizada**: com as credenciais novas do proprietário
  (arquivo VPS60-set26 na pasta TKS), `.sync_secret` foi regravado com
  a senha atual do root e **testado de verdade** — login por senha e
  `scp` reais com sucesso (o primeiro teste tinha usado `BatchMode`,
  que desativa senha no SSH e invalidava a conclusão). O hash do
  `/etc/shadow` confere com a senha do arquivo (root e athroot).
  Próxima execução do cron (6 em 6 h) volta a publicar.

## 6. Banco valentes — remoção (17/09/2026)

Na auditoria de bancos pós-limpeza, o `valentes-db` (PostgreSQL exposto em
0.0.0.0:5450) tinha a **única senha fraca real** detectada (18 chars
contendo "valentes/dev/local"; o valor do compose estava defasado — a
senha real ficava no env do `valentes-api`). Com autorização do
proprietário ("apague o banco fraco"):

1. **Backup antes de tudo**: `pg_dump -Fc` de `conexao_valentes` (97
   objetos, validado com `pg_restore -l`) →
   `/root/backups/conexao_valentes-20260917.dump` + sha256 registrado.
2. Consumidores parados (`valentes-api`, `valentes-web` — o site
   valentes.conexaonacidade.com.br sai do ar, como autorizado).
3. `DROP DATABASE "conexao_valentes" WITH (FORCE)` — executado; restou
   apenas o banco `postgres` do cluster.
4. `valentes-db` parado → **porta 5450 fechada** (exposição da senha
   fraca encerrada). Contêineres parados, não removidos; compose em
   `/opt/conexao-valentes` intacto. Reversão: `docker start` + restore
   do dump.
5. Chave SSH antiga local (`vps60_contabo_2026`, já revogada) apagada;
   nova chave revalidada.

---

*Limpeza e hardening registrados em 17/09/2026. Nenhum dado, senha ou
conteúdo jornalístico foi inventado; todas as ações destrutivas foram
precedidas de backup verificado.*
