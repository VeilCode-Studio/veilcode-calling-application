import * as React from 'react';
import {cva,type VariantProps} from 'class-variance-authority';
import {Slot} from 'radix-ui';
import {cn} from '@/lib/utils';

const badgeVariants=cva('veil-badge inline-flex w-fit shrink-0 items-center justify-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold leading-5 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 [&>svg]:size-3 [&>svg]:shrink-0',{
  variants:{variant:{default:'border-transparent bg-primary text-primary-foreground',secondary:'border-transparent bg-secondary text-secondary-foreground',outline:'border-border bg-card text-muted-foreground',success:'border-emerald-200 bg-emerald-100 text-emerald-800',info:'border-blue-200 bg-blue-100 text-blue-800',pending:'border-amber-200 bg-amber-100 text-amber-900',warning:'border-amber-300 bg-amber-100 text-amber-900',destructive:'border-rose-200 bg-rose-100 text-rose-800',neutral:'border-slate-200 bg-slate-100 text-slate-700',owner:'border-violet-200 bg-violet-100 text-violet-800'}},defaultVariants:{variant:'secondary'},
});
function Badge({className,variant,asChild=false,...props}:React.ComponentProps<'span'>&VariantProps<typeof badgeVariants>&{asChild?:boolean}){
  const Comp=asChild?Slot.Root:'span';
  return <Comp data-slot="badge" data-variant={variant??'secondary'} data-tone={variant&&['success','info','pending','warning','destructive','neutral','owner'].includes(variant)?variant:undefined} className={cn(badgeVariants({variant}),className)} {...props}/>;
}
export {Badge,badgeVariants};
