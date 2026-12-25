import type {Metadata} from 'next';
import {auth} from '@clerk/nextjs/server';
import {redirect} from 'next/navigation';
import {operatorHasAccess} from '@/lib/access';
import {Unauthorized} from '@/components/console/unauthorized';
import {AgentsWorkspace} from '@/components/console/agents-workspace';
import {aiAgentsEnabled,premiumFeatureAccess} from '@/lib/premium-features';
export const metadata:Metadata={title:'AI agents',robots:{index:false,follow:false}};
export default async function AgentsPage(){
  const {userId}=await auth();
  if(!userId)redirect('/sign-in?redirect_url=%2Fconsole%2Fagents');
  if(!(await operatorHasAccess(userId)))return <Unauthorized/>;
  return <AgentsWorkspace available={aiAgentsEnabled()&&premiumFeatureAccess(userId)}/>;
}
