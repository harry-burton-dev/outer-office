// OUT-85: the hover card keeps hover as its own state. Rendered on its own, outside the app:
// keyboard focus opens it, its lines are worked out only while open and are current when it
// opens, a press closes it, and a hover with a button held (a drag) does not open it.
import { afterEach, expect, test, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { HoverCard } from "./hover-card";

afterEach(cleanup);

const card = () => document.querySelector("[data-hover-card]");
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const view = (lines: () => readonly string[], focused: boolean) => (
  <TooltipProvider>
    <HoverCard lines={lines} focused={focused}><button type="button">Block</button></HoverCard>
  </TooltipProvider>
);
const hover = (el: HTMLElement, buttons = 0) => {
  fireEvent.pointerEnter(el, { pointerType: "mouse", buttons });
  fireEvent.mouseEnter(el, { buttons });
  fireEvent.pointerMove(el, { pointerType: "mouse", buttons });
  fireEvent.mouseMove(el, { buttons });
};

test("keyboard focus opens the card with its lines, and losing it closes the card", async () => {
  const { rerender } = render(view(() => ["Budget review", "Tue 24 Nov, 14:00 to 15:00"], false));
  expect(card()).toBeNull();
  rerender(view(() => ["Budget review", "Tue 24 Nov, 14:00 to 15:00"], true));
  await wait(20);
  expect(card()?.textContent).toMatch(/Budget review.*Tue 24 Nov, 14:00 to 15:00/);
  rerender(view(() => ["Budget review", "Tue 24 Nov, 14:00 to 15:00"], false));
  await wait(50);
  expect(card()).toBeNull();
});

test("lines are not worked out while closed, and are the current ones when the card opens", async () => {
  const stale = vi.fn(() => ["Old title"]);
  const { rerender } = render(view(stale, false));
  expect(stale).not.toHaveBeenCalled();
  const current = vi.fn(() => ["New title", "Room 9"]);
  rerender(view(current, true));
  await wait(20);
  expect(card()?.textContent).toMatch(/New title.*Room 9/);
  expect(card()?.textContent).not.toMatch(/Old title/);
  rerender(view(() => ["Newer still"], true));
  await wait(20);
  expect(card()?.textContent).toMatch(/Newer still/);
});

test("hovering opens the card after its pause, and pressing the block closes it", async () => {
  render(view(() => ["Budget review"], false));
  const block = screen.getByRole("button", { name: "Block" });
  hover(block);
  await wait(650);
  expect(card()?.textContent).toMatch(/Budget review/);
  fireEvent.pointerDown(block, { pointerType: "mouse", buttons: 1 });
  fireEvent.mouseDown(block, { buttons: 1 });
  await wait(50);
  expect(card()).toBeNull();
});

test("hovering with a mouse button held, as in a drag, opens no card", async () => {
  render(view(() => ["Budget review"], false));
  const block = screen.getByRole("button", { name: "Block" });
  hover(block, 1);
  await wait(650);
  expect(card()).toBeNull();
});
