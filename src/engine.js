// Null rays of a static Schwarzschild metric, in units of the Schwarzschild radius.
// u = Rs / r. We integrate d²u/dphi² = 1.5*u²-u with a midpoint step.
// The RGB table stores u and the final outgoing direction in the ray plane.
// Only the first three disc intersections are resolved. Emission is artistic.
function geodesics(W,H) {
  const field=new Float32Array(W*H*4), step=3*Math.PI/(H-1)/4;
  for (let x=0;x<W;x++) {
    const b=4*(x+.00001)/(W-1.0-x+.00001);
    let u=0,v=1/b,angle=0,at=0,end=0;
    for (let y=0;y<H;y++){
      const i=(y*W+x)*4;
      field[i]=end||u;
      if(end)continue;
      for(let k=0;k<4;k++){
        const h=u+v*step*.5;
        const next=u+step*(v+step*.5*u*(1.5*u-1));
        v+=step*h*(1.5*h-1);
        if(next<=0||next>=1){
          angle=next<=0?at+step*u/(u-next):Math.PI;
          end=next<=0?-1:1;
          break;
        }
        u=next; at+=step;
      }
    }
    const cs=Math.cos(angle),sn=Math.sin(angle);
    for(let j=x*4;j<field.length;j+=4*W){
      field[j+1]=cs; field[j+2]=sn;
      if(field[j]<0)field[j]=0;
    }
  }
  return field;
}
function randomTile(){
  let s=4952351;
  const a=new Uint8Array(512*512);
  for(let i=0;i<a.length;i++){
    s^=s<<13; s^=s>>>17; s^=s<<5; a[i]=s>>>24;
  }
  return a;
}
function Renderer(canvas,options={}){
  const g=canvas.getContext('webgl2',{alpha:false,depth:false,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
  if(!g) throw Error('WebGL2');
  const clip=`#version 300 es
    out vec2 vUv;
    void main(){
      vUv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      gl_Position=vec4(vUv*2.-1.,0.,1.);
    }`;
  function createProgram(src){
    const p=g.createProgram();
    for(const [type,source] of [[g.VERTEX_SHADER,clip],[g.FRAGMENT_SHADER,src.trim()]]){
      const sh=g.createShader(type);
      g.shaderSource(sh,source);g.compileShader(sh);g.attachShader(p,sh);
      if(!g.getShaderParameter(sh,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(sh));
      g.deleteShader(sh);
    }
    g.linkProgram(p);
    if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
    const uni={};
    for(let i=0;i<g.getProgramParameter(p,g.ACTIVE_UNIFORMS);i++){
      const a=g.getActiveUniform(p,i);uni[a.name]=g.getUniformLocation(p,a.name);
    }
    return {p,uni};
  }
  const scene=createProgram(glsl.scene), film=createProgram(glsl.film),
        bloom=createProgram(glsl.bloom), sky=createProgram(glsl.sky);
  const T=g.TEXTURE_2D, edge=g.CLAMP_TO_EDGE, repeat=g.REPEAT;
  function texture(w,h,data,format=g.RGBA8,wrapX=edge,wrapY=edge,mm=false){
    const tex=g.createTexture();
    g.bindTexture(T,tex);
    g.texParameteri(T,g.TEXTURE_MAG_FILTER,g.LINEAR);
    g.texParameteri(T,g.TEXTURE_MIN_FILTER,mm?g.LINEAR_MIPMAP_LINEAR:g.LINEAR);
    g.texParameteri(T,g.TEXTURE_WRAP_S,wrapX);
    g.texParameteri(T,g.TEXTURE_WRAP_T,wrapY);
    g.texImage2D(T,0,format,w,h,0,format===g.R8?g.RED:g.RGBA,format===g.RGBA16F?g.FLOAT:g.UNSIGNED_BYTE,data);
    if(mm&&data)g.generateMipmap(T);
    return tex;
  }
  function target(w,h,mm=false){
    const tex=texture(w,h,null,g.RGBA8,mm?repeat:edge,edge,mm);
    const buffer=g.createFramebuffer();g.bindFramebuffer(g.FRAMEBUFFER,buffer);
    g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,T,tex,0);
    if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer error');
    return {w,h,tex,buffer};
  }
  function draw(program,dest,tex={},floats={},vectors={},ints={}){
    const u=program.uni;
    g.bindFramebuffer(g.FRAMEBUFFER,dest?.buffer||null);
    g.viewport(0,0,dest?.w||canvas.width,dest?.h||canvas.height);
    g.useProgram(program.p);
    let n=0;
    for(const k in tex){
      g.activeTexture(g.TEXTURE0+n);
      g.bindTexture(T,tex[k]);
      g.uniform1i(u[k],n++);
    }
    for(const k in floats)if(u[k])g.uniform1f(u[k],floats[k]);
    for(const k in vectors)if(u[k])g.uniform2fv(u[k],vectors[k]);
    for(const k in ints)if(u[k])g.uniform1i(u[k],ints[k]);
    g.drawArrays(g.TRIANGLES,0,3);
  }
  const compact=options.compact || g.getParameter(g.MAX_TEXTURE_SIZE)<4096;
  const nw=compact?2048:4096,nh=384;
  const tbl=texture(nw,nh,geodesics(nw,nh),g.RGBA16F);
  const grain=texture(512,512,randomTile(),g.R8,repeat,repeat,true);
  const panorama=target(nw,nw/2,true);
  draw(sky,panorama);
  g.bindTexture(T,panorama.tex);g.generateMipmap(T);
  g.deleteFramebuffer(panorama.buffer);
  g.deleteProgram(sky.p);
  let targets=[];
  this.resize=(w,h)=>{
    w=Math.max(2,Math.floor(w)); h=Math.max(2,Math.floor(h));
    if(targets.length&&canvas.width===w&&canvas.height===h)return;
    for(const t of targets){g.deleteFramebuffer(t.buffer);g.deleteTexture(t.tex);}
    targets=[];
    canvas.width=w;canvas.height=h;
    for(let i=0;i<7;i++) targets.push(target(Math.max(1,w>>i),Math.max(1,h>>i)));
  };
  this.render=(a,time,motion=0)=>{
    const w=canvas.width,h=canvas.height;
    const dim=Math.min(h,w*1.25);
    const views={uSize:[w,h],uCenter:[a.x,a.y]};
    draw(scene,targets[0],{uTable:tbl,uDust:grain,uSky:panorama.tex},
      {uScale:dim*a.r,uAz:a.az,uEl:a.el,uRoll:a.roll,uTime:time,uCurve:a.curve??1},views);
    for(let i=1;i<7;i++) draw(bloom,targets[i],{uSource:targets[i-1].tex},{},{},{uFirst:i===1?1:0});
    const [s,t1,t2,t3,t4,t5,t6]=targets;
    draw(film,null,{uScene:s.tex,uSmall:t1.tex,uMid:t2.tex,uWide:t3.tex,uGlow:t4.tex,uHaze:t5.tex,uMist:t6.tex},
        {uExposure:a.exposure||1,uKinetic:motion},views);
  };
  this.lost=()=>g.isContextLost();
}
