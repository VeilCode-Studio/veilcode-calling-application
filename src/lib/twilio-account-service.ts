import 'server-only';
import {voiceService} from '@/lib/voice-service';
import type {TwilioAccountReport} from '@/lib/twilio-account-types';

export function accountUsageMonth(value:string|null,now=new Date()):string|null {
  const current=now.toISOString().slice(0,7),month=value??current;
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))return null;
  const oldest=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-23,1)).toISOString().slice(0,7);
  return month>=oldest&&month<=current?month:null;
}
const decimal=(value:unknown)=>typeof value==='string'&&/^-?\d+(\.\d{1,10})?$/.test(value)?value:null;
const currency=(value:unknown)=>typeof value==='string'&&/^[a-z]{3}$/i.test(value)?value.toUpperCase():null;
const cache=new Map<string,{expires:number;report:TwilioAccountReport}>();
export async function twilioAccountReport(month:string):Promise<TwilioAccountReport>{
  if(accountUsageMonth(month)!==month)throw new Error('Unsupported month');
  const key=`${process.env.TWILIO_ACCOUNT_SID}:${month}`,cached=cache.get(key);
  if(cached&&cached.expires>Date.now())return cached.report;
  const client=voiceService(),[year,monthNumber]=month.split('-').map(Number);
  const [balance,usage]=await Promise.allSettled([
    client.balance.fetch(),
    client.usage.records.list({startDate:new Date(Date.UTC(year,monthNumber-1,1)),endDate:new Date(Date.UTC(year,monthNumber,0)),limit:1000}),
  ]);
  if(balance.status==='rejected'&&usage.status==='rejected')throw new Error('Twilio account unavailable');
  const report:TwilioAccountReport={checkedAt:new Date().toISOString(),month,balance:null,usage:null};
  if(balance.status==='fulfilled'&&balance.value.accountSid===process.env.TWILIO_ACCOUNT_SID){
    const amount=decimal(balance.value.balance),unit=currency(balance.value.currency);
    if(amount!==null&&unit)report.balance={amount,currency:unit};
  }
  if(usage.status==='fulfilled'&&usage.value.length<1000&&usage.value.every(row=>row.accountSid===process.env.TWILIO_ACCOUNT_SID)){
    const rows=usage.value.filter(row=>row.accountSid===process.env.TWILIO_ACCOUNT_SID);
    const total=rows.find(row=>row.category==='totalprice');
    const categories=rows.filter(row=>row.category!=='totalprice'&&((decimal(row.price)!==null&&Number(row.price)!==0)||(decimal(row.price)===null&&Number(row.usage)>0)));
    report.usage={total:decimal(total?.price),currency:currency(total?.priceUnit),categories:categories.filter(row=>!categories.some(parent=>row.category.startsWith(parent.category+'-'))).map(row=>({category:row.category,label:row.description,amount:decimal(row.price),currency:currency(row.priceUnit),quantity:row.usage??'',unit:row.usageUnit??''}))};
  }
  if(report.balance&&report.usage){if(cache.size>24)cache.clear();cache.set(key,{expires:Date.now()+60000,report});}
  return report;
}
