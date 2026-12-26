import 'server-only';
import {lookup as resolve} from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import {BlockList,isIP,type LookupFunction} from 'node:net';
import {brotliDecompressSync,gunzipSync,inflateSync} from 'node:zlib';

// Reads a few public pages of a website the owner names. The address comes from
// a user, so every connection, including after a redirect, is limited to public
// internet addresses, and sizes and times are capped.
export class SiteError extends Error{}
export interface SitePage {url:string;title:string;text:string}
const limits={bytes:1_500_000,redirects:4,pages:6,pageMs:8000,totalMs:18000,homeText:12000,pageText:7000,structured:4000};
const unreachable='That website could not be read. Check the address, or paste its text instead.';
const blocked='That website does not let automated readers in. Open it yourself and paste its text instead.';

const privateV4=new BlockList(),publicV6=new BlockList(),specialV6=new BlockList();
for(const [net,bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]] as const)privateV4.addSubnet(net,bits,'ipv4');
publicV6.addSubnet('2000::',3,'ipv6');
// Documentation ranges, and tunnels that can carry a private IPv4 address.
for(const [net,bits] of [['2001::',23],['2001:db8::',32],['2002::',16],['3fff::',20]] as const)specialV6.addSubnet(net,bits,'ipv6');
export function publicAddress(address:string):boolean{
  const family=isIP(address);
  return family===4?!privateV4.check(address,'ipv4'):family===6?publicV6.check(address,'ipv6')&&!specialV6.check(address,'ipv6'):false;
}
// The checked address is the one connected to, so DNS cannot change in between.
const publicLookup:LookupFunction=(host,options,done)=>resolve(host,{family:options.family,hints:options.hints,all:true},(error,found)=>{
  if(error)return done(error,'',0);
  if(!found.length||!found.every(item=>publicAddress(item.address)))return done(new Error('Address not allowed.'),'',0);
  if(options.all)done(null,found);else done(null,found[0].address,found[0].family);
});

export function siteUrl(input:unknown):URL|null{
  const value=typeof input==='string'?input.trim():'';
  if(!value||value.length>500)return null;
  let url:URL;try{url=new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value)?value:`https://${value}`);}catch{return null;}
  return allowed(url)?url:null;
}
const allowed=(url:URL)=>(url.protocol==='https:'||url.protocol==='http:')&&!url.port&&!url.username&&!url.password&&url.hostname.includes('.')&&!isIP(url.hostname)&&!url.hostname.startsWith('[');

