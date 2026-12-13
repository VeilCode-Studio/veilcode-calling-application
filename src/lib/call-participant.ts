import {parsePhoneNumberFromString} from 'libphonenumber-js';
import {callingCountries} from '@/lib/calling-countries';

type CallParties={direction?:'inbound'|'outbound';from:string;to:string};

// Keep the provider's original From/To intact; only presentation and callback
// targets use the other party. Historical inbound rows may have no country.
export function callParticipant(call:CallParties):string {
  return call.direction==='inbound'?call.from:call.to;
}
export function callbackTarget(call:CallParties) {
  const phone=callParticipant(call),parsed=parsePhoneNumberFromString(phone);
  const country=callingCountries.find(item=>item.code===parsed?.country)?.code;
  if(!country||!parsed?.isValid()||parsed.ext||parsed.number!==phone)return null;
  return {phone:parsed.number,country};
}

// Fixed internal alias only. Never interpolate browser-supplied SQL fragments.
export const callParticipantSql="(CASE WHEN c.direction='inbound' THEN c.from_number ELSE c.to_number END)";
