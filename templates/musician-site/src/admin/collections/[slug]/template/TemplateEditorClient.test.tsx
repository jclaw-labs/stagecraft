// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { fireEvent, render as renderClient, screen } from "@testing-library/react";
import type { Data } from "@puckeditor/core";

// Mock Puck so the editor doesn't try to mount its full UI under SSR —
// the assertions here are about chrome + preview wiring, not the
// internals of `<Puck>` itself. The stub renders a marker we can
// inspect and exposes the `overrides.headerActions` content (which
// contains our dropdown).
vi.mock("@puckeditor/core", () => ({
  Puck: ({ overrides, onChange }: {
    overrides?: { headerActions?: (p: { children: unknown }) => unknown };
    onChange?: (data: Data) => void;
  }) => {
    const header = overrides?.headerActions?.({ children: null });
    return (
      <div data-testid="puck-mock">
        <div data-testid="puck-header">{header as React.ReactNode}</div>
        <button onClick={() => onChange?.({ content: [], root: { props: { title: "Local edit" } } })}>Edit template</button>
      </div>
    );
  },
  Render: ({ data }: { data: unknown }) => (
    <div data-testid="puck-render-mock">{JSON.stringify(data)}</div>
  ),
}));

// Spy on resolveTemplate so we can assert it received the right item.
const resolveTemplateMock = vi.hoisted(() => vi.fn());
vi.mock("#lib/collections/template/renderer.js", async () => {
  const actual = await vi.importActual<typeof import("#lib/collections/template/renderer.js")>(
    "#lib/collections/template/renderer.js",
  );
  return { ...actual, resolveTemplate: resolveTemplateMock };
});

import { TemplateEditorClient } from "./TemplateEditorClient.js";
import { FIXTURE_TIMESTAMP, tourDatesDef } from "#lib/collections/test-fixtures.js";
import type { Item } from "#lib/collections/index.js";

// Values keyed by the ids on `tourDatesDef` — no phantom fields.
function parisItem(): Item {
  return {
    id: "item_paris-2026",
    slug: "paris-2026",
    createdAt: FIXTURE_TIMESTAMP,
    updatedAt: FIXTURE_TIMESTAMP,
    values: {
      f_date: { type: "date", value: "2026-07-15T20:00:00Z" },
      f_venue: { type: "text", value: "La Cigale" },
      f_city: { type: "text", value: "Paris" },
      f_status: { type: "select", value: "on_sale" },
    },
  };
}

function tokyoItem(): Item {
  return {
    id: "item_tokyo-2026",
    slug: "tokyo-2026",
    createdAt: FIXTURE_TIMESTAMP,
    updatedAt: FIXTURE_TIMESTAMP,
    values: {
      f_date: { type: "date", value: "2026-08-20T20:00:00Z" },
      f_venue: { type: "text", value: "Liquidroom" },
      f_city: { type: "text", value: "Tokyo" },
      f_status: { type: "select", value: "on_sale" },
    },
  };
}

function render(props: Partial<Parameters<typeof TemplateEditorClient>[0]> = {}): string {
  resolveTemplateMock.mockClear();
  // Default to returning a minimal resolved tree so the preview pane
  // has something to hand to `<Render>`.
  resolveTemplateMock.mockReturnValue({ content: [], root: { props: {} } });
  return renderToStaticMarkup(
    <TemplateEditorClient
      collectionSlug="tour-dates"
      def={tourDatesDef()}
      kind="item"
      email="dev@example.com"
      previewItems={[parisItem(), tokyoItem()]}
      {...props}
    />,
  );
}

