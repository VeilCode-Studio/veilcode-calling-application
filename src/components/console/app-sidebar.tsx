"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot, CalendarCheck, Phone, CreditCard, Headset, ArrowUpRight, MessageSquareText } from "lucide-react";
import { useFeatures } from "@/lib/use-features";
import { consoleDestinationActive, consoleDestinations } from "@/lib/console-navigation";
import { useCompactNavigation } from "@/hooks/use-compact-navigation";
import {Button} from '@/components/ui/button';
import {Card,CardContent} from '@/components/ui/card';
import { BrandMark } from "@/components/landing/brand-mark";
import { CallbackSidebarCount } from "@/components/console/callback-reminders";
import { WorkspaceMenu } from "@/components/console/workspace-menu";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarRail, useSidebar,
} from "@/components/ui/sidebar";

export function AppSidebar({admin=false}:{admin?:boolean}) {
  const pathname = usePathname();
  const features = useFeatures();
  const { setOpenMobile } = useSidebar();
  const compact=useCompactNavigation();
  if (compact) return null;
  return <Sidebar collapsible="icon" className="workspace-sidebar">
    <SidebarHeader className="workspace-sidebar-brand"><BrandMark calling/></SidebarHeader>
    <SidebarContent>
      <SidebarGroup>
        <SidebarGroupLabel>Workspace</SidebarGroupLabel>
        <nav aria-label="Workspace navigation">
          <SidebarMenu>
            {consoleDestinations.map(({ href, label, icon: Icon }) => <SidebarMenuItem key={href}>
              <SidebarMenuButton asChild isActive={consoleDestinationActive(pathname,href)} tooltip={label}>
                <Link href={href} aria-current={consoleDestinationActive(pathname,href) ? "page" : undefined} onClick={() => setOpenMobile(false)}>
                  <Icon aria-hidden="true"/><span>{label}</span>
                </Link>
              </SidebarMenuButton>
              {href==="/console/followups" && <CallbackSidebarCount />}
            </SidebarMenuItem>)}
            {features.agents && <SidebarMenuItem><SidebarMenuButton asChild isActive={pathname.startsWith("/console/agents")} tooltip="AI agents"><Link href="/console/agents" aria-current={pathname.startsWith("/console/agents")?"page":undefined} onClick={() => setOpenMobile(false)}><Bot aria-hidden="true"/><span>AI agents</span></Link></SidebarMenuButton></SidebarMenuItem>}{features.agents && <SidebarMenuItem><SidebarMenuButton asChild isActive={pathname.startsWith("/console/bookings")} tooltip="Bookings"><Link href="/console/bookings" aria-current={pathname.startsWith("/console/bookings")?"page":undefined} onClick={() => setOpenMobile(false)}><CalendarCheck aria-hidden="true"/><span>Bookings</span></Link></SidebarMenuButton></SidebarMenuItem>}
            {features.messages && <SidebarMenuItem><SidebarMenuButton asChild isActive={pathname.startsWith("/console/messages")} tooltip="Messages"><Link href="/console/messages" aria-current={pathname.startsWith("/console/messages")?"page":undefined} onClick={() => setOpenMobile(false)}><MessageSquareText aria-hidden="true"/><span>Messages</span></Link></SidebarMenuButton></SidebarMenuItem>}
          </SidebarMenu>
        </nav>
      </SidebarGroup>
      <SidebarGroup className="workspace-account-group"><SidebarGroupLabel>Account</SidebarGroupLabel><nav aria-label="Account navigation"><SidebarMenu>
        <SidebarMenuItem><SidebarMenuButton asChild isActive={pathname==='/console/numbers'} tooltip="My phone numbers"><Link href="/console/numbers" aria-current={pathname==='/console/numbers'?'page':undefined}><Phone aria-hidden="true"/><span>My phone numbers</span></Link></SidebarMenuButton></SidebarMenuItem>
        <SidebarMenuItem><SidebarMenuButton asChild isActive={pathname.startsWith('/console/billing')} tooltip="Billing & credit"><Link href="/console/billing" aria-current={pathname.startsWith('/console/billing')?'page':undefined}><CreditCard aria-hidden="true"/><span>Billing & credit</span></Link></SidebarMenuButton></SidebarMenuItem>
      </SidebarMenu></nav></SidebarGroup>
    </SidebarContent>
    <SidebarFooter>
      <Card className="sidebar-dialer-card"><CardContent><Headset size={42} aria-hidden="true"/><strong>Receive business calls<br/>anywhere, anytime.</strong><Button asChild><Link href="/console">Open dialer<ArrowUpRight size={15}/></Link></Button></CardContent></Card>
      <SidebarMenu>
        <SidebarMenuItem><WorkspaceMenu admin={admin} sidebar/></SidebarMenuItem>
      </SidebarMenu>

    </SidebarFooter>
    <SidebarRail />
  </Sidebar>;
}
