/* One hover tooltip for the whole page: shown after the pointer rests for 2 s, hidden by a click. */
(function(){let tip=null,timer=0,x=-1,y=-1,ax=0,ay=0,dead=null,cx=-99,cy=-99;
 function take(e){if(!e.hasAttribute||!e.hasAttribute('title')||e.tagName==='IFRAME')return;const v=e.getAttribute('title');e.removeAttribute('title');e.setAttribute('data-tip',v);
  if(v&&!e.hasAttribute('aria-label'))e.setAttribute(e.textContent.trim()?'aria-description':'aria-label',v)}
 function find(el){let hit=null;for(let e=el;e&&e.nodeType===1;e=e.parentNode){take(e);if(hit)continue;
   const t=e.getAttribute('data-tip')||(e.matches('button,a,summary,[role=button]')&&!/[a-z0-9]{2}/i.test(e.textContent)&&e.getAttribute('aria-label'));if(t)hit={e,t}}return hit}
 const stop=()=>{clearTimeout(timer);timer=0;if(tip)tip.hidden=true};
 function show(){const h=x<0?null:find(document.elementFromPoint(x,y));if(!h){if(tip)tip.hidden=true;return}
  if(!tip){tip=document.createElement('div');tip.setAttribute('role','tooltip');tip.style.cssText='position:fixed;z-index:2147483647;max-width:260px;white-space:pre-line;overflow-wrap:anywhere;padding:6px 10px;border-radius:8px;background:#101828;color:#fff;font:600 12.5px/1.35 sans-serif;pointer-events:none';document.body.appendChild(tip)}
  tip.textContent=h.t;tip.hidden=false;const r=h.e.getBoundingClientRect(),w=tip.offsetWidth,n=tip.offsetHeight;
  tip.style.left=Math.max(6,Math.min(innerWidth-w-6,r.left+r.width/2-w/2))+'px';tip.style.top=Math.max(6,r.bottom+n+8<innerHeight?r.bottom+6:r.top-n-6)+'px'}
 addEventListener('pointermove',e=>{if(e.pointerType==='touch')return;x=e.clientX;y=e.clientY;find(e.target);
  if(Math.hypot(x-cx,y-cy)<6||(dead&&dead.contains(e.target)))return;dead=null;
  if((timer||(tip&&!tip.hidden))&&Math.hypot(x-ax,y-ay)<5)return;
  stop();ax=x;ay=y;timer=setTimeout(()=>{timer=0;show()},2000)},true);
 addEventListener('pointerdown',e=>{stop();cx=e.clientX;cy=e.clientY;dead=e.target.closest('button,a,summary,label,[role=button]')||e.target},true);
 addEventListener('wheel',stop,{capture:true,passive:true});addEventListener('keydown',stop,true);addEventListener('blur',stop);
 document.addEventListener('mouseout',e=>{if(!e.relatedTarget||e.relatedTarget.tagName==='IFRAME'){x=-1;stop()}});
 setInterval(()=>{if(x<0)return;find(document.elementFromPoint(x,y));if(tip&&!tip.hidden)show()},300)})();
