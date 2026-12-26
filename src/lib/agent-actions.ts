import 'server-only';
import {parsePhoneNumberFromString} from 'libphonenumber-js';
import type {AgentConfig} from '@/lib/agent-values';
import {AgentError} from '@/lib/agent-store';
import {addBooking,addRequest,busyTimes,callerBookings,cancelBooking,scheduleBooking,type NewBooking} from '@/lib/booking-store';
import {addDays,bookingLimits,freeTimes,spokenDate,spokenMoment,spokenTime,validDate,validTime,zonedParts,type Booking,type BookingService} from '@/lib/booking-values';

// What an agent can do during a conversation, besides talking. `text` is shown
// in the transcript; `result` is what the AI is told happened.
// `say` is spoken if the AI would otherwise hang up without telling the caller.
export interface ActionResult {text:string;result:string;say?:string}
export type RunAction=(name:string,input:Record<string,unknown>)=>Promise<ActionResult>;
type Tool={type:'function';function:{name:string;description:string;parameters:Record<string,unknown>}};
const string=(description:string)=>({type:'string',description});
const tool=(name:string,description:string,properties:Record<string,unknown>,required:string[]):Tool=>({type:'function',function:{name,description,parameters:{type:'object',properties,required,additionalProperties:false}}});

export function bookingTools(config:AgentConfig):Tool[]{
  const {mode,services,details}=config.bookings;
  if(mode==='off'||!services.length)return [];
  const service={type:'string',enum:services.map(item=>item.name)},date=string('Date as YYYY-MM-DD'),time=string('Start time as 24-hour HH:MM, exactly as offered by check_free_times');
  const customer={customer_name:string("The caller's name"),phone:string('Only if the caller gives a different number to reach them on. International format starting with +'),
    ...Object.fromEntries(details.map((item,index)=>[`detail_${index+1}`,string(`${item.label}${item.required?' (required)':' (optional)'}`)])),
    caller_confirmed:{type:'boolean',description:'True only after you read everything back and the caller said yes'}};
  const needed=['customer_name',...details.flatMap((item,index)=>item.required?[`detail_${index+1}`]:[]),'caller_confirmed'];
  const manage=[tool('find_my_bookings','List the bookings and requests made from the number this caller is using. Ask for their name first.',{customer_name:string('The name the booking is under')},['customer_name']),
    tool('cancel_booking','Cancel one of this caller\'s bookings, after they confirm.',{reference:string('Reference from find_my_bookings'),customer_name:string('The name the booking is under'),caller_confirmed:{type:'boolean'}},['reference','customer_name','caller_confirmed'])];
  const request=tool('take_request','Save a request for the business to confirm later. This does not reserve a time.',{service,when:string('When the caller would like it, in their words'),...customer},['service','when',...needed]);
  if(mode==='request')return [request,...manage];
  return [tool('check_free_times','Look up open start times. Always use this before offering or booking a time.',{service,date,part_of_day:{type:'string',enum:['any','morning','afternoon','evening']}},['service','date']),
    tool('book_appointment','Book a time returned by check_free_times.',{service,date,time,...customer},['service','date','time',...needed]),
    ...manage,tool('move_booking','Move one of this caller\'s bookings to a time returned by check_free_times.',{reference:string('Reference from find_my_bookings'),customer_name:string('The name the booking is under'),date,time,caller_confirmed:{type:'boolean'}},['reference','customer_name','date','time','caller_confirmed']),request];
}

const said=(value:unknown,limit:number)=>typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim().slice(0,limit):'';
const words=(name:string)=>name.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N} ]/gu,'').split(' ').filter(word=>word.length>1);
const sameName=(a:string,b:string)=>{const other=new Set(words(b));return words(a).some(word=>other.has(word));};
const reference=(booking:Booking)=>booking.id.slice(0,8);
const problem=(text:string,result:string):ActionResult=>({text,result:`Not done. ${result}`});

