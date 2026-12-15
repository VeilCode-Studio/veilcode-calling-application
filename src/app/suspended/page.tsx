import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { UserButton } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { ArrowUpRight, ChevronRight, ShieldAlert } from "lucide-react";
import { BrandMark } from "@/components/landing/brand-mark";
import { Button } from "@/components/ui/button";
import { accountSuspension } from "@/lib/account-status";
import { operatorHasAccess } from "@/lib/access";
import "@/app/console/console-theme.css";
import "./suspended.css";

export const metadata: Metadata = { title: "Account suspended", robots: { index: false, follow: false } };

export default async function SuspendedPage() {
  const { userId } = await auth();
  if (!userId) redirect("/sign-in?redirect_url=%2Fsuspended");
  const { suspended, note } = await accountSuspension(userId);
  // Only suspended accounts belong here.
  if (!suspended) redirect((await operatorHasAccess(userId)) ? "/console/dashboard" : "/onboarding");
  return <div className="signup-page suspended-page">
    <header className="shell signup-header"><BrandMark/><nav aria-label="Account navigation"><Link href="/account/data">Your data</Link><Link href="/">Main site</Link><UserButton/></nav></header>
    <main className="shell suspended-main">
      <section className="suspended-card" aria-labelledby="suspended-title">
        <span className="suspended-icon" aria-hidden="true"><ShieldAlert size={30}/></span>
        <p className="suspended-badge">Account suspended</p>
        <h1 id="suspended-title">Your account access is paused</h1>
        <p className="suspended-lead">Calling, your workspace and account setup are unavailable while the suspension is in place. Nothing can be dialled or changed from this account.</p>
        {note&&<blockquote className="suspended-note"><strong>Message from the VeilCall team</strong><p>{note}</p></blockquote>}
        <div className="suspended-actions">
          <Button asChild size="lg"><a href="mailto:support@veilcode.studio?subject=Suspended%20account">Contact support<ArrowUpRight size={17}/></a></Button>
          <Button asChild size="lg" variant="outline"><Link href="/account/data">Your data<ChevronRight size={16}/></Link></Button>
        </div>
        <p className="suspended-foot">Think this is a mistake? Contact <a href="mailto:support@veilcode.studio">support@veilcode.studio</a>. You can still request an export or deletion of your data.</p>
      </section>
    </main>
  </div>;
}
