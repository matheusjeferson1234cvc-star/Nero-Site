/* NERO — navegação contextual por sistema. Só exibe ações do módulo aberto. */
(function(){
 'use strict';
 const groups={
  bateponto:{title:'Bate-ponto',items:[['Visão geral','bateponto'],['Regras e horas','bot-geral'],['Turnos e cargos','bot-turnos'],['Canais e logs','bot-canais'],['Painel do Discord','bot-painel']]},
  recrutamento:{title:'Recrutamento',items:[['Análise de candidatos','recruitment-review']]},
  provas:{title:'Provas da Academia',items:[['Visão geral','provas'],['Configuração das provas','bot-provas']]},
  metas:{title:'Metas diárias',items:[['Metas e entregas','metas']]},
  boletins:{title:'Boletins',items:[['Registros','boletins'],['Configuração e painel','bot-boletins']]},
  'bot-reunioes':{title:'Reuniões',items:[['Reuniões','bot-reunioes'],['Configuração e publicação','bot-reunioes-config']]},
  'bot-atendimento':{title:'Atendimento',items:[['Atendimento','bot-atendimento'],['Configuração e painel','bot-atendimento-config']]},
  justificativas:{title:'Justificativas',items:[['Solicitações','justificativas'],['Configuração','bot-justificativas']]},
  'bot-boasvindas':{title:'Boas-vindas e saída',items:[['Configuração','bot-boasvindas']]},
  'bot-hierarquia':{title:'Hierarquia',items:[['Cargos e publicação','bot-hierarquia']]},
  'bot-competicoes':{title:'Competições',items:[['Configuração','bot-competicoes']]}
 };
 const root=document.getElementById('content');
 let current='';
 function active(){return document.querySelector('#sidebar .v4-nav button[data-tab].active')?.dataset.tab||'inicio'}
 function parent(tab){if(tab==='bot-geral'||tab==='bot-turnos'||tab==='bot-canais'||tab==='bot-painel')return 'bateponto';if(tab==='recruitment-review')return 'recrutamento';if(tab==='bot-provas')return 'provas';if(tab==='bot-boletins')return 'boletins';if(tab==='bot-reunioes-config')return 'bot-reunioes';if(tab==='bot-atendimento-config')return 'bot-atendimento';if(tab==='bot-justificativas')return 'justificativas';return tab}
 function draw(){
  if(!root)return;
  const tab=active(),key=parent(tab),group=groups[key];
  const old=root.querySelector(':scope > .nero-system-nav');if(old)old.remove();
  if(!group){current='';return}
  current=key;
  const nav=document.createElement('nav');nav.className='nero-system-nav';nav.setAttribute('aria-label','Áreas de '+group.title);
  const heading=document.createElement('div');heading.className='nero-system-nav-heading';
  const name=document.createElement('strong');name.textContent=group.title;
  const hint=document.createElement('span');hint.textContent='Áreas deste sistema';heading.append(name,hint);nav.append(heading);
  const links=document.createElement('div');links.className='nero-system-nav-links';
  group.items.forEach(([label,target])=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.dataset.tab=target;if(target===tab)b.classList.add('active');b.addEventListener('click',()=>{const original=document.querySelector('#sidebar .v4-nav button[data-tab="'+target+'"]');if(original)original.click();});links.append(b)});
  nav.append(links);
  const context=root.querySelector(':scope > .nero-page-context');if(context)context.after(nav);else root.prepend(nav);
 }
 function boot(){draw();document.addEventListener('click',e=>{if(e.target.closest('#sidebar button[data-tab]'))requestAnimationFrame(draw)});if(root)new MutationObserver(()=>{if(current!==parent(active())||!root.querySelector(':scope > .nero-system-nav'))draw()}).observe(root,{childList:true,subtree:false});}
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();