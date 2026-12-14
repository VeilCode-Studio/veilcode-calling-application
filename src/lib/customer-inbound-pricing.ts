import 'server-only';
import {BillingError} from '@/lib/billing-config';
import {draftDollarMicro} from '@/lib/rate-draft-values';
export function incomingCostFloor(snapshot:unknown,number:string):number{
 if(!snapshot||typeof snapshot!=='object')throw new BillingError('Incoming supplier pricing is unavailable.',503);
 const data=snapshot as {destinationNumber?:unknown;priceUnit?:unknown;inboundCallPrice?:{currentPrice?:unknown}};
 if(data.destinationNumber!==number||data.priceUnit!=='USD'||!data.inboundCallPrice||!['string','number'].includes(typeof data.inboundCallPrice.currentPrice))throw new BillingError('A canonical USD incoming tariff for this exact number is required.',503);
 let supplier:number;try{supplier=draftDollarMicro(String(data.inboundCallPrice.currentPrice),true);}catch{throw new BillingError('Incoming supplier pricing is unavailable.',503);}
 // Same conservative browser + recording + storage allowance used by outgoing
 // admission. This is a cost floor, not a margin/tax guarantee or customer rate.
 const floor=supplier+7000;if(!Number.isSafeInteger(floor)||floor<=0||floor>5000000)throw new BillingError('Incoming supplier pricing is unavailable.',503);return floor;
}
