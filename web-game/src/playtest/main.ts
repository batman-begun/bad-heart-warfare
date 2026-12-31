import { createRun, stepRun, pulse, type Difficulty } from './loop';
import { drawScene } from './visual';
import { createSound } from './sound';
import { createMotion } from './motion';
import { copy, type Lang } from './locale';

type Screen = 'home' | 'settings' | 'play' | 'paused' | 'end';
type Mode = 'touch' | 'gyro' | 'hybrid';
type Point = { x: number; y: number };
type Key = keyof (typeof copy)['vi'];
const root = document.querySelector<HTMLElement>('#game')!;
const read = (k: string) => { try { return localStorage.getItem('bhw-night-' + k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem('bhw-night-' + k, v); } catch { /* optional */ } };
const knownLangs = ['vi','en','zh'] as const;
const storedLang = read('lang');
let lang: Lang = knownLangs.includes(storedLang as Lang) ? storedLang as Lang : 'vi';
let soundOn = read('sound') !== 'off';
const difficulties = ['relaxed','standard','storm'] as const;
const storedDifficulty = read('difficulty') as Difficulty;
let difficulty: Difficulty = difficulties.includes(storedDifficulty) ? storedDifficulty : 'standard';
function getBest(level:Difficulty) { return Math.max(0, Number(read(level === 'standard' ? 'best' : 'best-'+level)) || 0); }
let best = getBest(difficulty);
let mode: Mode = 'touch';
let motionState: 'idle' | 'waiting' | 'blocked' = 'idle';
let motionEpoch = 0;
let motionRequestedAt = -Infinity;
let screen: Screen = 'home';
let previous: 'home'|'paused' = 'home';
let run = createRun(undefined,difficulty);
let w = 0, h = 0, last = 0, idleTime = 0;
let flash: (Point & {age:number;hit:boolean}) | undefined;
let keyboardAim: Point | undefined;
let feedback: Key | null = null;
let feedbackUntil = 0;
let inputAt = -Infinity;
const sound = createSound();
const motion = createMotion();
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const t = (k: Key) => copy[lang][k];

root.innerHTML = `
<div class="bh-stage">
 <canvas class="bh-canvas" tabindex="-1"></canvas>
 <header class="bh-head"><strong class="bh-brand">BAD HEART <span> / </span> WARFARE</strong></header>
 <div class="bh-hud" hidden>
  <span class="bh-stat"><span data-label="wave"></span><strong data-val="wave"></strong></span>
  <span class="bh-stat"><span data-label="score"></span><strong data-val="score"></strong></span>
  <span class="bh-stat"><span data-label="health"></span><strong data-val="health"></strong></span>
  <span class="bh-stat"><span data-label="remaining"></span><strong data-val="remaining"></strong></span>
 </div>
 <div class="bh-toast" hidden></div>
 <div class="bh-bottom" hidden><span class="bh-mode"></span></div>
 <div class="bh-tools" hidden>
  <button data-action="pulse" hidden></button>
  <button data-action="mute"></button>
  <button data-action="pause"></button>
 </div>
</div>
<div class="bh-overlay"><section class="bh-panel" role="dialog" aria-modal="true" aria-labelledby="panel-title" tabindex="-1"></section></div>
`;
const get = <T extends HTMLElement = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
const stage = get('.bh-stage');
const canvas = get<HTMLCanvasElement>('.bh-canvas');
const hud = get('.bh-hud');
const tools = get('.bh-tools');
const bottom = get('.bh-bottom');
const toast = get('.bh-toast');
const statusLabel = get('.bh-mode');
const overlay = get('.bh-overlay');
const panel = get('.bh-panel');
const context = canvas.getContext('2d', {alpha:false});
if (!context) {
  root.innerHTML = '<div class="bh-overlay"><section class="bh-panel"><h1>Bad Heart: Warfare</h1><p>Trình duyệt không mở được đồ họa. / Canvas is unavailable.</p><a href="/controls.html">P0 Controls Lab</a></section></div>';
  throw new Error('Canvas 2D unavailable');
}
const ctx: CanvasRenderingContext2D = context;
const mountedButton = (action: string) => root.querySelector<HTMLButtonElement>(`button[data-action="${action}"]`);
const setText = (element: HTMLElement, text: string) => { if (element.textContent !== text) element.textContent = text; };
const button = (action:string, label:string, extra='') => `<button type="button" data-action="${action}" ${extra}>${label}</button>`;
const valueElements = Object.fromEntries([...hud.querySelectorAll<HTMLElement>('[data-val]')].map(el => [el.dataset.val!,el]));
const fmt = (value:number) => value.toLocaleString(lang === 'vi' ? 'vi-VN' : lang === 'zh' ? 'zh-CN' : 'en');
const focus = (action?:string) => (action ? mountedButton(action) ?? panel : panel).focus({preventScroll:true});

function languageMarkup(): string {
  return '<div class="bh-switch bh-langs" aria-label="Language">' +
    knownLangs.map(l => button('lang-' + l, ({vi:'🇻🇳 VI',en:'🇬🇧 EN',zh:'🇨🇳 中文'})[l], `aria-pressed="${l === lang}"`)).join('') + '</div>';
}
function actuallyUsingMotion(): boolean { return mode !== 'touch' && motion.hasSignal(); }
function modeHelp(): string {
  if (mode === 'touch') return t('helpTouch');
  return actuallyUsingMotion() ? t(mode === 'gyro' ? 'helpGyro' : 'helpHybrid') : t('helpTouch');
}
function render(focusAction?: string | false) {
  document.documentElement.lang = lang === 'zh' ? 'zh-Hans' : lang;
  const playing = screen === 'play';
  stage.inert = !playing;
  overlay.hidden = playing;
  hud.hidden = !playing;
  tools.hidden = !playing;
  bottom.hidden = !playing;
  canvas.tabIndex = playing ? 0 : -1;
  canvas.setAttribute('aria-label', t('helpTouch'));
  for (const item of hud.querySelectorAll<HTMLElement>('[data-label]')) setText(item,t(item.dataset.label as Key));
  mountedButton('pause')!.textContent = t('pause');
  mountedButton('pulse')!.textContent = t('pulse');
  mountedButton('mute')!.textContent = t(soundOn ? 'mute' : 'unmute');
  mountedButton('mute')!.setAttribute('aria-pressed', String(!soundOn));

  if (playing) { if (focusAction !== false) canvas.focus({preventScroll:true}); return; }
  const title = (label: string) => `<h2 id="panel-title">${label}</h2>`;
  const sharp = 'class="bh-primary"';
  if (screen === 'home') {
    panel.innerHTML = `<div class="bh-opening"><p class="bh-kicker">${t('kicker')}</p><h1 id="panel-title">Bad Heart<span class="bh-title-part">: Warfare</span></h1><p class="bh-subtitle">${t('subtitle')}</p></div><p class="bh-intro">${t('intro')}</p>
    <div class="bh-actions">${button('start',t('start'),sharp)}${button('settings',t('settings'))}</div>
    <div class="bh-home-footer">${languageMarkup()}<p class="bh-note">${t(difficulty)} · ${t('best')} <strong>${fmt(best)}</strong></p></div>
    <a class="bh-link" href="/controls.html">${t('legacy')}</a>`;
  } else if (screen === 'settings') {
    panel.innerHTML = `<p class="bh-kicker">${t('kicker')}</p>${title(t('controls'))}
    <div class="bh-switch" role="group" aria-label="${t('controls')}">${(['touch','gyro','hybrid'] as Mode[]).map(m=>button('mode-'+m,t(m),`aria-pressed="${mode === m}"`)).join('')}</div>
    <p class="bh-note" id="motion-status" role="status"></p><p class="bh-note" id="motion-help"></p>
    <div class="bh-row">${mode === 'touch' ? '' : button('calibrate',t('calibrate'))}${button('sound-panel',t(soundOn?'mute':'unmute'))}</div>
    ${previous === 'home' ? `<div class="bh-difficulty"><strong>${t('difficulty')}</strong><div class="bh-switch" role="group" aria-label="${t('difficulty')}">${difficulties.map(d=>button('difficulty-'+d,t(d),`aria-pressed="${difficulty===d}"`)).join('')}</div></div>` : ''}
    ${languageMarkup()}<div class="bh-row">${button('close',t('close'),sharp)}</div>`;
    updateMotionUi();
  } else if (screen === 'paused') {
    panel.innerHTML = `<p class="bh-kicker">${t('kicker')}</p>${title(t('pause'))}<p class="bh-note">${t('wave')} ${run.wave}/3 · ${t('score')} ${fmt(run.score)}</p>
    <div class="bh-actions">${button('resume',t('resume'),sharp)}${button('settings',t('settings'))}${button('main',t('main'))}</div>`;
  } else {
    const accuracy = run.shots ? Math.round(100 * run.hits / run.shots) : 0;
    panel.innerHTML = `<p class="bh-kicker">${t('kicker')}</p>${title(t(run.phase === 'won' ? 'won':'lost'))}
    <div class="bh-result"><div><small>${t('score')}</small><strong>${fmt(run.score)}</strong></div><div><small>${t('best')}</small><strong>${fmt(best)}</strong></div><div><small>${t('wave')}</small><strong>${run.wave}/3</strong></div></div>
    <p class="bh-note">${run.hits}/${run.shots} · ${accuracy}%</p>
    <div class="bh-actions">${button('start',t('retry'),sharp)}${button('main',t('main'))}</div>`;
  }
  if (focusAction !== false) focus(focusAction || ({home:'start',settings:'close',paused:'resume',end:'start',play:''}[screen] ?? ''));
}

function updateMotionUi() {
  const f = panel.querySelector<HTMLElement>('#motion-status');
  const p = panel.querySelector<HTMLElement>('#motion-help');
  if (!f || !p || screen !== 'settings') return;
  const now = performance.now();
  const status = mode === 'touch' ? '' : feedback && feedbackUntil > now ? t(feedback) :
    t(actuallyUsingMotion() ? 'ready' : motionState === 'blocked' || now - motionRequestedAt > 3200 ? 'blocked' : 'waiting');
  setText(f,status); f.hidden = !status;
  setText(p,modeHelp());
  const calibrate = mountedButton('calibrate');
  if (calibrate) calibrate.disabled = !actuallyUsingMotion();
}

async function choose(next: Mode) {
  const epoch = ++motionEpoch;
  feedback = null;
  if (next === 'touch') { motion.stop(); motionState = 'idle'; mode = next; render('mode-touch'); return; }
  if (actuallyUsingMotion()) { mode = next; render('mode-'+next); return; }
  mode = next; motionState = 'waiting'; motionRequestedAt = performance.now();
  const request = motion.enable();
  render('mode-'+next);
  const enabled = await request;
  if (epoch !== motionEpoch) return;
  motionState = enabled ? 'idle' : 'blocked';
  updateMotionUi();
}

function unlockSound() {
  if (soundOn) void sound.unlock();
}
function start() {
  // Reproducible waves across retries, so playtesters can compare input modes.
  run = createRun(undefined,difficulty); flash = undefined; keyboardAim = undefined;
  inputAt = -Infinity; last = 0;
  screen = 'play'; sound.setPaused(false); unlockSound(); render();
}
function pauseGame() {
  if (screen !== 'play') return;
  screen = 'paused'; down = null; sound.setPaused(true); inputAt = -Infinity; render();
}
function resume() {
  if (screen !== 'paused') return;
  screen = 'play'; last = 0; sound.setPaused(false); unlockSound(); render();
}
function toggleSound() {
  soundOn = !soundOn; write('sound',soundOn?'on':'off');
  sound.setEnabled(soundOn);
  if (soundOn) unlockSound();
  render(screen === 'settings' ? 'sound-panel' : false);
}

root.addEventListener('click',ev=>{
  const action = (ev.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]')?.dataset.action;
  if (!action) return;
  if (action.startsWith('lang-')) { lang = action.slice(5) as Lang; write('lang',lang); render(action); return; }
  if (action.startsWith('difficulty-') && previous === 'home') {
    const d = action.slice(11) as Difficulty;
    if (difficulties.includes(d)) { difficulty=d; best=getBest(d); write('difficulty',d); render(action); }
    return;
  }
  if (action.startsWith('mode-')) { void choose(action.slice(5) as Mode); return; }
  if (action === 'start') start();
  if (action === 'pause') pauseGame();
  if (action === 'resume') resume();
  if (action === 'settings') { previous = screen === 'paused' ? 'paused':'home'; screen = 'settings'; render(); }
  if (action === 'close') { screen = previous; render('settings'); }
  if (action === 'main') { screen = 'home'; sound.setPaused(true); render(); }
  if (action === 'mute' || action === 'sound-panel') toggleSound();
  if (action === 'pulse') shoot(motion.sample() ?? keyboardAim ?? {x:.5,y:.5});
  if (action === 'calibrate') {
    feedback = motion.calibrate() ? 'centered' : 'calibrateFail';
    feedbackUntil = performance.now() + 2300;
    updateMotionUi();
  }
});

function shoot(p:Point) {
  if (screen !== 'play' || run.phase !== 'playing' || run.intermission > 0 || !w || !h) return;
  const now = performance.now();
  if (now - inputAt < 115) return;
  inputAt = now;
  const axis = Math.min(w,h);
  const hit = pulse(run,p.x,p.y,w/axis,h/axis);
  flash = {...p,age:0,hit}; sound.cue(hit?'hit':'miss');
}

let down: {id:number; x:number; y:number; sample:Point|null; mode:Mode} | null = null;
canvas.addEventListener('pointerdown',e=>{
  if (!e.isPrimary || screen!=='play' || e.button!==0) return;
  down = {id:e.pointerId,x:e.clientX,y:e.clientY,sample: mode==='touch'?null:motion.sample(),mode};
  canvas.setPointerCapture?.(e.pointerId);
});
canvas.addEventListener('pointercancel',()=>{down=null;});
canvas.addEventListener('pointerup',e=>{
  if (!down || e.pointerId !== down.id) return;
  const tap = down; down = null;
  if (Math.hypot(tap.x-e.clientX,tap.y-e.clientY) > 28) return;
  const rect = canvas.getBoundingClientRect();
  const loc = {x:(e.clientX-rect.left)/rect.width,y:(e.clientY-rect.top)/rect.height};
  if (loc.x < 0 || loc.x > 1 || loc.y < 0 || loc.y > 1) return;
  // Hybrid lets the player tap an orb directly, or use the separate Pulse button for tilt.
  shoot(tap.mode==='gyro' ? motion.sample() ?? tap.sample ?? loc : loc);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (screen==='play') pauseGame(); else if (screen==='paused') resume();
    else if (screen==='settings') {screen=previous;render('settings');}
    return;
  }
  if (e.key==='Tab' && screen!=='play') {
    const items = [...panel.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]')];
    const first=items[0], final=items[items.length-1];
    if (first && final && e.shiftKey && (document.activeElement===first || document.activeElement===panel)) {
      e.preventDefault(); final.focus();
    } else if (first && final && !e.shiftKey && document.activeElement===final) {
      e.preventDefault(); first.focus();
    }
  }
  if (screen!=='play' || e.altKey || e.ctrlKey || e.metaKey) return;
  const move = {ArrowLeft:[-.047,0],ArrowRight:[.047,0],ArrowUp:[0,-.047],ArrowDown:[0,.047]}[e.key];
  if (move) {
    e.preventDefault(); keyboardAim ??= {x:.5,y:.5};
    keyboardAim = {x: Math.max(.03,Math.min(.97,keyboardAim.x+move[0]!)),y: Math.max(.03,Math.min(.97,keyboardAim.y+move[1]!))};
  }
  if ((e.key===' ' || e.key==='Enter') && document.activeElement === canvas) {
    e.preventDefault(); if (!e.repeat) shoot(motion.sample() ?? keyboardAim ?? {x:.5,y:.5});
  }
});
document.addEventListener('visibilitychange',()=>{ if(document.hidden){down=null;pauseGame();} });
window.addEventListener('pagehide',()=>{down=null;pauseGame();});
window.addEventListener('resize',()=>{down=null;});
function hudTick() {
  setText(valueElements.wave!,run.wave+'/3');
  setText(valueElements.score!,fmt(run.score));
  setText(valueElements.health!,run.health+'%');
  setText(valueElements.remaining!,String(run.remaining));
  const motionActive = actuallyUsingMotion();
  mountedButton('pulse')!.hidden = !motionActive;
  const modeLabel = mode === 'touch' ? t('touch') : motionActive ? t(mode) : t('touch');
  setText(statusLabel,modeLabel);
  const onboarding = run.wave === 1 && run.elapsed < 5.2 && run.hits === 0;
  toast.hidden = run.intermission <= 0 && !onboarding;
  if (!toast.hidden) setText(toast,run.intermission > 0 ? t('next') : modeHelp());
}

