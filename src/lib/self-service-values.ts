import type {PilotOffer} from '@/lib/pilot-types';
import type {DraftRoute,DraftPrice} from '@/lib/rate-draft-types';
export const trialCreditMicro=1000000,trialDays=7,trialMaxSeconds=180,dailyTrialLimit=10;
export function selfServiceEnabled(config:PilotOffer):boolean{return config.selfServe===true;}
export function standardCallingPrice(config:PilotOffer,from:string,route:DraftRoute):DraftPrice|undefined{
 const exact=config.rates[from]?.[route];if(exact)return exact;
 if(!selfServiceEnabled(config))return undefined;
 const prices=Object.values(config.rates).flatMap(row=>row[route]?[row[route]!]:[]);
 if(!prices.length)return undefined;
 return {rateMicro:Math.max(...prices.map(row=>row.rateMicro)),feeMicro:Math.max(4000,...prices.map(row=>row.feeMicro))};
}
