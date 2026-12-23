"use client";

import * as Menu from "@radix-ui/react-dropdown-menu";
import type { ComponentProps } from "react";

export const Dropdown = Menu.Root;
export const DropdownTrigger = Menu.Trigger;
export const DropdownItem = Menu.Item;
export const DropdownLabel = Menu.Label;
export const DropdownSeparator = Menu.Separator;

export function DropdownContent(props: ComponentProps<typeof Menu.Content>) {
  return <Menu.Portal><Menu.Content className="dropdown-content" align="end" sideOffset={7} collisionPadding={12} {...props} /></Menu.Portal>;
}
