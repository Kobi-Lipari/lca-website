import * as React from "react"

import { cn } from "@/lib/utils"

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

/** A password box with a Show button beside it. `what` names the box for the button's spoken name. */
function PasswordInput({ className, what = "password", ...props }: Omit<React.ComponentProps<"input">, "type"> & { what?: string }) {
  const [shown, setShown] = React.useState(false)
  return (
    <div className="flex items-stretch gap-2">
      <Input {...props} type={shown ? "text" : "password"} className={className} />
      <button
        type="button"
        aria-pressed={shown}
        aria-controls={props.id}
        onClick={() => setShown((now) => !now)}
        className="min-h-11 min-w-16 shrink-0 rounded-md border border-input bg-background px-3 text-sm font-medium text-ink hover:bg-muted"
      >
        {shown ? "Hide" : "Show"}<span className="sr-only"> {what}</span>
      </button>
    </div>
  )
}

export { Input, PasswordInput }
