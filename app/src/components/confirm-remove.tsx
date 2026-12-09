// The app's one convention for removing something the office typed: ask first.
import type { ReactElement, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export interface ConfirmRemoveProps {
  /** The button that opens the question, without its children. */
  render: ReactElement;
  /** The button's label. */
  children: ReactNode;
  /** "Remove the Briefing tab?" */
  title: string;
  /** What goes with it. */
  description: string;
  onConfirm(): void;
}

/** A remove button that asks in a dialog before it acts. Cancel is the default; Remove is the destructive choice. */
export function ConfirmRemove({ render, children, title, description, onConfirm }: ConfirmRemoveProps) {
  return (
    <Dialog>
      <DialogTrigger render={render}>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <DialogClose render={<Button variant="destructive" />} onClick={onConfirm}>Remove</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
