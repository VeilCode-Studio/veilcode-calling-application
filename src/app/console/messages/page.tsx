import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { operatorHasAccess as isApprovedOperator } from "@/lib/access";
import { Unauthorized } from "@/components/console/unauthorized";
import { MessagesWorkspace } from "@/components/console/messages-workspace";
import { messagingEnabled, premiumFeatureAccess } from "@/lib/premium-features";
export const metadata:Metadata={title:"Messages",robots:{index:false,follow:false}};
export default async function MessagesPage({searchParams}:{searchParams:Promise<{to?:string|string[];name?:string|string[]}>}) {
  const {userId}=await auth();
  if (!userId) redirect("/sign-in?redirect_url=%2Fconsole%2Fmessages");
  if (!(await isApprovedOperator(userId))) return <Unauthorized/>;
  const {to,name}=await searchParams;
  return <MessagesWorkspace available={messagingEnabled()&&premiumFeatureAccess(userId)} initialPeer={typeof to==="string"&&/^\+[1-9]\d{1,14}$/.test(to)?to:null} initialName={typeof name==="string"?name.replace(/[\u0000-\u001f]/g,"").trim().slice(0,80)||null:null}/>;
}