export type FetchPage=(url:URL,signal:AbortSignal)=>Promise<{url:URL;html:string}>;
function requestOnce(url:URL,signal:AbortSignal):Promise<{redirect:URL}|{html:string}>{
  return new Promise((done,fail)=>{
    const request=(url.protocol==='https:'?https:http).get(url,{agent:false,lookup:publicLookup,signal,headers:{
      'User-Agent':'Mozilla/5.0 (compatible; WebsiteReader/1.0)',Accept:'text/html,application/xhtml+xml','Accept-Language':'en','Accept-Encoding':'gzip, deflate, br'}},response=>{
      const status=response.statusCode??0,stop=(reason:string)=>{response.destroy();fail(new Error(reason));};
      if(status>=300&&status<400&&response.headers.location){
        response.destroy();
        try{done({redirect:new URL(response.headers.location,url)});}catch{fail(new Error('Bad redirect.'));}
        return;
      }
      const type=response.headers['content-type']??'';
      if(status===401||status===403||status===429){response.destroy();fail(new SiteError(blocked));return;}
      if(status!==200)return stop(`Status ${status}.`);
      if(!/^(text\/html|application\/xhtml\+xml)/i.test(type))return stop('Not a web page.');
      const chunks:Buffer[]=[];let size=0;
      response.on('data',(chunk:Buffer)=>{size+=chunk.length;if(size>limits.bytes)stop('Page too large.');else chunks.push(chunk);});
      response.on('error',fail);
      response.on('end',()=>{try{done({html:decode(Buffer.concat(chunks),response.headers['content-encoding'],type)});}catch(error){fail(error);}});
    });
    request.on('error',fail);
  });
}
function decode(body:Buffer,encoding:string|undefined,type:string):string{
  const options={maxOutputLength:limits.bytes*2};
  const raw=encoding==='gzip'?gunzipSync(body,options):encoding==='br'?brotliDecompressSync(body,options):encoding==='deflate'?inflateSync(body,options):body;
  const charset=/charset=["']?([\w-]+)/i.exec(type)?.[1]??/<meta[^>]{0,200}charset=["']?([\w-]+)/i.exec(raw.subarray(0,2048).toString('latin1'))?.[1]??'utf-8';
  let decoder:TextDecoder;try{decoder=new TextDecoder(charset);}catch{decoder=new TextDecoder();}
  return decoder.decode(raw);
}
const fetchPage:FetchPage=async(start,signal)=>{
  let url=start;
  for(let hop=0;hop<=limits.redirects;hop++){
    if(!allowed(url))throw new Error('Address not allowed.');
    const result=await requestOnce(url,signal);
    if('html' in result)return {url,html:result.html};
    url=result.redirect;
  }
  throw new Error('Too many redirects.');
};

const entities:Record<string,string>={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',pound:'£',euro:'€',yen:'¥',cent:'¢',ndash:'–',mdash:'—',rsquo:'’',lsquo:'‘',ldquo:'“',rdquo:'”',hellip:'…',middot:'·',bull:'•',eacute:'é',copy:'©',reg:'®',trade:'™',deg:'°',frac12:'½'};
const unescape=(value:string)=>value.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z0-9]{2,8});/gi,(whole,code:string)=>{
  if(code[0]!=='#')return entities[code]??entities[code.toLowerCase()]??whole;
  const point=code[1].toLowerCase()==='x'?parseInt(code.slice(2),16):Number(code.slice(1));
  return point>0&&point<=0x10ffff&&!(point>=0xd800&&point<=0xdfff)?String.fromCodePoint(point):' ';
});
const attribute=(tag:string,name:string)=>{const match=new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,'i').exec(tag);return match?unescape(match[1]??match[2]??match[3]):'';};
const tidy=(value:string)=>unescape(value).replace(/[^\S\n]+/g,' ').replace(/ ?\n[ \n]*/g,'\n').trim();
const hidden=new Set(['script','style','noscript','svg','template','iframe']),inline=new Set(['a','b','i','em','strong','span','small','sup','sub','u','mark','abbr','time','label','font']);

// One pass over the page, so a malformed or hostile page cannot make it slow.
export function readHtml(html:string):{title:string;text:string;links:{href:string;label:string}[];structured:string}{
  const lower=html.replace(/[A-Z]+/g,value=>value.toLowerCase()),out:string[]=[],links:{href:string;label:string}[]=[],data:string[]=[];
  let at=0,title='',description='',link:{href:string;from:number}|null=null;
  while(at<html.length){
    const open=html.indexOf('<',at);
    if(open<0){out.push(html.slice(at));break;}
    if(open>at)out.push(html.slice(at,open));
    if(lower.startsWith('<!--',open)){const end=html.indexOf('-->',open+4);if(end<0)break;at=end+3;continue;}
    const name=/^<\/?([a-z][a-z0-9-]{0,30})/.exec(lower.slice(open,open+34))?.[1];
    if(!name){if(html[open+1]==='!'||html[open+1]==='?'){const end=html.indexOf('>',open);if(end<0)break;at=end+1;}else{out.push('<');at=open+1;}continue;}
    const end=html.indexOf('>',open);if(end<0)break;
    const closing=html[open+1]==='/',tag=html.slice(open,Math.min(end,open+3000));at=end+1;
    if(!closing&&(hidden.has(name)||name==='title')){
      const stop=lower.indexOf(`</${name}`,at);if(stop<0)break;
      const body=html.slice(at,stop);
      if(name==='title')title||=tidy(body.slice(0,300));
      else if(name==='script'&&/application\/ld\+json/i.test(tag)&&body.length<100_000){try{data.push(JSON.stringify(JSON.parse(body)));}catch{/* Broken data is ignored. */}}
      const after=html.indexOf('>',stop);if(after<0)break;at=after+1;continue;
    }
    if(name==='meta'&&!description&&/^(description|og:description)$/i.test(attribute(tag,'name')||attribute(tag,'property')))description=tidy(attribute(tag,'content')).slice(0,500);
    if(name==='a'){
      if(link&&links.length<400)links.push({href:link.href,label:tidy(out.slice(link.from).join('')).slice(0,100)});
      link=closing?null:{href:attribute(tag,'href'),from:out.length};
    }
    out.push(inline.has(name)?'':name==='td'||name==='th'?' | ':'\n');
  }
  return {title,text:[description,tidy(out.join(''))].filter(Boolean).join('\n'),links:links.filter(item=>item.href),structured:data.join('\n').slice(0,limits.structured)};
}

