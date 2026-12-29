import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const variants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-transparent text-ui font-medium whitespace-nowrap transition-colors duration-100 outline-none select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/85",
        outline: "border-input bg-transparent hover:bg-surface-hover aria-expanded:bg-surface-hover",
        ghost: "text-muted-foreground hover:bg-surface-hover hover:text-foreground aria-expanded:bg-surface-hover aria-expanded:text-foreground aria-pressed:text-foreground",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/85",
        restore: "border-restore text-restore hover:bg-restore-subtle",
        link: "text-accent-ink underline underline-offset-4 decoration-1 hover:decoration-2",
      },
      // Touch screens get at least 44 px, a mouse gets a denser row.
      size: {
        default: "h-9 px-4 pointer-coarse:h-11",
        sm: "h-8 px-2.5 pointer-coarse:h-11",
        inline: "h-auto p-0",
        icon: "size-9 pointer-coarse:size-11",
        "icon-sm": "size-8 pointer-coarse:size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/** The classes of a button, for links that look like one. Merged, so a variant wins over the base. */
const buttonVariants = (props?: Parameters<typeof variants>[0]) => cn(variants(props))

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof variants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={buttonVariants({ variant, size, className })}
      {...props}
    />
  )
}

export { Button, buttonVariants }
