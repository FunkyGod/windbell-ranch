import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT_DIR = path.join(ROOT, 'release/taptap-assets/demo_frames');
const OUT_MP4 = path.join(ROOT, 'release/taptap-assets/gameplay_demo.mp4');
const FFMPEG = 'C:/Users/11316/AppData/Roaming/Python/Python313/site-packages/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(wsUrl){this.wsUrl=wsUrl;this.nextId=1;this.pending=new Map();this.handlers=new Map();}
  async connect(){await new Promise((res,rej)=>{const ws=new WebSocket(this.wsUrl);this.ws=ws;ws.addEventListener('open',()=>res(),{once:true});ws.addEventListener('error',e=>rej(new Error('ws err')),{once:true});ws.addEventListener('message',ev=>this._on(ev));});}
  _on(ev){let m;try{m=JSON.parse(String(ev.data));}catch{return;}if(m.id&&this.pending.has(m.id)){const p=this.pending.get(m.id);this.pending.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);return;}if(m.method){const hs=this.handlers.get(m.method);if(hs)for(const h of hs)h(m.params);}}
  on(m,f){if(!this.handlers.has(m))this.handlers.set(m,[]);this.handlers.get(m).push(f);}
  send(method,params={}){const id=this.nextId++;return new Promise((res,rej)=>{this.pending.set(id,{resolve:res,reject:rej});this.ws.send(JSON.stringify({id,method,params}));setTimeout(()=>{if(this.pending.has(id)){this.pending.delete(id);rej(new Error('timeout '+method));}},20000);});}
}

let previewProc, chromeProc, cdp, tmpDir;
let frameIdx = 0; const frames = [];

