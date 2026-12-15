import type { Metadata } from "next";
import Link from "next/link";
import { auth } from "@clerk/nextjs/server";
import { UserButton } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { accountSuspension } from "@/lib/account-status";
import { onboardingComplete } from "@/lib/onboarding-status";
import { BrandMark } from "@/components/landing/brand-mark";
import { SignupOnboarding } from "@/components/console/signup-onboarding";
import '@/app/console/console-theme.css';
export const metadata:Metadata={title:"Make your first call",robots:{index:false,follow:false}};
export default async function OnboardingPage() {
  const {userId}=await auth();if(!userId)redirect("/sign-in?redirect_url=%2Fonboarding");
  if((await accountSuspension(userId)).suspended)redirect("/suspended");
  // A finished workspace has nothing left to set up; an incomplete one stays reachable.
  if(await onboardingComplete(userId))redirect("/console/dashboard");
  return <div className="signup-page"><a href="#onboarding-main" className="sr-only focus:not-sr-only">Skip to setup</a><header className="shell signup-header"><BrandMark/><nav aria-label="Account navigation"><Link href="/account/data">Your data</Link><Link href="/">Main site</Link><UserButton/></nav></header><SignupOnboarding/></div>;
}
