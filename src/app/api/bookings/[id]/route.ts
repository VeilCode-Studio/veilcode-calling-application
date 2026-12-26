import {agentAccess,agentFailure,agentIdPattern} from '@/lib/agent-access';
import {reviewBody} from '@/lib/review-auth';
import {voiceJson} from '@/lib/voice-responses';
import {getAgent} from '@/lib/agent-store';
import {cancelBooking,getBooking,scheduleBooking} from '@/lib/booking-store';
import {validDate,validTime,zonedTime} from '@/lib/booking-values';
export const runtime='nodejs';
export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
  const operator=await agentAccess(request);if(operator instanceof Response)return operator;
  const {id}=await params;
  let input:{action?:unknown;revision?:unknown;date?:unknown;time?:unknown};try{input=await reviewBody(request) as typeof input;}catch{return voiceJson({error:'Invalid request.'},400);}
  if(!agentIdPattern.test(id)||!Number.isInteger(input?.revision))return voiceJson({error:'Invalid request.'},400);
  const revision=input.revision as number;
  try{
    if(input.action==='cancel')return voiceJson({booking:await cancelBooking(operator.userId,id,revision)});
    if(input.action!=='schedule')return voiceJson({error:'Invalid request.'},400);
    if(!validDate(input.date)||!validTime(input.time))return voiceJson({error:'Choose a date and time.'},400);
    const booking=await getBooking(operator.userId,id),start=zonedTime(input.date,input.time,booking.timezone);
    if(!start)return voiceJson({error:'That time does not exist on this date because the clocks change.'},400);
    if(start.getTime()<Date.now())return voiceJson({error:'Choose a time in the future.'},400);
    const capacity=booking.agentId?(await getAgent(operator.userId,booking.agentId)).draft.bookings.capacity:1;
    return voiceJson({booking:await scheduleBooking(operator.userId,id,revision,start,capacity)});
  }catch(error){return agentFailure(error);}
}
