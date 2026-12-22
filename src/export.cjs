const {chromium}=require('playwright');
const {spawn}=require('child_process');
const {once}=require('events');
const {pathToFileURL}=require('url');
const path=require('path'),fs=require('fs');
const base=path.resolve(__dirname,'..');
const dir=path.join(base,'output/playwright');
require('child_process').execFileSync(process.execPath,[path.join(__dirname,'build.cjs'),'--probe']);
const bins=path.join(base,'output/tools/imageio_ffmpeg/binaries');
const ffmpeg=process.env.FFMPEG || (fs.existsSync(bins)?path.join(bins,fs.readdirSync(bins).find(s=>s.endsWith('exe'))):'ffmpeg');
async function main(){
  const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu']});
  try{
    const p=await b.newPage({viewport:{width:1366,height:768}});
    p.on('console',m=>{if(m.type()==='error')console.error(m.text())});p.on('pageerror',console.error);
    await p.goto(pathToFileURL(path.join(dir,'probe.html')).href);
    await p.addScriptTag({path:path.join(base,'src/flight.js')});
    const audioPath=path.resolve(base,'output/score.pcm');
    const audio=await p.evaluate(async()=>{
        const ctx=new OfflineAudioContext(2,48000*36,48000);
        const music=new HorizonSound();
        music.init(ctx);music.enabled=true;
        music.volume.gain.setValueAtTime(0,0);
        music.volume.gain.linearRampToValueAtTime(.81,1.9);
        music.volume.gain.setValueAtTime(.81,33);
        music.volume.gain.linearRampToValueAtTime(0,35.95);
        music.tick();music.cue('fly');
        async function score(){
          for(let j=1;j<180;j++){
            await ctx.suspend(j*.2);
            const f=flight(j*.2);
            music.tick();music.setMotion(f.speed,Math.sin(f.el));
            if(j===53||j===132)music.cue('pulse');
            if(j===92)music.cue('orbit');
            if(j===160)music.cue('return');
            ctx.resume();
          }
        }
        const task=score();
        const data=await ctx.startRendering();
        await task;
        const samples=new Int16Array(data.length*2);
        for(let c=0;c<2;c++){
          const samples1=data.getChannelData(c);
          for(let j=0;j<data.length;j++)samples[2*j+c]=Math.max(-32766,Math.min(32766,samples1[j]*32766));
        }
        const bytes=new Uint8Array(samples.buffer);
        let bin='';for(let j=0;j<bytes.length;j+=16384)bin+=String.fromCharCode(...bytes.subarray(j,j+16384));
        return btoa(bin);
    });
    fs.writeFileSync(audioPath,Buffer.from(audio,'base64'));
    console.log('sound ready');
    const poster=await p.evaluate(()=>{
       r.resize(3840,2160);
       r.render({...a,x:.5,y:.51,r:.236},3.6);
       return c.toDataURL('image/jpeg',.98).split(',')[1]
    });
    fs.writeFileSync(path.join(base,'事件视界-4K.jpg'),Buffer.from(poster,'base64'));
    const rate=30;
    const ff=spawn(ffmpeg,['-y','-v','error','-f','image2pipe','-framerate',String(rate),'-vcodec','mjpeg','-i','pipe:0','-f','s16le','-ar','48000','-ac','2','-i',audioPath,'-af','loudnorm=I=-16:TP=-1.8:LRA=14','-c:a','aac','-ar','48000','-b:a','192k','-c:v','libx264','-crf','16','-threads','6','-preset','fast','-pix_fmt','yuv420p','-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-movflags','+faststart',path.join(base,'飞越黑洞.mp4')], {windowsHide:true,stdio:['pipe','ignore','inherit']});
    const done=once(ff,'exit');
    done.catch(e=>console.error('FFmpeg not found or failed',e.message));
    await p.evaluate(()=>r.resize(1920,1080));
    for(let frame=0;frame<36*rate;frame++){
        const jpg=await p.evaluate(t=>{
          const f=flight(t);
          f.exposure=Math.min(1,(t+.15)/1.1,Math.max(.00001,(36-t)/1.4));
          r.render(f,3+t,f.speed);
          return c.toDataURL('image/jpeg',.973).split(',')[1];
        },frame/rate);
        if(!ff.stdin.write(Buffer.from(jpg,'base64')))await once(ff.stdin,'drain');
        if(frame%90==0)console.log('frame',frame);
    }
    ff.stdin.end();const [exit]=await done;console.log('exit',exit);
  }finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
