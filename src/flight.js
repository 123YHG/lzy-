// Seconds, horizontal and vertical centre, image radius, azimuth, elevation, roll, speed.
const duration=36;
const pathKeys=[
[0,.557,.541,.222,-.17,.109,-.215,.04],
[3.5,.5,.494,.179,.014,.082,-.06,.18],
[7,.373,.449,.259,.39,.041,.10,.47],
[10,.195,.353,.435,1.04,.066,.32,.96],
[12.4,.235,.41,.487,1.72,.158,.62,.83],
[15,.481,.447,.236,2.33,.54,.92,.55],
[18.6,.50,.50,.109,2.84,1.47,1.49,.34],
[21.3,.542,.535,.143,3.43,1.18,1.87,.52],
[24.9,.768,.682,.411,4.26,.24,2.78,.86],
[27.4,.829,.575,.475,4.97,.073,3.19,1],
[30.6,.539,.5,.199,5.58,.026,3.46,.6],
[33,.5,.5,.14,5.86,.051,3.30,.26],
[36,.5,.5,.233,6.113,.125,2.99,.04]
];
const channels=['x','y','r','az','el','roll','speed'];
const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(x,min=0,max=1)=>Math.max(min,Math.min(max,x));
const ease=t=>t*t*(3-2*t);
function flight(t,mobile=0){
  t=clamp(t,0,duration);
  const keys=pathKeys;
  let i=0;
  while(i<keys.length-2&&keys[i+1][0]<t)i++;
  const p=keys[i],q=keys[i+1],a=keys[Math.max(0,i-1)],b=keys[Math.min(keys.length-1,i+2)];
  const dt=q[0]-p[0], v=(t-p[0])/dt, v2=v*v;
  const f={};
  channels.forEach((key,j)=>{
    const n=j+1;
    const vp=i==0?0:(q[n]-a[n])/(q[0]-a[0])*dt;
    const vq=i==keys.length-2?0:(b[n]-p[n])/(b[0]-p[0])*dt;
    f[key]=mix(p[n],q[n],ease(v))+v*(1.-v)*(1.-v)*vp+v2*(v-1.)*vq;
  });
  f.x=mix(f.x,.5,.45*mobile);
  f.y=mix(f.y,.51,.7*mobile);
  f.r*=1+mobile*.025;
  return f;
}
