# Nero Pay / Nero Store — homologação
O comando `/nero-store` registra-se no bot mesmo quando a loja está pausada. A homologação fica disponível por padrão para o proprietário configurado, desde que exista o segredo interno.
A API HTTPS do site processa a carteira de teste no Supabase. O modo real
fica bloqueado nesta versão: a configuração NERO_STORE_TEST_MODE=false
desabilita as operações em vez de permitir cobranças reais.

## Configuração
No bot e no site:
- NERO_STORE_ENABLED: opcional, padrão true; use false para pausar a loja.
- NERO_STORE_TEST_MODE: opcional, padrão true; use false para bloquear a operação. Não há modo de produção nesta versão.
- NERO_STORE_OWNER_ID: ID Discord do proprietário (fallback: BOT_OWNER_DISCORD_ID)
- NERO_STORE_INTERNAL_SECRET: mesmo segredo nos dois serviços (fallback: BOT_SYNC_SECRET)

Somente no bot: NERO_STORE_PUBLIC_URL (raiz HTTPS do site, fallback NERO_BOT_API/CENTRAL_API_URL).
Somente no site: SUPABASE_URL, SUPABASE_SECRET_KEY ou SUPABASE_SERVICE_ROLE_KEY,
MERCADO_PAGO_TEST_ACCESS_TOKEN (fallback MERCADO_PAGO_ACCESS_TOKEN, aceito apenas
quando inicia com TEST-), MERCADO_PAGO_WEBHOOK_SECRET.
Nunca incluir chaves no código ou no frontend.

Migração: supabase/migrations/20261231_nero_store_test.sql. É aditiva e
restringe o acesso às tabelas e à função à service_role. Webhook:
https://nero.discloud.dev/api/nero-store/webhook/mercadopago
A confirmação consulta o pagamento diretamente no Mercado Pago, valida ambiente,
valor, moeda, método e referência e credita uma única vez. Se o Pix de teste
não estiver disponível na conta, o bot informa a indisponibilidade; não usa
credenciais ou dinheiro real.

O proprietário administrador pode abrir a loja, publicar o painel, escolher
um modelo e confirmar a instalação. A carteira inicial tem R$ 100 milhões
fictícios; a instalação custa R$ 2,50 fictícios. São criados canais e cargos sem
privilégios, sem apagar nem reorganizar estrutura existente. A configuração
dos painéis operacionais e a atribuição de cargos continuam manuais.
Se o Discord falhar no meio da criação, o sistema tenta estornar o débito;
os itens já criados permanecem. Se o processo parar abruptamente, a instalação
fica reservada; o proprietário deve investigar seu identificador no banco
antes de liberar ou repetir. Não há renovação automática de uma reserva
inconclusiva, para evitar duplicidade.
