import type {Metadata} from 'next';
import Link from 'next/link';
import {auth} from '@clerk/nextjs/server';
import {redirect} from 'next/navigation';
import {UserButton} from '@clerk/nextjs';
import {BrandMark} from '@/components/landing/brand-mark';
import {DataRequests} from '@/components/console/data-requests';
import {Button} from '@/components/ui/button';
export const metadata:Metadata={title:'Your account data',robots:{index:false,follow:false}};
export default async function AccountDataPage(){
 const {userId}=await auth();if(!userId)redirect('/sign-in?redirect_url=%2Faccount%2Fdata');
 return <><header className="shell number-onboarding-header"><BrandMark/><div><Button asChild variant="outline"><Link href="/console/dashboard">Workspace</Link></Button><UserButton/></div></header><main className="shell max-w-3xl space-y-8 py-10"><div className="space-y-3"><p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">Your account / Privacy</p><h1 className="text-3xl font-semibold">Your data</h1><p className="text-muted-foreground">Request an account export or ask us to review deletion. Track the response here, even if calling access is suspended. For help, contact <a className="text-blue-700 underline" href="mailto:support@veilcode.studio">support@veilcode.studio</a>.</p></div><DataRequests/></main></>;
}
