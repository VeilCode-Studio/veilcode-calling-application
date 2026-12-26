import type {Metadata} from 'next';
import {auth} from '@clerk/nextjs/server';
import {redirect} from 'next/navigation';
import {operatorHasAccess} from '@/lib/access';
import {Unauthorized} from '@/components/console/unauthorized';
import {BookingsWorkspace} from '@/components/console/bookings-workspace';
import {aiAgentsEnabled,premiumFeatureAccess} from '@/lib/premium-features';
export const metadata:Metadata={title:'Bookings',robots:{index:false,follow:false}};
export default async function BookingsPage(){
  const {userId}=await auth();
  if(!userId)redirect('/sign-in?redirect_url=%2Fconsole%2Fbookings');
  if(!(await operatorHasAccess(userId)))return <Unauthorized/>;
  return <BookingsWorkspace available={aiAgentsEnabled()&&premiumFeatureAccess(userId)}/>;
}
