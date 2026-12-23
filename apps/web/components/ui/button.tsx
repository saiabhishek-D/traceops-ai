import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

export function Button({ className, variant = "secondary", type = "button", ...props }:
  ComponentProps<"button"> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) {
  return <button data-slot="button" type={type} className={cn("ui-button", "button-" + variant, className)} {...props} />;
}
