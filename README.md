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

## Preparação do banco e atualização segura

Em um projeto Supabase novo, execute `supabase.sql`, depois os arquivos de `supabase/migrations/` em ordem de nome. Aplique também `supabase-provas.sql`, `supabase-nero-manager.sql` e `recrutamento/sql/identity.sql` para os respectivos módulos. Em instalações existentes, faça backup e aplique as migrações pendentes antes de atualizar a API. Mantenha a chave de serviço no servidor.

Somente administradores com acesso de edição recebem fichas de registro. O gabarito histórico está no histórico público do Git. Troque as questões antes de abrir uma prova real. Novos modelos usam 70% e cada rodada embaralha as alternativas. Modelos salvos mantêm a nota configurada.

## Mensagens privadas do Nero

Execute `npm ci` antes dos testes e da inicialização. A aplicação principal e o projeto opcional em `recrutamento/` têm instalações independentes. Nos dois ambientes, instale as dependências opcionais do Sharp para a plataforma de destino e disponibilize a fonte DejaVu Sans.

As duas formas de analisar uma meta enviam a mesma ficha ao titular do registro. A decisão continua salva se o PV estiver fechado. O serviço independente de recrutamento mantém o código de oito dígitos em texto copiável, fora da imagem. O site principal continua bloqueando as antigas rotas públicas de recrutamento.

Quando `BOT_OWNER_EDIT_GUILDS` está definida, apenas os IDs listados (separados por espaço, vírgula ou ponto e vírgula) permitem edição pelo privilégio de dono global. Uma lista vazia desativa essa exceção. Ao omitir a variável, preserva-se a edição global do dono configurado. Os direitos próprios de dono ou administrador no Discord continuam válidos.
