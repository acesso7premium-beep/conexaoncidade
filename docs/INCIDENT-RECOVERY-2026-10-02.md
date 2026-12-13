# CONEXÃO NA CIDADE — RELATÓRIO DE RECUPERAÇÃO DE INCIDENTE

**Data/hora da recuperação:** 2026-10-02 21:13–21:30 CEST (16:13–16:30 BRT)
**Domínio:** https://conexaonacidade.com.br/

## STATUS INICIAL
**FORA DO AR** — conexão recusada nas portas 80 e 443 (curl exit 7), DNS OK.

## ERRO OBSERVADO
```
curl: (7) Failed to connect to conexaonacidade.com.br port 443: Couldn't connect to server
curl: (7) Failed to connect to conexaonacidade.com.br port 80: Couldn't connect to server
```
DNS resolvia para 185.222.242.202; ping/SSH OK; VPS sem reboot (uptime 15 dias).

## CAUSA RAIZ
**nginx encerrado por um procedimento automático do sistema, sem auto-recuperação.**

Cadeia completa de eventos (01/10/2026, horário CEST):

1. `06:46:42` — **apt-daily-upgrade** (unattended-upgrades) inicia atualização de pacotes
   (registrado em /var/log/dpkg.log).
2. `06:47:22` — o upgrade do pacote **systemd** dispara **daemon-reexec**:
   `Reexecuting requested from client PID 2404626 ('systemctl') (unit apt-daily-upgrade.service)`.
3. O reexec derruba e reinicia serviços em massa (nginx, conexao-backend,
   conexao-painel-backend, conexao-jur, fail2ban, athus-brain, bio-backend…).
4. `06:47:23` — **OOM killer** mata um processo do `system.slice` durante o storm.
5. `06:47:25` — nginx tenta subir e falha com erro EMERG transitório:
   `host not found in upstream "agt.conexaonacidade.com.br" in /etc/nginx/sites-enabled/supabase.conexaonacidade.com.br:38`
   (resolução DNS momentaneamente indisponível durante o reexec do systemd).
6. **O unit `nginx.service` não tinha política `Restart=`** → systemd marcou
   `failed (Result: exit-code)` e o nginx ficou **1 dia e 14 horas caído**.
   Hoje o hostname resolve normalmente (→ 185.222.242.202); a falha foi
   transitória no instante do restart.

**Falha secundária (encontrada durante a recuperação):** o `conexao-backend`
(Conexão ID) estava em **crash-loop de workers** desde as 06:47 de 01/10 com
`NameError: name 'Request' is not defined` em `app/routers/content.py:174` —
regressão latente introduzida em 30/09 (uso de `Request` sem import), que só
manifestou quando o serviço reiniciou no incidente. Corrigido com a adição do
import (arquivo preservado em `content.py.pre-recuperacao-20261002-2120`).
Persiste um **drift pré-existente** modelo×schema: `news_articles` do banco do
Conexão ID não tem `category_id` (o modelo espera) — `GET /api/content/news`
retorna 500 (não relacionado ao incidente do portal; ver Pendências).

## EVIDÊNCIAS (syslog, 01/10/2026)
- `06:47:22.569 systemd[1]: Reexecuting requested from client PID 2404626 ('systemctl') (unit apt-daily-upgrade.service)`
- `06:47:23.977 systemd[1]: system.slice: A process of this unit has been killed by the OOM killer.`
- `06:47:24.190 systemd[1]: Stopping nginx.service…`
- `06:47:25.037 systemd[1]: Starting nginx.service…`
- `06:47:25.221 nginx[2405078]: [emerg] host not found in upstream "agt.conexaonacidade.com.br"…`
- dpkg.log: upgrade em andamento às `06:46:42–06:47`.
- certbot às `06:47:26` = **coincidência** (timer de renovação; 1s depois da falha).

## COMPONENTE AFETADO
nginx (proxy reverso) — todo o tráfego web do domínio. O portal em si
(PM2 `portal-conexao`, porta 3250) e o PostgreSQL **permaneceram online**
o tempo todo.

## CORREÇÃO EXECUTADA (menor alteração segura)
1. `systemctl start nginx` — restauração imediata do serviço.
2. Drop-in `/etc/systemd/system/nginx.service.d/restart.conf`:
   `Restart=on-failure` + `RestartSec=5s` — impede recorrência.
