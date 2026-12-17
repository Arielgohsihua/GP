/* Ink on document surfaces, in document coordinates (not screen pixels). */
const GPInk=(()=>{
const colors=['#20251f','#b42318','#174db9','#2c7c39','#e9b900'];
const pageScripts=new Set(['ri26-2','ri26-3','ri26-4','dhs26-8','dhs26-9','dhs26-10','cjc26-2','cjc26-3','cjc26-4','tjc26-2','tjc26-3','tjc26-4','tjc24-7','tjc24-8','tjc24-9','ri24promo-2','ri24promo-3','ri24promo-4']);
const cache=new Map(),prefs={};let pdfLoader;
function script(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=rej;document.head.append(s)})}
async function pageImage(sid,page,url,local){
 const key=sid+'-'+page;
 if(!local&&pageScripts.has(key)){if(!window.GP_PAGES?.[key])await script('passages/'+key+'.js');return window.GP_PAGES[key]}
 if(!url)throw Error('No PDF available');
 const k=url+'#'+page;if(cache.has(k))return cache.get(k);
 const promise=(async()=>{if(!pdfLoader)pdfLoader=script('https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js').then(()=>{window.pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'}).catch(e=>{pdfLoader=null;throw e});await pdfLoader;const doc=await window.pdfjsLib.getDocument(url).promise;try{const p=await doc.getPage(page),v=p.getViewport({scale:1.8}),c=document.createElement('canvas');c.width=Math.ceil(v.width);c.height=Math.ceil(v.height);await p.render({canvasContext:c.getContext('2d'),viewport:v}).promise;return {src:c.toDataURL('image/png'),w:c.width,h:c.height}}finally{await doc.destroy()}})();
 cache.set(k,promise);promise.catch(()=>cache.delete(k));return promise
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function clean(v){const out={};if(!v||typeof v!=='object')return out;for(const [k,strokes] of Object.entries(v)){if(!/^(passage|question|question-page|answer):[0-9]+$/.test(k)||!Array.isArray(strokes))continue;out[k]=strokes.slice(0,1500).filter(s=>s&&Array.isArray(s.points)&&s.points.length&&s.points.length<=10000&&['pen','highlight'].includes(s.tool)&&colors.includes(s.color)).map(s=>({tool:s.tool,color:s.color,width:clamp(Number(s.width)||3,1,30),points:s.points.filter(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)).map(p=>[clamp(p[0],0,1000),clamp(p[1],0,5000)])})).filter(s=>s.points.length)}return out}
function distance(p,a,b){let dx=b[0]-a[0],dy=b[1]-a[1],d=dx*dx+dy*dy,t=d?clamp(((p[0]-a[0])*dx+(p[1]-a[1])*dy)/d,0,1):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy)}
function mount(host,{label,key,kind,image,ratio,strokes,save}){
 if(!host?.isConnected)return;
 const h=1000*ratio,pref=prefs[kind]??(prefs[kind]={tool:'read',color:colors[0],zoom:100});
 let list=strokes,active=null,pointer=null,previous=[],dirty=false;
 host.innerHTML='<div class="ink-tools" role="toolbar" aria-label="'+label+' annotation tools"><button data-tool="read" title="Scroll and read">Read</button><button data-tool="pen">Pen</button><button data-tool="highlight">Highlight</button><button data-tool="erase">Eraser</button><label class="ink-color">Colour <select aria-label="Ink colour"><option value="#20251f">Black</option><option value="#b42318">Red</option><option value="#174db9">Blue</option><option value="#2c7c39">Green</option><option value="#e9b900">Yellow</option></select></label><button data-action="undo">Undo</button><button data-action="clear">Clear</button><button data-action="zoom" aria-label="Zoom document">Zoom +</button></div><div class="ink-scroll"><div class="ink-stage" style="aspect-ratio:1000 / '+h+'">'+(image?'<img draggable="false" alt="'+label+'" src="'+image.src+'" width="'+image.w+'" height="'+image.h+'">':'<div class="ink-lined"></div>')+'<svg class="ink-overlay" viewBox="0 0 1000 '+h+'" xmlns="http://www.w3.org/2000/svg" aria-label="Annotation surface"></svg></div></div><div class="ink-help" aria-live="polite"></div>';
 const svg=host.querySelector('svg'),stage=host.querySelector('.ink-stage'),help=host.querySelector('.ink-help'),select=host.querySelector('select');
 function paint(){svg.replaceChildren();for(const s of [...list,...(active?[active]:[])]){if(!s.points.length)continue;const path=document.createElementNS('http://www.w3.org/2000/svg','path');let d='M '+s.points[0].join(' ')+' '+s.points.slice(1).map(p=>'L '+p.join(' ')).join(' ');if(s.points.length===1)d+=' l 0.01 0';for(const [k,v] of Object.entries({d,fill:'none',stroke:s.color,'stroke-width':s.width,'stroke-linecap':'round','stroke-linejoin':'round',opacity:s.tool==='highlight'?'.36':'1'}))path.setAttribute(k,v);svg.append(path)}}
 function mode(){host.querySelectorAll('[data-tool]').forEach(b=>{b.classList.toggle('ink-selected',b.dataset.tool===pref.tool);b.setAttribute('aria-pressed',String(b.dataset.tool===pref.tool))});svg.classList.toggle('ink-drawing',pref.tool!=='read');select.value=pref.color;stage.style.width=pref.zoom+'%';host.querySelector('[data-action=zoom]').textContent=pref.zoom===100?'Zoom +':pref.zoom===150?'Zoom ++':'Fit';help.textContent=pref.tool==='read'?'Read / scroll normally. Select Pen or Highlight to annotate.':'Draw with a pen, mouse or finger. Select Read to scroll.'}
 function checkpoint(){previous.push(list.slice());if(previous.length>30)previous.shift()}
 function commit(){save(list);paint()}
 function pos(e){const r=svg.getBoundingClientRect();return [Math.round(clamp((e.clientX-r.left)/r.width*1000,0,1000)*10)/10,Math.round(clamp((e.clientY-r.top)/r.height*h,0,h)*10)/10]}
 function erase(p){const next=list.filter(s=>!s.points.some((a,i)=>distance(p,a,s.points[i+1]||a)<=Math.max(18,s.width/2+9)));if(next.length!==list.length){list=next;dirty=true;paint()}}
 host.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{pref.tool=b.dataset.tool;if(pref.tool==='highlight'&&pref.color===colors[0])pref.color=colors[4];if(pref.tool==='pen'&&pref.color===colors[4])pref.color=colors[0];mode()});select.onchange=()=>{pref.color=select.value};host.querySelector('[data-action=undo]').onclick=()=>{if(previous.length){list=previous.pop();commit()}else if(list.length){list=list.slice(0,-1);commit()}};host.querySelector('[data-action=clear]').onclick=()=>{if(list.length&&confirm('Clear the annotations on this surface only?')){checkpoint();list=[];commit()}};host.querySelector('[data-action=zoom]').onclick=()=>{pref.zoom=pref.zoom===100?150:pref.zoom===150?200:100;mode()};
 svg.onpointerdown=e=>{if(pref.tool==='read'||pointer!==null||e.button>0)return;e.preventDefault();pointer=e.pointerId;svg.setPointerCapture(pointer);checkpoint();dirty=false;const p=pos(e);if(pref.tool==='erase')erase(p);else{active={tool:pref.tool,color:pref.color,width:pref.tool==='highlight'?22:3.5,points:[p]};paint()}};
 svg.onpointermove=e=>{if(pointer!==e.pointerId)return;e.preventDefault();const events=e.getCoalescedEvents?.();for(const ev of events?.length?events:[e]){const p=pos(ev);if(active){let last=active.points.at(-1);if(active.points.length<10000&&Math.hypot(last[0]-p[0],last[1]-p[1])>0.8)active.points.push(p)}else if(pref.tool==='erase')erase(p)}if(active)paint()};
 function finish(e){if(pointer!==e.pointerId)return;pointer=null;if(active){list=[...list,active];active=null;dirty=true}if(dirty)commit();else previous.pop()}
 svg.onpointerup=finish;svg.onpointercancel=finish;svg.onlostpointercapture=finish;mode();paint()
}
return {mount,pageImage,clean}
})();
