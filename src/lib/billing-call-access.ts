import "server-only";
import {trialState} from "@/lib/trial-credit";
import { isApprovedOperator } from "@/lib/access";
import { BillingError,liveBillingEnabled } from "@/lib/billing-config";
import {requirePilotCustomer} from '@/lib/pilot-service';
import {policyServiceReady} from '@/lib/pilot-store';
import {getBillingAccount} from '@/lib/billing-store';

// Configured legacy operators retain access. Other customers need the current
// activated offer and paid access or an eligible live promotional allowance;
// test credit never buys Twilio access. Each call still needs a funded quote.
export async function requireRealCallingAccess(operatorId:string):Promise<void> {
  if(isApprovedOperator(operatorId))return;
  if(!liveBillingEnabled())throw new BillingError("Paid calling is not available yet. Your account and phone number can be set up while the pilot is being prepared.",402);
  const release=await requirePilotCustomer(operatorId),account=await getBillingAccount(operatorId,'live');
  if(!await policyServiceReady(operatorId,release.id))throw new BillingError('Review your service policies in Billing & credit.',402);
  if(account.mode==='live'&&!account.blocked&&release.config.selfServe){const trial=await trialState(operatorId);if(trial?.active&&trial.availableMicro>0)return;}
  if(account.mode!=='live'||account.blocked||account.subscriptionStatus!=='active'||!account.paidUntil||Date.parse(account.paidUntil)<=Date.now())throw new BillingError('An active paid subscription and an unpaused account are required.',402);
}
