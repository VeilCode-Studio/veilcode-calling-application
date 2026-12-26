import {agentAccess} from '@/lib/agent-access';
import {reviewBody} from '@/lib/review-auth';
import {requestQuota} from '@/lib/request-quota';
import {voiceJson} from '@/lib/voice-responses';
import {importSite,pasteLimit} from '@/lib/site-import';
import {SiteError,siteUrl} from '@/lib/site-reader';
export const runtime='nodejs';
export const maxDuration=90;
// Reads a website and returns suggestions. Nothing is saved here.
export async function POST(request:Request){
  const operator=await agentAccess(request);if(operator instanceof Response)return operator;
  let input:{url?:unknown;text?:unknown};try{input=await reviewBody(request) as typeof input;}catch{return voiceJson({error:'Invalid request.'},400);}
  const pasted=typeof input?.text==='string'?input.text.trim():null;
  if(pasted!==null&&(pasted.length<50||pasted.length>pasteLimit))return voiceJson({error:`Paste between 50 and ${pasteLimit.toLocaleString('en-GB')} characters of text.`},400);
  const from=pasted??siteUrl(input?.url);if(!from)return voiceJson({error:'Enter a public website address, such as example.com.'},400);
  const limited=await requestQuota(operator.userId,'agent-website');if(limited)return limited;
  try{return voiceJson(await importSite(from));}
  catch(error){
    if(error instanceof SiteError)return voiceJson({error:error.message},422);
    console.error('Website import failed.',error instanceof Error?error.name:'');
    return voiceJson({error:'The details could not be prepared. Please try again.'},503);
  }
}
