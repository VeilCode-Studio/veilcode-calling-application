import "server-only";
import { isApprovedOperator } from "@/lib/access";
import { getOperatorAccess } from "@/lib/customer-access";
import { listCallerIdentities } from "@/lib/number-store";
import { trialState } from "@/lib/trial-credit";
import { reviewDatabase } from "@/lib/review-db";

/**
 * True once an account has a working workspace, so /onboarding has nothing left to do.
 * Setup stays open (false) while the phone is unverified, and while a verified account
 * has neither been approved for calling nor started a trial or paid plan.
 * Any lookup failure keeps onboarding reachable rather than shutting a user out.
 */
export async function onboardingComplete(userId: string): Promise<boolean> {
  if (isApprovedOperator(userId)) return true;
  try {
    const identities = await listCallerIdentities(userId);
    if (!identities.some((row) => row.status === "active")) return false;
    const [access, trial, paid] = await Promise.all([
      getOperatorAccess(userId),
      trialState(userId),
      reviewDatabase().query("SELECT 1 FROM veilcall_billing_accounts WHERE operator_id=$1 AND mode='live' AND subscription_status='active' AND paid_until>now()", [userId]),
    ]);
    return access?.status === "approved" || Boolean(trial) || (paid.rowCount ?? 0) > 0;
  } catch {
    return false;
  }
}
