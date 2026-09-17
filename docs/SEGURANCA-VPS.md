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

## 4. Pendências — decisão do proprietário

1. **Conta `sigxiin`**: senha `11042006` e sudo estão hardcoded no
   malware. Se for o desenvolvedor, recomendo trocar senha/chave mesmo
   assim; se não for, remover do sudo e desativar.
2. **Senha do root**: trocada pelo painel (cloud-init 17:46).
   `PasswordAuthentication` efetivamente **habilitado** agora
   (50-cloud-init.conf) — recomendo fail2ban + ufw.
3. **nginx**: workers rodando como `sigxiin` apesar de
   `nginx.conf: user www-data` — investigar.
4. **Firewall**: ufw inativo e muitos serviços Docker expostos em
   0.0.0.0 — mapear e restringir.
5. **Rotação da chave operacional** SSH se houver suspeita sobre o
   arquivo local.
6. **Quarentena/backup**: manter em `/root/limpeza-seguranca/` para
   eventual análise; pode ser removido quando o proprietário decidir.

---

*Limpeza registrada em 17/09/2026. Nenhum dado, senha ou conteúdo
jornalístico foi inventado; todas as ações destrutivas foram
precedidas de backup verificado.*
