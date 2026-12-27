// @vitest-environment jsdom

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

import { useDeployStatus } from "./useDeployStatus.js";
import type { DeployState } from "#lib/deploy-status.js";

const fetchMock = vi.fn();
const publishedAt = Date.parse("2026-01-01T00:00:00Z");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(publishedAt);
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function response(state: DeployState, createdAt = new Date(publishedAt).toISOString()) {
  return { ok: true, json: async () => ({
    ok: true,
    deploy: { id: "deploy", state, url: null, createdAt, errorMessage: "Build failed" },
  }) };
}

it("starts queued, resets terminal results on another publish or null, and cancels old responses", async () => {
  let resolveOld!: (value: ReturnType<typeof response>) => void;
  fetchMock.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve; }));
  const { result, rerender } = renderHook(({ timestamp }) => useDeployStatus(timestamp), {
    initialProps: { timestamp: null as number | null },
  });
  expect(result.current).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
  rerender({ timestamp: publishedAt });
  expect(result.current).toEqual({ status: "in_flight", phase: "queued" });
  fetchMock.mockResolvedValue(response("building"));
  await act(async () => rerender({ timestamp: publishedAt + 1000 }));
  expect(result.current).toEqual({ status: "in_flight", phase: "building" });
  await act(async () => resolveOld(response("ready")));
  expect(result.current).toEqual({ status: "in_flight", phase: "building" });
  fetchMock.mockResolvedValue(response("ready"));
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(result.current).toEqual({ status: "ready" });
  fetchMock.mockReturnValue(new Promise(() => {}));
  rerender({ timestamp: publishedAt + 2000 });
  expect(result.current).toEqual({ status: "in_flight", phase: "queued" });
  rerender({ timestamp: null });
  expect(result.current).toBeNull();
  rerender({ timestamp: publishedAt + 1000 });
  expect(result.current).toEqual({ status: "in_flight", phase: "queued" });
});

it("ignores a stale deploy, reports provider failures, and stops polling", async () => {
  fetchMock.mockResolvedValue(response("ready", new Date(publishedAt - 31_000).toISOString()));
  const { result } = renderHook(() => useDeployStatus(publishedAt));
  await act(async () => {});
  expect(result.current).toEqual({ status: "in_flight", phase: "queued" });
  fetchMock.mockResolvedValue(response("error"));
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(result.current).toEqual({ status: "error", message: "Build failed" });
  expect(vi.getTimerCount()).toBe(0);
});

it("stalls after transient polling failures and cleans up on unmount", async () => {
  fetchMock.mockRejectedValue(new Error("offline"));
  const { result, unmount } = renderHook(() => useDeployStatus(publishedAt));
  await act(async () => vi.advanceTimersByTimeAsync(93_000));
  expect(result.current).toEqual({ status: "stalled" });
  expect(vi.getTimerCount()).toBe(0);
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it("keeps a ready result from the first poll past the timeout", async () => {
  fetchMock.mockImplementation(async () =>
    response(Date.now() - publishedAt > 90_000 ? "ready" : "building"),
  );
  const { result } = renderHook(() => useDeployStatus(publishedAt));
  await act(async () => vi.advanceTimersByTimeAsync(90_000));
  expect(result.current).toEqual({ status: "in_flight", phase: "building" });
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(result.current).toEqual({ status: "ready" });
  expect(vi.getTimerCount()).toBe(0);
});

it("keeps the terminal result when an older, slower poll answers last", async () => {
  let resolveSlow!: (value: ReturnType<typeof response>) => void;
  fetchMock.mockImplementationOnce(() => new Promise((resolve) => { resolveSlow = resolve; }));
  fetchMock.mockResolvedValue(response("ready"));
  const { result } = renderHook(() => useDeployStatus(publishedAt));
  await act(async () => vi.advanceTimersByTimeAsync(3000));
  expect(result.current).toEqual({ status: "ready" });
  await act(async () => resolveSlow(response("building")));
  expect(result.current).toEqual({ status: "ready" });
});

it("stops polling when the immediate first check is already terminal", async () => {
  fetchMock.mockResolvedValue(response("ready"));
  const { result } = renderHook(() => useDeployStatus(publishedAt));
  await act(async () => {});
  expect(result.current).toEqual({ status: "ready" });
  await act(async () => vi.advanceTimersByTimeAsync(9000));
  expect(fetchMock).toHaveBeenCalledTimes(1);
});
