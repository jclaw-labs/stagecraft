// @vitest-environment jsdom

import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("./config.js", () => ({
  BLOCKS: {
    Broken: { defaultProps: {}, render: () => { throw new Error("broken preview"); } },
    Healthy: { defaultProps: {}, render: () => <span>Live preview</span> },
  },
}));

import { DrawerItemPreview } from "./DrawerItemPreview.js";

it("contains render failures without losing the drawer controls and resets for another block", () => {
  const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const { rerender } = render(<DrawerItemPreview name="Broken">Drag block</DrawerItemPreview>);
    expect(screen.getByText("Broken")).toBeTruthy();
    expect(screen.getByText("Drag block")).toBeTruthy();
    rerender(<DrawerItemPreview name="Healthy">Drag block</DrawerItemPreview>);
    expect(screen.getByText("Live preview")).toBeTruthy();
    expect(screen.queryByText("Broken")).toBeNull();
  } finally {
    errorSpy.mockRestore();
  }
});
