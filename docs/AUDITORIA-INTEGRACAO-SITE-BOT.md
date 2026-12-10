# Auditoria cruzada NERO SITE ↔ NERO BOT

Data da inspeção: 10/12/2026
Escopo: branches `main` dos repositórios `Nero-Site` e `Nero-bot`.
Status: auditoria estática inicial. A verificação de execução na Discloud ainda depende dos logs/estado das duas aplicações.

## 1. Caminho real de execução

### Site
`discloud.config` → `server.js` → `api/index.js` + arquivos estáticos → `real.js` e módulos de interface.

- A aplicação da Discloud inicia por `npm run start` (`node server.js`).
- `server.js` atende as rotas da API e arquivos estáticos no mesmo processo.
- `api/index.js` autentica usuários Discord, valida permissões reais, consulta o Discord e usa Supabase.
- `index.js` na raiz não é a entrada configurada na Discloud.

### Bot
`discloud.config` → `index.js` → `src/bot.js`.

- O `package.json` usa `npm start`, que executa `node index.js`.
- A entrada atual carrega `src/bot.js`.
- `src/bot.js` registra os módulos atuais: recrutamento V2, metas, competições, provas, reuniões, hierarquia, boletins, atendimento, boas-vindas, status e sincronização.
- `src/app.js` e `src/index.js` são entradas antigas e não são chamadas pelo caminho configurado na Discloud. A remoção só deve ocorrer depois da checagem final de referências e dos testes.

## 2. Integração confirmada no código

### Site → Bot
1. O site grava configurações em `guild_settings.bot_config` no Supabase, com revisão.
2. O bot consulta `/api/bot-config?guildId=...` usando `X-Bot-Secret`.
3. O bot aplica configurações gerais por `web-config.js` e módulos por `site-module-config.js`.
4. O bot confirma a revisão por `config-ack`.

### Bot → Site
1. O bot envia dados por `/api/bot-sync` usando o mesmo segredo.
2. O endpoint recebe servidores, membros, cartões, presença, justificativas, advertências, snapshots de módulos e configuração do Recrutamento V2.
3. O site grava esses dados no Supabase e os apresenta no painel.

### Metas
O sistema de Metas usa uma integração dedicada em `/api/metas`, com configuração, inscrições, comprovantes e decisões. Não é o mesmo fluxo de configuração geral `bot_config`.

## 3. Lacunas funcionais por módulo

| Módulo | O que já chega ao site | Lacuna identificada |
|---|---|---|
| Recrutamento V2 | Configurações: abertura, categoria, canais, cargos, exigência de imagem e perguntas | As candidaturas e decisões continuam no armazenamento local do bot; o site ainda não oferece uma central completa dessas candidaturas |
| Reuniões | Configuração de canais/categoria, publicação da central e snapshot de reuniões | Site consulta relatórios; criação, presença, encerramento e justificativas ainda dependem do Discord |
| Atendimento | Configuração do painel, opções, categorias, cargos, limites e comportamento; snapshot resumido dos tickets | Site não administra o ciclo completo do ticket nem mostra conversas/anexos; o snapshot é deliberadamente limitado a metadados/histórico |
| Hierarquia | Configuração de cargos, aparência, publicação e advertências | Site não oferece a gestão operacional completa do efetivo, promoções/rebaixamentos e diagnóstico |
| Competições | Configuração de canais, cargos autorizados e notificações; eventos aparecem parcialmente na trilha de auditoria | Falta central web para criar/editar/publicar eventos, pontuar, administrar participantes e consultar classificação completa |
| Metas | Configuração de participantes/avaliadores, canais, banner/GIF; inscrições e decisões via API | Há uma tela de análise no site, mas a experiência de configuração e acompanhamento precisa ser integrada e padronizada com os demais módulos |
| Boletins | Configuração de canais/cargos/banner; registros aparecem resumidos na auditoria | Falta central web para consultar e filtrar boletins completos e administrar os fluxos de publicação |
| Justificativas | Configuração de canais e visual do painel; registros sincronizados | Site apresenta histórico, mas o fluxo de análise/decisão não está completo no painel |
| Bate-ponto | Dados, membros, cartões, horas, presença, folgas e relatórios | Necessita revisão de consistência entre as configurações antigas e o contrato novo do bot |

## 4. Recrutamento: dois produtos distintos

Há dois fluxos diferentes que não devem ser misturados:

