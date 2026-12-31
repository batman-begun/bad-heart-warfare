// Bad Heart: Warfare. Original DSP sample atlas, 32 kHz mono PCM16.
// Transients, shaped noise, room convolution, layered mechanical harmonics.
// Atlas offsets are source frames, rescaled once at decode for the device.
const bank = {"rotary":[[0,13760],[13760,13760],[27520,13760],[41280,13760],[55040,13760]],"autocannon":[[68800,27520],[96320,27520],[123840,27520],[151360,27520],[178880,27520]],"explosion":[[206400,61440],[267840,61440],[329280,61440],[390720,61440]],"guided":[[452160,41600],[493760,41600]],"interceptor":[[535360,24960],[560320,24960]],"laser":[[585280,7040],[592320,7040],[599360,7040]],"railgun":[[606400,50560],[656960,50560]],"hit":[[707520,9632],[717152,9632],[726784,9632],[736416,9632],[746048,9632]],"hurt":[[755680,24000],[779680,24000],[803680,24000]],"reload":[[827680,22080]],"switch":[[849760,22080]],"lock":[[871840,5760]],"win":[[877600,57600]],"loss":[[935200,57600]],"special":[[992800,57600]],"wave":[[1050400,26240]],"delta":[[1076640,64000]],"drone":[[1140640,64000]],"aircraft":[[1204640,64000]],"helicopter":[[1268640,64000]],"armored":[[1332640,64000]],"robot":[[1396640,64000]],"boat":[[1460640,64000]],"infantry":[[1524640,64000]],"surf":[[1588640,160000]],"wind":[[1748640,160000]]};
const cap=(x,max=1)=>Math.max(0,Math.min(max,Number.isFinite(x)?x:0));
const pan=x=>cap(x+1,2)-1;
let ctx,out,effects,environment,limiter,loading,clips,active=false;
let levels=[.75,.8,.65];
const voices=[], motors=new Map(), bed=[], last={}, choice={};
const amps={rotary:.84,autocannon:1,guided:1,interceptor:.94,laser:.69,railgun:1.1,hit:.41,hurt:.94,lock:.48,switch:.55,reload:.68,wave:.67,win:.93,loss:.9,special:.88,explosion:1.15};
const motorAmps={drone:.2,helicopter:.32,armored:.17,robot:.16,delta:.21,infantry:.15,boat:.15,aircraft:.2};
function ramp(param,value,seconds=.02){
 param.cancelScheduledValues(ctx.currentTime);
 param.setTargetAtTime(value,ctx.currentTime,seconds);
}
function set(master=.75,sfx=.8,ambient=.65){
 levels=[cap(master),cap(sfx),cap(ambient)];
 if(!out)return;
 ramp(out.gain,active?levels[0]:0);
 ramp(effects.gain,levels[1]);
 ramp(environment.gain,levels[2]);
}
function initialize(){
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!Audio)return false;
 ctx=new Audio({latencyHint:'interactive'});
 out=ctx.createGain();out.gain.value=0;
 effects=ctx.createGain();environment=ctx.createGain();
 limiter=ctx.createDynamicsCompressor();
 limiter.threshold.value=-13;limiter.knee.value=9;
 limiter.ratio.value=7;limiter.attack.value=.002;limiter.release.value=.155;
 effects.connect(limiter);environment.connect(limiter);
 limiter.connect(out);out.connect(ctx.destination);set(...levels);
 return true;
}
async function load(){
 const response=await fetch(new URL('./sfx/warfare.wav',import.meta.url));
 if(!response.ok)throw Error('Audio pack unavailable');
 const raw=await ctx.decodeAudioData(await response.arrayBuffer());
 const data=raw.getChannelData(0), ratio=raw.sampleRate/32000;
 const result={};
 for(const [name,ranges] of Object.entries(bank)){
  result[name]=ranges.map(([start,count])=>{
   const first=Math.round(start*ratio),end=Math.min(data.length,Math.round((start+count)*ratio));
   const clip=ctx.createBuffer(1,end-first,raw.sampleRate);
   clip.getChannelData(0).set(data.subarray(first,end));
   return clip;
  });
 }
 clips=result;
 if(active)background();
}
async function unlock(){
 try{
  if(!ctx&&!initialize())return false;
  active=true;set(...levels);
  const resumePromise=ctx.state==='running'?Promise.resolve():ctx.resume();
  if(!loading)loading=load().catch(e=>{loading=null;throw e});
  await Promise.all([resumePromise,loading]);
  if(active)background();
  return active&&ctx.state==='running';
 }catch{return false}
}
function trim(voice){
 if(!voice||voice.stopping)return;
 voice.stopping=true;
 ramp(voice.gain.gain,0,.007);
 try{voice.node.stop(ctx.currentTime+.04)}catch{}
}
function emit(name,volume,position,loop=false,channel=effects,rate=1,priority=1){
 if(!active||!clips?.[name])return;
 const source=ctx.createBufferSource(), pool=clips[name];
 let variant=Math.floor(Math.random()*pool.length);
 if(pool.length>1&&variant===choice[name])variant=(variant+1)%pool.length;
 choice[name]=variant;
 source.buffer=pool[variant];
 source.loop=loop;source.playbackRate.value=rate;
 const gain=ctx.createGain(),panner=ctx.createStereoPanner?.();
 gain.gain.value=loop?0:volume;
 source.connect(gain);
 if(panner){panner.pan.value=pan(position);gain.connect(panner);panner.connect(channel)}
 else gain.connect(channel);
 const voice={name,gain,panner,node:source,priority};
 source.onended=()=>{
  const index=voices.indexOf(voice);
  if(index!==-1)voices.splice(index,1);
  source.disconnect();gain.disconnect();panner?.disconnect();
 };
 if(loop)ramp(gain.gain,volume,.07);
 source.start(0,loop?Math.random()*source.buffer.duration:0);
 return voice;
}
function background(){
 if(!active||!clips||bed.length)return;
 bed.push(emit('surf',.17,-.53,true,environment,1),emit('wind',.12,.49,true,environment,.97));
}
function pause(){
 active=false;
 if(!ctx)return;
 ramp(out.gain,0,.008);
 [...voices,...motors.values(),...bed].forEach(trim);
 voices.length=bed.length=0;motors.clear();
 for(const key in last)delete last[key];
}
function fx(kind,position=0,gain=1){
 if(!active||!clips||!Object.hasOwn(amps,kind)||gain<=0)return;
 const now=ctx.currentTime;
 const minGap=kind==='explosion'?.032:kind==='hit'?.045:kind==='hurt'?.10:.015;
 if(now-(last[kind]??-1)<minGap)return;
 last[kind]=now;
 const priority=['hurt','win','loss','special','explosion','wave'].includes(kind)?3:kind==='hit'?1:2;
 if(voices.length>=18){
  const weakest=voices.reduce((a,b)=>a.priority<=b.priority?a:b);
  if(weakest.priority>priority)return;
  voices.splice(voices.indexOf(weakest),1);
  trim(weakest);
 }
 const voice=emit(kind,amps[kind]*cap(gain,1.25),position,false,effects,.965+Math.random()*.07,priority);
 if(voice)voices.push(voice);
}
function update(list=[]){
 if(!active||!clips)return;
 const selected=list.filter(e=>Object.hasOwn(motorAmps,e.family)&&e.volume>.015)
  .sort((a,b)=>b.volume+(motors.has(b.id)?.07:0)-a.volume-(motors.has(a.id)?.07:0)).slice(0,8);
 const keep=new Set(selected.map(e=>e.id));
 for(const [id,v] of motors)if(!keep.has(id)){trim(v);motors.delete(id)}
 const balance=1/Math.sqrt(Math.max(1,selected.length*.43));
 for(const {id,family,pan:azimuth,volume} of selected){
  const amp=cap(volume)*motorAmps[family]*balance;
  let v=motors.get(id);
  if(v&&v.name!==family){trim(v);motors.delete(id);v=null}
  if(!v){
   v=emit(family,amp,azimuth,true,effects,.94+Math.random()*.12);
   motors.set(id,v);
  }else{
   ramp(v.gain.gain,amp,.065);
   if(v.panner)ramp(v.panner.pan,pan(azimuth),.065);
  }
 }
}
export const audio={unlock,set,pause,resume:unlock,shot:weaponId=>fx(weaponId),fx,update};
