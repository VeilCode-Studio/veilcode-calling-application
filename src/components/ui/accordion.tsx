'use client';
import * as React from 'react';
import {Accordion as AccordionPrimitive} from 'radix-ui';
import {ChevronDown} from 'lucide-react';
import {cn} from '@/lib/utils';
export function Accordion(props:React.ComponentProps<typeof AccordionPrimitive.Root>){return <AccordionPrimitive.Root data-slot="accordion" {...props}/>;}
export function AccordionItem({className,...props}:React.ComponentProps<typeof AccordionPrimitive.Item>){return <AccordionPrimitive.Item data-slot="accordion-item" className={cn('border-b',className)} {...props}/>;}
export function AccordionTrigger({className,children,...props}:React.ComponentProps<typeof AccordionPrimitive.Trigger>){return <AccordionPrimitive.Header className="flex"><AccordionPrimitive.Trigger data-slot="accordion-trigger" className={cn('flex flex-1 items-center justify-between gap-3 py-4 text-left text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring [&[data-state=open]>svg]:rotate-180',className)} {...props}>{children}<ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none" aria-hidden="true"/></AccordionPrimitive.Trigger></AccordionPrimitive.Header>;}
export function AccordionContent({className,children,...props}:React.ComponentProps<typeof AccordionPrimitive.Content>){return <AccordionPrimitive.Content data-slot="accordion-content" className="overflow-hidden text-sm" {...props}><div className={cn('pb-4',className)}>{children}</div></AccordionPrimitive.Content>;}
