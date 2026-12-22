// node src/build.cjs    (no dependencies)
const fs=require('fs'),path=require('path');
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8');
const glsl=Object.fromEntries(['sky','scene','bloom','film'].map(n=>[n,read(n+'.glsl')]));
const join=f=>path.resolve(__dirname,'..',f);
let code='const glsl='+JSON.stringify(glsl)+';\n'+read('engine.js')+'\n'+read('sound.js');
if(process.argv.includes('--probe')){
   fs.mkdirSync(join('output/playwright'),{recursive:true});
   fs.writeFileSync(join('output/playwright/probe.html'), '<!doctype html><meta charset="utf-8"><style>*{margin:0}canvas{display:block;width:100%;height:100vh}</style><canvas></canvas><script>'+code+
   'const c=document.querySelector("canvas"),r=new Renderer(c);r.resize(innerWidth,innerHeight);const a={x:.557,y:.541,r:.222,az:-.17,el:.109,roll:-.215};r.render(a,3);<'+ '/script>');
}else{
  const html=read('page.html').replace('/*STYLE*/',()=>read('style.css')).replace('/*APP*/',()=>code+'\n'+read('flight.js')+'\n'+read('app.js')).replace('/*COVER*/','data:image/jpeg;base64,'+fs.readFileSync(path.join(__dirname,'cover.jpg')).toString('base64'));
  fs.writeFileSync(join('事件视界.html'), html);
}
