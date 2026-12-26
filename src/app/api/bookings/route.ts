import {parsePhoneNumberFromString} from 'libphonenumber-js';
import {agentAccess,agentFailure,agentIdPattern} from '@/lib/agent-access';
import {reviewBody} from '@/lib/review-auth';
import {voiceJson} from '@/lib/voice-responses';
import {getAgent} from '@/lib/agent-store';
import {addBooking,listBookings} from '@/lib/booking-store';
import {bookingLimits,validDate,validTime,zonedTime,type BookingView} from '@/lib/booking-values';
export const runtime='nodejs';
export async function GET(request:Request){
  const operator=await agentAccess();if(operator instanceof Response)return operator;
  const view=new URL(request.url).searchParams.get('view')??'upcoming';
  if(!['upcoming','requests','past'].includes(view))return voiceJson({error:'Invalid view.'},400);
  try{return voiceJson({bookings:await listBookings(operator.userId,view as BookingView)});}catch(error){return agentFailure(error);}
}
// Added by the owner, who may book outside opening hours but not past capacity.
export async function POST(request:Request){
  const operator=await agentAccess(request);if(operator instanceof Response)return operator;
  let input:Record<string,unknown>;try{input=await reviewBody(request) as typeof input;}catch{return voiceJson({error:'Invalid booking.'},400);}
  if(!input||typeof input.agentId!=='string'||!agentIdPattern.test(input.agentId)||typeof input.requestId!=='string'||!agentIdPattern.test(input.requestId))return voiceJson({error:'Invalid booking.'},400);
  const customerName=typeof input.customerName==='string'?input.customerName.replace(/[\u0000-\u001f\u007f]/g,' ').trim():'';
  if(!customerName||customerName.length>bookingLimits.customerName)return voiceJson({error:"Enter the customer's name."},400);
  if(!validDate(input.date)||!validTime(input.time))return voiceJson({error:'Choose a date and time.'},400);
  let phone='';
  if(typeof input.phone==='string'&&input.phone.trim()){
    const parsed=parsePhoneNumberFromString(input.phone.trim());
    if(!parsed?.isValid())return voiceJson({error:'Enter the phone number with its country code, such as +44…, or leave it blank.'},400);
    phone=parsed.number;
  }
  try{
    const config=(await getAgent(operator.userId,input.agentId)).draft,settings=config.bookings,service=settings.services.find(item=>item.id===input.serviceId);
    if(settings.mode==='off'||!service)return voiceJson({error:'Choose one of this agent\'s saved services.'},400);
    const start=zonedTime(input.date,input.time,settings.timezone);
    if(!start)return voiceJson({error:'That time does not exist on this date because the clocks change.'},400);
    if(start.getTime()<Date.now())return voiceJson({error:'Choose a time in the future.'},400);
    return voiceJson({booking:await addBooking({operatorId:operator.userId,agentId:input.agentId,business:config.business,callSid:null,service:service.name,minutes:service.minutes,timezone:settings.timezone,
      customerName,phone,callerPhone:phone,details:[],source:'manual',requestKey:`manual:${input.requestId}`},{start,end:new Date(start.getTime()+service.minutes*6e4),capacity:settings.capacity})},201);
  }catch(error){return agentFailure(error);}
}
