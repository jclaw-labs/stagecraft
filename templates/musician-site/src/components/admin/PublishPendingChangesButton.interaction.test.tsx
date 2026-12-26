// @vitest-environment jsdom

import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const poll = vi.hoisted(() => vi.fn());
vi.mock("./useDeployStatus.js", () => ({ useDeployStatus: poll }));
vi.mock("./PublishConfirmModal.js", () => ({
  PublishConfirmModal: ({ onConfirm }: {
    onConfirm: (subject: null, selection: { selectedKeys: string[]; allSelected: boolean }) => void;
  }) => <button onClick={() => onConfirm(null, { selectedKeys: [], allSelected: true })}>Confirm publish</button>,
}));

import { PublishPendingChangesButton } from "./PublishPendingChangesButton.js";
import type { DeployStatus } from "./useDeployStatus.js";

afterEach(() => {
  vi.unstubAllGlobals();
  poll.mockReset();
});

it.each([
  [{ status: "ready" }, "Live."],
  [{ status: "error", message: "Provider failed" }, "Provider failed"],
  [{ status: "stalled" }, "Build still running — refresh to check."],
] satisfies [DeployStatus, string][])("allows republishing after %j", async (terminal, message) => {
  poll.mockReturnValue(null);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ ok: true, commitSha: "commit", mode: "github", alreadyInSync: false }),
  }));
  const { rerender } = render(<PublishPendingChangesButton />);
  fireEvent.click(screen.getByRole("button", { name: "Publish changes" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm publish" }));
  await waitFor(() => expect((screen.getByRole("button", { name: "Building…" }) as HTMLButtonElement).disabled).toBe(true));
  poll.mockReturnValue(terminal);
  rerender(<PublishPendingChangesButton />);
  expect(screen.getByText(message)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Publish changes" }));
  expect(screen.getByRole("button", { name: "Confirm publish" })).toBeTruthy();
  expect(poll).toHaveBeenLastCalledWith(null);
});