const useful:[RegExp,number][]=[[/pric|\bfees?\b|\brates?\b|tariff|\bplans?\b|\bcosts?\b/i,5],[/service|treatment|menu|repair|room|tour|package|product|propert|listing/i,5],[/faq|question/i,4],[/contact|hour|opening|location|find-us/i,4],[/about|who-we-are/i,3],[/book|appointment|reserv/i,2],[/polic|cancel|area/i,2]];
const useless=/\.(pdf|jpe?g|png|gif|webp|svg|zip|docx?|xlsx?|mp4|mp3|xml|ics)$|\/(blog|news|cart|basket|checkout|login|log-in|signin|account|wp-admin|privacy|terms|cookie|tag|author)/i;
const host=(url:URL)=>url.hostname.replace(/^www\./,'');
export function usefulLinks(home:URL,links:{href:string;label:string}[],count=limits.pages-1):URL[]{
  const seen=new Set([home.pathname.replace(/\/$/,'')]),ranked:{url:URL;score:number}[]=[];
  for(const item of links){
    let url:URL;try{url=new URL(item.href,home);}catch{continue;}
    const path=url.pathname.replace(/\/$/,'');
    if(!allowed(url)||host(url)!==host(home)||seen.has(path)||useless.test(path))continue;
    seen.add(path);url.hash='';
    const score=useful.reduce((total,[pattern,points])=>total+(pattern.test(`${path} ${item.label}`)?points:0),0)-path.split('/').length*.5;
    if(score>0)ranked.push({url,score});
  }
  return ranked.sort((left,right)=>right.score-left.score).slice(0,count).map(item=>item.url);
}

export async function readSite(start:URL,load:FetchPage=fetchPage):Promise<SitePage[]>{
  const total=AbortSignal.timeout(limits.totalMs),signal=()=>AbortSignal.any([total,AbortSignal.timeout(limits.pageMs)]);
  let home:{url:URL;html:string};
  try{home=await load(start,signal());}
  catch(error){
    if(error instanceof SiteError)throw error;
    // Some small sites have no secure version.
    if(start.protocol!=='https:')throw new SiteError(unreachable);
    const plain=new URL(start);plain.protocol='http:';
    try{home=await load(plain,signal());}catch{throw new SiteError(unreachable);}
  }
  const parsed=readHtml(home.html);
  const page=(url:URL,item:ReturnType<typeof readHtml>,limit:number):SitePage=>({url:url.href,title:item.title,text:[item.text.slice(0,limit),item.structured].filter(Boolean).join('\n')});
  const others=await Promise.allSettled(usefulLinks(home.url,parsed.links).map(async url=>{
    const found=await load(url,signal());
    if(host(found.url)!==host(home.url))throw new Error('Left the website.');
    return page(found.url,readHtml(found.html),limits.pageText);
  }));
  const pages=[page(home.url,parsed,limits.homeText),...others.flatMap(item=>item.status==='fulfilled'?[item.value]:[])].filter(item=>item.text);
  if(pages.reduce((size,item)=>size+item.text.length,0)<200)throw new SiteError('That website shows almost no text without running its scripts, so there was nothing to read. Open it yourself and paste its text instead.');
  return pages;
}
