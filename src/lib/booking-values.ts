// What an agent may book, and when. Shared by the console, practice and live calls.
export type BookingMode='off'|'appointment'|'request';
export interface BookingService {id:string;name:string;minutes:number}
export interface BookingDetail {id:string;label:string;required:boolean}
export interface BookingHours {open:string;close:string}
export interface BookingSettings {
  mode:BookingMode;timezone:string;
  // Sunday first, matching Date.getUTCDay(). Null means closed.
  hours:(BookingHours|null)[];
  services:BookingService[];details:BookingDetail[];
  capacity:number;interval:number;noticeHours:number;horizonDays:number;
}
export type BookingStatus='confirmed'|'requested'|'cancelled';
export interface Booking {
  id:string;agentId:string|null;business:string;status:BookingStatus;service:string;minutes:number;startsAt:string|null;endsAt:string|null;timezone:string;
  requestedFor:string;customerName:string;phone:string;details:{label:string;value:string}[];source:'ai'|'manual';demo:boolean;revision:number;createdAt:string;
}
export type BookingView='upcoming'|'requests'|'past';
export const bookingModes:{value:BookingMode;label:string;detail:string}[]=[
  {value:'off',label:'No bookings',detail:'The agent answers questions and passes callers to you.'},
  {value:'appointment',label:'Books on the call',detail:'The agent checks your free times and books straight away.'},
  {value:'request',label:'Takes requests',detail:'The agent notes what the caller wants. You confirm it afterwards.'},
];
export const bookingLimits={services:20,details:10,serviceName:80,detailLabel:80,detailValue:300,customerName:120,requestedFor:300,perCall:3} as const;
export const bookingIntervals=[15,30,60] as const;
export const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'] as const;
const workday={open:'09:00',close:'17:00'};
export const noBookings:BookingSettings={mode:'off',timezone:'Europe/London',hours:[null,workday,workday,workday,workday,workday,null],services:[],details:[],capacity:1,interval:30,noticeHours:2,horizonDays:60};

const idPattern=/^[A-Za-z0-9-]{1,40}$/,timePattern=/^([01]\d|2[0-3]):[0-5]\d$/,datePattern=/^\d{4}-\d{2}-\d{2}$/;
const isRecord=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const whole=(value:unknown,low:number,high:number):value is number=>Number.isInteger(value)&&(value as number)>=low&&(value as number)<=high;
const label=(value:unknown,limit:number)=>{const text=typeof value==='string'?value.replace(/[\u0000-\u001f\u007f]/g,' ').trim():'';return text.length>0&&text.length<=limit?text:null;};
export function validTimezone(value:unknown):value is string{
  if(typeof value!=='string'||!value||value.length>60)return false;
  try{new Intl.DateTimeFormat('en-GB',{timeZone:value});return true;}catch{return false;}
}
export const validDate=(value:unknown):value is string=>{
  if(typeof value!=='string'||!datePattern.test(value))return false;
  const time=Date.parse(`${value}T00:00:00Z`);return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
};
export const validTime=(value:unknown):value is string=>typeof value==='string'&&timePattern.test(value);

export function parseBookingSettings(input:unknown):{settings:BookingSettings}|{error:string}{
  // Agents saved before bookings existed have no settings at all.
  if(input===undefined)return {settings:noBookings};
  if(!isRecord(input)||!bookingModes.some(mode=>mode.value===input.mode))return {error:'The booking settings are invalid.'};
  if(!validTimezone(input.timezone))return {error:'Choose a valid time zone.'};
  if(!Array.isArray(input.hours)||input.hours.length!==7)return {error:'The opening hours are invalid.'};
  const hours:(BookingHours|null)[]=[];
  for(const [index,day] of input.hours.entries()){
    if(day===null){hours.push(null);continue;}
    if(!isRecord(day)||!validTime(day.open)||!validTime(day.close)||day.open>=day.close)return {error:`${weekdays[index]}: closing time must be later than opening time.`};
    hours.push({open:day.open,close:day.close});
  }
  if(!Array.isArray(input.services)||input.services.length>bookingLimits.services)return {error:`Add up to ${bookingLimits.services} services.`};
  if(!Array.isArray(input.details)||input.details.length>bookingLimits.details)return {error:`An agent can collect up to ${bookingLimits.details} details.`};
  const seen=new Set<string>(),names=new Set<string>();
  const claim=(id:unknown,name:string):id is string=>{const key=name.toLowerCase();if(typeof id!=='string'||!idPattern.test(id)||seen.has(id)||names.has(key))return false;seen.add(id);names.add(key);return true;};
  const services:BookingService[]=[],details:BookingDetail[]=[];
  for(const item of input.services){
    const name=isRecord(item)?label(item.name,bookingLimits.serviceName):null;
    if(!isRecord(item)||!name)return {error:'Every service needs a name.'};
    if(!whole(item.minutes,5,1440))return {error:`${name}: length must be between 5 minutes and 24 hours.`};
    if(!claim(item.id,name))return {error:`"${name}" is listed twice.`};
    services.push({id:item.id,name,minutes:item.minutes});
  }
  names.clear();
  for(const item of input.details){
    const name=isRecord(item)?label(item.label,bookingLimits.detailLabel):null;
    if(!isRecord(item)||!name)return {error:'Every detail to collect needs a name.'};
    if(!claim(item.id,name))return {error:`"${name}" is listed twice.`};
    details.push({id:item.id,label:name,required:item.required===true});
  }
  if(!whole(input.capacity,1,200))return {error:'Bookings at the same time must be between 1 and 200.'};
  if(!bookingIntervals.some(value=>value===input.interval))return {error:'Choose how often start times are offered.'};
  if(!whole(input.noticeHours,0,336))return {error:'Notice must be between 0 and 336 hours.'};
  if(!whole(input.horizonDays,1,365))return {error:'Bookings can open between 1 and 365 days ahead.'};
  return {settings:{mode:input.mode as BookingMode,timezone:input.timezone,hours,services,details,capacity:input.capacity,interval:input.interval as number,noticeHours:input.noticeHours,horizonDays:input.horizonDays}};
}
export function bookingProblem(settings:BookingSettings):string|null{
  if(settings.mode==='off')return null;
  if(!settings.services.length)return 'Add at least one service under Bookings before publishing.';
  if(settings.mode!=='appointment')return null;
  if(!settings.hours.some(Boolean))return 'Add opening hours under Bookings before publishing.';
  const minutes=(time:string)=>Number(time.slice(0,2))*60+Number(time.slice(3));
  const longest=Math.max(...settings.hours.map(day=>day?minutes(day.close)-minutes(day.open):0));
  const tooLong=settings.services.find(service=>service.minutes>longest);
  return tooLong?`"${tooLong.name}" is longer than your longest opening hours.`:null;
}

