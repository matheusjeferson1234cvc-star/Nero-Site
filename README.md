# NERO SITE — Painel administrativo Discord

Aplicação Node.js hospedada na **Discloud**. O servidor de produção é `server.js` e atende o site estático e as rotas da API no mesmo processo.

## Publicação

- Arquivo de configuração: `discloud.config`
- Inicialização: `npm run start`
- Entrada: `server.js`
- Node: 20 ou superior
- Os workflows do GitHub executam validação/testes; eles **não publicam sozinhos** na Discloud. A publicação depende do Auto Deploy configurado na Discloud ou do envio do pacote atualizado.

## Variáveis na aplicação do site na Discloud

- `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`, `DISCORD_REDIRECT_URI`: login OAuth2.
- `SESSION_SECRET`: assinatura da sessão.
- `SUPABASE_URL`, `SUPABASE_SECRET_KEY`: banco de dados (chave secreta somente no servidor).
- `DISCORD_BOT_TOKEN`: token do Nero Bot para consultas e ações feitas pelo site.
- `BOT_SYNC_SECRET`: segredo compartilhado com o Nero Bot.
- `BOT_OWNER_DISCORD_ID` e `BOT_OWNER_EDIT_GUILDS`: opcionais.

**Atenção:** `DISCORD_BOT_TOKEN` é a variável do token do bot dentro do SITE. No processo do bot, a variável de login é `DISCORD_TOKEN`. Os dois valores identificam o mesmo bot, mas são configurados em aplicações diferentes.

## Integração Site ↔ Bot

1. O site grava as configurações administrativas no Supabase.
2. O Nero Bot consulta `/api/bot-config`, aplica as configurações e confirma a revisão.
3. O bot envia membros, registros, justificativas, advertências e snapshots para `/api/bot-sync`.
4. O segredo `BOT_SYNC_SECRET` deve ser idêntico nas duas aplicações.
5. No bot, `NERO_BOT_API` deve apontar para a URL pública HTTPS deste site, sem acrescentar `/api`.

## Desenvolvimento e validação

```bash
npm test
npm run start
```

Não publique tokens, chaves Supabase ou o segredo de sincronização no GitHub.
