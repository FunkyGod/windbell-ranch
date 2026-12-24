import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = path.join(ROOT,'release/taptap-assets');
const sleep = ms => new Promise(r=>setTimeout(r,ms));
class CDP{constructor(u){this.u=u;this.id=1;this.p=new Map();}async connect(){await new Promise((res,rej)=>{const ws=new WebSocket(this.u);this.ws=ws;ws.addEventListener('open',()=>res(),{once:true});ws.addEventListener('error',()=>rej(new Error('ws')),{once:true});ws.addEventListener('message',ev=>{const m=JSON.parse(String(ev.data));if(m.id&&this.p.has(m.id)){const q=this.p.get(m.id);this.p.delete(m.id);m.error?q.reject(new Error(m.error.message)):q.resolve(m.result);}});});}send(method,params={}){const id=this.id++;return new Promise((res,rej)=>{this.p.set(id,{resolve:res,reject:rej});this.ws.send(JSON.stringify({id,method,params}));setTimeout(()=>{if(this.p.has(id)){this.p.delete(id);rej(new Error('timeout '+method));}},15000);});}}
let preview,chrome,cdp,tmp;
async function main(){
  const port=4181; const viteBin=path.join(ROOT,'node_modules','vite','bin','vite.js');
  preview=spawn(process.execPath,[viteBin,'preview','--port',String(port),'--strictPort','--host','127.0.0.1'],{cwd:ROOT,stdio:'ignore',windowsHide:true});
  for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${port}/`);if(r.ok)break;}catch{}await sleep(200);}
  tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wb-shots-'));
  chrome=spawn(CHROME,['--headless=new','--remote-debugging-port=0',`--user-data-dir=${tmp}`,'--no-first-run','--disable-gpu','--hide-scrollbars','--mute-audio','--window-size=1280,800','--remote-allow-origins=*','about:blank'],{stdio:['ignore','pipe','pipe'],windowsHide:true});
  let buf=''; const wsUrl=await new Promise((res,rej)=>{const t=setTimeout(()=>rej(new Error('chrome timeout')),20000);const on=d=>{buf+=d.toString();const m=buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(m){clearTimeout(t);res(m[1]);}};chrome.stderr.on('data',on);chrome.stdout.on('data',on);});
  const dport=new URL(wsUrl).port; const targets=await (await fetch(`http://127.0.0.1:${dport}/json/list`)).json();
  cdp=new CDP(targets.find(t=>t.type==='page').webSocketDebuggerUrl); await cdp.connect();
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
  const evalJs=async e=>{const r=await cdp.send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.text);return r.result?.value;};
  const click=async sel=>evalJs(`(()=>{const el=document.querySelector(${JSON.stringify(sel)});if(el){el.click();return true;}return false;})()`);
  const shot=async name=>{const r=await cdp.send('Page.captureScreenshot',{format:'png',fromSurface:true});fs.writeFileSync(path.join(OUT,name),Buffer.from(r.data,'base64'));console.log('shot',name);};
  await cdp.send('Page.navigate',{url:`http://127.0.0.1:${port}/`}); await sleep(3500);
  for(let i=0;i<50;i++){if(await evalJs(`(()=>{const a=window.__windbell,h=document.getElementById('hud'),l=document.getElementById('loading-screen');return !!(a&&h&&!h.classList.contains('is-loading')&&(!l||getComputedStyle(l).display==='none'||l.classList.contains('done')));})()`))break;await sleep(200);}
  await sleep(700); await click('[data-guide-skip]'); await sleep(1200);
  await shot('home-desktop.png');
  await click('.menu-btn[data-action="groom"]'); await sleep(700); await shot('groom-desktop.png'); await click('#groom-cancel'); await sleep(400);
  await click('.menu-btn[data-action="train"]'); await sleep(700); await shot('train-desktop.png'); await click('#modal-root [data-close]'); await sleep(400);
  await click('.menu-btn[data-action="compete"]'); await sleep(700); await shot('compete-desktop.png'); await click('#modal-root [data-close]'); await sleep(400);
  await click('.menu-btn[data-action="breed"]'); await sleep(700); await shot('breed-desktop.png'); await click('#modal-root [data-close]'); await sleep(300);
  try{spawnSync('taskkill',['/PID',String(chrome.pid),'/T','/F'],{stdio:'ignore'});}catch{}
  try{spawnSync('taskkill',['/PID',String(preview.pid),'/T','/F'],{stdio:'ignore'});}catch{}
}
main().catch(e=>{console.error(e);try{chrome&&spawnSync('taskkill',['/PID',String(chrome.pid),'/T','/F'],{stdio:'ignore'});}catch{}try{preview&&spawnSync('taskkill',['/PID',String(preview.pid),'/T','/F'],{stdio:'ignore'});}catch{}process.exit(1);});
