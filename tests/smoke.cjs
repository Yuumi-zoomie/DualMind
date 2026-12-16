const {chromium}=require('playwright');
const fs=require('node:fs');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||'/usr/bin/chromium',args:['--no-sandbox']});
try{
 const page=await browser.newPage();
 page.on('pageerror',console.error);
 await page.route('http://localhost/**',route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/') return route.fulfill({contentType:'text/html',body:'<div id="extensions_settings2"></div>'});
   const body=path==='/scripts/world-info.js'?'export const getSortedEntries=async()=>window.books':fs.readFileSync('DualMind/index.js','utf8');
   return route.fulfill({contentType:'application/javascript',body});
 });
 await page.goto('http://localhost/');
 await page.evaluate(()=>{
   const events={};
   window.toastr={warning:()=>{}};
   window.books=[{uid:1,world:'背景',content:'绝不能原封不动地发送给导演的世界书内容'}, {uid:2,world:'面板',content:'基础状态栏模板：所有轮次都要出现！'}];
   window.ctx={extensionSettings:{},eventTypes:new Proxy({},{get:(_,k)=>k}),eventSource:{on:(k,fn)=>events[k]=fn},
     chatCompletionSettings:{prompts:[{identifier:'main',content:'预设规则必须提供四个选择及面板'}]},
     chat:[{is_user:true,mes:'喝茶'}],name1:'玩家',name2:'角色',getCharacterCardFields:()=>({description:'角色介绍'}),
     extensionPrompts:{baibai_book_memory_history:{value:'柏宝书已压缩历史'}},getCurrentChatId:()=>window.id,
     saveSettingsDebounced(){},getRequestHeaders:()=>({})};
   window.id='A';window.emit=(k,...args)=>events[k](...args);
   window.SillyTavern={getContext:()=>ctx};
   window.calls=[];
   window.fetch=async(url,o)=>{
     const p=JSON.parse(o.body);calls.push(p);
     if(window.fail) return new Response('',{status:503});
     if(window.delay) await new Promise((_,reject)=>o.signal.addEventListener('abort',reject));
     const content=p.messages[0].content.includes('跨题材')?'<outline>面板与四个选项</outline><memory_update>伏笔X</memory_update>':'压缩版';
     return Response.json({choices:[{message:{content}}]});
   };
 });
 await page.addScriptTag({type:'module',url:'/index.js'});
 await page.waitForSelector('#dualmind');
 await page.evaluate(async()=>{
   const assert=(x,msg)=>{if(!x) throw Error(msg)};
   const c=ctx.extensionSettings.dualMind;
   Object.assign(c,{enabled:true,url:'https://example.org/v1',model:'fake',headers:'{"x-session":"{{session_id}}"}'});
   const f=document.querySelector('[name=main]');f.value='fake';f.dispatchEvent(new Event('input'));
   const raw=[{role:'system',content:books[0].content+'\n柏宝书已压缩历史'}, {role:'assistant',content:'<style>secret</style><span>体力20</span>'},{role:'user',content:'喝茶'}];
   async function send(type='normal') {
     emit('GENERATION_AFTER_COMMANDS',type,{},false);emit('WORLD_INFO_ACTIVATED',books);
     const d={messages:raw,type};await emit('CHAT_COMPLETION_SETTINGS_READY',d);return d.messages;
   }
   await send('quiet');assert(!calls.length,'quiet');
   const out=await send();
   assert(calls.length===4,'two books + preset + director: '+document.querySelector('output').textContent);
   assert(out.length===4&&raw.length===3&&out.at(-1).role==='user'&&out.at(-1).content.includes('面板与四个选项')&&!out.at(-1).content.includes('伏笔X'),'injection');
   const text=JSON.stringify(calls.at(-1).messages);
   assert(text.includes('柏宝书已压缩历史')&&!text.includes(books[0].content)&&!text.includes('secret')&&text.includes('体力20'),'history');
   const sid=calls.at(-1).custom_include_headers;
   ctx.chat.push({mes:'喝了'});await emit('MESSAGE_RECEIVED',1,'normal');ctx.chat.push({is_user:true,mes:'再来'});
   c.merge=true;const merged=await send();
   assert(calls.length===5&&calls.at(-1).custom_include_headers===sid&&merged.length===3&&raw.at(-1).content==='喝茶','cache session merge');
   assert(JSON.stringify(calls.at(-1)).includes('伏笔X'),'memory');
   id='B';emit('CHAT_CHANGED');await send();
   assert(calls.length===6&&calls.at(-1).custom_include_headers!==sid&&!JSON.stringify(calls.at(-1)).includes('伏笔X'),'shared cache isolation');
   ctx.chatCompletionSettings.prompts[0].content+='变化';await send();
   assert(calls.length===8,'preset refresh');
   const count=calls.length;
   c.paused=[JSON.stringify(['角色','B'])];assert(await send()===raw&&calls.length===count,'pause');
   c.paused=[];assert(await send('continue')===raw&&calls.length===count,'skip continue');
   window.fail=true;assert(await send()===raw,'fallback');
   window.fail=false;window.delay=true;const p=send();
   while(calls.length<10) await new Promise(r=>setTimeout(r,10));
   id='C';emit('CHAT_CHANGED');assert(await p===raw,'cancel on switch');
 });
 console.log('PASS DualMind Chromium integration smoke test (mock Tavern and API)');
} finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