- **Recrutamento V2 do bot:** `src/recruitment-v2.js`, com ticket privado, formulário, perguntas, cargos e análise no Discord. O site sincroniza apenas as configurações V2 hoje.
- **Provas/rodadas de recrutamento RP do site:** endpoints `recruitment-round`, `recruitment-config`, `recruitment-review` e tabelas próprias no Supabase. É um fluxo de provas independente.
- A antiga página autônoma `/recrutamento` retorna HTTP 410 no servidor atual. Seus arquivos estáticos/API locais não são servidos pelo caminho de produção, mas há testes dentro da pasta que precisam ser preservados ou movidos antes de remover a pasta.

A decisão de produto é unificar a experiência do painel sem apagar a distinção entre candidatura V2 e prova RP até que a migração de dados esteja definida.

## 5. Defeitos corrigidos nesta revisão

- O editor de opções de Atendimento reescrevia cada opção com `roleIds=[]`, `categoryId=null` e emoji vazio ao editar o texto, podendo apagar configurações existentes. Agora preserva esses campos ao editar nome/identificador/descrição.
- O editor de Hierarquia oferecia o estilo `lower`, mas o validador do bot só aceitava `upper` e `normal`. A opção incompatível foi removida da interface.
- Os exemplos de variáveis do Site e do Bot foram atualizados para o modelo Discloud e para os nomes reais usados no código.
- Os READMEs foram atualizados para explicar a entrada real, os tokens distintos e o segredo compartilhado.

## 6. Limpeza segura — candidatos, não apagar sem última checagem

- Bot: `src/app.js` e `src/index.js` são entradas antigas; revisar dependências exclusivas antes de removê-las.
- Site: a pasta `recrutamento/` contém uma aplicação antiga desativada pela rota 410; os testes dentro dela são executados pelo `npm test` e precisam ser movidos antes da remoção.
- Site: `index.js` e `vercel.json` pertencem ao caminho antigo/serverless e não são a entrada do Discloud. Confirmar que não há destino Vercel ativo antes de excluir.
- Site: existem camadas CSS/JS de várias revisões. Não remover apenas por nome: `index.html` carrega várias delas e a limpeza exige mapa de seletores, eventos e testes visuais.
- Site: dois workflows executam `npm test` na branch `main`; podem ser consolidados ou separados em teste e empacotamento.

## 7. Próximas etapas obrigatórias

1. Fechar o mapa de referências e dependências antes de remover arquivos.
2. Criar contratos de API para operações web de reuniões, tickets, hierarquia, competições, boletins e justificativas.
3. Completar a sincronização de candidaturas do Recrutamento V2 com controles de acesso e histórico.
4. Completar as telas web usando dados reais do bot; nenhuma métrica ou estado deve ser inventado.
5. Testar ida e volta de configurações, permissões, ações, retries, concorrência e falhas de conexão.
6. Rodar os testes dos dois repositórios e validar os logs das duas aplicações na Discloud.

## 8. Limites da verificação

- GitHub Actions verifica código e empacotamento; não prova que o processo esteja online na Discloud.
- Não foi possível confirmar por esta auditoria o estado das variáveis no painel Discloud, o valor do segredo compartilhado, as permissões reais do bot ou o estado atual do Supabase.
- Nenhum arquivo de dados, candidatura, registro ou histórico de produção deve ser apagado durante a limpeza do código.

## 9. Banco Supabase conectado — verificação real

Foi possível consultar o projeto Supabase **Central de horas** (`tghproklyflqothmccft`):

- Projeto ativo e saudável.
- As tabelas operacionais esperadas estão presentes, incluindo `guild_settings`, `guild_members`, `shift_cards`, `attendance_days`, `absence_justifications`, `attendance_warnings`, `nero_module_snapshots`, tabelas de provas, recrutamento e metas.
- As colunas `bot_config`, revisões, `meta_config` e `recruitment_v2_config` existem em `guild_settings`.
- RLS está habilitado nas tabelas consultadas.
- Os verificadores de segurança, performance e saúde do projeto não retornaram alertas.

**Dívida de versionamento:** o Supabase registra 13 migrações aplicadas, enquanto o repositório do site contém somente duas migrações versionadas. O banco atual está preparado, mas o Git não consegue recriar sozinho todo o esquema histórico a partir da pasta `supabase/migrations`. Antes de qualquer nova instalação ou ambiente de teste, precisamos recuperar/registrar as migrações históricas faltantes sem reaplicá-las no banco de produção.


## 10. Revisão detalhada — Turnos Ativos e logs separados

