import {agentFieldLimits,parseAgentConfig,productFieldLimits,type AgentConfig,type AgentProduct} from '@/lib/agent-values';
import {isStarterBookings} from '@/lib/agent-templates';
import {bookingLimits,openingHours,validTime,validTimezone,type BookingHours} from '@/lib/booking-values';

// What was found on a business's website, and how the owner's choices are added
// to an agent. Nothing already written is changed unless the owner picks it.
type SiteProduct=Omit<AgentProduct,'id'|'objections'>;
export interface SiteSuggestion {
  business:string;products:SiteProduct[];services:{name:string;minutes:number|null}[];
  hours:(BookingHours|null)[]|null;timezone:string|null;
}
export interface SiteChoice {key:string;group:'Business'|'What it knows'|'Bookings';label:string;detail:string;checked:boolean}
const defaultMinutes=30;
const same=(left:string,right:string)=>left.trim().toLowerCase()===right.trim().toLowerCase();
const isRecord=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const clean=(value:unknown,limit:number)=>typeof value==='string'?value.replace(/\r\n?/g,'\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g,' ').trim().slice(0,limit).trim():'';
const list=(value:unknown):Record<string,unknown>[]=>Array.isArray(value)?value.filter(isRecord):[];
const productFields=['summary','price','benefits','faqs'] as const;

// A price the pages do not contain is dropped, never passed on to callers.
const amounts=(value:string)=>(value.replace(/(\d)[,\u00a0 ](?=\d{3}\b)/g,'$1').match(/\d+(?:[.,]\d+)?/g)??[]).map(item=>Number(item.replace(',','.')));
export function parseSiteSuggestion(input:unknown,source:string):SiteSuggestion{
  const raw=isRecord(input)?input:{},known=new Set(amounts(source)),business=clean(raw.business,agentFieldLimits.business);
  const products:SiteProduct[]=[];
  const add=(item:Record<string,unknown>,name:string)=>{
    const product={name,summary:clean(item.summary,productFieldLimits.summary),price:clean(item.price,productFieldLimits.price),benefits:clean(item.benefits,productFieldLimits.benefits),faqs:clean(item.faqs,productFieldLimits.faqs)};
    if(!amounts(product.price).every(amount=>known.has(amount)))product.price='';
    if(name&&productFields.some(key=>product[key])&&!products.some(other=>same(other.name,name)))products.push(product);
  };
  if(isRecord(raw.about))add(raw.about,`About ${business||'the business'}`.slice(0,productFieldLimits.name).trim());
  for(const item of list(raw.products).slice(0,8))add(item,clean(item.name,productFieldLimits.name));
  const services:SiteSuggestion['services']=[];
  for(const item of list(raw.services)){
    const name=clean(item.name,bookingLimits.serviceName).replace(/\n/g,' '),minutes=item.minutes;
    if(name&&services.length<bookingLimits.services&&!services.some(other=>same(other.name,name)))services.push({name,minutes:Number.isInteger(minutes)&&(minutes as number)>=5&&(minutes as number)<=1440?minutes as number:null});
  }
  return {business,products,services,hours:weekHours(raw.hours),timezone:validTimezone(raw.timezone)?raw.timezone:null};
}
// Hours that do not fit one opening and closing time a day, such as a lunch
// break or closing after midnight, are left for the owner to enter.
function weekHours(value:unknown):SiteSuggestion['hours']{
  const days=list(value),week:(BookingHours|null)[]=Array(7).fill(null);
  if(!days.length)return null;
  for(const {day,open,close} of days){
    const end=close==='24:00'||close==='00:00'?'23:59':close;
    if(!Number.isInteger(day)||(day as number)<0||(day as number)>6||week[day as number]||!validTime(open)||!validTime(end)||open>=end)return null;
    week[day as number]={open,close:end};
  }
  return week;
}

const gaps=(current:AgentProduct,found:SiteProduct)=>productFields.filter(key=>!current[key].trim()&&found[key]);
export function siteChoices(config:AgentConfig,site:SiteSuggestion):SiteChoice[]{
  const choices:SiteChoice[]=[],bookings=config.bookings;
  if(site.business&&!same(site.business,config.business))choices.push({key:'business',group:'Business',label:site.business,detail:config.business?`Replaces "${config.business}".`:'Business name',checked:!config.business});
  site.products.forEach((product,index)=>{
    const current=config.products.find(item=>same(item.name,product.name)),missing=current?gaps(current,product):[];
    if(current&&!missing.length)return;
    choices.push({key:`product:${index}`,group:'What it knows',label:product.name,checked:true,
      detail:current?`You already have this. Only its empty ${missing.map(key=>key==='faqs'?'common questions':key).join(', ')} will be filled in.`:[product.price,product.summary].filter(Boolean).join(' · ')||'Common questions and answers'});
  });
  site.services.forEach((service,index)=>{
    if(!bookings.services.some(item=>same(item.name,service.name)))choices.push({key:`service:${index}`,group:'Bookings',label:service.name,checked:true,
      detail:service.minutes?`${service.minutes} minutes`:`Length not found, so it starts at ${defaultMinutes} minutes. Check it.`});
  });
  // Untouched booking settings hold placeholder hours, which are safe to replace.
  const fresh=(bookings.mode==='off'&&!bookings.services.length)||isStarterBookings(bookings);
  if(site.hours&&JSON.stringify(site.hours)!==JSON.stringify(bookings.hours))choices.push({key:'hours',group:'Bookings',label:'Opening hours',detail:`${openingHours({...bookings,hours:site.hours})}.${fresh?'':' Replaces your current hours.'}`,checked:fresh});
  if(site.timezone&&site.timezone!==bookings.timezone)choices.push({key:'timezone',group:'Bookings',label:'Time zone',detail:`${site.timezone.replaceAll('_',' ')}, worked out from the address.${fresh?'':` Replaces ${bookings.timezone.replaceAll('_',' ')}.`}`,checked:fresh});
  return choices;
}
export function applySite(config:AgentConfig,site:SiteSuggestion,picked:ReadonlySet<string>):{config:AgentConfig}|{error:string}{
  const products=[...config.products],bookings={...config.bookings,services:[...config.bookings.services]};
  site.products.forEach((found,index)=>{
    if(!picked.has(`product:${index}`))return;
    const at=products.findIndex(item=>same(item.name,found.name));
    if(at<0)products.push({id:crypto.randomUUID(),...found,objections:''});
    else products[at]={...products[at],...Object.fromEntries(gaps(products[at],found).map(key=>[key,found[key]]))};
  });
  site.services.forEach((found,index)=>{
    if(picked.has(`service:${index}`)&&!bookings.services.some(item=>same(item.name,found.name)))bookings.services.push({id:crypto.randomUUID(),name:found.name,minutes:found.minutes??defaultMinutes});
  });
  if(picked.has('hours')&&site.hours)bookings.hours=site.hours;
  if(picked.has('timezone')&&site.timezone)bookings.timezone=site.timezone;
  return parseAgentConfig({...config,business:picked.has('business')?site.business:config.business,products,bookings});
}
