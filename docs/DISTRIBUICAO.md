# Distribuição Multicanal

Arquitetura preparada: Notícia → Web Story · Conexão Agora · Push ·
WhatsApp · Telegram · Newsletter · Facebook · Instagram · X · Áudio ·
Vídeo curto.

## Estado atual

- **Conexão Agora**: módulo real (home + `/agora` com polling de 60s).
- **Newsletter**: fluxo real (consentimento LGPD, anti-duplicidade,
  unsubscribe por token).
- **RSS / Sitemaps / JSON-LD**: publicados automaticamente a cada
  publicação (ISR revalida em 5 min; invalidação sob demanda em evolução).
- **Interfaces prontas** (`lib/providers`): Push, E-mail, WhatsApp,
  AI, Search, Video, Storage — nenhuma integração fictícia.

## BLOQUEADO POR CREDENCIAL

Push (Web Push), WhatsApp (provedor), E-mail transacional, mídia
programática (Google Ad Manager), distribuição em redes sociais via API.
Quando as credenciais forem fornecidas, cada integração implementa a
interface existente — o restante do sistema não muda.