async function main(){
  // 1. preview server
  const viteBin = path.join(ROOT,'node_modules','vite','bin','vite.js');
  const port = 4179;
  previewProc = spawn(process.execPath,[viteBin,'preview','--port',String(port),'--strictPort','--host','127.0.0.1'],{cwd:ROOT,stdio:'ignore',windowsHide:true});
  let ok=false;
  for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${port}/`);if(r.ok){ok=true;break;}}catch{}await sleep(200);}
  if(!ok) throw new Error('preview start failed');

  // 2. chrome
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(),'windbell-rec-'));
  chromeProc = spawn(CHROME,['--headless=new','--remote-debugging-port=0',`--user-data-dir=${tmpDir}`,'--no-first-run','--no-default-browser-check','--disable-gpu','--hide-scrollbars','--mute-audio','--window-size=1280,720','--remote-allow-origins=*','about:blank'],{stdio:['ignore','pipe','pipe'],windowsHide:true});
  let errBuf='';
  const debugWs = await new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('chrome timeout '+errBuf.slice(-300))),20000);const on=d=>{errBuf+=d.toString();const m=errBuf.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(m){clearTimeout(t);res(m[1]);}};chromeProc.stderr.on('data',on);chromeProc.stdout.on('data',on);});
  const dport = new URL(debugWs).port;
  const targets = await (await fetch(`http://127.0.0.1:${dport}/json/list`)).json();
  const page = targets.find(t=>t.type==='page');
  cdp = new CDP(page.webSocketDebuggerUrl); await cdp.connect();
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
  await cdp.send('Emulation.setDefaultBackgroundColorOverride',{color:{r:246,g:237,b:219,a:1}});

  // 3. navigate & wait ready
  await cdp.send('Page.navigate',{url:`http://127.0.0.1:${port}/`});
  await sleep(3500);
  const evalJs = async (expression)=>{const r=await cdp.send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result?.value;};
  for(let i=0;i<60;i++){const ready=await evalJs(`(()=>{const app=window.__windbell;const hud=document.getElementById('hud');const ld=document.getElementById('loading-screen');return !!(app&&hud&&!hud.classList.contains('is-loading')&&(!ld||getComputedStyle(ld).display==='none'||ld.classList.contains('done')));})()`);if(ready)break;await sleep(200);}
  await sleep(900);
  // skip guide
  await evalJs(`(()=>{const b=document.querySelector('[data-guide-skip]');if(b){b.click();return true;}return false;})()`);
  await sleep(900);

  // 4. start screencast
  fs.rmSync(OUT_DIR,{recursive:true,force:true}); fs.mkdirSync(OUT_DIR,{recursive:true});
  const t0 = Date.now();
  cdp.on('Page.screencastFrame', async (p)=>{ try{ const ts = (Date.now()-t0)/1000; const file=path.join(OUT_DIR,`f_${String(frameIdx).padStart(4,'0')}.jpg`); fs.writeFileSync(file,Buffer.from(p.data,'base64')); frames.push({file,ts}); frameIdx++; await cdp.send('Page.screencastFrameAck',{sessionId:p.sessionId}); }catch(e){} });
  await cdp.send('Page.startScreencast',{format:'jpeg',quality:82,maxWidth:1280,maxHeight:720,everyNthFrame:1});
  const start = Date.now();
  const at = async (sec)=>{const d=start+sec*1000-Date.now(); if(d>0) await sleep(d);};
  const click = async (sel)=>{ await evalJs(`(()=>{const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return false; el.click(); return true;})()`); };
  const clickText = async (text)=>evalJs(`(()=>{const b=Array.from(document.querySelectorAll('#modal-root button, #groom-done, #groom-cancel')).find(x=>(x.innerText||'').includes(${JSON.stringify(text)})); if(b){b.click();return true;} return false;})()`);
  const drag = async (x1,y1,x2,y2,steps=24,dur=1600)=>{ await cdp.send('Input.dispatchMouseEvent',{type:'mousePressed',x:x1,y:y1,button:'left',buttons:1,clickCount:1}); for(let i=1;i<=steps;i++){const t=i/steps;await cdp.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:x1+(x2-x1)*t,y:y1+(y2-y1)*t,button:'left',buttons:1});await sleep(dur/steps);} await cdp.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:x2,y:y2,button:'left',buttons:0,clickCount:1}); };

  await at(0.4); await click('.menu-btn[data-action="feed"]');
  await at(1.8); await click('#btn-next-hour');
  await at(2.8); await click('.menu-btn[data-action="groom"]');
  await at(3.6); await drag(520,400,760,400,26,2200); await drag(760,410,520,410,26,2100);
  await at(8.0); await click('#groom-done');
  await at(8.9); await click('.menu-btn[data-action="train"]');
  await at(9.8); await click('[data-train="strength"]');
  await at(10.9); await click('#modal-root [data-close]');
  await at(11.4); await click('.menu-btn[data-action="compete"]');
  await at(12.3); await click('[data-enter="sj_beginner"]');
  await at(13.0); await click('#modal-root [data-confirm]');
  await at(14.4); await click('#modal-root [data-close]');
  await at(14.9); await click('.menu-btn[data-action="shop"]');
  await at(15.7); await click('#modal-root [data-close]');
  await at(16.2); await click('.menu-btn[data-action="breed"]');
  await at(17.0); await click('#modal-root [data-close]');
  await at(17.6); await click('#btn-next-hour');
  await at(18.6); await click('.menu-btn[data-action="feed"]');
  await at(20.0);
  await cdp.send('Page.stopScreencast');
  console.log('frames',frames.length,'duration',((Date.now()-start)/1000).toFixed(1));
  // cleanup processes before encode
  try{spawnSync('taskkill',['/PID',String(chromeProc.pid),'/T','/F'],{stdio:'ignore'});}catch{}
  try{spawnSync('taskkill',['/PID',String(previewProc.pid),'/T','/F'],{stdio:'ignore'});}catch{}

  // 5. build concat file with per-frame durations
  frames.sort((a,b)=>a.ts-b.ts);
  const lines=[];
  for(let i=0;i<frames.length;i++){
    const cur=frames[i]; const next=frames[i+1];
    let dur = next ? Math.max(0.02, next.ts-cur.ts) : 0.4;
    lines.push(`file '${cur.file.replace(/\\/g,'/')}'`); lines.push(`duration ${dur.toFixed(3)}`);
  }
  lines.push(`file '${frames[frames.length-1].file.replace(/\\/g,'/')}'`);
  const listPath=path.join(OUT_DIR,'list.txt'); fs.writeFileSync(listPath,lines.join('\n'));
  const args=['-y','-f','concat','-safe','0','-i',listPath,'-vf','fps=30,format=yuv420p','-c:v','libx264','-preset','medium','-crf','23','-movflags','+faststart',OUT_MP4];
  const r=spawnSync(FFMPEG,args,{stdio:['ignore','pipe','pipe']});
  if(r.status!==0){console.error(r.stderr.toString().slice(-1500));process.exit(1);}
  console.log('mp4',OUT_MP4,fs.statSync(OUT_MP4).size);
}
main().catch(e=>{console.error(e);try{chromeProc&&spawnSync('taskkill',['/PID',String(chromeProc.pid),'/T','/F'],{stdio:'ignore'});}catch{}try{previewProc&&spawnSync('taskkill',['/PID',String(previewProc.pid),'/T','/F'],{stdio:'ignore'});}catch{}process.exit(1);});