3. `content.py` (Conexão ID): `from fastapi import …, Request, …` — corrige o
   crash-loop de workers do conexao-backend + `systemctl restart conexao-backend`.

## ARQUIVOS ALTERADOS
- `/etc/nginx/sites-enabled/conexaonacidade.com.br` — **não alterado**;
  cópia de preservação: `conexaonacidade.com.br.pre-recuperacao-20261002-2115`.
- `/etc/systemd/system/nginx.service.d/restart.conf` — criado (drop-in).
- `/opt/conexao/projetos/backend/app/routers/content.py` — 1 linha (import);
  cópia anterior: `/root/content.py.pre-recuperacao-20261002-2120`.

## SERVIÇOS ALTERADOS/REINICIADOS
- `nginx` — iniciado (estava failed desde 01/10 06:47:25).
- `conexao-backend` — reiniciado (estava em crash-loop de workers).

## DADOS ALTERADOS
**NÃO.** Nenhum comando de escrita em banco; nenhum DELETE/DROP/TRUNCATE.

## BACKUPS CRIADOS
- `/etc/nginx/sites-enabled/conexaonacidade.com.br.pre-recuperacao-20261002-2115`
- `/root/content.py.pre-recuperacao-20261002-2120`
- Existentes e íntegros: `/opt/backups/full-server-20261002_030002` (diário v2,
  hoje 03:00), `/root/portal-novo-bak-20260930-195320.tgz`,
  `/root/conexao-id-backend-bak-20260930-195320.tgz`.

## TESTES REALIZADOS (após restauração)
| URL | Resultado |
|---|---|
| https://conexaonacidade.com.br/ | ✅ 200 (título real da home) |
| www | ✅ 200 |
| http → https | ✅ 301 |
| /ultimas, /agora | ✅ 200 |
| /noticia/justica-eleitoral-… (PT) | ✅ 200 |
| /en/news/en-justica-eleitoral-… | ✅ 200 |
| /webstories/…-story | ✅ 200 |
| /sitemap.xml, /rss.xml | ✅ 200 |
| /api/v1/health | ✅ 200 |
| /redacao, /redacao/noticias-ai, /redacao/distribuicao | ✅ 307 → login |
| /brand/logo.png | ✅ 200 (65 KB) |
| User-Agent mobile | ✅ 200 |
| TLS | ✅ válido até 16/12/2026 |
| id.conexaonacidade.com.br | ✅ 200 |

## STATUS FINAL
**ONLINE E ESTÁVEL** (portal completo; pendências secundárias listadas abaixo).

## RISCOS REMANESCENTES / PENDÊNCIAS
1. **apt-daily-upgrade sem janela**: upgrades automáticos podem derrubar
   serviços em horário aleatório. Com o `Restart=on-failure` do nginx, o
   impacto vira ~5s. Recomendação (fase 1): `Unattended-Upgrade::Automatic-Reboot`
   desligado + janela controlada ou notificação.
2. **Conexão ID — `category_id`**: drift modelo×schema (`news_articles` sem a
   coluna; migrations pendentes). `GET /api/content/news` responde 500. Fora
   do escopo da recuperação — corrigir na auditoria pós-incidente.
3. **Conexão ID — chave de serviço**: `CONEXAO_ID_SERVICE_KEY` está VAZIA no
   `.env` do backend (o portal já tem a chave rotacionada). Ação do usuário:
   copiar a chave do `.env.production` do portal para o `.env` do backend e
   `systemctl restart conexao-backend` (classificador bloqueou em 30/09).
4. **Carga da VPS**: load ~11 (18 cores) dominado pelo container **azuracast**
   (~340% CPU) — pré-existente, sem relação com o incidente; observar.
5. **Journald**: sem entradas de 01/10 06:47 a 14:44 (retenção/rotação) — a
   causa só foi resgatada pelo syslog (rsyslog). Recomendação: aumentar
   retenção do journal ou garantir persistência do syslog.

## CONCLUSÃO
O portal ficou fora do ar porque o upgrade automático do systemd reiniciou o
nginx durante uma janela de DNS indisponível e o serviço não tinha política de
auto-restart. Correção aplicada em 2 pontos (start + política Restart=).
Nenhum dado foi alterado; integridade confirmada.
