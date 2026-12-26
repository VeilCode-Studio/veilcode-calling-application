import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import {loadModule} from './support/load-typescript.mjs';
const booking=loadModule('../src/lib/booking-values.ts'),values=loadModule('../src/lib/agent-values.ts',{'@/lib/booking-values':booking});
const templates=loadModule('../src/lib/agent-templates.ts',{'@/lib/agent-values':values,'@/lib/booking-values':booking}),site=loadModule('../src/lib/site-values.ts',{'@/lib/agent-values':values,'@/lib/agent-templates':templates,'@/lib/booking-values':booking});
const reader=loadModule('../src/lib/site-reader.ts',{'server-only':{}});
const config={...values.agentTemplates[1].config};
const week=[1,2,3,4,5].map(day=>({day,open:'08:00',close:'18:00'}));

test('only public website addresses are accepted',()=>{
  assert.equal(reader.siteUrl('example.com').href,'https://example.com/');assert.equal(reader.siteUrl(' http://www.example.co.uk/a ').href,'http://www.example.co.uk/a');
  for(const bad of ['','localhost','http://127.0.0.1','http://2130706433','http://0x7f.1','http://[::1]/','https://example.com:8080','https://a:b@example.com','file:///etc/passwd','ftp://example.com','javascript:alert(1)',null,'x'.repeat(600)])assert.equal(reader.siteUrl(bad),null,String(bad));
  for(const ip of ['8.8.8.8','2606:4700::1111'])assert.equal(reader.publicAddress(ip),true,ip);
  for(const ip of ['127.0.0.1','10.1.2.3','172.31.0.1','192.168.1.1','169.254.169.254','100.64.0.1','0.0.0.0','224.0.0.1','255.255.255.255','::1','::','fe80::1','fd00::1','::ffff:127.0.0.1','::ffff:7f00:1','64:ff9b::7f00:1','2002:7f00:1::','2001:db8::1','nonsense'])assert.equal(reader.publicAddress(ip),false,ip);
});
test('a name that points to a private address is never connected to',async()=>{
  let hits=0;const server=http.createServer((_request,response)=>{hits++;response.end('secret');});
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const dns=await import('node:dns'),original=dns.default.lookup;
  try{
    dns.default.lookup=(host,options,done)=>done(null,[{address:'93.184.216.34',family:4},{address:'127.0.0.1',family:4}]);
    const patched=loadModule('../src/lib/site-reader.ts',{'server-only':{}});
    await assert.rejects(patched.readSite(new URL('http://rebind.example')),error=>error instanceof patched.SiteError);assert.equal(hits,0);
  }finally{dns.default.lookup=original;server.close();}
});
test('pages become plain text, without scripts, and hostile pages stay fast',()=>{
  const page=reader.readHtml(`<title>Swift &amp; Co</title><meta name="description" content="Plumbers in Leeds"><SCRIPT>steal()</SCRIPT><style>x{}</style><!-- note --><h1>Leak repair</h1><p>From &pound;80 <b>per visit</b></p><a href="/prices">Our <i>prices</i></a><script type="application/ld+json">{"openingHours":"Mo-Fr 08:00-18:00"}</script>`);
  assert.equal(page.title,'Swift & Co');assert.match(page.text,/^Plumbers in Leeds\nLeak repair\nFrom £80 per visit/);assert.doesNotMatch(page.text,/steal|x\{\}|note/);
  assert.deepEqual(page.links,[{href:'/prices',label:'Our prices'}]);assert.match(page.structured,/Mo-Fr/);
  const from=Date.now();for(const piece of ['<','<a href="','<!--','<script>','</a','&#x','<a href=x>'])reader.readHtml(piece.repeat(1_400_000/piece.length|0));
  assert.ok(Date.now()-from<8000,'no quadratic work');
});
test('it reads the useful pages of the same website only',async()=>{
  const home=new URL('https://swift.example/');
  const links=reader.usefulLinks(home,['/blog/pricing','/prices','/prices#top','/contact','https://other.example/prices','mailto:a@b.c','/menu.pdf','/random','https://www.swift.example/services'].map(href=>({href,label:''}))).map(url=>url.pathname);
  assert.deepEqual(links.sort(),['/contact','/prices','/services']);
  const body='Leak repair costs £80. '.repeat(20),seen=[];
  const pages=await reader.readSite(home,async url=>{seen.push(url.pathname);if(url.pathname==='/contact')throw new Error('down');return {url:url.pathname==='/services'?new URL('https://elsewhere.example/'):url,html:`<p>${body}</p><a href="/prices">Prices</a><a href="/contact">Contact</a><a href="/services">Services</a>`};});
  assert.equal(seen.length,4);assert.deepEqual(pages.map(page=>new URL(page.url).pathname),['/','/prices'],'broken pages and other websites are skipped');
  await assert.rejects(reader.readSite(home,async url=>({url,html:'<div id="root"></div>'})),/almost no text/);
  let attempts=0;await assert.rejects(reader.readSite(home,async()=>{attempts++;throw new reader.SiteError('blocked');}),/blocked/);assert.equal(attempts,1,'a refusal is not retried another way');
  const tried=[];await reader.readSite(home,async url=>{tried.push(url.protocol);if(url.protocol==='https:')throw new Error('no TLS');return {url,html:body};});assert.deepEqual(tried,['https:','http:']);
});
test('invented prices and awkward hours are left out',()=>{
  const found=site.parseSiteSuggestion({business:' Swift ',about:{summary:'Plumbers',price:'Call-out £60',benefits:'',faqs:''},products:[{name:'Boiler',summary:'New boilers',price:'From £1,500'},{name:'Leaks',summary:'Fast',price:'£80'},{name:'leaks',summary:'Again',price:''},{name:'Empty'},'bad'],services:[{name:'Leak repair',minutes:null},{name:'leak repair',minutes:60},{name:'Service',minutes:99999}],hours:week,timezone:'Mars/Base'},'Boilers from £1500. Leaks £95.');
  assert.deepEqual(found.products.map(item=>[item.name,item.price]),[['About Swift',''],['Boiler','From £1,500'],['Leaks','']]);
  assert.deepEqual(found.services,[{name:'Leak repair',minutes:null},{name:'Service',minutes:null}]);assert.equal(found.timezone,null);assert.equal(found.hours[0],null);assert.deepEqual(found.hours[1],{open:'08:00',close:'18:00'});
  const hours=days=>site.parseSiteSuggestion({hours:days},'').hours;
  assert.equal(hours([...week,{day:1,open:'19:00',close:'21:00'}]),null);assert.equal(hours([{day:5,open:'18:00',close:'02:00'}]),null);assert.equal(hours([]),null);assert.equal(hours([{day:5,open:'18:00',close:'24:00'}])[5].close,'23:59');
  for(const junk of [null,'x',[],{products:'x',about:[],hours:{}}])assert.deepEqual(site.parseSiteSuggestion(junk,''),{business:'',products:[],services:[],hours:null,timezone:null});
});
test('what the owner wrote is kept unless they choose to replace it',()=>{
  const found=site.parseSiteSuggestion({business:'Swift Ltd',about:{summary:'Plumbers'},products:[{name:'Leak repair',summary:'From the site',price:'£80'}],services:[{name:'Boiler service',minutes:60}],hours:week,timezone:'America/New_York'},'£80');
  const fresh=site.siteChoices(config,found);assert.ok(fresh.every(item=>item.checked));
  const filled=site.applySite(config,found,new Set(fresh.map(item=>item.key))).config;
  assert.equal(filled.business,'Swift Ltd');assert.equal(filled.products.length,2);assert.equal(filled.bookings.mode,'off','bookings are never switched on by an import');assert.equal(filled.bookings.timezone,'America/New_York');
  assert.deepEqual(site.siteChoices(filled,found),[],'reading the same website again adds nothing');
  const mine={...config,business:'Swift Plumbing',lessons:[{id:'l1',situation:'Asked',answer:'Say'}],products:[{id:'p1',name:'leak REPAIR',summary:'My words',price:'',benefits:'',faqs:'',objections:'Mine'}],bookings:{...config.bookings,mode:'appointment',services:[{id:'s1',name:'boiler service',minutes:90}]}};
  const choices=site.siteChoices(mine,found),state=Object.fromEntries(choices.map(item=>[item.key,item.checked]));
  assert.deepEqual(state,{business:false,'product:0':true,'product:1':true,hours:false,timezone:false});
  const merged=site.applySite(mine,found,new Set(choices.filter(item=>item.checked).map(item=>item.key))).config;
  assert.equal(merged.business,'Swift Plumbing');assert.deepEqual(merged.products[0],{...mine.products[0],price:'£80'});assert.deepEqual(merged.bookings,mine.bookings);assert.deepEqual(merged.lessons,mine.lessons);assert.equal(merged.goal,mine.goal);
  assert.deepEqual(site.applySite(mine,found,new Set()).config,mine);
  const full={...config,products:Array.from({length:12},(_,i)=>({...mine.products[0],id:`x${i}`,name:`P${i}`}))};
  assert.match(site.applySite(full,found,new Set(['product:0'])).error,/up to 12/);
});
test('the route needs access, a valid address and quota, and hides provider errors',async()=>{
  const json=(body,status=200)=>Response.json(body,{status});let access={userId:'u'},limited=null,result=async()=>({site:{},pages:[]}),calls=0,last;
  class SiteError extends Error{}
  const {POST}=loadModule('../src/app/api/agents/website/route.ts',{'@/lib/agent-access':{agentAccess:async request=>{assert.ok(request);return access;}},'@/lib/review-auth':{reviewBody:request=>request.json()},'@/lib/request-quota':{requestQuota:async(_user,action)=>{assert.equal(action,'agent-website');return limited;}},'@/lib/voice-responses':{voiceJson:json},'@/lib/site-import':{pasteLimit:30000,importSite:async from=>{calls++;last=from;return result();}},'@/lib/site-reader':{SiteError,siteUrl:reader.siteUrl}});
  const send=url=>POST(new Request('https://x.example',{method:'POST',body:JSON.stringify({url})}));
  assert.equal((await send('example.com')).status,200);assert.equal((await send('http://127.0.0.1')).status,400);
  limited=json({},429);assert.equal((await send('example.com')).status,429);limited=null;access=json({},403);assert.equal((await send('example.com')).status,403);assert.equal(calls,1);access={userId:'u'};
  const paste=text=>POST(new Request('https://x.example',{method:'POST',body:JSON.stringify({text})}));
  assert.equal((await paste('short')).status,400);assert.equal((await paste('x'.repeat(30001))).status,400);assert.equal((await paste('Leaks £80. '.repeat(9))).status,200);assert.match(last,/^Leaks/);
  result=async()=>{throw new SiteError('Nothing there.');};const missing=await send('example.com');assert.equal(missing.status,422);assert.equal((await missing.json()).error,'Nothing there.');
  const log=console.error;console.error=()=>{};try{result=async()=>{throw new Error('key sk-123');};const failed=await send('example.com');assert.equal(failed.status,503);assert.doesNotMatch(await failed.text(),/sk-/);}finally{console.error=log;}
});
