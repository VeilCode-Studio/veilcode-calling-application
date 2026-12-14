export interface TwilioAccountReport {
  checkedAt:string;
  month:string;
  balance:{amount:string;currency:string}|null;
  usage:{total:string|null;currency:string|null;categories:{category:string;label:string;amount:string|null;currency:string|null;quantity:string;unit:string}[]}|null;
}
