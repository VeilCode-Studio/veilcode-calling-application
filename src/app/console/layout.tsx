import { auth } from "@clerk/nextjs/server";
import { cookies } from "next/headers";
import { operatorHasAccess as isApprovedOperator } from "@/lib/access";
import { ConsoleShell } from "@/components/console/console-shell";
import { isNumberAdmin } from "@/lib/number-access";
import { redirect } from "next/navigation";
import { accountSuspension } from "@/lib/account-status";
import './console-theme.css';
import './action-buttons.css';

export default async function ConsoleLayout({ children }: { children:React.ReactNode }) {
  const { userId } = await auth();
  // Pages retain their existing redirect and unauthorized states.
  if (!userId) return children;
  if (!(await isApprovedOperator(userId))) {
    // A suspended customer is locked out of every console page, not sent back to setup.
    if ((await accountSuspension(userId)).suspended) redirect("/suspended");
    return children;
  }
  const defaultOpen = (await cookies()).get("sidebar_state")?.value !== "false";
  return <ConsoleShell key={userId} defaultOpen={defaultOpen} admin={isNumberAdmin(userId)}>{children}</ConsoleShell>;
}
