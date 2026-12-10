/* NERO — navegação contextual completa por sistema. */
(function(){
 'use strict';
 const groups={
  configuracoes:{title:'Configurações gerais',items:[['Configurações','configuracoes']]},
  administracao:{title:'Central do líder',items:[['Central do líder','administracao'],['Central de logs','bot-logs']]},
  bateponto:{title:'Bate-ponto',items:[['Visão geral','bateponto'],['Regras e horas','bot-geral'],['Turnos e cargos','bot-turnos'],['Canais e logs','bot-canais'],['Painel do Discord','bot-painel']]},
  recrutamento:{title:'Recrutamento',items:[['Painel de recrutamento','recrutamento'],['Configurações e perguntas','recruitment-review']]},
  provas:{title:'Provas da Academia',items:[['Gerenciar provas','provas']]},
  metas:{title:'Metas diárias',items:[['Metas e entregas','metas']]},
  boletins:{title:'Boletins',items:[['Registros','boletins'],['Configuração e painel','bot-boletins']]},
  'bot-reunioes':{title:'Reuniões',items:[['Reuniões','bot-reunioes'],['Configuração e publicação','bot-reunioes-config']]},
  'bot-atendimento':{title:'Atendimento',items:[['Tickets','bot-atendimento'],['Configuração e painel','bot-atendimento-config']]},
  justificativas:{title:'Justificativas',items:[['Solicitações','justificativas'],['Configuração','bot-justificativas']]},
  'bot-boasvindas':{title:'Boas-vindas e saída',items:[['Configuração','bot-boasvindas']]},
  'bot-hierarquia':{title:'Hierarquia',items:[['Cargos, gestores e publicação','bot-hierarquia']]},
  'bot-competicoes':{title:'Competições',items:[['Configuração','bot-competicoes']]},
  'bot-relatorios':{title:'Relatórios automáticos',items:[['Relatórios / APF','bot-relatorios']]},
  'bot-alertas':{title:'Avisos e notificações',items:[['Configuração de avisos','bot-alertas']]},
  'bot-logs':{title:'Central de logs',items:[['Logs do bot','bot-logs']]},
  sistemas:{title:'Meus sistemas',items:[['Sistemas conectados','sistemas']]},
  ativos:{title:'Cartões ativos',items:[['Cartões em andamento','ativos']]},
  presenca:{title:'Presença',items:[['Painel de presença','presenca']]},
  ranking:{title:'Ranking',items:[['Classificação','ranking']]},
  relatorios:{title:'Relatórios',items:[['Indicadores e relatórios','relatorios']]},
  servidores:{title:'Servidores',items:[['Trocar ou gerenciar servidor','servidores']]}
 };
 const aliases={
  'bot-geral':'bateponto','bot-turnos':'bateponto','bot-canais':'bateponto','bot-painel':'bateponto',
  'recruitment-review':'recrutamento','bot-boletins':'boletins',
  'bot-reunioes-config':'bot-reunioes','bot-atendimento-config':'bot-atendimento',
  'bot-justificativas':'justificativas'
 };
 const root=document.getElementById('content');
 let current='';
 function active(){
  return document.querySelector('#sidebar .v4-nav button[data-tab].active')?.dataset.tab||'inicio';
 }
 function parent(tab){return aliases[tab]||tab;}
 function draw(){
  if(!root)return;
  const tab=active(),key=parent(tab),group=groups[key];
  root.querySelector(':scope > .nero-system-nav')?.remove();
  if(!group){current='';return;}
  current=key;
  const nav=document.createElement('nav');
  nav.className='nero-system-nav';
  nav.setAttribute('aria-label','Áreas de '+group.title);
  const heading=document.createElement('div');heading.className='nero-system-nav-heading';
  const name=document.createElement('strong');name.textContent=group.title;
  const hint=document.createElement('span');hint.textContent='Atalhos deste sistema';
  heading.append(name,hint);nav.append(heading);
  const links=document.createElement('div');links.className='nero-system-nav-links';
  group.items.forEach(([label,target])=>{
   const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.tab=target;
   if(target===tab)b.classList.add('active');
   b.addEventListener('click',()=>{
    const original=document.querySelector('#sidebar .v4-nav button[data-tab="'+target+'"]');
    if(original)original.click();
   });
   links.append(b);
  });
  nav.append(links);
  const context=root.querySelector(':scope > .nero-page-context');
  if(context)context.after(nav);else root.prepend(nav);
 }
 function boot(){
  draw();
  document.addEventListener('click',e=>{
   if(e.target.closest('#sidebar button[data-tab]'))requestAnimationFrame(draw);
  });
  if(root)new MutationObserver(()=>{
   if(current!==parent(active())||!root.querySelector(':scope > .nero-system-nav'))draw();
  }).observe(root,{childList:true,subtree:false});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();