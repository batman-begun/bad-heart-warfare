import {makeWorld} from './world.js'
import {Run,wrap} from './sim.js'
import {fx} from './overlay.js'
import {createMotion} from './motion.js'
import {audio} from './audio.js'
const $=id=>document.getElementById(id)
const paths={gear:'M9 2h6l.7 3 2 1L21 5l2 5-3 2v2l2 2-3 4-3-1-2 1-.5 2H9l-.5-3-2-1-3 1-2-5 2.7-2v-2L2 8l3-4 3 1z M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',sound:'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',mute:'M3 9h4l5-5v16l-5-5H3z M16 9l6 6m0-6-6 6',left:'m15 5-7 7 7 7',right:'m9 5 7 7-7 7',play:'M5 3v18l15-9Z',book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',trophy:'M6 3h12v5q0 7-6 7T6 8ZM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v5m-5 1h10',pause:'M8 5v14m8-14v14',close:'m5 5 14 14M5 19 19 5',aim:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0M12 1v6m0 10v6M1 12h6m10 0h6',fire:'M12 2c-1 6-8 9-8 13a8 8 0 0 0 16 0c0-4-2-6-3-7l-2 4z'}
const icon=n=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="'+(n==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(n==='pause'?4:1.9)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[n]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(b=>b.innerHTML=icon(b.dataset.icon))
const read=k=>{try{return JSON.parse(localStorage.getItem('bhw.'+k))}catch{}}
const save=(k,v)=>{try{localStorage.setItem('bhw.'+k,JSON.stringify(v))}catch{}}
const prefs={lang:/^en/.test(navigator.language)?1:/^zh/.test(navigator.language)?2:0,diff:1,control:0,auto:true,mute:false,volume:.8,sens:1,gyro:1,vibe:true,low:matchMedia('(prefers-reduced-motion: reduce)').matches,quality:'auto',...read('settings2')}
const t=(vn,en,zh)=>[vn,en,zh][prefs.lang]||en,byMode=()=>[t('Thư giãn','Relaxed','休闲'),t('Tiêu chuẩn','Standard','标准'),t('Bão lửa','Storm','风暴')][prefs.diff]
let data,run,scene,active=false,frame=0,lag=0,aim=null,manual=null,keys=new Set(),snap=null,dialog='',noticeUntil=0,audioTimer=0,lastVibe=0,toastTimer=0,visibleTime=0
const motion=createMotion(),screen=$('world')
function sync(){
 if($('off').textContent)$('off').textContent=t('Sẵn sàng chơi offline','Offline ready','可离线游玩');document.documentElement.lang=['vi','en','zh'][prefs.lang];$('guide').disabled=!data
 $('mode').textContent=byMode();$('start').innerHTML=icon('play')+t('Vào trận','Play campaign','开始战役')
 $('guide').innerHTML=icon('book')+t('Sổ tay chiến đấu','Field manual','作战手册')
 $('best').innerHTML=icon('trophy')+t('Kỷ lục','High score','最高分')+' <b>'+Number(read('best'+prefs.diff)||0).toLocaleString()+'</b>'
 $('mute').innerHTML=icon(prefs.mute?'mute':'sound');$('mute').ariaLabel=t('Âm thanh','Sound','音效')
 audio.set(prefs.mute?0:prefs.volume,.85,.72);save('settings2',prefs)
}
function toast(s){clearTimeout(toastTimer);$('toast').textContent=s;toastTimer=setTimeout(()=>$('toast').textContent='',2700)}
function notice(s,seconds=2){$('notice').textContent=s;noticeUntil=visibleTime+seconds}
function clear(){aim=manual=snap=null;keys.clear();run?.cancel();if(prefs.vibe)navigator.vibrate?.(0)}
function freeze(){active=false;cancelAnimationFrame(frame);clear();audio.pause()}
function show(name,heading,content,back){
 dialog=name;$('modal').hidden=false;$('panel').innerHTML='<div class="head"><h2>'+heading+'</h2>'+(back?'<button id="close" aria-label="Close">'+icon('close')+'</button>':'')+'</div>'+content;$('panel').scrollTop=0
 if(back)$('close').onclick=back
}
function dismiss(){dialog='';$('modal').hidden=true;$('panel').innerHTML=''}
function home(){freeze();run=null;dismiss();$('home').hidden=false;$('arena').hidden=true;motion.stop();sync()}
function fullscreen(){try{if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().then(()=>screenOrientation()).catch(()=>toast(t('Hãy mở bằng trình duyệt hoặc cài game','Open in your browser or install the game','请在浏览器打开')));else toast(t('Thêm vào Màn hình chính để mở rộng','Use Add to Home Screen','请添加到主屏幕'))}catch{}}
function screenOrientation(){try{window.screen.orientation.lock('landscape').catch(()=>{})}catch{}}
$('expand').onclick=fullscreen
$('mute').onclick=()=>{prefs.mute=!prefs.mute;sync()}
$('prev').onclick=()=>{prefs.diff=(prefs.diff+2)%3;sync()};$('next').onclick=()=>{prefs.diff=(prefs.diff+1)%3;sync()}
const btn=(id,s,primary=false)=>'<button class="'+(primary?'primary':'full')+'" id="'+id+'">'+s+'</button>'
const back=()=>run?pause():dismiss()
function settings(){
 const select=(key,name,opts)=>'<label class="row">'+name+'<select id="'+key+'">'+opts.map((v,i)=>'<option value="'+i+'" '+(i==prefs[key]?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'
 const slider=(key,name,min=.3,max=2)=>'<label class="row">'+name+'<input type="range" id="'+key+'" min="'+min+'" max="'+max+'" step=".05" value="'+prefs[key]+'"></label>'
 const check=(key,name)=>'<label class="row">'+name+'<input type="checkbox" id="'+key+'" '+(prefs[key]?'checked':'')+'></label>'
 show('settings',t('Cài đặt','Settings','设置'),
 select('lang',t('Ngôn ngữ','Language','语言'),['Tiếng Việt','English','中文'])+
 select('control',t('Điều khiển','Controls','操控'),[t('Cảm ứng','Touch','触摸'),t('Nghiêng máy','Motion','倾斜'),t('Kết hợp','Hybrid','混合')])+
 check('autoSet',t('Tự động bắn','Auto fire','自动射击'))+
 slider('sens',t('Độ nhạy vuốt','Swipe sensitivity','滑动灵敏度'))+
 (prefs.control?slider('gyro',t('Độ nhạy nghiêng','Motion sensitivity','倾斜灵敏度')):'')+
 slider('volume',t('Âm lượng','Volume','音量'),0,1)+
 check('vibe',t('Rung','Vibration','震动'))+check('low',t('Giảm chuyển động','Reduce motion','减少动态效果'))+
 '<label class="row">'+t('Đồ họa','Graphics','画质')+'<select id="quality">'+['auto','low','high'].map((q,i)=>'<option '+(prefs.quality===q?'selected':'')+' value="'+q+'">'+[t('Tự động','Auto','自动'),t('Thấp','Low','低'),t('Cao','High','高')][i]+'</option>').join('')+'</select></label>'+
 btn('save',t('Xong','Done','完成'),true),back)
 $('autoSet').checked=prefs.auto
 for(let el of $('panel').querySelectorAll('input,select'))el.oninput=()=>{
 let k=el.id==='autoSet'?'auto':el.id;prefs[k]=el.type==='checkbox'?el.checked:k==='quality'?el.value:+el.value
 if(k==='volume')prefs.mute=false
 if(k==='control'){motion.stop();if(prefs.control)requestSensor()}
 sync();if(k==='lang'||k==='control')settings()
 }
 $('save').onclick=back
}
$('settings').onclick=settings
function guide(){
 show('guide',t('Sổ tay chiến đấu','Field manual','作战手册'),
 '<p>'+t('Giữ BASTION 01 qua 10 đợt. Kéo để xoay tháp pháo 360°. Chạm vào địch để xoay nhanh, giữ ngón tay để bắn tự động khi tâm ngắm chuyển xanh.','Hold BASTION 01 for 10 waves. Drag to turn 360°. Touch an enemy to turn toward it. Hold contact to auto-fire under the green reticle.','守住基地十波。滑动旋转炮塔，触碰敌人快速瞄准，按住屏幕自动开火。')+'</p><p>'+t('Radar bên phải báo hướng địch. Dấu ! cảnh báo sắp trúng đạn. Chạm tên súng để đổi nhanh, nhấn giữ để chọn. Nút bên cạnh kích hoạt hỗ trợ, chọn lại giữa hai đợt.','The radar shows enemy bearings. ! warns of incoming damage. Tap the weapon to cycle or hold to select. Use support beside it and change support between waves.','雷达显示方向，！为受击提醒。点击武器切换，长按选择。每波结束可更换支援。')+'</p><p>'+t('Đổi chế độ nghiêng máy trong Cài đặt. Với bắn tay, giữ nút lửa hoặc phím Space. Bàn phím dùng WASD, Q/E, F và Esc.','Enable tilt in Settings. For manual fire hold the flame button or Space. Use WASD, Q/E, F and Esc on desktop.','设置可开启倾斜。手动射击使用火焰按钮或空格键。')+'</p><h3>'+t('Kho vũ khí','Arsenal','武器库')+'</h3>'+
 data.weapons.map(w=>'<div class="row">'+w.name+'<small>'+t('Đợt','Wave','波')+' '+w.unlockWave+'</small></div>').join('')+
 '<p>'+t('Chơi ngang để quan sát rộng hơn. Cài từ menu trình duyệt hoặc Thêm vào Màn hình chính.','Play in landscape for a wider view. Install through your browser or Add to Home Screen.','横屏视野更宽。可添加到主屏幕。')+'</p>',back)
}
$('guide').onclick=guide
async function requestSensor(){
 if(!await motion.enable())fallback()
}
function fallback(){motion.stop();prefs.control=0;sync();if(dialog==='settings')settings();toast(t('Không có cảm biến. Dùng cảm ứng.','Motion unavailable. Touch enabled.','传感器不可用，已切换触摸。'))}
function buzz(ms){let now=performance.now();if(prefs.vibe&&now-lastVibe>98){lastVibe=now;navigator.vibrate?.(ms)}}
function event(kind,e){
 fx.event(kind,e,run,prefs.low);if(kind==='explosion'&&!prefs.low)scene.flash(e,visibleTime)
 if(kind==='shot'){audio.shot(run.gun.id);buzz([15,36,60,40,12,78][run.wi])}
 else{audio.fx(kind,e?Math.sin(e.angle-run.yaw):0);if(kind==='hurt')buzz([70,32,38]);if(kind==='special')buzz(40)}
}
function size(){scene?.resize(innerWidth,innerHeight,prefs.quality);fx.resize($('scope'),innerWidth,innerHeight)}
function supportTitle(i){return [[t('Sửa chữa','Repair','修复'),t('+100 HP','+100 HP','+100 HP')],['EMP',t('Dừng robot 4 giây','Stun robots 4s','机器人停机4秒')],[t('Lá chắn','Shield','护盾'),t('Giảm 65% sát thương 6 giây','65% protection for 6s','减伤65% 6秒')],[t('Pháo kích','Strike','炮击'),t('Đánh mọi địch trong tầm nhìn','Hit all visible enemies','打击视野内敌人')]][i]}
function menuChoices(support){
 const list=support?data.supports:data.weapons
 return '<div class="choices">'+list.map((v,i)=>'<button data-idx="'+i+'" class="'+((support?run.si:run.wi)===i?'selected':'')+'" '+(v.unlockWave>run.wave+Number(support)?'disabled':'')+'>'+(support?supportTitle(i)[0]:v.name)+'<small>'+(v.unlockWave>run.wave+Number(support)?t('Mở đợt ','Unlock wave ','解锁 ')+v.unlockWave:support?supportTitle(i)[1]:run.loadout[i].ammo+' / '+v.magazine)+'</small></button>').join('')+'</div>'
}
function arsenal(){if(!active)return;freeze();show('guns',t('Chọn vũ khí','Select weapon','选择武器'),menuChoices(false),resume);for(let el of $('panel').querySelectorAll('[data-idx]'))el.onclick=()=>{run.select(+el.dataset.idx);resume();if(run.gun.id==='interceptor')notice(t('Chỉ bắn mục tiêu trên không','Air targets only','只对空'))}}
function finish(){
 freeze();audio.resume();audio.update([]);audio.fx(run.phase==='lost'?'loss':run.phase==='won'?'win':'wave')
 let key='best'+prefs.diff;if(run.score>+read(key)||!read(key))save(key,run.score)
 const stats='<div class="row"><b>'+run.score.toLocaleString()+' '+t('điểm','pts','分')+'</b><span>'+run.kills+' '+t('hạ gục','kills','击毁')+'</span><span>'+Math.round(100*run.hits/Math.max(1,run.shots))+'%</span></div>'
 if(run.phase==='break'){
 let unlocked=data.weapons.find(w=>w.unlockWave===run.wave+1)
 show('break',t('Đã giữ vững đợt ','Wave cleared · ','已守住第 ')+run.wave,stats+
 '<p>'+t('Hồi tối đa 70 HP và nạp đầy đạn.','Restore up to 70 HP and all ammo.','恢复70点生命和全部弹药。')+(unlocked?'  + '+unlocked.name:'')+'</p><h3>'+t('Chọn hỗ trợ','Select support','选择支援')+'</h3>'+menuChoices(true)+btn('continue',t('Đợt kế tiếp','Next wave','下一波'),true)+btn('exit',t('Về menu','Main menu','主菜单')))
 for(let el of $('panel').querySelectorAll('[data-idx]'))el.onclick=()=>{run.si=+el.dataset.idx;$('panel').querySelector('.selected')?.classList.remove('selected');el.classList.add('selected')}
 $('continue').onclick=()=>{run.next();fx.reset();resume();notice(run.desc.name+(unlocked?'  ·  + '+unlocked.name:''));audio.fx('wave')}
 }else{
 show('result',run.phase==='won'?t('Chiến thắng','Victory','胜利'):t('Cứ điểm thất thủ','Bastion lost','基地失守'),stats+'<p>'+t('Đợt ','Wave ','波 ')+run.wave+'/10 · '+t('Chuỗi tốt nhất','Top streak','最高连击')+' ×'+run.bestCombo+'</p>'+(run.phase==='lost'?btn('retry',t('Thử lại đợt ','Retry wave ','重试第 ')+run.wave,true):'')+btn('again',t('Chơi từ đầu','Play from start','重新开始'),run.phase==='won')+btn('exit',t('Về menu','Main menu','主菜单')))
 if($('retry'))$('retry').onclick=()=>{run.retry();fx.reset();resume();notice(run.desc.name)}
 $('again').onclick=start
 }
 $('exit').onclick=home
}
function pause(){if(!run||run.phase!=='fight')return;freeze()
 show('paused',t('Tạm dừng','Paused','暂停'),btn('continue',t('Tiếp tục','Resume','继续'),true)+btn('setup',t('Cài đặt','Settings','设置'))+btn('how',t('Sổ tay chiến đấu','Field manual','作战手册'))+'<div class="flex">'+btn('newgame',t('Chơi lại','Restart','重开'))+btn('exit',t('Về menu','Main menu','主菜单'))+'</div>',resume)
 $('continue').onclick=resume;$('setup').onclick=settings;$('how').onclick=guide
 $('newgame').onclick=()=>confirmExit(start);$('exit').onclick=()=>confirmExit(home)
}
function confirmExit(fn){show('confirm',t('Dừng trận hiện tại?','End this run?','结束战斗？'),btn('yes',t('Xác nhận','Confirm','确定'),true),pause);$('yes').onclick=fn}
$('pause').onclick=pause
let missing=0,prevSensor
function resume(){
 clear();dismiss();size();audio.resume();active=true;missing=0;prevSensor=null;motion.calibrate()
 lag=0;last=performance.now();cancelAnimationFrame(frame);frame=requestAnimationFrame(loop)
}
function start(){
 freeze();toast('');audio.unlock();if(prefs.control)requestSensor()
 try{scene??=makeWorld(screen)}catch(err){console.error(err);home();toast(t('Không khởi tạo được đồ họa. Tải lại trang.','Renderer failed. Reload the page.','图形加载失败。'));return}
 $('arena').hidden=false;$('home').hidden=true;run=new Run(data,prefs.diff,event);fx.reset();resume()
 notice(t('Chạm vào địch và giữ để bắn · Vuốt để xoay','Touch and hold an enemy · Drag to turn','触碰并按住敌人射击 · 滑动转向'),3.2)
}
$('start').onclick=start
function special(){if(active&&run.activate()===false)notice(t('Máu đã đầy','Hull intact','生命已满'),1)}
$('special').onclick=special
function cycle(by=1){if(!active)return;let n=Math.min(6,run.wave);if(n===1){notice(t('Mở súng tiếp theo ở đợt 2','Next weapon unlocks in wave 2','第2波解锁武器'));return}run.select((run.wi+n+by)%n);if(run.gun.id==='interceptor')notice(t('Chỉ bắn mục tiêu trên không','Air targets only','只对空'))}
let hold
$('gun').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);hold=setTimeout(()=>{hold=null;arsenal()},410)}
$('gun').onpointerup=()=>{if(hold){clearTimeout(hold);hold=null;cycle()}}
$('gun').onpointercancel=()=>{clearTimeout(hold);hold=null};$('gun').oncontextmenu=e=>e.preventDefault()
$('auto').onclick=()=>{clear();prefs.auto=!prefs.auto;sync();notice(prefs.auto?'AUTO':t('Giữ nút lửa để bắn','Hold fire button','按住射击'))}
$('cal').onclick=()=>{motion.calibrate();prevSensor=null;notice(t('Đã cân bằng','Calibrated','已校准'))}
$('fire').onpointerdown=e=>{if(!active)return;e.currentTarget.setPointerCapture(e.pointerId);manual=e.pointerId}
screen.onpointerdown=e=>{
 if(!active||aim||e.button!==0)return
 screen.setPointerCapture(e.pointerId);aim={id:e.pointerId,x:e.clientX,y:e.clientY}
 let nearest=run.foes.filter(a=>a.visible&&a.scale>.3).sort((a,b)=>Math.hypot(a.x-aim.x,a.y-aim.y)-Math.hypot(b.x-aim.x,b.y-aim.y))[0]
 if(nearest&&Math.hypot(nearest.x-aim.x,nearest.y-aim.y)<nearest.radius+19){
 aim.target=nearest;snap={yaw:nearest.angle,pitch:Math.atan2(nearest.pos.y+nearest.center-6.5,nearest.dist)}
 }else if(e.clientX<50||e.clientX>innerWidth-50)run.move(e.clientX<50?-1:1,0)
}
screen.onpointermove=e=>{
 if(!active||aim?.id!==e.pointerId)return
 let dx=e.clientX-aim.x,dy=e.clientY-aim.y;aim.x=e.clientX;aim.y=e.clientY
 if(prefs.control===1)return
 if(Math.abs(dx)+Math.abs(dy)>1){snap=null;aim.target=null}
 let s=prefs.sens/Math.min(innerWidth,innerHeight)
 run.move(dx*s*2.38,-dy*s*1.42)
}
function up(e){if(e.pointerId===aim?.id)aim=null;if(e.pointerId===manual)manual=null}
for(let k of ['pointerup','pointercancel','lostpointercapture'])addEventListener(k,up)
addEventListener('keydown',e=>{
 if(e.code==='Escape'){if(active)pause();else if($('close'))$('close').click();return}
 if(!active)return
 if(e.code==='Space')e.preventDefault()
 if(e.repeat)return;keys.add(e.code)
 if(e.code==='KeyQ')cycle(-1);if(e.code==='KeyE')cycle();if(e.code==='KeyF')special()
 if(/^Digit[1-6]$/.test(e.code))run.select(+e.key-1)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('resize',size)
addEventListener('blur',()=>{if(active)pause()})
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(active)pause();audio.pause()}})
window.screen.orientation?.addEventListener('change',()=>{if(active)pause()})
screen.addEventListener('webglcontextlost',e=>{e.preventDefault();if(active)pause();toast(t('Đang khôi phục đồ họa','Restoring renderer','正在恢复图形'))})
screen.addEventListener('webglcontextrestored',()=>{size();toast(t('Đã khôi phục','Restored','已恢复'))})
function input(dt){
 let x=(keys.has('KeyD')||keys.has('ArrowRight'))-(keys.has('KeyA')||keys.has('ArrowLeft')),y=(keys.has('KeyW')||keys.has('ArrowUp'))-(keys.has('KeyS')||keys.has('ArrowDown'))
 if(x||y){snap=null;if(aim)aim.target=null}
 if(prefs.auto&&aim?.target&&run.foes.includes(aim.target)){
 let e=aim.target;snap={yaw:e.angle,pitch:Math.atan2(e.pos.y+e.center-6.5,e.dist)}
 }
 run.move(x*dt*1.3,y*dt*.82)
 if(snap){let a=wrap(snap.yaw-run.yaw),b=snap.pitch-run.pitch;run.move(a*.43,b*.43);if(Math.abs(a)+Math.abs(b)<.004)snap=null}
 let sensor=false
 if(prefs.control){
 let p=motion.sample()
 if(!p){prevSensor=null;if((missing+=dt)>2.2)fallback()}
 else{missing=0;sensor=true
 if(prefs.control===1){let rate=a=>Math.sign(a)*Math.pow(Math.abs(a)*2,1.5)*prefs.gyro*dt
 run.move(2.8*rate(p.x-.5),-1.92*rate(p.y-.5))}
 else if(prevSensor)run.move((p.x-prevSensor.x)*.79*prefs.gyro,(prevSensor.y-p.y)*.64*prefs.gyro)
 prevSensor=p}
 }
 return prefs.auto?!!(aim||sensor||keys.has('Space')||x||y):manual!==null||keys.has('Space')
}
function hud(){
 const set=(id,s)=>{if($(id).innerHTML!==s)$(id).innerHTML=s}
 set('hp','HP '+Math.ceil(run.hp/10)+'%');$('health').firstChild.style.width=run.hp/10+'%';$('health').firstChild.style.backgroundColor=run.hp<300?'#ff6044':'#83e7c0'
 set('score',run.score.toLocaleString());set('wave',t('ĐỢT ','WAVE ','波 ')+run.wave+'/10  ·  '+run.left+' '+t('ĐỊCH','LEFT','目标')+(run.desc.maxDurationS-run.clock<15?'  '+Math.ceil(run.desc.maxDurationS-run.clock)+'s':''))
 set('gun',run.gun.name+'<small>'+run.gun.ammo+' / '+run.gun.magazine+'  ↻</small>');$('gun').style.background='linear-gradient(to right,#7f3824d9 '+run.gun.heat+'%,#08131de3 '+run.gun.heat+'%)'
 set('special',supportTitle(run.si)[0]+'<small>'+(run.spCD>0?Math.ceil(run.spCD)+'s':t('Sẵn sàng','Ready','就绪'))+'</small>')
 $('special').disabled=run.spCD>0
 $('fire').hidden=prefs.auto;$('cal').hidden=!prefs.control;set('auto',prefs.auto?'AUTO':t('TAY','MANUAL','手动'))
 if(visibleTime>=noticeUntil)$('notice').textContent=''
}
let last=0,slow=0
function loop(time){
 if(!active)return
 let dt=Math.min(.17,Math.max(0,(time-last)/1000));last=time;lag+=dt;visibleTime+=dt
 if(dt>.036)slow+=dt;else slow=Math.max(0,slow-dt)
 if(slow>1.25&&prefs.quality==='auto'){scene.resize(innerWidth,innerHeight,'low');slow=-1000}
 while(lag>=1/60&&run.phase==='fight'){
 run.step(1/60,r=>{scene.place(r);return r.target(innerWidth,innerHeight,prefs.auto)},input(1/60),prefs.auto)
 lag-=1/60
 }
 if(run.phase!=='fight'){finish();return}
 scene.draw(run,visibleTime,fx.kick);fx.draw(run,dt,prefs.auto,prefs.low);hud()
 if((audioTimer-=dt)<=0){audioTimer=.1;audio.update(run.foes.map(e=>({id:e.uid,family:e.audioFamily,pan:Math.sin(e.angle-run.yaw),volume:Math.min(1,34/e.dist)*e.scale})))}
 frame=requestAnimationFrame(loop)
}
sync()
try{data=await (await fetch('/mvp.json')).json();$('guide').disabled=false;$('start').disabled=false}catch{toast('Tải dữ liệu thất bại · Reload');$('start').disabled=false;$('start').onclick=()=>location.reload()}
if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{$('off').textContent=t('Sẵn sàng chơi offline','Offline ready','可离线游玩')}).catch(()=>{})
