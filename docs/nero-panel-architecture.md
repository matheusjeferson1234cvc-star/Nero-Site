# Arquitetura do painel Nero — inventário fiel ao código

Este documento é a matriz de implementação da reformulação. Os nomes abaixo correspondem a módulos e propriedades encontrados no Nero Bot/Site; não representam campos fictícios nem uma migração de banco.

## Navegação

- **Visão geral:** Dashboard, Configurações gerais, Central do líder.
- **Sistemas:** Bate-ponto, Justificativas, Recrutamento, Provas, Metas diárias, Boletins, Reuniões, Atendimento, Boas-vindas e saída.
- **Acompanhamento:** Meus sistemas, Cartões ativos, Presença, Ranking, Relatórios.
- **Plataforma:** Servidores e acessos, Atualizações do Nero, Comunicados.

As rotas existentes `data-tab` são preservadas. Subabas operacionais devem ser criadas somente quando já houver dados/ações correspondentes no bot ou API.

## Matriz de configuração comprovada

### Bate-ponto / Central de Horas
- **Modo e jornada:** `pointMode` (individual/equipe), `timezone`, `mandatoryMinutes` (compatível com `requiredHours` no site), `minMembers`, `maxMembers`, `inviteMinutes`.
- **Cargos e auditoria:** `serviceRoleId`, `auditChannelId`, `presenceLogChannelId`, `presenceReportsEnabled`.
- **Turnos:** para manhã, tarde, noite e madrugada: `start`, `end`, `roleIds`, `supervisorRoles`, `logChannelId`.
- **Notificações:** `notifications.pointDm`. Envio de imagem de comprovante está descontinuado e não deve reaparecer.
- **Painel:** `panel.title`, `panel.description`, `panel.customGif`.
- **Justificativas ligadas ao ponto:** `justifications.reviewChannelId`, `justifications.logChannelId`, `justifications.panelVisual.title`, `description`, `customGif`.
- **Escala/folgas:** `time_off.weekly` e `time_off.dates` (dias da semana e exceções por data/turno).

### Recrutamento V2
- **Estado e fluxo:** `open`, `requireImage`.
- **Destino:** `categoryId`, `reportChannelId`, `announcementChannelId`.
- **Equipe e resultado:** `recruiterRoleId`, `approvedRoleIds`, `removeRoleIds`.
- **Perguntas:** lista ordenada `questions`, máximo de 30.
- A tela web já possui editor próprio para recrutamento V2 e sincroniza pela configuração do servidor.

### Provas
- **Avaliação:** `name`, `description`, `questions` (1–20), `minutes` (1–180), `roles`, `open`.
- **Equipe de correção:** `settings.reviewRoles`.
- **Operação:** tentativas, avaliações, filas e snapshots são dados operacionais; não devem ser misturados com configuração.
- O site usa fila autenticada de operações e snapshots em `nero_exam_jobs` / `nero_exam_snapshots`.

### Metas diárias
- **Participantes e avaliação:** `participantRoles`, `reviewerRoles`.
- **Canais:** `autoLogChannelId`, `resultChannelId`, `reviewChannelId`.
- **Aparência:** `bannerUrl`, `gifUrl`.
- A janela diária é fixa de 00:00 a 00:00 (horário de Brasília); não criar um editor para alterar essa regra.

### Boletins
- **Destinos:** `prisonChannelId`, `vehicleChannelId`.
- **Permissões por tipo:** `prisonRoleId`, `vehicleRoleId`.
- **Operação:** `records`, `nextPrison`, `nextVehicle` são histórico e contadores; não são campos de configuração manual.

### Atendimento
- **Identidade:** `title`, `description`, `rules`, `footer`, `color`, `bannerUrl`, `iconUrl`.
- **Equipe e opções:** `roleIds`, `options[]` (label, value, emoji, description).
- **Comportamento:** `limit`, `deleteDelay`, `mentionStaff`, `allowClaim`, `allowOwnerClose`, `allowTransfer`, `requestRating`, `opening`, `inactivity`.
- **Logs e destino:** `logChannelId`, `categoryId`.
- O bot já possui editor próprio no Discord. A API web atual recebe snapshots de módulos, mas ainda não oferece gravação autenticada de todas essas propriedades.

### Reuniões
- **Painel:** `meetingsV2.panel.channelId` (canal de avisos).
- **Logs:** configuração de logs do módulo.
- **Operação:** reuniões agendadas/em andamento/encerradas, presença, justificativas, roster e auditoria são registros operacionais.
- O bot já tem tela de configuração de canal e atualização de avisos no Discord. Não há, no contrato web atual, endpoint completo de gravação dessa configuração.

### Hierarquia
- **Efetivo e aparência:** `roles`, `managerRoles`, `showEmpty`, `count`, `titleStyle`, `banner`.
- **Publicação e histórico:** `publication`, `history` são estado/histórico do módulo.
- **Proteção:** operações continuam sujeitas às permissões reais do Discord e à posição do cargo do bot; o site não pode conceder permissões além dessas regras.
- O bot possui configuração de canais/permissões e advertências manuais na área de Hierarquia.

### Competição
- **Participação e acesso:** `participantRoleIds` e `settings.roleIds`.
- **Evento:** nome, descrição, critérios, duração/encerramento, pontuação, prêmios e imagens conforme o editor existente do bot.
- **Operação:** pontos, participantes, ranking e `activeId` não são configurações estáticas.

### Boas-vindas e saída
- Para `join` e `leave`: `enabled`, `channelId`, `message`, `title`, `color`, `avatar`, `banner`, `gif`.
- Para entrada: `roleId` (cargo automático).
- Variáveis de mensagem suportadas: `{membro}`, `{nome}`, `{servidor}`, `{total}`.
- O editor web deve respeitar validação HTTPS de GIF, limites de texto e canais/cargos do servidor.

## Contratos e segurança

1. A configuração de presença do site e do bot possui nomes legados diferentes. Manter o adaptador `src/web-config.js` e o schema do bot; não renomear colunas/campos sem migração compatível.
2. `guild_settings` é o registro central de configuração sincronizada; snapshots de módulos e provas permanecem em suas tabelas atuais.
3. `database.json` continua sendo armazenamento operacional local do bot para módulos que ainda não possuem contrato web de escrita.
4. Toda gravação web deve validar sessão, servidor selecionado, permissão real no Discord, IDs de cargo/canal pertencentes ao servidor e revisão/concorrência.
5. Nunca expor tokens, segredos, respostas privadas, anexos de candidatos ou dados operacionais não necessários.
6. Não transformar histórico, contadores, mensagens, IDs de painel ou filas em campos editáveis de configuração.

## Próxima fase técnica necessária

Para oferecer edição web dos módulos Atendimento, Reuniões, Hierarquia, Competição, Metas e Boletins sem depender do painel do Discord, é necessário criar um contrato versionado de configuração por módulo entre Site e Bot, com validação compartilhada, sincronização bidirecional e controle de revisão. Até esse contrato existir, o painel deve mostrar os dados disponíveis e não fingir que um campo foi salvo.
