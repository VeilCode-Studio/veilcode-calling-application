import "server-only";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { voiceService, voiceWebhookUrl } from "@/lib/voice-service";
import { validateCallingDestination } from "@/lib/destination";
import { callingCountries } from "@/lib/calling-countries";
import { assertCanCall, setDoNotCall } from "@/lib/do-not-call-store";
import { operatorCallerIds } from "@/lib/operator-caller-ids";
import { legacyCallerOwner } from "@/lib/number-access";
import { messagingEnabled, premiumFeatureAccess } from "@/lib/premium-features";
import { saveMessage } from "@/lib/message-store";
import { failureReason, isMessagePeer, isOptOut, validateMessageBody } from "@/lib/message-values";
import type { CallerIdOption } from "@/lib/caller-id-types";
import { emitAutomationEvent } from "@/lib/automation-webhooks";

export class MessageError extends Error {
  constructor(message:string,public readonly status=400){super(message);}
}
const e164=/^\+[1-9]\d{1,14}$/;

// Only Twilio-owned, SMS-capable numbers can send texts. A verified personal
// caller ID cannot, so senders are an explicit list (default: the primary number).
function configuredSmsNumbers():string[]{
  const raw=process.env.TWILIO_SMS_NUMBERS?.trim()||process.env.TWILIO_PHONE_NUMBER?.trim()||"";
  return raw.split(",").map(item=>item.trim()).filter(item=>e164.test(item));
}
export async function messageSenders(operatorId:string):Promise<CallerIdOption[]>{
  if(!messagingEnabled()||!premiumFeatureAccess(operatorId))return [];
  const allowed=new Set(configuredSmsNumbers());
  return (await operatorCallerIds(operatorId)).filter(option=>allowed.has(option.number));
}

// Texts can reach more countries than calls. Extra countries come from
// SMS_EXTRA_COUNTRIES (default Uganda); Twilio SMS geo permissions must allow them too.
function extraTextingCountries():string[]{
  return (process.env.SMS_EXTRA_COUNTRIES??"UG").split(",").map(code=>code.trim().toUpperCase()).filter(code=>/^[A-Z]{2}$/.test(code));
}
export function textingCountries():string[]{
  return [...new Set([...callingCountries.map(country=>country.code as string),...extraTextingCountries()])];
}
const regionName=(code:string)=>{try{return new Intl.DisplayNames(["en"],{type:"region"}).of(code)??code;}catch{return code;}};
export function textDestination(value:unknown):{to:string}|{error:string}{
  const calling=validateCallingDestination(value);
  if(calling)return {to:calling};
  const phone=typeof value==="string"&&e164.test(value)?parsePhoneNumberFromString(value):undefined;
  if(phone?.isValid()&&phone.country&&extraTextingCountries().includes(phone.country)&&phone.number===value)return {to:phone.number};
  const supported=new Intl.ListFormat("en",{type:"conjunction"}).format(textingCountries().map(regionName));
  if(phone?.isValid()&&phone.country&&!textingCountries().includes(phone.country))
    return {error:`VeilCall can text numbers in ${supported}. ${regionName(phone.country)} (+${phone.countryCallingCode}) isn't supported yet.`};
  return {error:`Enter a valid mobile number in international format, starting with + and the country code. VeilCall can text numbers in ${supported}.`};
}

export async function sendMessage(operatorId:string,input:{to?:unknown;from?:unknown;body?:unknown}){
  if(!messagingEnabled())throw new MessageError("Text messaging is not enabled.",503);
  if(!premiumFeatureAccess(operatorId))throw new MessageError("Text messaging is not available on your plan yet.",403);
  const destination=textDestination(input.to);
  if("error" in destination)throw new MessageError(destination.error);
  const to=destination.to;
  const body=validateMessageBody(input.body);
  if(!body)throw new MessageError("Write a message of up to 1,000 characters.");
  const sender=(await messageSenders(operatorId)).find(option=>option.number===input.from);
  if(!sender)throw new MessageError("Choose one of your texting numbers.",403);
  try{await assertCanCall(operatorId,to);}
  catch{throw new MessageError("This number is on your Do Not Call list.",403);}
  let message;
  try{
    message=await voiceService().messages.create({to,from:sender.number,body,
      statusCallback:voiceWebhookUrl("/api/messages/status")});
  }catch(error){
    const code=(error as {code?:number}).code;
    if(code===21606||code===21659)throw new MessageError("Your number cannot send texts. Check that it is SMS-capable in Twilio.",502);
    if(code&&[21211,21408,21610,21612,21614].includes(code))throw new MessageError(failureReason(String(code)),code===21610?403:400);
    throw new MessageError("The message could not be sent. Check the number and try again.",502);
  }
  await saveMessage({sid:message.sid,operatorId,direction:"outbound",peer:to,business:sender.number,body,status:message.status});
  await emitAutomationEvent("message.sent",operatorId,{sid:message.sid,to,from:sender.number,body});
  return {sid:message.sid,to};
}

// Inbound texts go to the operator who owns the configured business numbers.
export async function receiveMessage(params:Record<string,string>){
  const owner=legacyCallerOwner();
  const to=params.To??"",from=params.From??"",sid=params.MessageSid??params.SmsSid??"";
  if(!owner||!messagingEnabled()||!/^(SM|MM)[0-9a-f]{32}$/i.test(sid)||!isMessagePeer(from))return;
  if(!configuredSmsNumbers().includes(to))return;
  const media=Number(params.NumMedia||0);
  const body=`${(params.Body??"").slice(0,1500)}${media>0?`${params.Body?"\n":""}[${media} attachment${media===1?"":"s"} not shown]`:""}`;
  await saveMessage({sid,operatorId:owner,direction:"inbound",peer:from,business:to,body,status:"received"});
  const optOut=isOptOut(params.Body??"");
  if(optOut&&parsePhoneNumberFromString(from)?.isValid()){
    // Honour a text opt-out across calls and texts, not just the carrier's SMS block.
    await setDoNotCall(owner,from,true,"Replied STOP to a text message.");
  }
  await emitAutomationEvent("message.received",owner,{sid,from,to,body,optOut});
}
