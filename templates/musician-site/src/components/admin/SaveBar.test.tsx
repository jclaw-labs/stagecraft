// @vitest-environment jsdom

import { afterEach, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";

import { SaveBar, type SaveStatus } from "./SaveBar.js";

afterEach(() => vi.useRealTimers());

it("dismisses Saved after 2.4s and restarts the notice for the next save", () => {
  vi.useFakeTimers();
  const view = (status: SaveStatus) => <SaveBar isDirty={false} status={status} onSave={vi.fn()} />;
  const { rerender, unmount } = render(view("saved"));
  expect(screen.getByText("✓ Saved")).toBeTruthy();
  act(() => vi.advanceTimersByTime(2400));
  expect(screen.queryByText("✓ Saved")).toBeNull();
  rerender(view("saving"));
  rerender(view("saved"));
  expect(screen.getByText("✓ Saved")).toBeTruthy();
  act(() => vi.advanceTimersByTime(1000));
  rerender(view("saving"));
  expect(screen.queryByText("✓ Saved")).toBeNull();
  rerender(view("saved"));
  act(() => vi.advanceTimersByTime(1400));
  expect(screen.getByText("✓ Saved")).toBeTruthy();
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
