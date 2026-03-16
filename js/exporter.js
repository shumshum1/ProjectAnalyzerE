// ====== js/exporter.js ======

const ACOL = { extends:'#e53e3e', implements:'#3182ce', has:'#38a169', uses:'#805ad5' };

export function generateHTMLExport(exportMode, projectName, classes, rels, nodes, imgData) {
  const date=new Date().toLocaleDateString('en-US');
  let bodyContent='';
  let extraScript='';

  if(exportMode==='diagram'){
    bodyContent=`
      <div class="toolbar">
        <span class="logo">🗺️ Class Diagram</span>
        <span class="meta">${projectName} · ${date} · ${classes.length} Classes · ${rels.length} Relations</span>
        <div class="legend">
          ${Object.entries({extends:'Extends',implements:'Implements',has:'Has',uses:'Uses'})
            .map(([k,v])=>`<span style="color:${ACOL[k]}">■ ${v}</span>`).join('')}
        </div>
        <div class="zoom-btns">
          <button onclick="z(1.2)">+</button>
          <button onclick="z(0.83)">−</button>
          <button onclick="reset()">⌂</button>
        </div>
      </div>
      <div class="canvas-wrap" id="wrap">
      <div class="copyright">© All rights reserved to Shmuel Buchnick | shmuel1.618@gmail.com</div>
        <img id="img" src="${imgData}" draggable="false">
      </div>`;
      
    extraScript=`
      let sc=1,ox=0,oy=0,pan=false,ds={x:0,y:0},ps={x:0,y:0};
      const img=document.getElementById('img');
      const wrap=document.getElementById('wrap');
      function applyT(){img.style.transform='translate('+ox+'px,'+oy+'px) scale('+sc+')';}
      function z(f){sc=Math.min(Math.max(sc*f,0.05),8);applyT();}
      function reset(){
        const r=wrap.getBoundingClientRect();
        sc=Math.min(r.width/img.naturalWidth,r.height/img.naturalHeight,1);
        ox=(r.width-img.naturalWidth*sc)/2; oy=(r.height-img.naturalHeight*sc)/2; applyT();
      }
      wrap.addEventListener('mousedown',e=>{pan=true;ds={x:e.clientX,y:e.clientY};ps={x:ox,y:oy};});
      window.addEventListener('mousemove',e=>{if(pan){ox=ps.x+(e.clientX-ds.x);oy=ps.y+(e.clientY-ds.y);applyT();}});
      window.addEventListener('mouseup',()=>pan=false);
      wrap.addEventListener('wheel',e=>{e.preventDefault();z(e.deltaY<0?1.1:0.91);},{passive:false});
      window.addEventListener('load',reset);`;
      
  } else {
    const relJSON=JSON.stringify(rels);
    const nodesJSON=JSON.stringify(nodes);
    
    bodyContent=`
      <div class="toolbar">
        <span class="logo">⚡ Interactive Flowchart</span>
        <span class="meta">${projectName} · ${date}</span>
        <span class="hint">Click a box to expand, click again for internal flow</span>
        <div class="zoom-btns" style="margin-right:auto; display:flex; gap:4px;">
          <button onclick="zb(1.2)">+</button>
          <button onclick="zb(0.83)">−</button>
          <button onclick="rv()" title="Reset">⌂</button>
        </div>
      </div>
      <div class="canvas-wrap" id="wrap">
            <div class="copyright">© All rights reserved to Shmuel Buchnick | shmuel1.618@gmail.com</div>
        <canvas id="cv"></canvas>
        <div class="atip" id="atip"></div>
        <div class="modal-overlay" id="methodModal">
          <div class="modal-box">
            <div class="modal-header">
              <h2 id="mmTitle" style="font-size:1rem;margin:0;">Internal Flow</h2>
              <button class="modal-close" onclick="closeMethodModal()">✕</button>
            </div>
            <div class="modal-body" id="mmBody"><canvas id="mcv"></canvas></div>
          </div>
        </div>
      </div>`;
      
    extraScript=`
      const CW=300, HEADER_H=58, ROW_H=20, SEC_T=17, PADV=8, PADH=14, TEXT_INDENT=18;
      const ACOL={extends:'#e53e3e',implements:'#3182ce',has:'#38a169',uses:'#805ad5'};
      const CCOL={
        class:    {h:'#c6f6d5',dk:'#276749',bd:'#68d391',tx:'#1a4731'},
        interface:{h:'#bee3f8',dk:'#2a4365',bd:'#63b3ed',tx:'#1a365d'},
        abstract: {h:'#feebc8',dk:'#7b341e',bd:'#f6ad55',tx:'#652b19'},
        enum:     {h:'#e9d8fd',dk:'#44337a',bd:'#b794f4',tx:'#322659'},
      };
      
      let nodes = ${nodesJSON}; let rels = ${relJSON};
      let sc=1, px=0, py=0, pan=false, ds={x:0,y:0}, ps={x:0,y:0}, moved=false;
      let selNode=null, hNode=null, hRel=null, hItem=null;
      let mNodes=[], mRels=[], msc=1, mpx=0, mpy=0, mPan=false, mds={x:0,y:0}, mps={x:0,y:0};

      const cv = document.getElementById('cv'); const wrap = document.getElementById('wrap'); const mcv = document.getElementById('mcv');
      function sizeCV(){ cv.width = wrap.clientWidth; cv.height = wrap.clientHeight; }
      window.addEventListener('resize', ()=>{ sizeCV(); rv(); if(mNodes.length) sizeMCV(); });

      function getCurH(n){ return (n !== selNode) ? n.colH : n.h; }
      function rv(){
        if(!nodes.length)return;
        const minX=Math.min(...nodes.map(n=>n.x))-80, maxX=Math.max(...nodes.map(n=>n.x+n.w))+80;
        const minY=Math.min(...nodes.map(n=>n.y))-80, maxY=Math.max(...nodes.map(n=>n.y+getCurH(n)))+80;
        const tw=maxX-minX, th=maxY-minY;
        sc=Math.min(cv.width/tw, cv.height/th, 0.95); px=(cv.width-tw*sc)/2 - minX*sc; py=(cv.height-th*sc)/2 - minY*sc;
        draw();
      }

      function zb(f){ za(f, cv.width/2, cv.height/2); }
      function za(f,cx,cy){ const wx=(cx-px)/sc, wy=(cy-py)/sc; sc=Math.min(Math.max(sc*f, 0.08), 4); px=cx-wx*sc; py=cy-wy*sc; draw(); }

      function findItemAt(node, wy){
         const cls=node.cls; let cy = node.y + HEADER_H;
         if(cls.par.length) cy+=14; cy+=PADV;
         if(cls.fields.length){ cy+=SEC_T; if(wy>=cy && wy<=cy+cls.fields.length*ROW_H){ return cls.fields[Math.floor((wy-cy)/ROW_H)]; } cy+=cls.fields.length*ROW_H+PADV; }
         if(cls.methods.length){ cy+=SEC_T; if(wy>=cy && wy<=cy+cls.methods.length*ROW_H){ return cls.methods[Math.floor((wy-cy)/ROW_H)]; } }
         return null;
      }

      cv.addEventListener('mousedown',e=>{pan=true;moved=false;ds={x:e.clientX,y:e.clientY};ps={x:px,y:py};});
      window.addEventListener('mousemove',e=>{
        if (document.getElementById('methodModal') && document.getElementById('methodModal').style.display === 'flex') return;
        if(pan){const dx=e.clientX-ds.x,dy=e.clientY-ds.y;if(Math.abs(dx)+Math.abs(dy)>3){moved=true;px=ps.x+dx;py=ps.y+dy;draw();}return;}
        const r=cv.getBoundingClientRect(),wx=(e.clientX-r.left-px)/sc,wy=(e.clientY-r.top-py)/sc;
        const hn=nodes.find(n=>wx>=n.x&&wx<=n.x+n.w&&wy>=n.y&&wy<=n.y+getCurH(n))||null;
        let hi=null, hr=null;
        if(hn && hn===selNode){ hi=findItemAt(hn,wy); }
        if(!hn){ hr=findRel(wx,wy); }
        if(hn!==hNode || hi!==hItem || hr!==hRel){ hNode=hn; hItem=hi; hRel=hr; cv.style.cursor=hn||hr?'pointer':'grab'; draw(); }
        if(hr){ const kh={extends:'Extends',implements:'Implements',has:'Has',uses:'Uses'}[hr.kind]; showTip(e.clientX,e.clientY,{title:hr.from+' &rarr; '+hr.to, subtitle:kh, body:hr.label}); }
        else if(hi){ showTip(e.clientX,e.clientY,{title:hi.n, subtitle: hi.t ? 'Field: '+hi.t : 'Method: '+(hi.ctor?'Constructor':''), body: hi.comment}); }
        else { hideTip(); }
      });

      window.addEventListener('mouseup',e=>{
        if(!pan)return; pan=false;
        if(!moved){
          const r=cv.getBoundingClientRect(),wx=(e.clientX-r.left-px)/sc,wy=(e.clientY-r.top-py)/sc;
          const hn=nodes.find(n=>wx>=n.x&&wx<=n.x+n.w&&wy>=n.y&&wy<=n.y+getCurH(n))||null;
          if(hn) { if(selNode === hn) { openMethodModal(hn.cls); } else { selNode = hn; draw(); }
          } else if(!findRel(wx,wy)){ selNode=null; draw(); }
        }
      });
      cv.addEventListener('wheel',e=>{e.preventDefault();const r=cv.getBoundingClientRect();za(e.deltaY<0?1.1:0.91,e.clientX-r.left,e.clientY-r.top);},{passive:false});

      function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.arcTo(x+w,y,x+w,y+r,r);ctx.lineTo(x+w,y+h-r);ctx.arcTo(x+w,y+h,x+w-r,y+h,r);ctx.lineTo(x+r,y+h);ctx.arcTo(x,y+h,x,y+h-r,r);ctx.lineTo(x,y+r);ctx.arcTo(x,y,x+r,y,r);ctx.closePath();}
      function rrT(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.lineTo(x+w-r,y);ctx.arcTo(x+w,y,x+w,y+r,r);ctx.lineTo(x+w,y+h);ctx.lineTo(x,y+h);ctx.lineTo(x,y+r);ctx.arcTo(x,y,x+r,y,r);ctx.closePath();}
      function trunc(ctx,txt,maxW){if(ctx.measureText(txt).width<=maxW)return txt;while(txt.length>1&&ctx.measureText(txt+'…').width>maxW)txt=txt.slice(0,-1);return txt+'…';}
      function related(a,b){return rels.some(r=>(r.from===a&&r.to===b)||(r.from===b&&r.to===a));}

      function drawGrid(ctx, w, h, _px, _py, _sc) {
        ctx.save();ctx.strokeStyle='#e8edf2';ctx.lineWidth=1;
        const gs=40*_sc,ox=((_px%gs)+gs)%gs,oy=((_py%gs)+gs)%gs;
        for(let x=ox;x<w;x+=gs){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
        for(let y=oy;y<h;y+=gs){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
        ctx.restore();
      }

      function edgePt(n,tx,ty,isModal=false){
        const h = isModal ? n.h : getCurH(n); const cx=n.x+n.w/2,cy=n.y+h/2,dx=tx-cx,dy=ty-cy;
        if(!dx&&!dy)return{x:cx,y:cy}; const t=Math.min(Math.abs(n.w/2/(dx||1e-9)),Math.abs(h/2/(dy||1e-9))); return{x:cx+dx*t,y:cy+dy*t};
      }
      function relMP(rel){
        const fn=nodes.find(n=>n.cls.name===rel.from),tn=nodes.find(n=>n.cls.name===rel.to); if(!fn||!tn)return null;
        const fH=getCurH(fn), tH=getCurH(tn); const fp=edgePt(fn,tn.x+tn.w/2,tn.y+tH/2),tp=edgePt(tn,fn.x+fn.w/2,fn.y+fH/2);
        const cx=(fp.x+tp.x)/2-(tp.y-fp.y)*.15,cy=(fp.y+tp.y)/2+(tp.x-fp.x)*.15; return{fp,tp,cx,cy};
      }

      function draw(){
        const ctx=cv.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0,0,cv.width,cv.height); drawGrid(ctx, cv.width, cv.height, px, py, sc);
        ctx.save();ctx.translate(px,py);ctx.scale(sc,sc);
        nodes.forEach(n=>{ if(n!==selNode){ drawCard(ctx,n,false,n===hNode,selNode&&!related(selNode.cls.name,n.cls.name)); } }); 
        drawArrows(ctx); 
        if(selNode){ drawCard(ctx,selNode,true,selNode===hNode,false); }
        ctx.restore();
      }

      function drawArrows(ctx){
        rels.forEach(rel=>{
          if(selNode&&rel.from!==selNode.cls.name&&rel.to!==selNode.cls.name)return;
          const mp=relMP(rel);if(!mp)return;
          const col=ACOL[rel.kind],isH=rel===hRel; ctx.save();
          ctx.shadowColor='rgba(0,0,0,0.4)'; ctx.shadowBlur=3; 
          ctx.strokeStyle=col;ctx.fillStyle=col; ctx.lineWidth=isH?3:1.8;
          if(rel.kind==='uses'||rel.kind==='implements')ctx.setLineDash([5,4]);else ctx.setLineDash([]);
          ctx.beginPath();ctx.moveTo(mp.fp.x,mp.fp.y);ctx.quadraticCurveTo(mp.cx,mp.cy,mp.tp.x,mp.tp.y);ctx.stroke(); ctx.setLineDash([]);
          const ang=Math.atan2(mp.tp.y-mp.cy,mp.tp.x-mp.cx),sz=10;
          if(rel.kind==='extends'||rel.kind==='implements'){ ctx.beginPath();ctx.moveTo(mp.tp.x,mp.tp.y);ctx.lineTo(mp.tp.x-sz*Math.cos(ang-.4),mp.tp.y-sz*Math.sin(ang-.4));ctx.lineTo(mp.tp.x-sz*Math.cos(ang+.4),mp.tp.y-sz*Math.sin(ang+.4));ctx.closePath();ctx.fillStyle='white';ctx.fill();ctx.strokeStyle=col;ctx.lineWidth=1.5;ctx.stroke();
          } else { ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(mp.tp.x,mp.tp.y);ctx.lineTo(mp.tp.x-sz*Math.cos(ang-.35),mp.tp.y-sz*Math.sin(ang-.35));ctx.lineTo(mp.tp.x-sz*Math.cos(ang+.35),mp.tp.y-sz*Math.sin(ang+.35));ctx.closePath();ctx.fill(); }
          if(isH||selNode){ const lx=(mp.fp.x+mp.cx)/2, ly=(mp.fp.y+mp.cy)/2; ctx.font='9px Segoe UI';ctx.fillStyle=col;ctx.fillText(rel.label,lx,ly-4); } ctx.restore();
        });
      }

      function drawCard(ctx,n,sel,hov,dim){
        const expand = sel, {cls,x,y,w}=n, col=CCOL[cls.type]||CCOL.class; const h = expand ? n.h : n.colH;
        ctx.save(); ctx.direction='ltr'; if(dim)ctx.globalAlpha=.18;
        ctx.shadowColor='rgba(0,0,0,.1)';ctx.shadowBlur=sel?18:7;ctx.shadowOffsetY=sel?5:2; rr(ctx,x,y,w,h,11);ctx.fillStyle='white';ctx.fill(); ctx.shadowBlur=0;ctx.shadowOffsetY=0; 
        ctx.strokeStyle=sel?col.dk:hov?col.bd:col.bd+'99';ctx.lineWidth=sel?2.5:hov?2:1.5;ctx.stroke();
        if(expand || cls.par.length){ rrT(ctx,x,y,w,HEADER_H,11);ctx.fillStyle=col.h;ctx.fill(); } else { rr(ctx,x,y,w,h,11);ctx.fillStyle=col.h;ctx.fill(); }
        ctx.font='italic 9px Segoe UI';ctx.fillStyle=col.dk+'bb'; ctx.fillText({class:'class',interface:'«interface»',abstract:'«abstract»',enum:'«enum»'}[cls.type]||'',x+PADH,y+15);
        ctx.font='bold 14px Segoe UI';ctx.fillStyle=col.tx; ctx.fillText(trunc(ctx,cls.name,w-PADH*2),x+PADH,y+36);
        let cy=y+HEADER_H; if(cls.par.length){ ctx.font='9px Segoe UI';ctx.fillStyle=col.dk; ctx.fillText(trunc(ctx,'▲ '+cls.par.slice(0,2).join(', '),w-PADH*2),x+PADH,cy+12); cy+=14; } cy+=PADV;
        if (expand) {
          function section(label,rows,drawFn){ ctx.strokeStyle='#e2e8f0';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,cy);ctx.lineTo(x+w,cy);ctx.stroke(); ctx.font='bold 8px Segoe UI';ctx.fillStyle='#a0aec0';ctx.fillText(label,x+PADH,cy+11);cy+=SEC_T; rows.forEach(row=>{drawFn(row,cy);cy+=ROW_H;}); cy+=PADV; } 
          if(cls.fields.length) section('FIELDS',cls.fields,(f,ry)=>{ if(f===hItem) { ctx.fillStyle='#edf2f7'; ctx.fillRect(x+1,ry,w-2,ROW_H); } const vc={'+':'#38a169','-':'#e53e3e','#':'#d69e2e'}[f.v]||'#4a5568'; ctx.font='bold 11px Courier New';ctx.fillStyle=vc;ctx.fillText(f.v,x+PADH,ry+14); ctx.font='11px Courier New';ctx.fillStyle='#2d3748';ctx.fillText(trunc(ctx,f.n+': '+f.t,w-PADH-TEXT_INDENT-PADH),x+PADH+TEXT_INDENT,ry+14); }); 
          if(cls.methods.length) section('METHODS',cls.methods,(m,ry)=>{ if(m===hItem) { ctx.fillStyle='#edf2f7'; ctx.fillRect(x+1,ry,w-2,ROW_H); } const vc={'+':'#38a169','-':'#e53e3e','#':'#d69e2e'}[m.v]||'#4a5568'; ctx.font='bold 11px Courier New';ctx.fillStyle=vc;ctx.fillText(m.v,x+PADH,ry+14); ctx.font='11px Courier New';ctx.fillStyle=m.ctor?'#805ad5':'#2d3748';ctx.fillText(trunc(ctx,m.n+'('+m.p+')'+(m.ret?': '+m.ret:''),w-PADH-TEXT_INDENT-PADH),x+PADH+TEXT_INDENT,ry+14); });
        }
        if(sel){ ctx.font='bold 10px Segoe UI'; ctx.fillStyle='#3182ce'; ctx.textAlign='center'; ctx.fillText('Click again for internal flow', x+w/2, y+h-10); ctx.textAlign='left'; } ctx.restore();
      }

      function showTip(mx,my,content){
        const t=document.getElementById('atip'); t.innerHTML='<b>'+content.title+'</b><i>'+content.subtitle+'</i>';
        if(content.body){ const b=document.createElement('div'); b.className='atip-comment'; b.textContent=content.body; t.appendChild(b); }
        t.style.display='block';t.style.left=(mx+12)+'px';t.style.top=(my-8)+'px';
      }
      function hideTip(){document.getElementById('atip').style.display='none';}
      
      function openMethodModal(cls) {
         if(!cls.methods.length) return;
         hideTip(); document.getElementById('mmTitle').textContent = 'Internal Flow: ' + cls.name; document.getElementById('methodModal').style.display = 'flex';
         const mw = 220, mh = 40;
         mNodes = cls.methods.map((m, i) => {
            let ring = 0, passed = 0, cap = 8; while (i >= passed + cap) { passed += cap; ring++; cap += 6; }
            const indexInRing = i - passed, totalInRing = Math.min(cap, cls.methods.length - passed);
            const rRatio = 1 + ring * 1.1, rx = 350 * rRatio, ry = 200 * rRatio;
            const angle = (indexInRing / totalInRing) * Math.PI * 2 - Math.PI / 2;
            return { m: m, x: rx*Math.cos(angle) - mw/2, y: ry*Math.sin(angle) - mh/2, w: mw, h: mh };
         });
         mRels = cls.internalCalls || []; sizeMCV();
         const minX=Math.min(...mNodes.map(n=>n.x))-60, maxX=Math.max(...mNodes.map(n=>n.x+n.w))+60;
         const minY=Math.min(...mNodes.map(n=>n.y))-60, maxY=Math.max(...mNodes.map(n=>n.y+n.h))+60;
         const tw=maxX-minX, th=maxY-minY;
         msc=Math.min(mcv.width/tw, mcv.height/th, 1); mpx=(mcv.width-tw*msc)/2 - minX*msc; mpy=(mcv.height-th*msc)/2 - minY*msc; drawMethodCanvas();
      }
      function closeMethodModal() { document.getElementById('methodModal').style.display = 'none'; hideTip(); }
      window.closeMethodModal = closeMethodModal;
      function sizeMCV() { mcv.width = document.getElementById('mmBody').clientWidth; mcv.height = document.getElementById('mmBody').clientHeight; }
      
      mcv.addEventListener('mousedown',e=>{mPan=true;mds={x:e.clientX,y:e.clientY};mps={x:mpx,y:mpy};});
      mcv.addEventListener('mousemove',e=>{
         if(mPan){ mpx=mps.x+(e.clientX-mds.x);mpy=mps.y+(e.clientY-mds.y);drawMethodCanvas(); return; }
         const r=mcv.getBoundingClientRect(), wx=(e.clientX-r.left-mpx)/msc, wy=(e.clientY-r.top-mpy)/msc;
         const hn = mNodes.find(n => wx>=n.x && wx<=n.x+n.w && wy>=n.y && wy<=n.y+n.h) || null;
         if(hn) { mcv.style.cursor = 'pointer'; showTip(e.clientX, e.clientY, {title: hn.m.n, subtitle: 'Method', body: hn.m.comment});
         } else { mcv.style.cursor = 'grab'; hideTip(); }
      });
      window.addEventListener('mouseup',()=>{mPan=false;});
      mcv.addEventListener('wheel',e=>{e.preventDefault();const r=mcv.getBoundingClientRect();const f=e.deltaY<0?1.1:.91,wx=(e.clientX-r.left-mpx)/msc,wy=(e.clientY-r.top-mpy)/msc;msc=Math.min(Math.max(msc*f,.1),4);mpx=e.clientX-r.left-wx*msc;mpy=e.clientY-r.top-wy*msc;drawMethodCanvas();},{passive:false});

      function drawMethodCanvas() {
         const ctx = mcv.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0,0,mcv.width,mcv.height); drawGrid(ctx, mcv.width, mcv.height, mpx, mpy, msc);
         ctx.save(); ctx.translate(mpx, mpy); ctx.scale(msc, msc);
         mNodes.forEach(n => {
            ctx.save(); ctx.direction = 'ltr'; rr(ctx, n.x, n.y, n.w, n.h, 6); ctx.fillStyle = n.m.ctor ? '#faf5ff' : '#ffffff'; ctx.fill(); ctx.strokeStyle = n.m.ctor ? '#b794f4' : '#cbd5e0'; ctx.lineWidth = 1.5; ctx.stroke();
            const vc={'+':'#38a169','-':'#e53e3e','#':'#d69e2e'}[n.m.v] || '#4a5568'; ctx.font='bold 12px Courier New'; ctx.fillStyle=vc; ctx.fillText(n.m.v, n.x+10, n.y+24); ctx.font='12px Courier New'; ctx.fillStyle='#2d3748'; ctx.fillText(trunc(ctx, n.m.n+'('+n.m.p+')', n.w - 30), n.x+22, n.y+24); ctx.restore();
         });
         mRels.forEach(rel => {
            const fn = mNodes.find(n => n.m.n === rel.from.n), tn = mNodes.find(n => n.m.n === rel.to.n); if(!fn || !tn) return;
            const fp = edgePt(fn, tn.x+tn.w/2, tn.y+tn.h/2, true), tp = edgePt(tn, fn.x+fn.w/2, fn.y+fn.h/2, true); const cx=(fp.x+tp.x)/2-(tp.y-fp.y)*.2, cy=(fp.y+tp.y)/2+(tp.x-fp.x)*.2;
            ctx.strokeStyle = 'rgba(128, 90, 213, 0.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fp.x, fp.y); ctx.quadraticCurveTo(cx, cy, tp.x, tp.y); ctx.stroke();
            const ang=Math.atan2(tp.y-cy,tp.x-cx),sz=8; ctx.fillStyle='rgba(128, 90, 213, 0.7)'; ctx.beginPath(); ctx.moveTo(tp.x,tp.y);ctx.lineTo(tp.x-sz*Math.cos(ang-.35),tp.y-sz*Math.sin(ang-.35));ctx.lineTo(tp.x-sz*Math.cos(ang+.35),tp.y-sz*Math.sin(ang+.35));ctx.closePath(); ctx.fill();
         }); ctx.restore();
      }

      window.addEventListener('load',()=>{sizeCV();rv();});`;
  }

  const diagramCSS=exportMode==='diagram'?`
    .canvas-wrap{flex:1;overflow:hidden;position:relative;cursor:grab;background:#f8fafc;border-radius:10px;}
    #img{position:absolute;top:0;left:0;transform-origin:top left;user-select:none;}
    .zoom-btns button{background:#edf2f7;border:none;border-radius:6px;width:28px;height:28px;cursor:pointer;font-size:1rem;font-weight:700;margin-right:4px;}
  `:`
    .canvas-wrap{flex:1;position:relative;overflow:hidden;background:#f8fafc;}
    #cv{display:block;width:100%;height:100%;cursor:grab;}
    #cv:active{cursor:grabbing;}
    .atip{position:absolute;background:rgba(26, 32, 44, 0.95);color:white;padding:10px 14px;border-radius:8px;font-size:12px;pointer-events:none;display:none;max-width:350px;box-shadow:0 4px 14px rgba(0,0,0,.22);line-height:1.5;z-index:2000;text-align:left;}
    .atip b{color:#63b3ed;display:block;margin-bottom:4px;}
    .atip-comment{color:#a0aec0;font-style:italic;margin-top:6px;border-top:1px solid rgba(255,255,255,0.1);padding-top:6px;white-space:pre-wrap;}
    .hint{font-size:12px;color:#b7791f;background:#fffbeb;padding:4px 8px;border-radius:6px;border:1px solid #f6e05e;}
    .zoom-btns button{background:#edf2f7;border:none;border-radius:6px;width:28px;height:28px;cursor:pointer;font-size:1rem;font-weight:700;box-shadow:0 1px 3px rgba(0,0,0,.08);color:#4a5568;}
    .zoom-btns button:hover{background:#e2e8f0;}
    .modal-overlay { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.7); display: none; align-items: center; justify-content: center; z-index: 1000; backdrop-filter: blur(4px); }
    .modal-box { background: #f8fafc; width: 92vw; height: 88vh; border-radius: 12px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 20px 40px rgba(0,0,0,0.3); border: 1px solid #e2e8f0; }
    .modal-header { background: linear-gradient(135deg, #2d3748, #1a202c); color: white; padding: 14px 20px; display: flex; justify-content: space-between; align-items: center; flex-shrink:0; }
    .modal-close { background: rgba(255,255,255,0.1); border: none; color: white; width: 28px; height: 28px; border-radius: 6px; cursor: pointer; font-size: 1rem; display:flex; align-items:center; justify-content:center; transition: background 0.2s; }
    .modal-close:hover { background: #e53e3e; }
    .modal-body { flex: 1; position: relative; overflow: hidden; cursor: grab; background:#f1f5f9; }
    .modal-body:active { cursor: grabbing; }
    #mcv { display: block; width: 100%; height: 100%; }
  `;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${projectName} - ${exportMode==='diagram'?'Class Diagram':'Interactive Flow'}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0;font-family:'Segoe UI',Arial,sans-serif;}
  body{background:#f0f4f8;height:100vh;display:flex;flex-direction:column;padding:15px;}
  .toolbar{background:white;padding:12px 20px;border-radius:10px;display:flex;align-items:center;gap:20px;margin-bottom:15px;box-shadow:0 2px 10px rgba(0,0,0,0.05);}
  .logo{font-weight:bold;font-size:1.1rem;color:#2d3748;}
  .meta{font-size:0.85rem;color:#718096;background:#edf2f7;padding:4px 10px;border-radius:20px;}
  .legend{display:flex;gap:15px;font-size:0.8rem;font-weight:600;}
  .zoom-btns{margin-left:auto;display:flex;gap:4px;}
  .copyright { position: fixed; bottom: 10px; right: 15px; font-size: 0.7rem; color: #718096; background: rgba(255,255,255,0.8); padding: 4px 8px; border-radius: 4px; z-index: 2000; pointer-events: none; }
  ${diagramCSS}
</style>
</head>
<body>
  ${bodyContent}
  <script>
    ${extraScript}
  </script>
</body>
</html>`;

  const blob = new Blob([html], {type: 'text/html'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${projectName}_${exportMode}.html`;
  a.click();
}

export function copyCode(files, codes, toastFn) {
  let res = '';
  files.forEach((f, i) => { res += `// ====== ${f.webkitRelativePath || f.name} ======\n${codes[i]}\n\n`; });
  navigator.clipboard.writeText(res).then(() => toastFn('✅ Code copied!')).catch(() => toastFn('❌ Copy failed'));
}

export async function exportPDF(nodes, classes, rels, files, CW, ACOL, CCOL, drawCardFn, toastFn) {
  const prog = document.getElementById('prog'); prog.style.display = 'flex';
  
  await new Promise(r => setTimeout(r, 50));
  
  try {
    const marginX=40, marginY=40, marginBot=50;
    const A4W=1122, A4H=1587; 
    const colW=CW, gx=50, gy=60;
    
    const ep=(n,tx,ty)=>{
      const cx=n.x+n.w/2,cy=n.y+n.h/2,dx=tx-cx,dy=ty-cy;
      if(!dx&&!dy)return{x:cx,y:cy};
      const t=Math.min(Math.abs(n.w/2/(dx||1e-9)),Math.abs(n.h/2/(dy||1e-9)));
      return{x:cx+dx*t,y:cy+dy*t};
    };

    let pages=[]; let curPage=[];
    let rowX=marginX, rowY=marginY, rowMaxH=0;
    
    const ord=['interface','enum','abstract','class'];
    const srt=[...classes].sort((a,b)=>ord.indexOf(a.type)-ord.indexOf(b.type));
    
    const pdfNodes = srt.map(cls=>{
      const origN = nodes.find(x=>x.cls.name===cls.name);
      return { n:origN, h: origN.h, w: origN.w };
    });

    let col=0;
    pdfNodes.forEach(pn=>{
      if(rowX+pn.w > A4W-marginX) { rowX=marginX; rowY+=rowMaxH+gy; rowMaxH=0; col=0; }
      if(rowY+pn.h > A4H-marginBot) { pages.push(curPage); curPage=[]; rowX=marginX; rowY=marginY; rowMaxH=0; col=0; }
      
      pn.px=rowX; pn.py=rowY; pn.page=pages.length;
      curPage.push(pn);
      rowMaxH=Math.max(rowMaxH, pn.h);
      rowX+=colW+gx; col++;
    });
    if(curPage.length) pages.push(curPage);
    
    const { jsPDF } = window.jspdf;
    const totalPages=pages.length+1; 
    const pdf=new jsPDF({orientation:'portrait',unit:'px',format:[A4W,A4H],hotfixes:['px_scaling']});
    
    // ── Cover page ──
    {
      const cc=document.createElement('canvas'); cc.width=A4W; cc.height=A4H;
      const cctx=cc.getContext('2d'); cctx.direction='ltr';
      cctx.fillStyle='#1a1a2e'; cctx.fillRect(0,0,A4W,A4H);
      cctx.save(); cctx.translate(A4W/2, A4H/2);
      
      const rad=380; const clArr=nodes.map(n=>n.cls);
      const cnodes=clArr.map((c,i)=>{
        const ang=(i/clArr.length)*Math.PI*2 - Math.PI/2;
        return { cls:c, x:rad*Math.cos(ang), y:rad*Math.sin(ang), w:140, h:40 };
      });
      
      rels.forEach(r=>{
        const fn=cnodes.find(n=>n.cls.name===r.from), tn=cnodes.find(n=>n.cls.name===r.to);
        if(!fn||!tn)return;
        cctx.strokeStyle=ACOL[r.kind]||'#fff'; cctx.lineWidth=1.5; cctx.globalAlpha=0.5;
        if(r.kind==='uses'||r.kind==='implements') cctx.setLineDash([5,5]);
        cctx.beginPath(); cctx.moveTo(fn.x,fn.y); cctx.quadraticCurveTo(0,0,tn.x,tn.y); cctx.stroke();
        cctx.setLineDash([]); cctx.globalAlpha=1;
      });
      
      cnodes.forEach(n=>{
        const col=CCOL[n.cls.type]||CCOL.class;
        cctx.fillStyle=col.h; cctx.shadowColor='rgba(0,0,0,0.5)'; cctx.shadowBlur=10;
        cctx.beginPath(); cctx.roundRect(n.x-n.w/2,n.y-n.h/2,n.w,n.h,8); cctx.fill();
        cctx.shadowBlur=0; cctx.strokeStyle=col.bd; cctx.lineWidth=2; cctx.stroke();
        cctx.fillStyle=col.tx; cctx.font='bold 14px Segoe UI'; cctx.textAlign='center'; cctx.textBaseline='middle';
        cctx.fillText(n.cls.name.substring(0,16)+(n.cls.name.length>16?'..':''), n.x, n.y);
      });
      cctx.restore();
      
      const pn=files[0]?.name?.replace(/\.[^.]+$/,'')||'Project';
      cctx.fillStyle='#ffffff'; cctx.textAlign='center';
      cctx.font='bold 60px Segoe UI'; cctx.fillText(pn, A4W/2, 180);
      cctx.font='24px Segoe UI'; cctx.fillStyle='#a0aec0'; cctx.fillText('Project Class Architecture', A4W/2, 230);
      
      const lw=600, lh=100; const lx=A4W/2-lw/2, ly=A4H-180;
      cctx.fillStyle='rgba(255,255,255,0.05)'; cctx.beginPath(); cctx.roundRect(lx,ly,lw,lh,12); cctx.fill();
      cctx.strokeStyle='rgba(255,255,255,0.1)'; cctx.lineWidth=1; cctx.stroke();
      
      cctx.fillStyle='white'; cctx.font='18px Segoe UI';
      cctx.fillText(`${clArr.length} Classes  |  ${rels.length} Relations  |  ${new Date().toLocaleDateString('en-US')}`, A4W/2, ly+40);
      
      cctx.font='14px Segoe UI'; cctx.textAlign='left';
      let lgx=lx+100; const lgy=ly+75;
      Object.entries({extends:'Extends',implements:'Implements',has:'Has-a',uses:'Uses'}).forEach(([k,v])=>{
        cctx.fillStyle=ACOL[k]; cctx.fillText(`■ ${v}`,lgx,lgy); lgx+=100;
      });
      
      // --- ציור זכויות יוצרים בצד ימין למטה של עמוד השער ---
      cctx.textAlign = 'right';
      cctx.fillStyle = 'rgba(255,255,255,0.6)';
      cctx.fillText('© All rights reserved to Shmuel Buchnick | shmuel1.618@gmail.com', A4W - 32, lgy);
      cctx.textAlign = 'left';
      
      pdf.addImage(cc.toDataURL('image/png'),'PNG',0,0,A4W,A4H);
    }

    // ── Pages ──
    for(let p=0; p<pages.length; p++){
      pdf.addPage();
      const pc=document.createElement('canvas'); pc.width=A4W; pc.height=A4H;
      const pctx=pc.getContext('2d');
      pctx.fillStyle='#f8fafc'; pctx.fillRect(0,0,A4W,A4H);
      
      pctx.fillStyle='#2d3748'; pctx.fillRect(0,0,A4W,34);
      pctx.fillStyle='white'; pctx.font='bold 12px Segoe UI'; pctx.direction='ltr';
      pctx.fillText(`Class Diagram  —  page ${p+2} / ${totalPages}`, marginX, 22);
      pctx.font='10px Segoe UI'; pctx.fillStyle='#aaaacc';
      pctx.fillText(new Date().toLocaleDateString('en-US'), A4W-marginX-60, 22);

      const pageCards=pdfNodes.filter(pn=>pn.page===p);

      pageCards.forEach(pn=>{
        const fake={cls:pn.n.cls, x:pn.px, y:pn.py, w:pn.w, h:pn.h};
        drawCardFn(pctx, fake, true, false, false);
      });

      if(p===pages.length-1){
        const ly=A4H-marginBot+4;
        pctx.strokeStyle='#e2e8f0'; pctx.lineWidth=1;
        pctx.beginPath(); pctx.moveTo(marginX,ly); pctx.lineTo(A4W-marginX,ly); pctx.stroke();
        pctx.font='9px Segoe UI'; pctx.direction='ltr';
        let lx=marginX;
        pctx.fillStyle='#555'; pctx.fillText('Legend:',lx,ly+14); lx+=46;
        Object.entries({extends:'Extends',implements:'Implements',has:'Has',uses:'Uses'}).forEach(([k,v])=>{
           pctx.fillStyle=ACOL[k]; pctx.fillText(`■ ${v}`,lx,ly+14); lx+=60;
        });
        pctx.textAlign = 'right';
        pctx.fillStyle = '#718096';
        pctx.fillText('© All rights reserved to Shmuel Buchnick | shmuel1.618@gmail.com', A4W - marginX, ly+14);
        pctx.textAlign = 'left';
      }
      
      pdf.addImage(pc.toDataURL('image/png'),'PNG',0,0,A4W,A4H);
    }
    
    pdf.save(`${files[0]?.name?.replace(/\.[^.]+$/,'')||'Project'}_diagram.pdf`);
    toastFn('✅ PDF Exported!');
  } catch(err){
    console.error(err); toastFn('❌ PDF Export failed');
  } finally {
    prog.style.display='none';
  }
}