- O contrato real do bot possui `shifts.manha.logChannelId`, `shifts.tarde.logChannelId`, `shifts.noite.logChannelId` e `shifts.madrugada.logChannelId`.
- O editor do site já permite selecionar um canal dentro da tela de cada turno. Essa configuração é independente por turno e deve continuar assim.
- `presenceLogChannelId` / `presenceChannelId` é um destino global de relatórios consolidados; não substitui os canais de log individuais dos turnos.
- A interface foi ajustada para deixar explícita a diferença entre log operacional individual do turno e resumo geral de presença. Nenhum canal foi alterado nos dados do servidor.

## 11. Metas e Reuniões — revisão de funcionalidades existentes

- Metas já possui três destinos separados no bot: autolog (`autoLogChannelId`), resultado diário (`resultChannelId`) e análise de comprovantes (`reviewChannelId`), além de cargos participantes, cargos avaliadores, banner e GIF. O site já possui uma tela própria para essas configurações e para análise de entregas; deve ser mantida integrada à API dedicada `/api/metas`.
- Reuniões V2 já possui canal de avisos/painel, categoria e canal de relatórios. A criação individual, publicação/atualização da central, início, chamada de presença, justificativas e encerramento existem no bot.
- Ainda não foi identificado no fluxo atual um agendador mensal completo com criação em lote, lembrete configurável (padrão de uma hora), duração configurável e início automático/assistido. Isso é uma melhoria nova, não uma configuração já disponível.
- O desenho da agenda mensal deve reutilizar o estado e os relatórios de Reuniões V2, com lembrete antecipado, duração por evento, ações de iniciar/abrir presença/encerrar, cancelamento e histórico. A confirmação de presença continua sendo uma ação explícita do administrador e dos participantes.


## 12. Anexos de imagem por servidor — implementação inicial

Em 10/12/2026 foi criada a primeira versão do fluxo de anexos diretos:

- Bucket Supabase Storage `nero-guild-assets`, público apenas para leitura dos arquivos por URL, com upload feito exclusivamente pelo servidor usando a chave secreta.
- Limite do bucket: 8 MiB; tipos permitidos: PNG, JPEG, WEBP e GIF.
- Endpoint autenticado `POST /api/image-upload?guildId=...`. O endpoint confirma sessão, permissão de administrador real no servidor indicado, origem HTTPS, tipo MIME, assinatura binária e limite de 6 MiB.
- O caminho de cada arquivo começa pelo ID do servidor Discord e depois pelo módulo, por exemplo `<guildId>/metas-banner/...`. O servidor A não altera nem sobrescreve arquivos do servidor B.
- A API devolve a URL pública do arquivo para ser salva no campo de configuração já existente daquele módulo. Os valores antigos permanecem como estão até o administrador anexar e salvar uma nova imagem.
- Interface de anexo implementada para painel de ponto, justificativas, Atendimento (banner e ícone), boas-vindas/saída, Competições, Boletins e Metas (banner e GIF), com prévia, remoção e salvamento por servidor.

**Limite desta etapa:** ainda é necessário validar visualmente cada tela, confirmar que cada consumidor do bot usa o campo de imagem correspondente e cobrir upload/erro/remoção em testes automatizados. O bucket está criado no projeto de produção; a aplicação do site ainda precisa ser publicada/reiniciada na Discloud para o endpoint ficar disponível. O bot não foi publicado por esta alteração.

## 13. Regras de isolamento e preservação

1. Todas as configurações operacionais permanecem vinculadas ao `guild_id` do servidor selecionado.
2. Uploads são segregados por `guildId/módulo`; o endpoint não aceita um ID de servidor no corpo para substituir o servidor autorizado da URL.
3. A troca de imagem de um servidor não atualiza configurações de outro servidor e não modifica arquivos antigos automaticamente.
4. Migrações não podem limpar configurações, canais, cargos, registros, entregas, candidaturas ou históricos existentes.
5. Configurações dedicadas (Metas, Recrutamento V2, reuniões e demais módulos) não devem ser mescladas em um objeto global sem contrato e migração compatíveis.

## 14. Pendências de fechamento do retorno

