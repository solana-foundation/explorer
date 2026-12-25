// TODO(fsd): relocate this module to @shared or the appropriate feature/entity layer.
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import * as React from 'react';

import { cn } from '@/app/components/shared/utils';

// `ui` picks the visual lineage, mirroring Badge / BaseCard / BaseTable. `dashkit` emits the raw
// Bootstrap `.btn` + `.btn-<variant>` classes the rest of the app currently uses, so migrations
// don't change visuals; the dashkit branch + the dashkit-only variant values get deleted once the
// dashkit SCSS is gone.
const buttonVariants = cva([], {
    compoundVariants: [
        // ===== ui="tw" =====
        {
            class: cn(
                'border-solid',
                'inline-flex items-center justify-center',
                'whitespace-nowrap text-sm font-medium',
                'transition-colors',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent focus-visible:ring-neutral-950',
                'disabled:pointer-events-none disabled:opacity-50',
                '[&_svg]:pointer-events-none [&_svg]:shrink-0',
            ),
            ui: 'tw',
        },
        // gap/rounding/svg sizing live on the size compounds (not the shared base) so a size
        // can redefine them without fighting stylesheet order — cn() here does not dedupe.
        { class: 'h-6 gap-2 rounded px-2 !text-[11px] !font-normal [&_svg]:size-3', size: 'compact', ui: 'tw' },
        { class: 'h-9 gap-2 rounded px-2 text-xs [&_svg]:size-3', size: 'default', ui: 'tw' },
        { class: 'h-7 w-7 gap-2 rounded [&_svg]:size-3', size: 'icon', ui: 'tw' },
        // Icon button that fits one line of text (20px leading plus its padding), e.g. per-row copy.
        { class: 'h-6 w-6 gap-2 rounded [&_svg]:size-3', size: 'icon-sm', ui: 'tw' },
        { class: 'h-10 gap-2 rounded px-8 [&_svg]:size-3', size: 'lg', ui: 'tw' },
        { class: 'h-7 gap-2 rounded px-2 text-xs [&_svg]:size-3', size: 'sm', ui: 'tw' },
        // Toolbar action row (pairs with variant="quiet"): tighter box than `sm` so a bare
        // label + icon sits close to its neighbours without a fill to separate them.
        { class: 'h-7 gap-1.5 rounded px-0 text-sm font-normal [&_svg]:size-4', size: 'toolbar', ui: 'tw' },
        // Text-height control inside a table row or a line of text (e.g. a size or a retry in a list row).
        { class: 'h-auto gap-2 rounded px-0 py-0 text-sm [&_svg]:size-3.5', size: 'inline', ui: 'tw' },
        // Tall icon-over-label action tile (e.g. slideover footer actions).
        { class: 'h-16 flex-col gap-1 rounded-lg px-2 text-xs [&_svg]:size-4', size: 'tile', ui: 'tw' },
        { class: 'border-0 bg-accent text-gray-900 hover:bg-accent/90', ui: 'tw', variant: 'accent' },
        {
            class: 'border border-outer-space-800 bg-outer-space-900 text-neutral-200 rounded-sm leading-none tracking-[-0.44px]',
            ui: 'tw',
            variant: 'compact',
        },
        {
            class: 'border bg-neutral-900 text-neutral-50 shadow hover:bg-neutral-900/90',
            ui: 'tw',
            variant: 'default',
        },
        // Border colour owned by the active toggle so only one colour is ever applied (no `!important`).
        { active: false, class: 'border-neutral-700', ui: 'tw', variant: 'default' },
        { active: true, class: 'border-accent', ui: 'tw', variant: 'default' },
        {
            // border-0 (here and below): UA buttons carry a 2px border and @tailwind base is skipped
            class: 'border-0 bg-red-500 text-neutral-50 shadow-sm hover:bg-red-500/90',
            ui: 'tw',
            variant: 'destructive',
        },
        {
            class: 'border-0 bg-transparent text-neutral-50 hover:bg-neutral-800 hover:text-neutral-50',
            ui: 'tw',
            variant: 'ghost',
        },
        { class: 'border-0 text-neutral-900 underline-offset-4 hover:underline', ui: 'tw', variant: 'link' },
        {
            class: 'border border-neutral-600 bg-transparent text-white hover:bg-neutral-600/10 hover:text-white focus-visible:ring-1 focus-visible:ring-offset-1 focus-visible:ring-neutral-950',
            ui: 'tw',
            variant: 'outline',
        },
        {
            // Toolbar action: reads as a bare label + icon, so the hover brightens the text (icons
            // included, they inherit currentColor) instead of painting a fill or an outline. The rest
            // state is deliberately dim: hovering an already near-white label to white is invisible at
            // this size, so the contrast has to come from the resting colour (cf. `timestamp`'s pin).
            // A trigger whose menu is open keeps the bright colour — with no fill or border left, that
            // is the only thing marking the open state (Radix sets data-state on the trigger).
            class: 'border-0 bg-transparent text-neutral-400 hover:text-white data-[state=open]:text-white',
            ui: 'tw',
            variant: 'quiet',
        },
        {
            class: 'border-0 bg-neutral-100 text-neutral-900 shadow-sm hover:bg-neutral-100/80',
            ui: 'tw',
            variant: 'secondary',
        },
        {
            // An outline button that a violet rim and glow set apart from its neighbours.
            class: 'border border-[#7d55d9] bg-transparent text-white shadow-[0_0_16px_rgba(153,69,255,0.45)] hover:bg-[#9945ff]/15 hover:text-white',
            ui: 'tw',
            variant: 'violet-glow',
        },

        // ===== ui="dashkit" =====
        // Defaults that would conflict with per-variant compounds (bg/border) or per-size
        // compounds (padding/text/leading/rounded) are intentionally omitted — cn (clsx) keeps
        // all classes, so source order in the compiled CSS would otherwise
        // let the larger/wider base values beat the size compound.
        {
            // text-white intentionally omitted — variant compounds own text color and cn (clsx)
            // keeps all classes, so a base color would beat the variant's arbitrary
            // value in CSS source order (e.g. .btn-primary needs #1b4e3f per _solana.scss override).
            class: cn(
                'inline-block text-center align-middle cursor-pointer select-none',
                'border border-solid',
                'font-normal',
                'transition-[color,background-color,border-color,box-shadow] duration-150 ease-in-out',
                'disabled:pointer-events-none disabled:opacity-[0.65]',
            ),
            ui: 'dashkit',
        },
        // Size modifiers — each owns padding, font-size, line-height, and radius outright.
        {
            class: 'px-3 py-2 text-[0.9375rem] leading-[1.5] rounded-[0.375rem]',
            size: 'default',
            ui: 'dashkit',
        },
        { class: 'px-2 py-0.5 text-[0.8125rem] leading-[1.75] rounded-[0.25rem]', size: 'sm', ui: 'dashkit' },
        { class: 'px-5 py-3 text-[0.9375rem] leading-[1.5] rounded-[0.5rem]', size: 'lg', ui: 'dashkit' },
        {
            // _solana.scss .btn-primary{color:$gray-900} only beats the idle rule — Bootstrap's :hover/:disabled (class+pseudo) kept white.
            class: 'bg-[#1dd79b] border-[#1dd79b] text-[#1b4e3f] hover:bg-[#19b784] hover:border-[#17ac7c] hover:text-white disabled:text-white',
            ui: 'dashkit',
            variant: 'primary',
        },
        {
            class: 'bg-[#698582] border-[#698582] text-white hover:bg-[#59716f] hover:border-[#546a68]',
            ui: 'dashkit',
            variant: 'secondary',
        },
        {
            class: 'bg-[#1e2423] border-[#343a37] text-white hover:bg-[#1a1f1e] hover:border-[#2a2e2c]',
            ui: 'dashkit',
            variant: 'white',
        },
        {
            class: 'bg-[#232323] border-[#232323] text-white hover:bg-[#1e1e1e] hover:border-[#1c1c1c]',
            ui: 'dashkit',
            variant: 'black',
        },
        {
            class: 'bg-[#1b4e3f] border-[#1b4e3f] text-white hover:bg-[#174236] hover:border-[#163e32]',
            ui: 'dashkit',
            variant: 'dark',
        },
        {
            class: 'bg-transparent border-[#1dd79b] text-[#1dd79b] hover:bg-[#1dd79b] hover:border-[#1dd79b] hover:text-white disabled:bg-transparent disabled:text-[#1dd79b]',
            ui: 'dashkit',
            variant: 'outline-primary',
        },
        {
            class: 'bg-transparent border-[#b45be1] text-[#b45be1] hover:bg-[#b45be1] hover:border-[#b45be1] hover:text-white disabled:bg-transparent disabled:text-[#b45be1]',
            ui: 'dashkit',
            variant: 'outline-danger',
        },
        {
            class: 'bg-transparent border-[#fa62fc] text-[#fa62fc] hover:bg-[#fa62fc] hover:border-[#fa62fc] hover:text-white disabled:bg-transparent disabled:text-[#fa62fc]',
            ui: 'dashkit',
            variant: 'outline-warning',
        },
        {
            class: 'bg-[#fa62fc] border-[#fa62fc] text-white hover:bg-[#d553d6] hover:border-[#c84eca]',
            ui: 'dashkit',
            variant: 'warning',
        },
        {
            class: 'bg-[#b45be1] border-[#b45be1] text-white hover:bg-[#994dbf] hover:border-[#9049b4]',
            ui: 'dashkit',
            variant: 'danger',
        },
        // Toggle-on ring; only meaningful when paired with `variant="black"` in `btn-group-toggle`.
        { active: true, class: 'shadow-[0_0_0_0.15rem_#33a382]', ui: 'dashkit' },
        // `!` because every variant sets its own text colour
        { class: 'border-dashed !text-neutral-400 hover:!text-neutral-200', dashed: true, ui: 'dashkit' },
    ],
    defaultVariants: {
        active: false,
        dashed: false,
        size: 'default',
        ui: 'tw',
        variant: 'default',
    },
    variants: {
        active: { false: '', true: '' },
        dashed: { false: '', true: '' },
        size: { compact: '', default: '', icon: '', 'icon-sm': '', inline: '', lg: '', sm: '', tile: '', toolbar: '' },
        ui: { dashkit: '', tw: '' },
        variant: {
            accent: '',
            black: '',
            compact: '',
            danger: '',
            dark: '',
            default: '',
            destructive: '',
            ghost: '',
            link: '',
            outline: '',
            'outline-danger': '',
            'outline-primary': '',
            'outline-warning': '',
            primary: '',
            quiet: '',
            secondary: '',
            'violet-glow': '',
            warning: '',
            white: '',
        },
    },
});

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
    asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, active, dashed, size, ui, variant, asChild = false, ...props }, ref) => {
        const Comp = asChild ? Slot : 'button';
        return (
            <Comp
                className={cn(buttonVariants({ active, dashed, size, ui, variant }), className)}
                ref={ref}
                {...props}
            />
        );
    },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