// Wall-clock parts of a moment in a time zone.
const formats=new Map<string,Intl.DateTimeFormat>();
export function zonedParts(date:Date,timezone:string):{date:string;time:string}{
  let format=formats.get(timezone);
  if(!format){format=new Intl.DateTimeFormat('en-GB',{timeZone:timezone,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});formats.set(timezone,format);}
  const parts=Object.fromEntries(format.formatToParts(date).map(part=>[part.type,part.value]));
  return {date:`${parts.year}-${parts.month}-${parts.day}`,time:`${parts.hour}:${parts.minute}`};
}
// The moment a local date and time happens, or null when the clocks skip it.
export function zonedTime(date:string,time:string,timezone:string):Date|null{
  if(!validDate(date)||!validTime(time))return null;
  const wall=Date.parse(`${date}T${time}:00Z`);
  const offset=(at:number)=>{const parts=zonedParts(new Date(at),timezone);return Date.parse(`${parts.date}T${parts.time}:00Z`)-at;};
  // Offsets either side of a clock change; the earlier match wins when an hour repeats.
  for(const probe of [wall-864e5,wall+864e5]){
    const result=new Date(wall-offset(probe)),parts=zonedParts(result,timezone);
    if(parts.date===date&&parts.time===time)return result;
  }
  return null;
}
export const addDays=(date:string,days:number)=>new Date(Date.parse(`${date}T00:00:00Z`)+days*864e5).toISOString().slice(0,10);
export const spokenDate=(date:string)=>new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date(`${date}T00:00:00Z`)).replace(',','');
export function spokenTime(time:string):string{const hour=Number(time.slice(0,2));return `${hour%12||12}:${time.slice(3)} ${hour<12?'AM':'PM'}`;}
export function spokenMoment(at:Date,timezone:string):string{const parts=zonedParts(at,timezone);return `${spokenDate(parts.date)} at ${spokenTime(parts.time)}`;}

export interface BusyTime {start:Date;end:Date}
// True when fewer than `capacity` bookings overlap every moment of the period.
export function hasRoom(busy:BusyTime[],start:Date,end:Date,capacity:number):boolean{
  const during=busy.filter(item=>item.start<end&&item.end>start);
  return [start,...during.map(item=>item.start).filter(at=>at>start)].every(at=>during.filter(item=>item.start<=at&&item.end>at).length<capacity);
}
// Start times on one local day that are open, far enough ahead and not full.
export function freeTimes(settings:BookingSettings,minutes:number,date:string,busy:BusyTime[],now:Date):{time:string;start:Date;end:Date}[]{
  if(!validDate(date))return [];
  const day=settings.hours[new Date(`${date}T00:00:00Z`).getUTCDay()],today=zonedParts(now,settings.timezone).date;
  if(!day||date<today||date>addDays(today,settings.horizonDays))return [];
  const earliest=now.getTime()+settings.noticeHours*36e5,closes=Number(day.close.slice(0,2))*60+Number(day.close.slice(3)),found=[];
  for(let at=Number(day.open.slice(0,2))*60+Number(day.open.slice(3));at+minutes<=closes;at+=settings.interval){
    const time=`${String(Math.floor(at/60)).padStart(2,'0')}:${String(at%60).padStart(2,'0')}`,start=zonedTime(date,time,settings.timezone);
    if(!start||start.getTime()<earliest)continue;
    const end=new Date(start.getTime()+minutes*6e4);
    if(hasRoom(busy,start,end,settings.capacity))found.push({time,start,end});
  }
  return found;
}
export function openingHours(settings:BookingSettings):string{
  return [1,2,3,4,5,6,0].map(day=>{const hours=settings.hours[day];return `${weekdays[day]}: ${hours?`${spokenTime(hours.open)} to ${spokenTime(hours.close)}`:'closed'}`;}).join('. ');
}