export interface ActionContext {operatorId:string;agentId:string|null;callSid:string|null;callerPhone:string;config:AgentConfig;practice?:boolean;demo?:boolean;now?:()=>Date}
export function agentActions({operatorId,agentId,callSid,callerPhone,config,practice=false,demo=false,now=()=>new Date()}:ActionContext):RunAction{
  const settings=config.bookings,{timezone}=settings,allowed=new Set(bookingTools(config).map(item=>item.function.name));
  const pick=(value:unknown)=>settings.services.find(item=>item.name===value);
  const open=async(service:{minutes:number},date:string,except:string|null=null)=>{
    // A day either side covers every time zone.
    const from=new Date(Date.parse(`${date}T00:00:00Z`)-864e5),to=new Date(from.getTime()+3*864e5);
    return freeTimes(settings,service.minutes,date,await busyTimes(agentId!,from,to,except),now());
  };
  const offer=async(service:{minutes:number},date:string,except:string|null=null)=>{
    const times=await open(service,date,except);
    return times.length?`Open start times on ${spokenDate(date)}: ${times.map(item=>item.time).join(', ')}.`:`Nothing is open on ${spokenDate(date)}.`;
  };
  function customer(input:Record<string,unknown>):{fields:Pick<NewBooking,'customerName'|'phone'|'callerPhone'|'details'>}|{missing:string}{
    const customerName=said(input.customer_name,bookingLimits.customerName);
    if(!customerName)return {missing:"Ask for the caller's name."};
    const details=settings.details.map((item,index)=>({label:item.label,value:said(input[`detail_${index+1}`],bookingLimits.detailValue),required:item.required}));
    const missing=details.filter(item=>item.required&&!item.value).map(item=>item.label);
    if(missing.length)return {missing:`Ask the caller for: ${missing.join(', ')}.`};
    const given=said(input.phone,40);let phone=callerPhone;
    if(given){
      const parsed=parsePhoneNumberFromString(given);
      if(!parsed?.isValid())return {missing:'That contact number is not valid. Ask for it again with the country code, or leave it out to use the number they are calling from.'};
      phone=parsed.number;
    }
    if(!phone&&!practice)return {missing:'Their number is hidden. Ask for a contact number with the country code.'};
    return {fields:{customerName,phone,callerPhone,details:details.filter(item=>item.value).map(({label,value})=>({label,value}))}};
  }
  const base=(service:BookingService,fields:Pick<NewBooking,'customerName'|'phone'|'callerPhone'|'details'>,key:string):NewBooking=>({operatorId,agentId:agentId!,business:config.business,callSid,service:service.name,minutes:service.minutes,timezone,...fields,source:'ai',demo,
    requestKey:callSid?`${callSid}:${key}:${words(fields.customerName).join(' ')}`:null});
  const mine=async(input:Record<string,unknown>)=>{const name=said(input.customer_name,bookingLimits.customerName);return (await callerBookings(operatorId,agentId!,callerPhone)).filter(item=>sameName(item.customerName,name));};
  const describe=(item:Booking)=>`${item.service}, ${item.startsAt?spokenMoment(new Date(item.startsAt),item.timezone):`requested for ${item.requestedFor}, not confirmed yet`}`;
  const unconfirmed=problem('Checking the details with the caller','Read the details back to the caller and get a clear yes first.');

  async function perform(name:string,input:Record<string,unknown>):Promise<ActionResult>{
    if(name==='check_free_times'){
      const service=pick(input.service);if(!service||!validDate(input.date))return problem('Could not check times','Use a listed service and a date as YYYY-MM-DD.');
      const part=input.part_of_day,within=(time:string)=>part==='morning'?time<'12:00':part==='afternoon'?time>='12:00'&&time<'17:00':part==='evening'?time>='17:00':true;
      const text=`Checked ${service.name} on ${spokenDate(input.date)}`,times=(await open(service,input.date)).filter(item=>within(item.time));
      if(times.length)return {text,result:`${spokenDate(input.date)}, open start times: ${times.map(item=>item.time).join(', ')}. Offer two or three, not the whole list.`};
      // Looks ahead so the agent can suggest something straight away.
      const next:string[]=[],today=zonedParts(now(),timezone).date;let date=input.date<today?today:input.date;
      for(let i=0;i<14&&next.length<2;i++){date=addDays(date,1);const found=await open(service,date);if(found.length)next.push(`${spokenDate(date)} (${date}): ${found.slice(0,4).map(item=>item.time).join(', ')}`);}
      return {text,result:`Nothing is open then. ${next.length?`Next open: ${next.join('; ')}.`:'Nothing is open in the following two weeks. Offer to take a request.'}`};
    }
    if(name==='book_appointment'){
      const service=pick(input.service);if(!service||!validDate(input.date)||!validTime(input.time))return problem('Could not book','Use a listed service, a date as YYYY-MM-DD and a time as HH:MM.');
      const who=customer(input);if('missing' in who)return problem('Needs more details to book',who.missing);
      if(input.caller_confirmed!==true)return unconfirmed;
      const slot=(await open(service,input.date)).find(item=>item.time===input.time);
      const when=`${spokenDate(input.date)} at ${spokenTime(input.time)}`;
      const entry=base(service,who.fields,`${service.id}:${input.date}:${input.time}`);
      if(!slot){
        // The slot may be full because this same call already booked it.
        const same=callSid?(await callerBookings(operatorId,agentId!,callerPhone)).find(item=>item.service===service.name&&item.startsAt&&spokenMoment(new Date(item.startsAt),item.timezone)===when&&sameName(item.customerName,who.fields.customerName)):undefined;
        if(same)return {text:`Already booked: ${service.name}, ${when}`,result:`This is already booked: ${service.name}, ${when}. Do not book it again.`};
        return problem(`${spokenTime(input.time)} was not free`,`That time is not open. ${await offer(service,input.date)}`);
      }
      if(!practice)await addBooking(entry,{start:slot.start,end:slot.end,capacity:settings.capacity});
      return {text:`Booked: ${service.name}, ${when}, for ${who.fields.customerName}`,result:`Booked and saved: ${service.name}, ${when}, for ${who.fields.customerName}. Tell the caller it is booked.`,say:`You're booked in for ${service.name} on ${when}. Goodbye.`};
    }
    if(name==='take_request'){
      const service=pick(input.service),when=said(input.when,bookingLimits.requestedFor);if(!service||!when)return problem('Could not save the request','Use a listed service and ask when they would like it.');
      const who=customer(input);if('missing' in who)return problem('Needs more details',who.missing);
      if(input.caller_confirmed!==true)return unconfirmed;
      if(!practice)await addRequest(base(service,who.fields,`request:${service.id}:${when.toLowerCase()}`),when);
      return {text:`Request saved: ${service.name}, ${when}, for ${who.fields.customerName}`,result:`Request saved. It is NOT confirmed. Tell the caller that ${config.business||'the business'} will get back to them to confirm.`,say:`I've passed on your request, and ${config.business||'the business'} will be in touch to confirm. Goodbye.`};
    }
    if(practice){
      if(input.caller_confirmed===false)return unconfirmed;
      return {text:'Practice: no saved booking is changed',result:'This is a practice conversation. Treat a booking made earlier in this conversation as the caller\'s only booking, with reference "practice", and carry on as if this worked. If none was made, say you cannot find one.'};
    }
    if(name==='find_my_bookings'){
      const items=await mine(input);
      return {text:items.length?`Found ${items.length} booking${items.length===1?'':'s'}`:'No matching booking found',result:items.length?items.map(item=>`Reference ${reference(item)}: ${describe(item)}`).join('. '):'No booking under that name was made from the number they are calling from. Do not say whether others exist. Offer to pass them to a person.'};
    }
    const item=(await mine(input)).find(entry=>reference(entry)===input.reference);
    if(!item)return problem('Booking not found','Use find_my_bookings first, with the name the booking is under.');
    if(input.caller_confirmed!==true)return unconfirmed;
    if(name==='cancel_booking'){
      await cancelBooking(operatorId,item.id,item.revision);
      return {text:`Cancelled: ${describe(item)}`,result:`Cancelled: ${describe(item)}.`,say:'That is cancelled for you. Goodbye.'};
    }
    if(!item.startsAt)return problem('This is a request, not a booking','It has no confirmed time yet, so it cannot be moved. Cancel it and take a new one if they want to change it.');
    if(!validDate(input.date)||!validTime(input.time))return problem('Could not move the booking','Use a date as YYYY-MM-DD and a time as HH:MM.');
    const slot=(await open(item,input.date,item.id)).find(entry=>entry.time===input.time);
    if(!slot)return problem(`${spokenTime(input.time)} was not free`,`That time is not open. ${await offer(item,input.date,item.id)}`);
    await scheduleBooking(operatorId,item.id,item.revision,slot.start,settings.capacity);
    const when=spokenMoment(slot.start,timezone);
    return {text:`Moved: ${item.service} to ${when}`,result:`Moved and saved: ${item.service} is now ${when}.`,say:`That's moved to ${when}. Goodbye.`};
  }
  return async(name,input)=>{
    if(!allowed.has(name)||!agentId)return problem('Tried something that is not available','That is not available.');
    try{const outcome=await perform(name,input);return {...outcome,result:outcome.result.slice(0,800)};}
    catch(error){
      if(error instanceof AgentError)return problem(error.message,error.message);
      console.error('AI agent action failed.');
      return problem('The booking system did not respond','The booking system is not responding, so nothing is certain. Do not say it is booked. Apologise and offer to pass them to a person.');
    }
  };
}
