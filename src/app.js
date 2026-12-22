(()=>{
'use strict';
const $=sel=>document.querySelector(sel);
const canvas=$('#space'), body=document.body;
const audio=new HorizonSound();
const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
const icons=(id,icon,txt,shortcut='')=>{
  const el=$(id);el.querySelector('use').setAttribute('href','#i-'+icon);
  el.setAttribute('aria-label',txt);el.title=txt+shortcut;
};
let size=()=>innerWidth/innerHeight;
const portrait=()=>clamp((1.28-size())/.45);
const stacked=()=>size()<=5/6||innerWidth<=740&&innerWidth<innerHeight;
const short=()=>innerHeight<570;
const presets=[
 ['经典侧视',.557,.541,.222,-.17,.109,-.215],
 ['极轴俯瞰',.534,.538,.146,1.99,1.39,.61],
 ['贴近盘面',.574,.53,.286,3.84,.037,.095],
 ['仰望光环',.547,.515,.196,5.8,-.196,-.332]
];
const deg=Math.PI/180;
const lessons=[
 ['黑洞阴影','阴影之内','从这些方向回溯光线，它们会落入黑洞。你看到的暗区因此比事件视界本身更大。',[.68,.49,.242,-.07,.115,-.105],[.01,.41]],
 ['吸积盘','炽热的旋流','气体一边旋转，一边向内流动。内侧的物质炽热发光，从上方看，横贯阴影的亮带展开成了一整张盘。',[.665,.479,.144,1.82,1.24,.45],[.42,1.65]],
 ['引力透镜','绕到背面','黑洞背面的光也能绕过来。上方拱起的亮弧和下方更窄的光带，来自同一张吸积盘。',[.675,.48,.24,2.94,.076,.03],[-.45,1.22]]
];
function pose([x,y,r,az,el,roll],guide=false){
  const m=portrait();
  if(guide && stacked()){
    x=.5;y=short()?.7:.666;r*=.86;
    if(innerHeight<710) {r*=.82;y=.673}
  }else if(!guide){
    x=mix(x,.5,m); y=mix(y,.607,m);r*=1+.017*m;
  }
  return {x,y,r,az,el,roll};
}
const lensView=i=>pose(presets[i].slice(1));
let mode='free',idx=0,step=0;
let curve=1,wanted=1,filmTime=3;
let cur=lensView(0),dest={...cur},transition=null,anim=null,sec=0;
let sim=3,paused=reduce,playing=false,custom=false,last=performance.now();
let noteTime=0,hideTime=0,clean=false,mutedManually=false;
let scale=1,qualityClock=0,frames=0,dimension=0,motion=0,dirty=true;
let render,light=false;
const addr=()=>innerWidth*innerHeight;
function resizeQuality(){
  const limit=light?690000:3000000;
  const dpr=Math.max(.4,Math.min(devicePixelRatio||1,2.1,Math.sqrt(limit/addr())))*scale;
  render.resize(Math.ceil(innerWidth*dpr),Math.ceil(innerHeight*dpr));
  dirty=true;
}
function init(){
  try{
    light=matchMedia('(pointer:coarse)').matches&&innerWidth<960;
    render=new Renderer(canvas,{compact:light});
    resizeQuality();render.render(cur,sim);
    body.classList.remove('failed');$('#fallback').hidden=true;
    last=performance.now();qualityClock=last;anim=requestAnimationFrame(loop);
  }catch(e){
    console.error(e);body.classList.add('failed');$('#fallback').hidden=false;
  }
}
function note(text){
  const n=$('#note');n.textContent=text;n.classList.add('on');
  clearTimeout(noteTime);noteTime=setTimeout(()=>n.classList.remove('on'),2200);
}
function mark(){dirty=true}
function show(){
  clearTimeout(hideTime);body.classList.remove('rest');
  if(mode==='fly'&&playing&&!clean){
    hideTime=setTimeout(()=>{
      if(mode==='fly'&&playing&&!$('#seek').matches(':active'))body.classList.add('rest');
    },2450);
  }
}
function clearView(value){
  clean=value;body.classList.toggle('clean',value);
  if(!clean)show();
  else{clearTimeout(hideTime);document.activeElement?.blur();note('轻点画面或按 H 恢复界面')}
}
function setMode(value){
  mode=value;body.dataset.mode=value;
  wanted=1;
  $('#bend').setAttribute('aria-pressed','true');
  $('#bend').textContent='关闭光线偏折';
  clearView(false);
  $('.tour').hidden=mode!=='fly';
  $('.read').hidden=mode!=='read';
  $('#pin').hidden=mode!=='read';
  for(const node of document.querySelectorAll('.home'))node.inert=value!=='free';
  $('#pin').style.opacity=0;dirty=true;
}
function setCamera(target,seconds=1.65){
  const closest=(src,v)=>src+Math.atan2(Math.sin(v-src),Math.cos(v-src));
  const b={...target,az:closest(cur.az,target.az),roll:closest(cur.roll,target.roll)};
  transition={a:{...cur},b,t:0,len:reduce?.001:seconds};
  dest={...b};dirty=true;
}
function view(i,instant=false){
  playing=false;setMode('free');custom=false;idx=(i+presets.length)%presets.length;
  $('#lens').textContent=presets[idx][0];
  setCamera(lensView(idx),instant?.84:1.85);
  if(!instant)audio.cue('orbit');
  updateIcons();
}
function guide(i){
  if(i===lessons.length)return view(0);
  setMode('read');step=i;
  $('#bend').hidden=i!==2;
  const [label,title,txt,cam]=lessons[step];
  setCamera(pose(cam,true),1.59);
  $('.folio').textContent='0'+(step+1)+'  /  03';
  $('.step h2').textContent=title;$('.step p').textContent=txt;
  $('#pin span').textContent=label;
  $('.nextStep span').textContent=step===2?'回到剧场':'下一处';
  $('#before').disabled=step===0;
  audio.cue('orbit');
}
function updatePin(){
  const [dx,dy]=lessons[step][4],p=$('#pin');
  const r=Math.min(innerHeight,innerWidth*1.25)*cur.r;
  p.style.left=(innerWidth*cur.x+r*dx)+'px';
  p.style.top=(innerHeight*(1-cur.y)-r*dy)+'px';
  p.classList.toggle('flip',innerHeight*(1-cur.y)-r*dy<120||step>0&&stacked());
  p.style.opacity=transition||curve<.997||wanted===0?0:1;
}
function updateIcons(){
  icons('#stop',paused?'play':'pause',paused?'继续动画':'暂停动画',' (空格)');
  icons('#play',playing?'pause':'play',playing?'暂停飞越':'继续飞越',' (空格)');
}
function pause(){
  if(mode==='fly'){playing=!playing;show()}
  else paused=!paused;
  updateIcons();mark();
}
async function sound(on){
  try{
    await audio.setEnabled(on);
    const b=$('#sound'),label=audio.enabled?'关闭声音':'开启声音';
    b.setAttribute('aria-pressed',String(audio.enabled));
    b.setAttribute('aria-label',label);b.title=label+' (M)';
    $('#soundText').textContent=label;
  }catch{note('浏览器暂时无法播放声音')}
}
function soundToggle(){mutedManually=audio.enabled;sound(!audio.enabled)}
function fly(){
  const start={...cur};
  filmTime=sim;playing=true;sec=0;transition=null;setMode('fly');updateIcons();
  dest=start;
  if(!audio.enabled&&!mutedManually)sound(true).then(()=>audio.cue('fly'));
  else audio.cue('fly');
  syncFilm();mark();
}
function syncFilm(){
  const clip=flight(sec,portrait());
  const amount=ease(clamp(sec/2.7));
  for(const k of Object.keys(cur)){
    let v=dest[k];
    if(k==='az'||k==='roll')v=clip[k]+Math.atan2(Math.sin(v-clip[k]),Math.cos(v-clip[k]));
    cur[k]=mix(v,clip[k],amount);
  }
  motion=clip.speed;
  $('#elapsed').textContent='00:'+String(Math.floor(sec)).padStart(2,'0');
  $('#seek').value=sec;
  $('#seek').style.setProperty('--progress',(100*sec/duration)+'%');
}
function stopFlight(adopt=false){
  if(mode==='fly')sim=filmTime+sec;
  if(adopt){
    playing=false;setMode('free');custom=true;
    dest={...cur};startManual();updateIcons();
  }else view(0);
}
const ticks=$('#ticks');
for(let j=0;j<72;j++){
  const a=j%9===0,b=j%3===0;
  const line=document.createElementNS('http://www.w3.org/2000/svg','path');
  line.setAttribute('d','M64 8v'+(a?7:b?4:1.7));
  line.setAttribute('opacity',a?1:b?.68:.42);
  line.setAttribute('transform','rotate('+(j*5)+' 64 64)');
  ticks.appendChild(line);
}
function dial(){
  const ry=3.5+40*Math.abs(Math.sin(cur.el));
  $('#planet').setAttribute('transform','rotate('+(-cur.roll/deg)+' 64 64)');
  $('#discOrbit').setAttribute('ry',ry);
  $('#innerOrbit').setAttribute('ry',ry*.75);
  $('#locator').setAttribute('cx',64+46*Math.cos(cur.az+sim*.18));
  $('#locator').setAttribute('cy',64+ry*Math.sin(cur.az+sim*.18));
  $('#arrow').setAttribute('transform','rotate('+(-cur.roll/deg)+')');
  if(custom)$('#lens').textContent=(cur.el/deg).toFixed(1)+'°';
}
function loop(now){
  const dt=clamp((now-last)/1000,0,.066);last=now;
  if(mode==='fly'){
    if(playing){
      const old=sec;sec=Math.min(duration,sec+dt);
      for(let [t,type] of [[10.6,'pulse'],[18.4,'orbit'],[26.4,'pulse'],[32,'return']])
        if(old<t&&sec>=t)audio.cue(type);
      mark();
    }
    if(dirty)syncFilm();
    if(sec>=duration&&playing)stopFlight();
  }else{
    if(!paused){sim+=dt;mark()}
    motion*=Math.exp(-dt*4);
    if(transition){
      const j=transition;
      j.t=Math.min(1,j.t+dt/j.len);
      for(const k in cur)cur[k]=mix(j.a[k],j.b[k],ease(j.t));
      if(j.t>=1)transition=null;
      motion=.43*Math.sin(j.t*Math.PI);mark();
    }else if(mode==='free'){
      for(const k in cur){
        const dx=dest[k]-cur[k];
        if(Math.abs(dx)>1e-6){
          cur[k]+=dx*(1-Math.exp(-dt*13));
          motion=clamp(motion+Math.abs(dx)*.09);mark();
        }
      }
    }
  }
  if(curve!==wanted){
    curve=reduce?wanted:curve+clamp(wanted-curve,-dt*.85,dt*.85);
    mark();
  }
  if(dirty){
    if(mode==='free')dial();
    if(mode==='read')updatePin();
    audio.setMotion(motion,Math.abs(Math.sin(cur.el)));
    render.render({...cur,curve:ease(curve)},mode==='fly'?sec+filmTime:sim,motion);
    dirty=false;
  }
  if(!paused||mode==='fly'&&playing){
    frames++;
    if(now-qualityClock>2100){
      const rate=frames*1000/(now-qualityClock);frames=0;qualityClock=now;
      if(rate<29&&scale>.61){scale*=.85;resizeQuality()}
      else if(rate>56&&scale<.99){scale=Math.min(1,scale*1.09);resizeQuality()}
    }
  }else{qualityClock=now;frames=0}
  anim=requestAnimationFrame(loop);
}
let pending=false;
function capture(){
  if(pending)return;
  pending=true;
  const w=canvas.width,h=canvas.height;
  const done=blob=>{
    pending=false;
    if(!blob){note('保存失败，请重试');return}
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='事件视界-'+Date.now()+'.png';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),16000);
    note('已导出无界面壁纸');audio.cue('capture');
  };
  try{
    const k=Math.min(3840/Math.max(w,h),Math.sqrt(8800000/(w*h)));
    render.resize(Math.round(w*k),Math.round(h*k));
    render.render({...cur,curve:ease(curve)},mode==='fly'?sec+filmTime:sim,motion);
    canvas.toBlob(done,'image/png');
  }catch{done(null)}
  finally{render.resize(w,h);render.render({...cur,curve:ease(curve)},mode==='fly'?sec+filmTime:sim,motion);mark()}
}
async function full(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{clearView(!clean)}
}
document.addEventListener('fullscreenchange',()=>icons('#full',document.fullscreenElement?'exit':'full',document.fullscreenElement?'退出全屏':'进入全屏',' (F)'));
function startManual(){
  if(transition)dest={...cur};
  transition=null;custom=true;body.classList.add('used');
  mark();
}
function rotate(x,y){
  startManual();dest.az+=x;dest.el=clamp(dest.el+y,-1.535,1.535);
}
function zoom(delta){
  startManual();dest.r=clamp(dest.r*delta,.067,.55);
}
const hands=new Map();
function separation(){
  const [a,b]=hands.values();return Math.hypot(a.x-b.x,a.y-b.y);
}
canvas.addEventListener('pointerdown',e=>{
  show();if(clean){clearView(false);return}
  if(mode==='read'||e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  hands.set(e.pointerId,{x:e.clientX,y:e.clientY,drag:false});
});
canvas.addEventListener('pointermove',e=>{
  const h=hands.get(e.pointerId);if(!h)return;
  if(e.buttons===0)return;
  const dx=e.clientX-h.x,dy=e.clientY-h.y;
  if(!h.drag&&Math.hypot(dx,dy)<4)return;
  if(mode==='fly')stopFlight(true);
  const d=hands.size===2?separation():0;
  h.drag=true;h.x=e.clientX;h.y=e.clientY;
  if(d>4)zoom(separation()/d);
  else rotate(dx*Math.PI*1.2/innerWidth,dy*Math.PI/innerHeight);
});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>hands.delete(e.pointerId));
canvas.addEventListener('wheel',e=>{
  if(mode==='read')return;
  e.preventDefault();
  if(mode==='fly')stopFlight(true);
  zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-240,240)*.0011));
},{passive:false});
canvas.ondblclick=()=>{if(mode!=='read')clearView(!clean)};
window.addEventListener('pointermove',()=>{if(mode==='fly'&&!clean)show()},{passive:true});
$('#bend').onclick=()=>{
  wanted=1-wanted;
  $('#bend').setAttribute('aria-pressed',String(!!wanted));
  $('#bend').textContent=wanted?'关闭光线偏折':'恢复光线偏折';
  $('.step h2').textContent=wanted?lessons[2][1]:'光沿直线前进';
  $('.step p').textContent=wanted?lessons[2][2]:'这是对照画面。保留同样大小的吸光球体与发光盘，让光沿直线传播。上方的弧光消失了，暗区也缩小了。';
  audio.cue(wanted?'orbit':'pulse');mark();
};
$('#guide').onclick=()=>guide(0);$('#before').onclick=()=>guide(step-1);
$('.nextStep').onclick=()=>guide(step+1);
$('#fly').onclick=fly;$('#sound').onclick=soundToggle;
$('#stop').onclick=$('#play').onclick=pause;
$('#full').onclick=full;$('#snap').onclick=capture;
$('#meter').onclick=$('#logo').onclick=()=>{view(0,true);body.classList.remove('used')};
$('.next').onclick=()=>view(idx+1);$('.prev').onclick=()=>view(idx-1);
$('#hide').onclick=()=>clearView(true);
document.querySelectorAll('.return').forEach(e=>e.onclick=()=>stopFlight());
$('#seek').oninput=e=>{sec=Number(e.target.value);syncFilm();mark();show()};
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.target.matches('input')&&e.key.startsWith('Arrow'))return;
  if(e.key===' '&&e.target.matches('button')&&e.target.matches(':focus-visible'))return;
  const k=e.key.toLowerCase();
  if(k==='escape'){if(clean)clearView(false);else if(mode!=='free')stopFlight();return}
  if(k==='h')clearView(!clean);
  else if(k==='m')soundToggle();
  else if(k==='r')view(0,true);
  else if(k==='s')capture();
  else if(k==='f')full();
  else if(k===' '){pause();e.preventDefault()}
  else if(mode==='free'){
    const a={arrowup:[0,.065],arrowdown:[0,-.065],arrowleft:[-.14,0],arrowright:[.14,0]};
    if(a[k]){rotate(...a[k]);e.preventDefault()}
    if(k==='='||k==='+')zoom(1.15);if(k==='-')zoom(.87);
    if(['1','2','3','4'].includes(k))view(Number(k)-1);
  }
});
window.addEventListener('resize',()=>{
  if(!render)return;
  resizeQuality();
  if(mode==='read')setCamera(pose(lessons[step][3],true),.32);
  else if(mode==='free'&&!custom)setCamera(lensView(idx),.36);
});
document.addEventListener('visibilitychange',()=>{
  last=qualityClock=performance.now();frames=0;
  if(audio.enabled&&audio.ctx){
    if(document.hidden)audio.ctx.suspend().catch(()=>{});
    else audio.ctx.resume().catch(()=>sound(false));
  }
});
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();cancelAnimationFrame(anim);
  body.classList.add('failed');$('#fallback').hidden=false;
});
canvas.addEventListener('webglcontextrestored',init);
updateIcons();init();
})();
