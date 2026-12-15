"use client";
import { useState } from "react";
import Link from "next/link";
import { SignedOut } from "@clerk/nextjs";
import { ArrowUpRight, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { landingNav } from "@/components/landing/landing-nav";

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button type="button" variant="outline" size="icon" className="lp-menu-trigger" aria-label="Open menu"><Menu size={20} /></Button>
      </SheetTrigger>
      <SheetContent side="right" className="lp-menu-sheet">
        <SheetTitle>Menu</SheetTitle>
        <SheetDescription className="sr-only">Navigate the VeilCall site</SheetDescription>
        <nav aria-label="Mobile navigation" className="lp-menu-links">
          {landingNav.map((item) => <SheetClose asChild key={item.href}><Link href={item.href}>{item.label}</Link></SheetClose>)}
          <SignedOut><SheetClose asChild><Link href="/sign-in">Sign in</Link></SheetClose></SignedOut>
        </nav>
        <SheetClose asChild>
          <Link href="/console" prefetch={false} className="lp-btn lp-btn-primary lp-menu-cta">Open console <ArrowUpRight size={17} /></Link>
        </SheetClose>
      </SheetContent>
    </Sheet>
  );
}