describe("<TemplateEditorClient />", () => {
  it("keeps local edits across selection changes and remounts Puck on refetched data", () => {
    resolveTemplateMock.mockImplementation((template) => template);
    const def = tourDatesDef();
    const props = {
      collectionSlug: "tour-dates", def, kind: "item" as const,
      email: "dev@example.com", previewItems: [parisItem(), tokyoItem()],
    };
    const { rerender } = renderClient(<TemplateEditorClient {...props} />);
    const originalPuck = screen.getByTestId("puck-mock");
    fireEvent.click(screen.getByRole("button", { name: "Edit template" }));
    expect(screen.getByTestId("puck-render-mock").textContent).toContain("Local edit");
    fireEvent.change(screen.getByLabelText("Preview item"), { target: { value: "tokyo-2026" } });
    expect(screen.getByTestId("puck-mock")).toBe(originalPuck);
    expect(screen.getByTestId("puck-render-mock").textContent).toContain("Local edit");
    const refreshed = { content: [], root: { props: { title: "Refetched" } } };
    rerender(<TemplateEditorClient {...props} def={{ ...def, itemTemplate: refreshed }} />);
    expect(screen.getByTestId("puck-mock")).not.toBe(originalPuck);
    expect(screen.getByTestId("puck-render-mock").textContent).toContain("Refetched");
    expect(screen.getByTestId("puck-render-mock").textContent).not.toContain("Local edit");
  });

  it("selects the first remaining item when the selected preview item disappears", () => {
    resolveTemplateMock.mockImplementation((template) => template);
    const props = {
      collectionSlug: "tour-dates", def: tourDatesDef(), kind: "item" as const,
      email: "dev@example.com", previewItems: [parisItem(), tokyoItem()],
    };
    const { rerender } = renderClient(<TemplateEditorClient {...props} />);
    fireEvent.change(screen.getByLabelText("Preview item"), { target: { value: "tokyo-2026" } });
    rerender(<TemplateEditorClient {...props} previewItems={[parisItem()]} />);
    expect((screen.getByLabelText("Preview item") as HTMLSelectElement).value).toBe("paris-2026");
    expect(resolveTemplateMock.mock.calls.at(-1)?.[1].slug).toBe("paris-2026");
    rerender(<TemplateEditorClient {...props} previewItems={[]} />);
    expect(screen.getByText("No items")).toBeTruthy();
  });

  describe("chrome", () => {
    it("renders the preview-item dropdown with each item's slug as an option", () => {
      const html = render();
      expect(html).toContain('aria-label="Preview item"');
      expect(html).toContain(">paris-2026<");
      expect(html).toContain(">tokyo-2026<");
    });

    it("defaults the dropdown to the first item", () => {
      const html = render();
      // The selected value lives in `<select value=…>`; renderToStaticMarkup
      // serialises `selected` on the matching `<option>`.
      const match = html.match(/<option[^>]*selected[^>]*>([^<]+)</);
      expect(match?.[1]).toBe("paris-2026");
    });

    it("falls back to a 'No items' label when the collection is empty", () => {
      const html = render({ previewItems: [] });
      expect(html).toContain("No items");
      expect(html).not.toContain('aria-label="Preview item"');
    });
  });

  describe("preview pane", () => {
    it("invokes resolveTemplate with the default-selected item", () => {
      render();
      expect(resolveTemplateMock).toHaveBeenCalled();
      const [, item, options] = resolveTemplateMock.mock.calls[0];
      expect(item.slug).toBe("paris-2026");
      expect(options?.currentItem?.slug).toBe("paris-2026");
    });

    it("resolves no Collection blocks for item-kind editors", () => {
      render({ kind: "item" });
      const [, , options] = resolveTemplateMock.mock.calls[0];
      // ADR §4.3 cycle safety: an item template can't embed Collection
      // blocks, so its preview walk resolves none.
      expect(options?.collectionSlugs).toEqual([]);
    });

    it("resolves a Collection block per collection for detail-kind editors", () => {
      const tdDef = tourDatesDef();
      const pagesDef = { ...tdDef, slug: "pages" };
      render({
        kind: "detail",
        iterableCollectionDefs: [tdDef, pagesDef],
        loadedCollections: {
          "tour-dates": { def: tdDef, items: [parisItem()] },
        },
      });
      const [, , options] = resolveTemplateMock.mock.calls[0];
      expect(options?.collectionSlugs).toEqual(["tour-dates", "pages"]);
      expect(options?.loadedCollections).toBeDefined();
    });

    it("renders the empty-state with a link to add an item when the collection is empty", () => {
      const html = render({ previewItems: [] });
      expect(html).toMatch(/The template renders against a real item/);
      // The empty state should link to the collection's new-item URL —
      // a missing link would dead-end the artist (the original bug
      // surfaced by the deep-review pass).
      expect(html).toContain('href="/admin/collections/tour-dates/items/new"');
      expect(html).toContain(">Add an item</a>");
      // The Puck mock's render is mounted, but the resolved-tree
      // marker must NOT be — there's nothing to render against.
      expect(html).not.toContain("template-preview-render");
    });

    it("renders the resolved tree marker when an item is selected", () => {
      const html = render();
      expect(html).toContain("template-preview-render");
    });

    it("hands the on-disk template (not an empty tree) to resolveTemplate", () => {
      // Mirrors how the editor mounts: `initialData` seeds `liveData`
      // from `def.itemTemplate`. The preview should pick that up
      // immediately, not wait for the first `onChange`.
      const def = tourDatesDef();
      const seededTemplate = {
        content: [
          { type: "Text", props: { id: "t-1", content: { kind: "literal", value: "hi" } } },
        ],
        root: { props: {} },
      };
      render({
        def: { ...def, itemTemplate: seededTemplate },
      });
      const [template] = resolveTemplateMock.mock.calls[0];
      expect(template.content).toEqual(seededTemplate.content);
    });
  });
});
