/**
 * Client wrapper for the embedded puckContent editor (ADR-009 PR 6).
 *
 * Loads the item's current value for the chosen puckContent field,
 * mounts Puck with the block library's `body` surface (plain literal
 * props, no bindings — see sibling `page.tsx`), saves via the standard item PUT endpoint
 * (`/api/collections/<slug>/items/<itemSlug>`).
 */

"use client";

import { Puck, type Data } from "@puckeditor/core";
// No-external: puck.css @imports Inter from cdn.puck.run, and under
// Turbopack a failed @import fails the chunk and the whole editor.
import "@puckeditor/core/no-external.css";
import { useCallback, useMemo, useState } from "react";

import { AdminAccountButton } from "#components/admin/AdminAccountButton.js";
import {
  PuckBackLink,
  PuckLabelPill,
  PuckSaveStatusPill,
  type PuckEditorSaveStatus,
} from "#components/admin/PuckEditorChrome.js";
import { useBeforeUnloadIfDirty } from "#components/admin/useBeforeUnloadIfDirty.js";
import { puckContentValue } from "#lib/collections/puck-content-value.js";
import { buildPuckConfig } from "#puck/build-config.js";

import type { Item } from "#lib/collections/index.js";

type Props = {
  collectionSlug: string;
  itemSlug: string;
  fieldId: string;
  pluralName: string;
  fieldKey: string;
  initialItem: Item;
  email: string;
};

// Built once: Puck resets editor state when its config identity changes.
const BODY_CONFIG = buildPuckConfig({ surface: "body" });

export function BodyEditorClient({
  collectionSlug,
  itemSlug,
  fieldId,
  pluralName,
  fieldKey,
  initialItem,
  email,
}: Props) {
  const initialData = useMemo<Data>(() => {
    const stored = initialItem.values[fieldId];
    if (stored && stored.type === "puckContent") {
      return stored.value as Data;
    }
    return { content: [], root: { props: {} } };
  }, [initialItem, fieldId]);

  const [status, setStatus] = useState<PuckEditorSaveStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  useBeforeUnloadIfDirty(isDirty);

  const onPublish = useCallback(
    async (data: Data) => {
      setStatus("saving");
      setErrorMessage(null);
      // Round-trip the item with this one field updated. The PUT
      // endpoint takes a `values` object; we send a merged copy so
      // sibling fields aren't dropped.
      const nextValues = {
        ...initialItem.values,
        [fieldId]: puckContentValue(data),
      };
      try {
        const res = await fetch(
          `/api/collections/${collectionSlug}/items/${itemSlug}`,
          {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ values: nextValues }),
          },
        );
        const body = (await res.json().catch(() => null)) as
          | { ok: true }
          | { ok: false; error?: string }
          | null;
        if (!res.ok || !body || !body.ok) {
          const message =
            (body && "error" in body && body.error) || `Save failed (HTTP ${res.status})`;
          setStatus("error");
          setErrorMessage(message);
          return;
        }
        setStatus("saved");
        setIsDirty(false);
      } catch (cause) {
        setStatus("error");
        setErrorMessage(cause instanceof Error ? cause.message : "Save failed");
      }
    },
    [collectionSlug, itemSlug, fieldId, initialItem.values],
  );

  return (
    <Puck
      config={BODY_CONFIG}
      data={initialData}
      onPublish={onPublish}
      onChange={() => setIsDirty(true)}
      overrides={{
        headerActions: ({ children }) => (
          <>
            <PuckBackLink href={`/admin/collections/${collectionSlug}/items/${itemSlug}`}>
              ← {pluralName}
            </PuckBackLink>
            <PuckLabelPill title="Editing field">{fieldKey}</PuckLabelPill>
            <PuckSaveStatusPill status={status} errorMessage={errorMessage} />
            {children}
            <AdminAccountButton email={email} />
          </>
        ),
      }}
    />
  );
}
