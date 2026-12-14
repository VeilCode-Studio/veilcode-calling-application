import {refreshIncomingProviderChecks} from '@/lib/customer-inbound-provider';
import {cleanupRequestQuotas} from '@/lib/request-quota';
import {githubSchedulerAuthorized} from '@/lib/github-scheduler-auth';
import {runServiceHealthWorker} from '@/lib/service-health-service';
import {voiceJson} from '@/lib/voice-responses';
export const runtime='nodejs';
export const maxDuration=60;
export async function GET(request:Request){
  if(!await githubSchedulerAuthorized(request,'https://call.veilcode.studio/service-health','callback-email-reminders.yml'))return voiceJson({error:'Unauthorized.'},401);
  try{const quotaRowsRemoved=await cleanupRequestQuotas(),incomingChecks=await refreshIncomingProviderChecks();return voiceJson({...await runServiceHealthWorker(20000),quotaRowsRemoved,incomingChecks});}
  catch{console.error('Service health check unavailable.');return voiceJson({error:'Service health checks are temporarily unavailable.'},503);}
}
