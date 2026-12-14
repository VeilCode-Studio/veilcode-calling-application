import {numberOperator} from '@/lib/number-access';
import {accountUsageMonth,twilioAccountReport} from '@/lib/twilio-account-service';
import {voiceJson} from '@/lib/voice-responses';
export const runtime='nodejs';
export const maxDuration=30;
export async function GET(request:Request){
  const owner=await numberOperator(undefined,true);if(owner instanceof Response)return owner;
  const month=accountUsageMonth(new URL(request.url).searchParams.get('month'));
  if(!month)return voiceJson({error:'Choose a month within the last 24 months.'},400);
  try{return voiceJson(await twilioAccountReport(month));}
  catch{return voiceJson({error:'Twilio account data is temporarily unavailable. Try again shortly.'},503);}
}
