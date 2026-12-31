(function(){
 'use strict';
 const groups=[
  ['Bate-ponto',['Visão geral','bateponto'],['Regras','bot-geral'],['Turnos','bot-turnos'],['Canais','bot-canais'],['Painel','bot-painel'],['Avisos','bot-alertas'],['APF','bot-relatorios']],
  ['Recrutamento',['Visão geral','recrutamento'],['Candidatos','recruitment-review']],
  ['Reuniões',['Histórico','bot-reunioes'],['Canais','bot-reunioes-config'],['Publicação','bot-reunioes-painel']],
  ['Atendimento',['Tickets','bot-atendimento'],['Configuração','bot-atendimento-config']],
  ['Justificativas',['Solicitações','justificativas'],['Configuração','bot-justificativas']],
  ['Boletins',['Registros','boletins'],['Configuração','bot-boletins']]
 ];
 const node=(tag,cls,copy)=>{
  const n=document.createElement(tag);n.className=cls;
  if(copy)n.textContent=copy;
  return n;
 };
 window.NeroNavigation=(tab,info,allowed,open)=>{
  const root=document.getElementById('content');
  root.querySelector(':scope > .nx-path')?.remove();
  root.dataset.screen=tab;
  const group=groups.find(([, ...links])=>links.some(([,id])=>tab===id));
  if(!group&&!tab.startsWith('bot-')&&tab!=='metas')return;
  const nav=node('nav','nx-path');nav.setAttribute('aria-label','Navegação do sistema');
  const [name,...links]=group||[info[tab][0]];
  nav.append(node('strong','',name));
  for(const [label,id] of [['Todos os ajustes','configuracoes'],...links]){
   if(!info[id]||!allowed(id))continue;
   const button=node('button','',label);button.type='button';button.onclick=()=>open(id);
   if(tab===id)button.setAttribute('aria-current','page');
   nav.append(button);
  }
  root.prepend(nav);
 };
 const areas=[
  ['Sistemas',['bot-registro-config','bot-atendimento-config','metas','bot-boasvindas','bot-reunioes-config','bot-reunioes-painel','recrutamento','bot-hierarquia','bot-competicoes','bot-boletins']],
  ['Ponto e presença',['bot-geral','bot-turnos','bot-canais','bot-painel','bot-justificativas','bot-alertas','bot-relatorios','folgas']],
  ['Site e acessos',['permissoes','site-preferencias','servidores','laboratorio']]
 ];
 const normalize=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 window.NeroSettings=(items,allowed,open)=>{
  const catalog=new Map(items.map(item=>[item[0],item]));
  const box=node('section','nx-hub'),header=node('header','nx-head');
  const search=node('input','');search.type='search';search.placeholder='Buscar sistema, canal ou cargo…';
  search.setAttribute('aria-label','Buscar configurações');
  header.append(node('h2','','Configurar bot'),search);box.append(header);
  const entries=[],sections=[];
  for(const [area,ids] of areas){
   const section=node('section','nx-section'),grid=node('div','nx-grid');
   for(const id of ids){
    if(!allowed(id)||!catalog.has(id)||(['recrutamento','metas'].includes(id)&&!allowed('bot-geral')))continue;
    const [,label,hint,icon]=catalog.get(id);
    const button=node('button','nx-card');button.type='button';button.dataset.target=id;
    const text=node('span','nx-copy');text.append(node('strong','',label.split(' · ')[0]),node('small','',hint));
    const badge=node('span','nx-icon');badge.append(svgIcon(icon));
    button.append(badge,text,node('span','nx-arrow','›'));button.onclick=()=>open(id);
    grid.append(button);entries.push([button,normalize([area,label,hint].join(' '))]);
   }
   if(grid.childElementCount){section.append(node('h3','',area),grid);box.append(section);sections.push(section)}
  }
  const empty=node('p','','Nenhum ajuste encontrado. Tente outro nome.');empty.hidden=true;box.append(empty);
  search.oninput=()=>{
   const words=normalize(search.value.trim()).split(/\s+/);
   for(const [button,value] of entries)button.hidden=!words.every(w=>value.includes(w));
   for(const section of sections)section.hidden=!section.querySelector('button:not([hidden])');
   empty.hidden=sections.some(s=>!s.hidden);
  };
  search.onkeydown=e=>{if(e.key==='Enter')box.querySelector('button:not([hidden])')?.click()};
  document.getElementById('rows').append(box);
 };
})();
