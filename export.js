/* Standalone PDF export: local raster pages, no upload or third-party PDF writer. */
const GPExport=(()=>{
 const W=1240,H=1754,M=76,CW=W-2*M,BOTTOM=H-82,enc=new TextEncoder();
 const ratio=(s,q)=>q===s.aq?1.8:q===s.summary?1.05:.45;
 function canvas(w=W,h=H){const c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);return c}
 function image(src){return new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=src})}
 function strokes(ctx,list,x,y,width){ctx.save();ctx.translate(x,y);ctx.scale(width/1000,width/1000);for(const s of list||[]){if(!s.points?.length)continue;ctx.beginPath();ctx.lineCap='round';ctx.lineJoin='round';ctx.globalAlpha=s.tool==='highlight'?.36:1;ctx.strokeStyle=s.color;ctx.lineWidth=s.width;ctx.moveTo(...s.points[0]);for(const p of s.points.slice(1))ctx.lineTo(...p);if(s.points.length===1)ctx.lineTo(s.points[0][0]+.01,s.points[0][1]);ctx.stroke()}ctx.restore()}
 function pdfBytes(jpegs,w=W,h=H){const parts=[],offsets=[0];let offset=0;const write=v=>{const bytes=typeof v==='string'?enc.encode(v):v;parts.push(bytes);offset+=bytes.length};const obj=(id,body)=>{offsets[id]=offset;write(id+' 0 obj\n');write(body);write('\nendobj\n')};write('%PDF-1.4\n% INK\n');obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Count '+jpegs.length+' /Kids ['+jpegs.map((_,i)=>(3+3*i)+' 0 R').join(' ')+'] >>');
 jpegs.forEach((jpg,i)=>{const p=3+3*i,stream='q\n595.276 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';obj(p,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.276 841.89] /Resources << /XObject << /Im0 '+(p+1)+' 0 R >> >> /Contents '+(p+2)+' 0 R >>');offsets[p+1]=offset;write((p+1)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpg.length+' >>\nstream\n');write(jpg);write('\nendstream\nendobj\n');obj(p+2,'<< /Length '+enc.encode(stream).length+' >>\nstream\n'+stream+'endstream')});
 const xref=offset;write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');for(let i=1;i<offsets.length;i++)write(String(offsets[i]).padStart(10,'0')+' 00000 n \n');write('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');return new Blob(parts,{type:'application/pdf'})}
 async function jpeg(c){const b=await new Promise((resolve,reject)=>c.toBlob(v=>v?resolve(v):reject(Error('Could not render PDF page')),'image/jpeg',.93));return new Uint8Array(await b.arrayBuffer())}
 function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
 function title(ctx,text,x,y,max=CW,font=30){ctx.fillStyle='#20251f';ctx.font='bold '+font+'px Arial,sans-serif';ctx.fillText(text,x,y,max)}
 function wrap(ctx,text,w){const lines=[];for(const para of String(text||'').split('\n')){if(!para){lines.push('');continue}let line='';for(const word of para.split(/\s+/)){if(line&&ctx.measureText(line+' '+word).width>w){lines.push(line);line=word}else line+=(line?' ':'')+word;while(ctx.measureText(line).width>w&&line.length>1){let n=line.length-1;while(n>1&&ctx.measureText(line.slice(0,n)).width>w)n--;lines.push(line.slice(0,n));line=line.slice(n)}}lines.push(line)}return lines}
 function name(s,type){return 'INK-'+s.id+'-'+type+'.pdf'}
 async function worksheet(s,record,lookup,status){const ink=record.ink||{},answers=record.answers||{},pages=[],missing=[];let c,ctx,y;
 function newPage(){c=canvas();ctx=c.getContext('2d');title(ctx,'INK  |  '+s.school+' · '+s.year,M,59,CW,30);ctx.font='22px Arial';ctx.fillStyle='#52604c';ctx.fillText(s.topic+' — '+record.name,M,94,CW);ctx.strokeStyle='#a6b486';ctx.beginPath();ctx.moveTo(M,112);ctx.lineTo(W-M,112);ctx.stroke();y=139;pages.push(c)}
 function ensure(h){if(!c||y+h>BOTTOM)newPage()}
 function lineText(text,bold=false){ctx.font=(bold?'bold ':'')+'25px Arial';const lines=wrap(ctx,text,CW);for(const line of lines){ensure(35);ctx.font=(bold?'bold ':'')+'25px Arial';ctx.fillStyle='#20251f';ctx.fillText(line,M,y+25);y+=35}}
 function drawSegment(src,w,h,label){let sy=0;while(sy<h){if(y+70>BOTTOM)newPage();let take=Math.min(h-sy,BOTTOM-y);if(take<60&&h-sy>take){newPage();take=Math.min(h-sy,BOTTOM-y)}ctx.drawImage(src,0,sy,w,take,M,y,CW,take);y+=take;sy+=take;if(sy<h){newPage();title(ctx,label+' (continued)',M,y+25,CW,27);y+=40}}}
 newPage();
 for(let i=1;i<=s.qp.length;i++){
  status?.('Preparing question '+i+' of '+s.qp.length+'…');
  let a=answers[i]||{},crop=window.GP_CROPS?.[s.id]?.[i-1],pic=crop,full=false;
  if(!pic){try{pic=await lookup('questions',s.qp[i-1]);full=true}catch{missing.push('Q'+(s.nums?.[i-1]??i));}}
  const heading='Q'+(s.nums?.[i-1]??i)+'  '+s.labels[i-1]+(crop?'  ['+crop.marks+' marks]':'');
  const h=pic?Math.round(CW*pic.h/pic.w):0,answerH=Math.round(CW*ratio(s,i));
  // Keep compact questions together wherever possible; long responses split over pages.
  ensure(Math.min(BOTTOM-139,58+(full?0:h)+Math.min(answerH,490)));
  title(ctx,heading,M,y+28,CW,30);y+=46;
  if(pic){const im=await image(pic.src),picCanvas=canvas(CW,h),pctx=picCanvas.getContext('2d');pctx.drawImage(im,0,0,CW,h);strokes(pctx,ink[(full?'question-page':'question')+':'+i],0,0,CW);if(full){lineText('Original question booklet page '+s.qp[i-1]);}drawSegment(picCanvas,CW,h,heading);y+=13}
  else{lineText('Original question text unavailable. Refer to source PDF page '+s.qp[i-1]+'.');y+=6}
  const hw=canvas(CW,answerH),hctx=hw.getContext('2d');
  hctx.strokeStyle='#d8dfd3';hctx.lineWidth=1.4;for(let row=CW*.055;row<answerH;row+=CW*.055){hctx.beginPath();hctx.moveTo(0,row);hctx.lineTo(CW,row);hctx.stroke()}strokes(hctx,ink['answer:'+i],0,0,CW);
  drawSegment(hw,CW,answerH,heading);y+=12;
  if(a.answer){lineText('Typed response:',true);lineText(a.answer)}if(a.comment){lineText('Tutor comments:',true);lineText(a.comment)}if(a.mark)lineText('Marks: '+a.mark,true);y+=32;
 }
 if(missing.length&&!confirm('The original question text could not be loaded for '+missing.join(', ')+'. Your handwritten and typed responses are included. Download anyway?'))return false;
 const bytes=[];for(let i=0;i<pages.length;i++){const pctx=pages[i].getContext('2d');pctx.font='20px Arial';pctx.fillStyle='#52604c';pctx.fillText('Page '+(i+1)+' of '+pages.length,M,H-33);bytes.push(await jpeg(pages[i]))}download(pdfBytes(bytes),name(s,'completed-worksheet'));return true
 }
 async function passages(s,record,lookup,status){const ink=record.ink||{},bytes=[],missing=[];for(let i=0;i<s.p.length;i++){const n=s.p[i];status?.('Preparing passage page '+(i+1)+' of '+s.p.length+'…');try{const data=await lookup('insert',n),im=await image(data.src),c=canvas(),ctx=c.getContext('2d'),width=Math.min(W-40,(H-72)*data.w/data.h),height=width*data.h/data.w,x=(W-width)/2,y=(H-height)/2;ctx.drawImage(im,x,y,width,height);strokes(ctx,ink['passage:'+n],x,y,width);bytes.push(await jpeg(c))}catch{missing.push(n)}}if(!bytes.length)throw Error('No passage pages could be loaded. Open the paper and load its original passage PDF first.');if(missing.length&&!confirm('Passage PDF pages '+missing.join(', ')+' could not be loaded. Download the available pages only?'))return false;download(pdfBytes(bytes),name(s,'annotated-passages'));return true}
 return {worksheet,passages,pdfBytes,ratio}
})();
