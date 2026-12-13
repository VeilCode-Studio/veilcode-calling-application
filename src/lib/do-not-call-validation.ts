import {parsePhoneNumberFromString} from 'libphonenumber-js';
export interface DoNotCallInput {phone:string;blocked:boolean;reason:string}
export function validateDoNotCall(value:unknown):DoNotCallInput|null {
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const input=value as Record<string,unknown>;
  if(Object.keys(input).some(key=>!['phone','blocked','reason'].includes(key))||typeof input.phone!=='string'||input.phone.length>32||!input.phone.trim().startsWith('+')||typeof input.blocked!=='boolean'||typeof input.reason!=='string'||!input.reason.trim()||input.reason.trim().length>300)return null;
  const phone=parsePhoneNumberFromString(input.phone);
  if(!phone?.isValid()||phone.ext)return null;
  return {phone:phone.number,blocked:input.blocked,reason:input.reason.trim()};
}