- [ ] Revisar todas as telas e módulos para mapear cada opção suportada pelo bot e expor somente opções realmente implementadas.
- [ ] Concluir justificativa universal de um único pedido por dia, com efeitos específicos em ponto, reunião e Academia/curso; evitar crédito indevido de horas e duplicação de histórico.
- [ ] Implementar agenda mensal de reuniões com criação em lote, lembrete padrão de 1 hora, duração por evento, início pelo administrador, abertura/fechamento da presença e relatório final.
- [ ] Corrigir e testar a sincronização de configurações de logs por turno, sem que a revisão de provisionamento do bot impeça uma alteração intencional feita no site.
- [ ] Completar os editores de imagem e configurações dos módulos que ainda exigem URL, usando o endpoint de anexos já criado.
- [ ] Testar integração de ponta a ponta no site e no bot, inclusive servidor A versus servidor B, antes de anunciar conclusão.
- [ ] Publicar em Atualizações Oficiais a mensagem de agradecimento pela paciência e pedido de desculpas pelo atraso, após validação funcional e implantação.
- [ ] Confirmar os deploys e logs reais das duas aplicações na Discloud.

**Mensagem planejada para Atualizações Oficiais (não publicada ainda):**

> A equipe Nero agradece a todos pela paciência durante este período. Pedimos desculpas pela demora no retorno do site e do bot. Estamos finalizando ajustes, revisando os sistemas e realizando testes para entregar uma plataforma mais estável, organizada e confiável. Obrigado por continuarem com a gente!

### Validação desta entrega de anexos

- A migração do bucket foi aplicada com sucesso no Supabase e a consulta posterior confirmou os limites e tipos de arquivo configurados.
- Os dois workflows do repositório do site (Nero Site - Validacao e Testes Nero Recrutamento) concluíram com sucesso no commit de código `bcfb8c14b045788d4fe413e15a258becc757e18e`.
- A análise de segurança do Supabase não retornou alertas no nível warning ou superior.
- **Não significa deploy na Discloud:** o código está no GitHub/main e validado pelo CI; ainda é necessário publicar/reiniciar o site na Discloud e testar um upload real em cada tipo de módulo. Nenhum deploy do bot foi realizado nesta etapa.


## 15. Fechamento da comparação de configurações e banners individuais

Nesta rodada, a comparação dos contratos do bot com os editores do site encontrou e corrigiu lacunas de ida e volta:

- **Atendimento:** o contrato do site agora preserva o banner que já era aceito pelo bot. Cada opção expõe emoji, cargos responsáveis e categoria própria, além de manter os campos gerais.
- **Boas-vindas:** o site agora configura também o cargo automático de entrada, que já existia no contrato do bot.
- **Reuniões:** banner independente na Central de Reuniões; a sincronização solicita atualização da mensagem publicada quando a imagem muda.
- **Hierarquia:** banner independente para a Central e para o efetivo; a sincronização atualiza painéis existentes registrados pelo bot.
- **Competições:** o banner do site agora chega ao módulo do bot e é exibido na Central.
- **Provas:** o editor próprio do site permite anexar o banner, que é validado, sincronizado como tarefa e exibido em novas publicações.
- **Boletins:** corrigida a chamada do parâmetro de banner personalizado; o painel volta à imagem padrão quando o banner do site é removido.
- **Recrutamento V2:** banner anexado pelo site passa pela validação, é persistido na configuração daquele servidor e chega ao painel público do bot.
- **Bate-ponto, Justificativas e Boas-vindas:** validação agora aceita PNG, JPG, WEBP e GIF, não apenas GIF.

A configuração de cada imagem fica no campo do próprio painel e no namespace do servidor Discord. O upload é segregado por ID de servidor e módulo; remover ou trocar uma imagem só altera o campo da configuração daquele servidor. Os anexos antigos não são apagados automaticamente.

### Limites restantes do escopo

- Esta rodada fecha lacunas de **configuração e identidade visual**. Não declara concluídos os dois desenvolvimentos comportamentais já listados na auditoria: justificativa universal com efeitos coordenados entre ponto/reunião/Academia e agendamento mensal de reuniões.
- A publicação da nota oficial depende de selecionar o servidor de destino e ter um canal permanente configurado na aba Atualizações Oficiais.
- A aprovação do CI não equivale a deploy na Discloud nem a teste real de upload com sessão autenticada. Isso ainda exige publicar/reiniciar os dois serviços e testar cada módulo em pelo menos dois servidores distintos.

### Resultado da validação desta rodada (10/12/2026)

- Site: validação e testes Node concluídos com sucesso no commit `5792e501bb6ec82f375b8dfb06196b8782056a25`.
- Bot: verificação e pacote Discloud concluídos com sucesso no commit `c7531070280f5e91f14c98232962fb3c5ef53a46`.
- O CI confirma sintaxe, testes e montagem do pacote. Não confirma que as aplicações foram atualizadas na Discloud nem que o Discord recebeu os painéis. A publicação/ reinicialização e o teste real continuam necessários.