sound.setEnabled(soundOn); sound.setPaused(true);
render(false);
function tick(now:number) {
  if (document.hidden) {last=0;requestAnimationFrame(tick);return;}
  const dt = last ? Math.min(.06,(now-last)/1000) : 0;
  last = now; idleTime += dt;
  const width=canvas.clientWidth, height=canvas.clientHeight;
  const ratio = Math.min(1.6,window.devicePixelRatio||1);
  if (width && height && (w!==width || h!==height || canvas.width!==Math.round(width*ratio))) {
    w=width; h=height; canvas.width=Math.round(w*ratio); canvas.height=Math.round(h*ratio);
  }
  if (screen==='play') {
    const prior=run.wave;
    stepRun(run,dt);
    if (prior!==run.wave) sound.cue('wave');
    if (flash && (flash.age+=dt) > .55) flash=undefined;
    if (run.phase!=='playing') {
      sound.cue(run.phase==='won'?'win':'loss');
      if (run.score>best) {best=run.score;write(difficulty === 'standard' ? 'best' : 'best-'+difficulty,String(best));}
      screen='end'; render();
    } else hudTick();
  } else if (screen==='settings') updateMotionUi();
  if (w && h) {
    const aiming = screen==='play' ? (mode === 'touch' ? keyboardAim : motion.sample() ?? keyboardAim) : undefined;
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    drawScene(ctx,w,h,reduced.matches ? 0 : screen==='play' ? run.elapsed : screen==='home' ? idleTime : run.elapsed,
      screen==='home' ? [] : run.targets, screen==='play' ? flash : undefined,aiming);
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
