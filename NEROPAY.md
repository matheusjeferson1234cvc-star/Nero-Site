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
MERCADO_PAGO_TEST_ACCESS_TOKEN e MERCADO_PAGO_WEBHOOK_SECRET.
Para gerar o Pix, copie o **Access Token** em **NERO PAY → Teste → Credenciais**
no Mercado Pago. Cadastre-o nas variáveis da aplicação do site (ID `nero`) na Discloud,
salve e execute **Rebuild** nessa aplicação. O servidor também lê o arquivo privado
`.env` da raiz ao iniciar.
As variáveis definidas no processo da aplicação têm prioridade sobre o arquivo.
Se o Access Token já estiver em `MERCADO_PAGO_ACCESS_TOKEN`, o site também o lê.
A variável `MERCADO_PAGO_TEST_ACCESS_TOKEN` tem prioridade quando preenchida.
Para qualquer token `APP_USR-`, o site consulta `/users/me` e exige que o
Mercado Pago identifique o recebedor como vendedor de teste antes de registrar
a recarga ou consultar o pedido. O formato de teste legado `TEST-` continua aceito.
Nunca incluir chaves no código ou no frontend.

Migração: supabase/migrations/20261231_nero_store_test.sql. É aditiva e
restringe o acesso às tabelas e à função à service_role. Webhook:
https://nero.discloud.dev/api/nero-store/webhook/mercadopago
A confirmação consulta o pagamento diretamente no Mercado Pago, valida ambiente,
valor, moeda, método e referência e credita uma única vez. Se o Pix de teste
não estiver disponível na conta, o bot informa a indisponibilidade; não usa
credenciais ou dinheiro real.

O proprietário administrador pode abrir a loja e publicar o painel. Ao escolher
um dos oito modelos, o bot oferece instalação aditiva ou reformulação completa.
A carteira inicial tem R$ 100 milhões fictícios e cada operação custa R$ 2,50
fictícios. A recarga mínima de R$ 2,50 paga uma instalação. Os modelos têm estruturas próprias e cargos sem permissão de administrador.

A reformulação exige que o proprietário autorizado no Nero Pay seja também o
dono real do servidor Discord. O bot apresenta prévia dos canais/cargos que serão
removidos e dos protegidos, oferece inventário estrutural JSON (não é backup de
mensagens, anexos, membros ou atribuições) e valida o código descartável incorporado ao botão do dono.
O plano expira após 10 minutos, fica vinculado ao usuário/servidor e só pode ser
consumido uma vez. A estrutura nova é criada antes de excluir objetos antigos;
se não for possível criar todos os itens, a estrutura antiga não é removida.
Somente IDs incluídos na prévia são excluídos. @everyone, cargos gerenciados,
cargos do Nero e cargos/canais protegidos pelo Discord são preservados,
inclusive categorias de canais obrigatórios. O bot não expulsa membros nem
apaga o histórico do próprio sistema de dados; a exclusão de canais do Discord
é irreversível. O instalador publica os painéis compatíveis. A atribuição dos cargos de gestão cabe ao dono.

Se houver falha no meio da operação, o bot para e tenta estornar o débito
fictício. Os itens restantes e os itens novos preservados são exibidos no
relatório privado, com registro em DATA_DIR/nero-store-reforms. Se o processo
parar abruptamente, a instalação fica reservada; investigue seu identificador
no banco antes de liberar ou repetir. Não há renovação automática de uma
reserva inconclusiva, para evitar duplicidade.

## Atualização 31.12.26-2

A integração usa Orders em /v1/orders na homologação. A consulta do pedido exige
ambiente de teste e confirma a referência, o Pix, o valor e a liquidação antes do
crédito. Pagamentos antigos com ID numérico não são convertidos em Orders.
A validação com o provedor externo continua pendente.

Após a migração inicial, aplique 2026123102_store_orders.sql e
2026123103_store_events.sql. O histórico financeiro e o resumo de instalações
ficam em Histórico e gestão no painel privado. A tabela nero_store_events
registra etapas e inventários de IDs por operação. O bot usa DATA_DIR para
reconciliar reservas após reinício. Preserve esse diretório entre atualizações.
Uma interrupção não autoriza retomar exclusões automaticamente.

## Recarga mínima e verificação da entrega

A migração 2027010101_store_pricing.sql atualiza os limites e os estados de
pagamento. A API devolve nero-pricing.json na consulta da carteira e o bot
confere a versão local antes de prosseguir. Os valores estão em centavos.

O bot solicita confirmação de leitura de guild_settings após a instalação.
Pendências continuam marcadas até a leitura confirmar a configuração enviada.
O inventário e os relatórios de etapas permanecem no DATA_DIR do bot.
O botão de administração usa NERO_STORE_ADMIN_GUILD_ID e, na ausência desse
valor, o servidor oficial configurado em NERO_OFFICIAL_GUILD_ID. Apenas o
proprietário pode iniciar a configuração privada nesse servidor. Administradores
do Discord podem ignorar restrições de canal.

Na ausência de MERCADO_PAGO_COLLECTOR_ID, a API consulta a conta autenticada
em users/me. Se a Order não confirmar o recebedor, o crédito é bloqueado.
A homologação envia o cenário `APRO` com um pagador de teste. O e-mail opcional
`MERCADO_PAGO_TEST_PAYER_EMAIL` é configurado no site. Quando a Order omite
`live_mode`, o `user_id` precisa coincidir com o vendedor identificado
como conta de teste pelo Mercado Pago.
A aceitação de Pix de R$ 2,50 pelo provedor permanece em homologação.
