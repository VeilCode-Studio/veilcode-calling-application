import "server-only";
import { isApprovedOperator } from "@/lib/access";
import { getOperatorAccess } from "@/lib/customer-access";
import { voiceJson } from "@/lib/voice-responses";

// Configured pilot operators are protected and are never suspended through this path.
export async function accountSuspension(userId: string | null | undefined): Promise<{ suspended: boolean; note: string }> {
  if (!userId || isApprovedOperator(userId)) return { suspended: false, note: "" };
  try {
    const access = await getOperatorAccess(userId);
    return access?.status === "suspended" ? { suspended: true, note: access.reviewNote ?? "" } : { suspended: false, note: "" };
  } catch {
    return { suspended: false, note: "" };
  }
}

// Setup endpoints stay reachable for unapproved users, but never for a suspended account.
export async function suspendedResponse(userId: string): Promise<Response | null> {
  return (await accountSuspension(userId)).suspended
    ? voiceJson({ error: "This account is suspended. Contact support for help.", suspended: true }, 403)
    : null;
}
