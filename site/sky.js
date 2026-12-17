"use strict";
window.RomanSky=(()=>{
const pi=Math.PI,D=pi/180,{cos,sin,atan2,asin,sqrt,hypot,abs}=Math,wrap=v=>((v%360)+360)%360,clamp=x=>Math.max(-1,Math.min(1,x));
const vec=(a,b)=>[cos(a*D)*cos(b*D),sin(a*D)*cos(b*D),sin(b*D)];
const lonlat=([x,y,z])=>[wrap(atan2(y,x)/D),atan2(z,hypot(x,y))/D];
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const M=[[-.0548755604,-.8734370902,-.4838350155],[.4941094279,-.4448296300,.7469822445],[-.867666149,-.1980763734,.4559837762]],Mt=M[0].map((_,i)=>M.map(r=>r[i]));
const transform=(p,mat)=>lonlat(mat.map(row=>dot(row,vec(...p))));
function angle(str,ra){
 const parts=str.trim().replace(/−/g,'-').replace(/[hmsd°′″'":\s]+/gi,' ').trim().split(' ');
 if(!parts[0]||![1,2,3].includes(parts.length)||!parts.every(v=>/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(v)))throw Error('请填写有效的 RA 和 Dec。');
 const [n,m=0,s=0]=parts.map(Number),v=(abs(n)+m/60+s/3600)*(parts[0][0]=='-'?-1:1)*(ra&&(parts.length>1||/h/i.test(str))?15:1);
 if(m<0||s<0||m>=60||s>=60||(ra?(v<0||v>360):abs(v)>90))throw Error('RA 范围 0–360°，Dec 范围 −90° 至 +90°。');
 return ra?wrap(v):v;
}
const project=(p,gal)=>gal?transform(p,M):p,unproject=(p,gal)=>gal?transform(p,Mt):p;
function near([a,d],[l,r,b,t],rad){
 if(d+rad<b-.002||d-rad>t+.002)return false;
 const gap=abs(wrap(a-(l+r)/2+180)-180)-(r-l)/2;
 return abs(d)+rad>=89.99||gap<=rad/cos((abs(d)+rad)*D)+.002;
}
function inside(q,xy,radius){
 const vs=xy.map(p=>vec(...p)),threshold=cos(radius*D),eps=2e-11;
 if(dot(q,vs[0])<cos((radius+1)*D))return false;
 let pos=false,neg=false;
 for(let i=0,j=vs.length-1;i<vs.length;j=i++){
  const a=vs[j],b=vs[i],n=cross(a,b),side=dot(q,n);
  if(side>eps)pos=true;if(side< -eps)neg=true;
  if(radius>0){
   if(dot(a,q)>=threshold)return true;
   if(abs(side)<=sin(radius*D)*hypot(...n)&&dot(cross(a,q),n)>=0&&dot(cross(q,b),n)>=0)return true;
  }
 }
 return !(pos&&neg);
}
function model(cat,load){
 const cache=new Map();
 async function tile(t){
   if(!cache.has(t.h))cache.set(t.h,load(t.h,true).then(raw=>{
    const d=new DataView(raw),ds=[];
    for(let i=0;i<d.byteLength;){
     const ix=d.getUint32(i,true),sca=d.getUint8(i+4),n=d.getUint8(i+5);i+=6;
     let poly=[];for(let j=0;j<n;j++,i+=8)poly.push([d.getInt32(i,true)/1e6,d.getInt32(i+4,true)/1e6]);
     ds.push({ix,sca,poly});
    }
    if(ds.length!==t.n)throw Error('探测器分片不完整');
    return ds;
   }).catch(e=>{cache.delete(t.h);throw e}));
   return cache.get(t.h);
 }
 async function around(point,rad){
    return (await Promise.all(cat.tiles.filter(t=>near(point,t.b,rad)).map(tile))).flat();
 }
 async function find(point,radius=0){
    const q=vec(...point),hits=new Map();
    for(const x of await around(point,radius)){
      if(!inside(q,x.poly,radius))continue;
      if(!hits.has(x.ix))hits.set(x.ix,[]);
      hits.get(x.ix).push(x.sca);
    }
    return hits;
 }
 return {find,around};
}
const palette=['#2458c1','#0894ae','#7761c8','#dc7b28','#16856d','#bf567b','#4988d9','#974dab','#af691f','#37528d'];
const bands=['F062','F087','F106','F129','F146','F158','F184','F213','GRISM','PRISM'];
const ramp=['#76baff','#4489e9','#2663cf','#1e40af','#312e81'];
const measure=(v,mode)=>ramp[Math.min(4,Math.floor(Math.log10(1+v/(mode==='sec'?20:1))*1.22))];
function atlas(el,env){
 const {cat,geo,select,tooltip}=env,ctx=el.getContext('2d'),tip=el.nextElementSibling;
 let w,h,scale,zoom=1,gal=false,center=[180,0],anchor=null,rows=[],chosen=new Set(),mode='count',points=[],chips=[],epoch=0,drag=null,frame=0,active=true,marker=null;
 function proj(a,b,grid=false){
   if(!grid&&gal)[a,b]=transform([a,b],M);
   const [c,d]=center,da=(a-c)*D,cc=cos(b*D),u=cc*cos(da),z=sin(b*D),lon=atan2(cc*sin(da),u*cos(d*D)+z*sin(d*D)),lat=asin(clamp(z*cos(d*D)-u*sin(d*D)));
   const f=scale/sqrt(1+cos(lat)*cos(lon/2));
   return [w/2-2*sqrt(2)*cos(lat)*sin(lon/2)*f,h/2-sqrt(2)*sin(lat)*f];
 }
 function inv(x,y){
   x=(w/2-x)/scale;y=(h/2-y)/scale;
   if(x*x/8+y*y/2>1)return null;
   const z=sqrt(1-x*x/16-y*y/4),a=2*atan2(z*x,2*(2*z*z-1)),b=asin(clamp(z*y)),d=center[1]*D;
   const u=cos(a)*cos(b),v=sin(a)*cos(b);
   return unproject([wrap(center[0]+atan2(v,u*cos(d)-sin(b)*sin(d))/D),asin(clamp(u*sin(d)+sin(b)*cos(d)))/D],gal);
 }
 function path(arr,color,fill,lw=1){
   ctx.beginPath();let last;
   for(const p of arr){
     if(!last||abs(last[0]-p[0])>scale*2)ctx.moveTo(...p);else ctx.lineTo(...p);last=p;
   }
   if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill()}
   if(color){ctx.strokeStyle=color;ctx.lineWidth=lw;ctx.stroke()}
 }
 function dotAt(x,y,n,color){ctx.beginPath();ctx.arc(x,y,n,0,pi*2);ctx.fillStyle=color;ctx.fill()}
 function color(rr){
   if(mode==='band'||mode==='pid'){
     const counts={};for(const r of rr){let k=r[mode==='pid'?1:3];counts[k]=(counts[k]||0)+1}
     const key=Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
     return palette[(mode==='pid'?Number(key):Math.max(0,bands.indexOf(key)))%10];
   }
   return measure(mode==='sec'?rr.reduce((a,r)=>a+(r[5]||0),0):rr.length,mode);
 }
 function render(){
  if(!active)return;
  w=el.clientWidth;h=el.clientHeight;if(!w||!h)return;
  const dpr=Math.min(devicePixelRatio||1,2);el.width=w*dpr;el.height=h*dpr;ctx.scale(dpr,dpr);
  scale=zoom*Math.min((w-36)/4,(h-35)/2)/sqrt(2);
  const ellipse=()=>{ctx.beginPath();ctx.ellipse(w/2,h/2,scale*2*sqrt(2),scale*sqrt(2),0,0,pi*2)};
  ctx.save();ellipse();ctx.fillStyle='#f1f6fd';ctx.fill();ctx.clip();
  const step=zoom<2?30:zoom<5?15:zoom<12?5:zoom<30?2:zoom<75?1:zoom<200?.5:zoom<450?.2:.05;
  const S=zoom<3?181:Math.min(181,Math.ceil(240/zoom)),mid=center;
  const lat1=Math.max(-90,mid[1]-S),lat2=Math.min(90,mid[1]+S),A=Math.min(180,1.3*S/Math.max(.01,cos(Math.max(abs(lat1),abs(lat2))*D)));
  const start=(v,s)=>Math.ceil(v/s)*s;
  for(let a=start(mid[0]-A,step);a<mid[0]+A;a+=step){
    let pts=[];for(let b=lat1;b<=lat2+.0001;b+=Math.min(1,S/50))pts.push(proj(a,b,true));
    path(pts,'#d3e1f3',null,.85);
  }
  for(let b=start(lat1,step);b<=lat2;b+=step){
    let pts=[];for(let a=mid[0]-A;a<=mid[0]+A;a+=Math.min(1,A/90))pts.push(proj(a,b,true));
    path(pts,abs(b)<1e-6?'#afc7e6':'#d3e1f3',null,.85);
  }
  if(!gal&&zoom<10){
    ctx.setLineDash([4,4]);path(Array.from({length:721},(_,i)=>proj(...transform([i/2,0],Mt))),'#9daac7',null,1.3);ctx.setLineDash([]);
  }
  ctx.font='11px Inter, sans-serif';ctx.fillStyle='#6b829f';ctx.textAlign='center';
  let xx=-1000;
  for(let a=start(mid[0]+A,-step);a>=mid[0]-A;a-=step){
    const [x,y]=proj(a,mid[1],true);
    if(x>xx+48&&x>13&&x<w-13){ctx.fillText(+wrap(a).toFixed(2)+'°',x,y+15);xx=x}
  }
  for(let b=start(lat1,step);b<=lat2;b+=step){
    const [x,y]=proj(mid[0],b,true);
    if(abs(y-h/2)>20&&y>10&&y<h-10)ctx.fillText((b>0?'+':'')+(+b.toFixed(2))+'°',x+17,y-4);
  }
  points=[];
  if(zoom>=45&&chips.length){
    const groups=new Map();
    for(const x of chips){
      if(!chosen.has(x.ix))continue;
      const pts=x.poly.map(p=>proj(...p)),[a,b]=pts[0];if(pts.every(v=>v[0]<0)||pts.every(v=>v[0]>w)||pts.every(v=>v[1]<0)||pts.every(v=>v[1]>h))continue;
      const key=pts.flat().map(Math.round).join('/');
      if(!groups.has(key))groups.set(key,{pts,idx:[],sca:x.sca});
      groups.get(key).idx.push(x.ix);
    }
    for(const {pts,idx,sca} of groups.values()){
      const rr=idx.map(i=>cat.rows[i]),c=color(rr),p=pts.reduce((s,v)=>[s[0]+v[0]/pts.length,s[1]+v[1]/pts.length],[0,0]);
      path([...pts,pts[0]],c+'7a',c+'25',.9);
      if(groups.size<60&&zoom>235){ctx.fillStyle='#173969';ctx.fillText('WFI'+String(sca).padStart(2,'0'),...p)}
      points.push({x:p[0],y:p[1],rr,sca});
    }
  }else if(zoom<45){
    const cells=new Map(),s=zoom<2?16:10;
    for(const r of rows){
       const [x,y]=proj(r[9],r[10]);if(x<0||y<0||x>w||y>h)continue;
       const k=Math.round(x/s)+','+Math.round(y/s);
       if(!cells.has(k))cells.set(k,{x,y,rr:[]});
       cells.get(k).rr.push(r);
    }
    points=[...cells.values()].sort((a,b)=>b.rr.length-a.rr.length);
    const labelBoxes=[];
    for(const {x,y,rr} of points){
       const size=3.5+Math.log10(rr.length)*1.95,c=color(rr);
       dotAt(x,y,size+4,c+'1c');dotAt(x,y,size+1.3,'#ffffff');dotAt(x,y,size,c);
       if(env.markNew&&rr.some(env.isNew)){ctx.lineWidth=1.6;ctx.strokeStyle='#f0842f';ctx.beginPath();ctx.arc(x,y,size+3,0,pi*2);ctx.stroke()}
    }
    if(w>560&&zoom<15){
     ctx.font='500 11px Inter, sans-serif';ctx.textAlign='left';
     for(const {x,y,rr} of points){
       const text='PID '+rr[0][1];if(labelBoxes.length>=8||labelBoxes.some(l=>l[2]===text)||rr.length<3)continue;
       let dx=x>w*.77?-76:15,dy=y<50?19:-14;const l=x+dx,t=y+dy;
       if(labelBoxes.some(b=>abs(l-b[0])<83&&abs(t-b[1])<22)||points.some(p=>p.x>=l-5&&p.x<=l+61&&abs(p.y-t+3)<10))continue;
       labelBoxes.push([l,t,text]);path([[x+Math.sign(dx)*5,y+Math.sign(dy)*4],[dx<0?l+58:l-3,t-3]],'#7892ba');
       ctx.lineWidth=3;ctx.strokeStyle='#f1f6fd';ctx.strokeText(text,l,t);ctx.fillStyle='#334f76';ctx.fillText(text,l,t);
     }
    }
  }
  if(marker){
    const [x,y]=proj(...marker);
    for(const s of [-1,1]){path([[x+4*s,y],[x+13*s,y]],'#d85825',null,2);path([[x,y+4*s],[x,y+13*s]],'#d85825',null,2)}
  }
  ctx.restore();ellipse();ctx.strokeStyle='#bfd2eb';ctx.lineWidth=1.1;ctx.stroke();
  env.update(zoom,gal,points.length);
 }
 function redraw(){
   if(frame)cancelAnimationFrame(frame);frame=requestAnimationFrame(render);
 }
 async function refresh(){
   const id=++epoch;chips=[];redraw();env.status('');
   if(zoom<45)return;
   env.status('读取探测器足迹…');
   try{
     const data=await geo.around(unproject(center,gal),Math.min(60,Math.max(300,el.clientWidth/el.clientHeight*160)/zoom));
     if(id===epoch){chips=data;env.status(data.some(c=>chosen.has(c.ix))?'':'视场附近未找到匹配足迹');redraw()}
   }catch(e){if(id===epoch)env.status('足迹未载入，请重试')}
 }
 function focus(p,z){center=project(p,gal);zoom=Math.min(1500,Math.max(1,z));if(zoom===1)center=[gal?0:180,0];refresh()}
 function mouse(e){const box=el.getBoundingClientRect();return [e.clientX-box.left,e.clientY-box.top]}
 function nearest(x,y){return points.filter(p=>hypot(x-p.x,y-p.y)<15).sort((a,b)=>hypot(x-a.x,y-a.y)-hypot(x-b.x,y-b.y))[0]}
 el.onpointerdown=e=>{drag=mouse(e);anchor=[...center];el.setPointerCapture(e.pointerId);tip.hidden=true};
 el.onpointercancel=()=>drag=null;
 el.onpointermove=e=>{
   const [x,y]=mouse(e);
   if(drag){
     if(zoom>1){center=[wrap(anchor[0]+(x-drag[0])/scale/D/Math.max(.05,cos(anchor[1]*D))),Math.max(-90,Math.min(90,anchor[1]+(y-drag[1])/scale/D))];redraw()}
     return;
   }
   const p=inv(x,y),found=nearest(x,y);
   tip.hidden=!p;if(!p)return;
   tip.style.left=Math.min(w-216,x+15)+'px';tip.style.top=Math.max(5,y-76)+'px';
   tip.textContent=tooltip(p,found,gal?project(p,true):null);
 };
 el.onpointerleave=()=>tip.hidden=true;
 el.onpointerup=e=>{
   if(!drag)return;const [x,y]=mouse(e),move=hypot(x-drag[0],y-drag[1]);drag=null;
   if(move>5){refresh();return}
   const p=inv(x,y),found=nearest(x,y);if(!p)return;
   if(zoom<45&&found){const r=found.rr[0];marker=null;select([r[9],r[10]],found.rr);focus([r[9],r[10]],115)}
   else{marker=p;select(p,null);if(zoom<45)focus(p,115);else redraw()}
 };
 el.onwheel=e=>{e.preventDefault();const p=inv(...mouse(e));if(!p)return;focus(e.deltaY<0?p:unproject(center,gal),zoom*Math.exp(-Math.max(-.6,Math.min(.6,e.deltaY*.002))))};
 const ro=new ResizeObserver(()=>redraw());ro.observe(el);
 return {set(rowsIn,c){rows=rowsIn.filter(r=>r[8]&&r[9]!=null);chosen=new Set(rows.map(r=>r.idx));mode=c;refresh()},
 focus(p,z=145){marker=p;focus(p,z)},move(z){focus(unproject(center,gal),zoom*z)},reset(){marker=null;focus([180,0],1)},
 change(g){const p=unproject(center,gal);gal=g;focus(p,zoom)},destroy(){active=false;ro.disconnect();epoch++}};
}
return {angle,model,atlas,bands,palette,ramp,inside,vec,transform,M,Mt};
})();
