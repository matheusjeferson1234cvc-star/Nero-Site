(()=>{'use strict';
const start=()=>{if(document.body.classList.contains('logged-in'))return;
 const sections=[...document.querySelectorAll('.public-home-sections>section')];
 sections.forEach((section,i)=>{const heading=section.querySelector('.public-section-heading,.public-benefits-copy,.org-copy,.public-final-cta');if(heading)heading.classList.add('nero-reveal',i%2?'nero-reveal-right':'nero-reveal-left');
  const cards=section.querySelectorAll('.public-system-card,.public-stats-row>div,.public-benefits-list>div,.public-person-card,.public-feedback-card');cards.forEach((card,n)=>{card.classList.add('nero-reveal','nero-reveal-scale');card.style.setProperty('--reveal-delay',Math.min(n*85,425)+'ms')});
  if(section.classList.contains('public-organizations-section'))section.querySelector('.org-visual')?.classList.add('nero-reveal','nero-reveal-left');
  if(section.classList.contains('public-intro-section'))section.querySelector('.public-stats-row')?.classList.add('nero-reveal','nero-reveal-scale');
  if(section.classList.contains('public-community-note'))section.classList.add('nero-reveal');
  if(section.classList.contains('public-final-cta'))section.classList.add('nero-reveal','nero-reveal-scale');
 });
 const targets=document.querySelectorAll('.nero-reveal');
 if(!('IntersectionObserver'in window)||matchMedia('(prefers-reduced-motion: reduce)').matches){targets.forEach(x=>x.classList.add('is-visible'));return}
 const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('is-visible');observer.unobserve(entry.target)}}),{threshold:.12,rootMargin:'0px 0px -45px 0px'});
 targets.forEach(x=>observer.observe(x));
};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();