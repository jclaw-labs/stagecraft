/**
 * Interaction tests for FilterField — driving the visual clause
 * builder via user-event in jsdom. Catches regressions the
 * `renderToStaticMarkup` smoke tests can't see (event handlers,
 * the morph-on-operator-change wiring, stable per-clause keys
 * across removals).
 *
 * Lives in its own file because vitest's default `environment` is
 * `"node"`; this file opts into jsdom via the directive below so
 * we don't pay the jsdom startup cost on every other test file.
 */
// @vitest-environment jsdom

import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { StrictMode } from "react";
import userEvent from "@testing-library/user-event";

import { FilterField } from "./FilterField.js";
import type { Filter } from "#lib/collections/filter-schema.js";
import type { CollectionDef } from "#lib/collections/index.js";
import { POSTS_FIELD_IDS, TOUR_DATES_FIELD_IDS } from "#lib/collections/field-ids.js";

const SOURCE_DEF: CollectionDef = {
  schemaVersion: 1,
  slug: "tour-dates",
  singularName: "Tour date",
  pluralName: "Tour dates",
  isSingleton: false,
  detailUrlPrefix: "/shows",
  slugSourceFieldId: null,
  defaultSort: null,
  itemTemplate: null,
  detailTemplate: null,
  listTemplate: null,
  fields: [
    { id: "f_city", key: "city", type: "text", required: false },
    { id: "f_capacity", key: "capacity", type: "number", required: false },
    {
      id: "f_status",
      key: "status",
      type: "select",
      required: false,
      options: [
        { id: "o_on", value: "on_sale", label: "On sale" },
        { id: "o_off", value: "sold_out", label: "Sold out" },
      ],
    },
  ],
};

const CURRENT_ITEM_DEF: CollectionDef = {
  ...SOURCE_DEF,
  slug: "posts",
  singularName: "Post",
  pluralName: "Posts",
  fields: [
    { id: "p_title", key: "title", type: "text", required: true },
  ],
};

// ---------------------------------------------------------------------------
// Add / remove / change clauses
// ---------------------------------------------------------------------------

describe("FilterField — clause add/remove", () => {
  it("clicking '+ Add clause' emits a default clause", async () => {
    const onChange = vi.fn();
    render(<FilterField value={null} onChange={onChange} sourceDef={SOURCE_DEF} />);

    await userEvent.click(screen.getByRole("button", { name: "+ Add clause" }));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "" } },
      ],
    });
  });

  it("clicking '×' removes that clause", async () => {
    const filter: Filter = {
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
        { field: "f_capacity", op: "gt", value: { kind: "literal", value: 100 } },
      ],
    };
    const onChange = vi.fn();
    render(<FilterField value={filter} onChange={onChange} sourceDef={SOURCE_DEF} />);

    const removeButtons = screen.getAllByRole("button", { name: "Remove clause" });
    await userEvent.click(removeButtons[0]);

    expect(onChange).toHaveBeenCalledWith({
      all: [
        { field: "f_capacity", op: "gt", value: { kind: "literal", value: 100 } },
      ],
    });
  });

  it("removing the only clause emits null (no empty `all`)", async () => {
    const filter: Filter = {
      all: [{ field: "f_city", op: "equals", value: { kind: "literal", value: "" } }],
    };
    const onChange = vi.fn();
    render(<FilterField value={filter} onChange={onChange} sourceDef={SOURCE_DEF} />);

    await userEvent.click(screen.getByRole("button", { name: "Remove clause" }));

    expect(onChange).toHaveBeenCalledWith(null);
  });
});

// ---------------------------------------------------------------------------
// Operator morphing — wiring between the picker and morphClauseToOp
// ---------------------------------------------------------------------------

describe("FilterField — operator change wiring", () => {
  it("changing the operator from `equals` to `in` morphs the value into an array", async () => {
    const filter: Filter = {
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
      ],
    };
    const onChange = vi.fn();
    render(<FilterField value={filter} onChange={onChange} sourceDef={SOURCE_DEF} />);

    await userEvent.selectOptions(screen.getByLabelText("Operator"), "in");

    expect(onChange).toHaveBeenCalledWith({
      all: [
        {
          field: "f_city",
          op: "in",
          values: [{ kind: "literal", value: "Paris" }],
        },
      ],
    });
  });

  it("changing to `excludeCurrentItem` drops the field and value", async () => {
    const filter: Filter = {
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
      ],
    };
    const onChange = vi.fn();
    render(<FilterField value={filter} onChange={onChange} sourceDef={SOURCE_DEF} />);

    await userEvent.selectOptions(screen.getByLabelText("Operator"), "excludeCurrentItem");

    expect(onChange).toHaveBeenCalledWith({
      all: [{ excludeCurrentItem: true }],
    });
  });

  it("changing to `isEmpty` drops the value but keeps the field", async () => {
    const filter: Filter = {
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
      ],
    };
    const onChange = vi.fn();
    render(<FilterField value={filter} onChange={onChange} sourceDef={SOURCE_DEF} />);

    await userEvent.selectOptions(screen.getByLabelText("Operator"), "isEmpty");

    expect(onChange).toHaveBeenCalledWith({
      all: [{ field: "f_city", op: "isEmpty" }],
    });
  });
});

// ---------------------------------------------------------------------------
// Field / value editing
// ---------------------------------------------------------------------------

describe("FilterField — field + value editing", () => {
  it("typing in the literal text input emits the new value", async () => {
    const filter: Filter = {
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "" } },
      ],
    };
    const onChange = vi.fn();
    render(<FilterField value={filter} onChange={onChange} sourceDef={SOURCE_DEF} />);

    await userEvent.type(screen.getByLabelText("Literal value"), "P");

    expect(onChange).toHaveBeenLastCalledWith({
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "P" } },
      ],
    });
  });

  it("changing the field on a clause preserves the operator and value", async () => {
    const filter: Filter = {
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
      ],
    };
    const onChange = vi.fn();
    render(<FilterField value={filter} onChange={onChange} sourceDef={SOURCE_DEF} />);

    await userEvent.selectOptions(screen.getByLabelText("Field"), "f_capacity");

    expect(onChange).toHaveBeenCalledWith({
      all: [
        { field: "f_capacity", op: "equals", value: { kind: "literal", value: "Paris" } },
      ],
    });
  });

  it("a `select` field renders the option dropdown and emits option values", async () => {
    const filter: Filter = {
      all: [
        { field: "f_status", op: "equals", value: { kind: "literal", value: "" } },
      ],
    };
    const onChange = vi.fn();
    render(<FilterField value={filter} onChange={onChange} sourceDef={SOURCE_DEF} />);

    await userEvent.selectOptions(screen.getByLabelText("Literal option"), "on_sale");

    expect(onChange).toHaveBeenCalledWith({
      all: [
        { field: "f_status", op: "equals", value: { kind: "literal", value: "on_sale" } },
      ],
    });
  });

  it("toggling FilterValue from literal to currentItemId emits the new shape", async () => {
    const filter: Filter = {
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
      ],
    };
    const onChange = vi.fn();
    render(
      <FilterField
        value={filter}
        onChange={onChange}
        sourceDef={SOURCE_DEF}
        currentItemDef={CURRENT_ITEM_DEF}
      />,
    );

    await userEvent.selectOptions(screen.getByLabelText("Value source"), "currentItemId");

    expect(onChange).toHaveBeenCalledWith({
      all: [
        { field: "f_city", op: "equals", value: { kind: "currentItemId" } },
      ],
    });
  });

  it("toggling to currentItemField defaults the fieldId to the first current item field", async () => {
    const filter: Filter = {
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
      ],
    };
    const onChange = vi.fn();
    render(
      <FilterField
        value={filter}
        onChange={onChange}
        sourceDef={SOURCE_DEF}
        currentItemDef={CURRENT_ITEM_DEF}
      />,
    );

    await userEvent.selectOptions(screen.getByLabelText("Value source"), "currentItemField");

    expect(onChange).toHaveBeenCalledWith({
      all: [
        { field: "f_city", op: "equals", value: { kind: "currentItemField", fieldId: "p_title" } },
      ],
    });
  });
});

// ---------------------------------------------------------------------------
// Clauses the page ignores
// ---------------------------------------------------------------------------

describe("FilterField — clauses the page ignores", () => {
  function fieldSelect(): HTMLSelectElement {
    return screen.getByLabelText("Field") as HTMLSelectElement;
  }
  function selectedText(select: HTMLSelectElement): string | undefined {
    return select.selectedOptions[0]?.textContent ?? undefined;
  }

  it("shows a removed field as 'removed field (ignored)' instead of the first field", () => {
    const filter: Filter = {
      all: [{ field: "f_gone", op: "equals", value: { kind: "literal", value: "Paris" } }],
    };
    render(<FilterField value={filter} onChange={vi.fn()} sourceDef={SOURCE_DEF} />);

    expect(fieldSelect().value).toBe("f_gone");
    expect(selectedText(fieldSelect())).toBe("removed field (ignored)");
    expect(screen.getByText(/so the page ignores this clause/)).toBeTruthy();
  });

  it("says the whole filter is ignored in an `any` group", () => {
    const filter: Filter = {
      any: [
        { field: "f_gone", op: "isEmpty" },
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
      ],
    };
    render(<FilterField value={filter} onChange={vi.fn()} sourceDef={SOURCE_DEF} />);

    expect(screen.getByText(/so the page ignores this whole filter/)).toBeTruthy();
    // Only the clause on the removed field carries the note.
    expect(screen.getAllByText(/no longer exists/)).toHaveLength(1);
  });

  it("shows the re-added same-name field a default block's declared id now reads", () => {
    const reAdded: CollectionDef = {
      ...SOURCE_DEF,
      fields: [...SOURCE_DEF.fields, { id: "fld_new_venue", key: "venue", type: "text", required: false }],
    };
    const filter: Filter = {
      all: [
        {
          field: TOUR_DATES_FIELD_IDS.venue,
          op: "equals",
          value: { kind: "literal", value: "Lido" },
        },
      ],
    };
    render(<FilterField value={filter} onChange={vi.fn()} sourceDef={reAdded} />);

    expect(fieldSelect().value).toBe("fld_new_venue");
    expect(screen.queryByText("removed field (ignored)")).toBeNull();
    expect(screen.queryByText(/no longer exists/)).toBeNull();
  });

  it("gives the literal value the re-added same-name field's editor", () => {
    const reAdded: CollectionDef = {
      ...SOURCE_DEF,
      fields: [
        ...SOURCE_DEF.fields,
        { id: "fld_new_date", key: "date", type: "date", required: false, includeTime: true },
      ],
    };
    const filter: Filter = {
      all: [
        {
          field: TOUR_DATES_FIELD_IDS.date,
          op: "equals",
          value: { kind: "literal", value: "2026-06-01T20:00" },
        },
      ],
    };
    render(<FilterField value={filter} onChange={vi.fn()} sourceDef={reAdded} />);

    // The page reads the re-added `date`, so the value gets its date
    // editor, not the plain-text fallback for an unknown field.
    expect((screen.getByLabelText("Literal date") as HTMLInputElement).type).toBe("datetime-local");
  });

  it("picking a field replaces the removed one, and the option goes away", async () => {
    const filter: Filter = {
      all: [{ field: "f_gone", op: "isNotEmpty" }],
    };
    const onChange = vi.fn();
    const { rerender } = render(
      <FilterField value={filter} onChange={onChange} sourceDef={SOURCE_DEF} />,
    );

    await userEvent.selectOptions(fieldSelect(), "f_city");
    const next = { all: [{ field: "f_city", op: "isNotEmpty" }] } satisfies Filter;
    expect(onChange).toHaveBeenCalledWith(next);

    rerender(<FilterField value={next} onChange={onChange} sourceDef={SOURCE_DEF} />);
    expect(screen.queryByText("removed field (ignored)")).toBeNull();
    expect(screen.queryByText(/no longer exists/)).toBeNull();
  });

  it("marks a current-item field the surrounding collection no longer has", () => {
    const filter: Filter = {
      all: [
        {
          field: "f_city",
          op: "equals",
          value: { kind: "currentItemField", fieldId: "p_gone" },
        },
      ],
    };
    render(
      <FilterField
        value={filter}
        onChange={vi.fn()}
        sourceDef={SOURCE_DEF}
        currentItemDef={CURRENT_ITEM_DEF}
      />,
    );

    const select = screen.getByLabelText("Current item field") as HTMLSelectElement;
    expect(select.value).toBe("p_gone");
    expect(selectedText(select)).toBe("removed field (ignored)");
    expect(fieldSelect().value).toBe("f_city");
    expect(screen.getByText(/so the page ignores this clause/)).toBeTruthy();
  });

  it("shows the re-added same-name field a declared current-item id now reads", () => {
    // A tour-dates detail template listing other tour dates, where the
    // artist deleted the seed's `city` and added a new "city".
    const currentItemDef: CollectionDef = {
      ...SOURCE_DEF,
      fields: [
        { id: TOUR_DATES_FIELD_IDS.date, key: "date", type: "date", required: true },
        { id: "fld_new_city", key: "city", type: "text", required: false },
        { id: "fld_venue", key: "venue", type: "text", required: false },
      ],
    };
    const filter: Filter = {
      all: [
        {
          field: "f_city",
          op: "equals",
          value: { kind: "currentItemField", fieldId: TOUR_DATES_FIELD_IDS.city },
        },
      ],
    };
    render(
      <FilterField
        value={filter}
        onChange={vi.fn()}
        sourceDef={SOURCE_DEF}
        currentItemDef={currentItemDef}
      />,
    );

    const select = screen.getByLabelText("Current item field") as HTMLSelectElement;
    expect(select.value).toBe("fld_new_city");
    expect(selectedText(select)).toBe("city (text)");
    expect(screen.queryByText("removed field (ignored)")).toBeNull();
    expect(screen.queryByText(/so the page ignores/)).toBeNull();
  });

  it("shows an empty field id as 'no field (ignored)' once the collection has fields", () => {
    const filter: Filter = {
      all: [{ field: "", op: "equals", value: { kind: "literal", value: "Paris" } }],
    };
    render(<FilterField value={filter} onChange={vi.fn()} sourceDef={SOURCE_DEF} />);

    expect(fieldSelect().value).toBe("");
    expect(selectedText(fieldSelect())).toBe("no field (ignored)");
    expect(screen.queryByText("(no filterable fields)")).toBeNull();
    expect(screen.getByText(/isn't set or no longer exists, so the page ignores this clause/)).toBeTruthy();
  });

  it("keeps '(no filterable fields)' for an empty field id on a collection with none", () => {
    const noFilterable: CollectionDef = {
      ...SOURCE_DEF,
      fields: [{ id: "f_pic", key: "pic", type: "image", required: false }],
    };
    const filter: Filter = { all: [{ field: "", op: "isNotEmpty" }] };
    render(<FilterField value={filter} onChange={vi.fn()} sourceDef={noFilterable} />);

    expect(selectedText(fieldSelect())).toBe("(no filterable fields)");
    expect(screen.queryByText("no field (ignored)")).toBeNull();
    expect(screen.getByText(/so the page ignores this clause/)).toBeTruthy();
  });

  it("shows an empty current-item field id as 'no field (ignored)', not as a removed field", () => {
    const filter: Filter = {
      all: [{ field: "f_city", op: "equals", value: { kind: "currentItemField", fieldId: "" } }],
    };
    render(
      <FilterField
        value={filter}
        onChange={vi.fn()}
        sourceDef={SOURCE_DEF}
        currentItemDef={CURRENT_ITEM_DEF}
      />,
    );

    const select = screen.getByLabelText("Current item field") as HTMLSelectElement;
    expect(select.value).toBe("");
    expect(selectedText(select)).toBe("no field (ignored)");
    expect(screen.queryByText("removed field (ignored)")).toBeNull();
    expect(screen.queryByText(/removed/)).toBeNull();
    expect(screen.getByText(/isn't set or no longer exists, so the page ignores this clause/)).toBeTruthy();
  });

  it("points the row's field pickers at the note while it shows", () => {
    const gone = { kind: "currentItemField", fieldId: "p_gone" } as const;
    const filter: Filter = {
      all: [
        { field: "f_city", op: "in", values: [gone, gone] },
        { field: "f_city", op: "equals", value: { kind: "currentItemField", fieldId: "p_title" } },
      ],
    };
    render(
      <FilterField
        value={filter}
        onChange={vi.fn()}
        sourceDef={SOURCE_DEF}
        currentItemDef={CURRENT_ITEM_DEF}
      />,
    );

    const [ignoredField, liveField] = screen.getAllByLabelText("Field");
    const currentItemSelects = screen.getAllByLabelText("Current item field");
    expect(currentItemSelects).toHaveLength(3);
    const noteId = ignoredField!.getAttribute("aria-describedby");
    expect(noteId).toBeTruthy();
    expect(document.getElementById(noteId!)?.textContent).toMatch(/so the page ignores this clause/);
    // Both `in` values' pickers show the dead id, not the first field.
    expect(selectedText(currentItemSelects[0] as HTMLSelectElement)).toBe("removed field (ignored)");
    expect(selectedText(currentItemSelects[1] as HTMLSelectElement)).toBe("removed field (ignored)");
    // Both `in` values' pickers point at the same note.
    expect(currentItemSelects[0]!.getAttribute("aria-describedby")).toBe(noteId);
    expect(currentItemSelects[1]!.getAttribute("aria-describedby")).toBe(noteId);
    // The live row has no note, so nothing to point at.
    expect(liveField!.hasAttribute("aria-describedby")).toBe(false);
    expect(currentItemSelects[2]!.hasAttribute("aria-describedby")).toBe(false);
  });

  it("points a single-value row's current-item picker at the note while it shows", () => {
    const filter: Filter = {
      all: [{ field: "f_city", op: "equals", value: { kind: "currentItemField", fieldId: "p_gone" } }],
    };
    render(
      <FilterField
        value={filter}
        onChange={vi.fn()}
        sourceDef={SOURCE_DEF}
        currentItemDef={CURRENT_ITEM_DEF}
      />,
    );

    const field = screen.getByLabelText("Field");
    const currentItemSelect = screen.getByLabelText("Current item field") as HTMLSelectElement;
    const noteId = field.getAttribute("aria-describedby");
    expect(noteId).toBeTruthy();
    expect(document.getElementById(noteId!)?.textContent).toMatch(/so the page ignores this clause/);
    expect(selectedText(currentItemSelect)).toBe("removed field (ignored)");
    expect(currentItemSelect.getAttribute("aria-describedby")).toBe(noteId);
  });

  it("resolves each `in` value's current-item field on its own", () => {
    // As above: the seed's `city` deleted and a new "city" added.
    const currentItemDef: CollectionDef = {
      ...SOURCE_DEF,
      fields: [
        { id: TOUR_DATES_FIELD_IDS.date, key: "date", type: "date", required: true },
        { id: "fld_new_city", key: "city", type: "text", required: false },
      ],
    };
    const filter: Filter = {
      all: [
        {
          field: "f_city",
          op: "in",
          values: [
            { kind: "currentItemField", fieldId: "p_gone" },
            { kind: "currentItemField", fieldId: TOUR_DATES_FIELD_IDS.city },
          ],
        },
      ],
    };
    render(
      <FilterField
        value={filter}
        onChange={vi.fn()}
        sourceDef={SOURCE_DEF}
        currentItemDef={currentItemDef}
      />,
    );

    const [goneSelect, citySelect] = screen.getAllByLabelText("Current item field") as HTMLSelectElement[];
    expect(goneSelect!.value).toBe("p_gone");
    expect(selectedText(goneSelect!)).toBe("removed field (ignored)");
    expect(citySelect!.value).toBe("fld_new_city");
    expect(selectedText(citySelect!)).toBe("city (text)");
    // One live value keeps the list, so the page doesn't ignore the clause.
    expect(screen.queryByText(/so the page ignores/)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Clauses on fields the picker leaves out (#460)
// ---------------------------------------------------------------------------

describe("FilterField — clauses on unfilterable fields", () => {
  // The image field exists, so the page keeps the clause, but the picker
  // only lists `filterableFields`.
  const WITH_IMAGE: CollectionDef = {
    ...SOURCE_DEF,
    fields: [...SOURCE_DEF.fields, { id: "f_poster", key: "poster", type: "image", required: false }],
  };
  const POSTER_LABEL = "poster (image, unfilterable)";

  function fieldSelect(): HTMLSelectElement {
    return screen.getByLabelText("Field") as HTMLSelectElement;
  }
  function selectedText(select: HTMLSelectElement): string | undefined {
    return select.selectedOptions[0]?.textContent ?? undefined;
  }

  it("names the image field instead of showing the picker's first field", () => {
    const filter: Filter = {
      all: [{ field: "f_poster", op: "equals", value: { kind: "literal", value: "x" } }],
    };
    render(<FilterField value={filter} onChange={vi.fn()} sourceDef={WITH_IMAGE} />);

    expect(fieldSelect().value).toBe("f_poster");
    expect(selectedText(fieldSelect())).toBe(POSTER_LABEL);
    expect(screen.queryByText(/so the page ignores/)).toBeNull();
    // The picker's note says the page lists nothing for this clause.
    const noteId = fieldSelect().getAttribute("aria-describedby");
    expect(noteId).toBeTruthy();
    expect(document.getElementById(noteId!)?.textContent).toMatch(
      /can't compare values of the image field “poster”, so this clause hides every item/,
    );
  });

  it("says the clause matches no item in an `any` group", () => {
    const filter: Filter = {
      any: [
        { field: "f_poster", op: "in", values: [{ kind: "literal", value: "x" }] },
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
      ],
    };
    render(<FilterField value={filter} onChange={vi.fn()} sourceDef={WITH_IMAGE} />);

    const [posterField, cityField] = screen.getAllByLabelText("Field") as HTMLSelectElement[];
    expect(selectedText(posterField!)).toBe(POSTER_LABEL);
    expect(selectedText(cityField!)).toBe("city (text)");
    expect(screen.getAllByText(/so this clause matches no item/)).toHaveLength(1);
    expect(screen.queryByText(/hides every item/)).toBeNull();
    expect(cityField!.hasAttribute("aria-describedby")).toBe(false);
  });

  it("points the Operator picker at the note, not the current-item picker", () => {
    const filter: Filter = {
      all: [{ field: "f_poster", op: "equals", value: { kind: "currentItemField", fieldId: "p_title" } }],
    };
    render(
      <FilterField
        value={filter}
        onChange={vi.fn()}
        sourceDef={WITH_IMAGE}
        currentItemDef={CURRENT_ITEM_DEF}
      />,
    );

    const noteId = fieldSelect().getAttribute("aria-describedby");
    expect(noteId).toBeTruthy();
    expect(screen.getByLabelText("Operator").getAttribute("aria-describedby")).toBe(noteId);
    expect(screen.getByLabelText("Current item field").hasAttribute("aria-describedby")).toBe(false);
  });

  it("keeps the note off the current-item pickers of an array value too", () => {
    const filter: Filter = {
      all: [
        {
          field: "f_poster",
          op: "in",
          values: [
            { kind: "currentItemField", fieldId: "p_title" },
            { kind: "currentItemField", fieldId: "p_title" },
          ],
        },
      ],
    };
    render(
      <FilterField
        value={filter}
        onChange={vi.fn()}
        sourceDef={WITH_IMAGE}
        currentItemDef={CURRENT_ITEM_DEF}
      />,
    );

    expect(screen.getByLabelText("Operator").hasAttribute("aria-describedby")).toBe(true);
    const currentItemSelects = screen.getAllByLabelText("Current item field");
    expect(currentItemSelects).toHaveLength(2);
    for (const select of currentItemSelects) {
      expect(select.hasAttribute("aria-describedby")).toBe(false);
    }
  });

  it("names the re-added same-name image field a declared id now reads", () => {
    const posts: CollectionDef = {
      ...SOURCE_DEF,
      slug: "posts",
      fields: [
        { id: "p_title", key: "title", type: "text", required: true },
        { id: "fld_new_cover", key: "coverImage", type: "image", required: false },
      ],
    };
    const filter: Filter = {
      all: [{ field: POSTS_FIELD_IDS.coverImage, op: "equals", value: { kind: "literal", value: "x" } }],
    };
    render(<FilterField value={filter} onChange={vi.fn()} sourceDef={posts} />);

    expect(fieldSelect().value).toBe("fld_new_cover");
    expect(selectedText(fieldSelect())).toBe("coverImage (image, unfilterable)");
    expect(screen.getByText(/can't compare values of the image field “coverImage”/)).toBeTruthy();
  });

  it("names the field without the note for a presence check, which the page still runs", () => {
    const filter: Filter = { all: [{ field: "f_poster", op: "isNotEmpty" }] };
    render(<FilterField value={filter} onChange={vi.fn()} sourceDef={WITH_IMAGE} />);

    expect(selectedText(fieldSelect())).toBe(POSTER_LABEL);
    expect(screen.queryByText(/can't compare/)).toBeNull();
    expect(fieldSelect().hasAttribute("aria-describedby")).toBe(false);
  });

  it("shows the ignored note, not this one, when the page ignores the clause anyway", () => {
    const filter: Filter = {
      all: [
        { field: "f_poster", op: "equals", value: { kind: "currentItemField", fieldId: "p_gone" } },
      ],
    };
    render(
      <FilterField
        value={filter}
        onChange={vi.fn()}
        sourceDef={WITH_IMAGE}
        currentItemDef={CURRENT_ITEM_DEF}
      />,
    );

    expect(selectedText(fieldSelect())).toBe(POSTER_LABEL);
    expect(screen.getByText(/so the page ignores this clause/)).toBeTruthy();
    expect(screen.queryByText(/can't compare/)).toBeNull();
  });

  it("picking a filterable field replaces the image field, and the option and note go away", async () => {
    const filter: Filter = {
      all: [{ field: "f_poster", op: "equals", value: { kind: "literal", value: "x" } }],
    };
    const onChange = vi.fn();
    const { rerender } = render(
      <FilterField value={filter} onChange={onChange} sourceDef={WITH_IMAGE} />,
    );

    await userEvent.selectOptions(fieldSelect(), "f_city");
    const next = {
      all: [{ field: "f_city", op: "equals", value: { kind: "literal", value: "x" } }],
    } satisfies Filter;
    expect(onChange).toHaveBeenCalledWith(next);

    rerender(<FilterField value={next} onChange={onChange} sourceDef={WITH_IMAGE} />);
    expect(screen.queryByText(POSTER_LABEL)).toBeNull();
    expect(screen.queryByText(/can't compare/)).toBeNull();
  });

  it("names an unfilterable current-item field instead of showing the first one", () => {
    const currentItemDef: CollectionDef = {
      ...CURRENT_ITEM_DEF,
      fields: [
        ...CURRENT_ITEM_DEF.fields,
        { id: "p_cover", key: "cover", type: "image", required: false },
      ],
    };
    const filter: Filter = {
      all: [{ field: "f_city", op: "equals", value: { kind: "currentItemField", fieldId: "p_cover" } }],
    };
    render(
      <FilterField
        value={filter}
        onChange={vi.fn()}
        sourceDef={SOURCE_DEF}
        currentItemDef={currentItemDef}
      />,
    );

    const select = screen.getByLabelText("Current item field") as HTMLSelectElement;
    expect(select.value).toBe("p_cover");
    expect(selectedText(select)).toBe("cover (image, unfilterable)");
  });
});

// ---------------------------------------------------------------------------
// Values from current-item fields the page can't read (#466)
// ---------------------------------------------------------------------------

describe("FilterField — current-item values the page can't read", () => {
  const WITH_COVER: CollectionDef = {
    ...CURRENT_ITEM_DEF,
    fields: [...CURRENT_ITEM_DEF.fields, { id: "p_cover", key: "cover", type: "image", required: false }],
  };
  const cover = { kind: "currentItemField", fieldId: "p_cover" } as const;

  function renderFilter(filter: Filter) {
    return render(
      <FilterField value={filter} onChange={vi.fn()} sourceDef={SOURCE_DEF} currentItemDef={WITH_COVER} />,
    );
  }
  function noteFor(select: HTMLElement): string | null | undefined {
    const noteId = select.getAttribute("aria-describedby");
    return noteId ? document.getElementById(noteId)?.textContent : null;
  }

  it("says an `equals` clause hides every item, pointing the current-item picker at the note", () => {
    renderFilter({ all: [{ field: "f_city", op: "equals", value: cover }] });

    expect(noteFor(screen.getByLabelText("Current item field"))).toBe(
      "The page can't read the current item's image field “cover”, so this clause hides every item. Pick another current item field.",
    );
    // The note is about the value, so the Field and Operator pickers don't point at it.
    expect(screen.getByLabelText("Field").hasAttribute("aria-describedby")).toBe(false);
    expect(screen.getByLabelText("Operator").hasAttribute("aria-describedby")).toBe(false);
  });

  it("says the clause matches no item in an `any` group", () => {
    renderFilter({ any: [{ field: "f_city", op: "in", values: [cover] }] });

    expect(noteFor(screen.getByLabelText("Current item field"))).toMatch(/so this clause matches no item\./);
  });

  it("says a `does not equal` clause matches every item with a value for the field", () => {
    renderFilter({ all: [{ field: "f_city", op: "notEquals", value: cover }] });

    expect(noteFor(screen.getByLabelText("Current item field"))).toMatch(
      /so this clause matches every item that has a “city” value\. Pick another current item field\./,
    );
  });

  it("follows the operator when the artist changes it", async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <FilterField
        value={{ all: [{ field: "f_city", op: "equals", value: cover }] }}
        onChange={onChange}
        sourceDef={SOURCE_DEF}
        currentItemDef={WITH_COVER}
      />,
    );
    await userEvent.selectOptions(screen.getByLabelText("Operator"), "gte");
    const next = onChange.mock.calls.at(-1)?.[0] as Filter;
    expect(next).toEqual({ all: [{ field: "f_city", op: "gte", value: cover }] });
    rerender(<FilterField value={next} onChange={onChange} sourceDef={SOURCE_DEF} currentItemDef={WITH_COVER} />);

    expect(screen.queryByText(/hides every item/)).toBeNull();
    expect(screen.getByText(/matches every item that has a “city” value/)).toBeTruthy();
  });

  it("says only that value is skipped in a list that holds another value", () => {
    renderFilter({ all: [{ field: "f_city", op: "in", values: [cover, { kind: "literal", value: "Lyon" }] }] });

    const [coverSelect] = screen.getAllByLabelText("Current item field");
    expect(noteFor(coverSelect!)).toBe("The page can't read the current item's image field “cover”, so it skips that value.");
  });

  it("points only the unreadable values' pickers at the note, naming every skipped field", () => {
    const withPdf: CollectionDef = {
      ...WITH_COVER,
      fields: [...WITH_COVER.fields, { id: "p_pdf", key: "pdf", type: "file", required: false }],
    };
    const title = { kind: "currentItemField", fieldId: "p_title" } as const;
    const pdf = { kind: "currentItemField", fieldId: "p_pdf" } as const;
    render(
      <FilterField
        value={{ all: [{ field: "f_city", op: "in", values: [cover, title, pdf] }] }}
        onChange={vi.fn()}
        sourceDef={SOURCE_DEF}
        currentItemDef={withPdf}
      />,
    );

    const [coverSelect, titleSelect, pdfSelect] = screen.getAllByLabelText("Current item field");
    const note = "The page can't read the current item's fields “cover” and “pdf”, so it skips those values.";
    expect(noteFor(coverSelect!)).toBe(note);
    expect(noteFor(pdfSelect!)).toBe(note);
    expect(titleSelect!.hasAttribute("aria-describedby")).toBe(false);
  });

  it("shows no note for a field the page can read", () => {
    renderFilter({ all: [{ field: "f_city", op: "equals", value: { kind: "currentItemField", fieldId: "p_title" } }] });

    expect(screen.queryByText(/can't read/)).toBeNull();
    expect(screen.getByLabelText("Current item field").hasAttribute("aria-describedby")).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Mode toggle (AND/OR)
// ---------------------------------------------------------------------------

describe("FilterField — mode toggle", () => {
  it("switching from AND to OR rewrites the filter shape", async () => {
    const filter: Filter = {
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Lyon" } },
      ],
    };
    const onChange = vi.fn();
    render(<FilterField value={filter} onChange={onChange} sourceDef={SOURCE_DEF} />);

    await userEvent.selectOptions(screen.getByLabelText("Clause join mode"), "any");

    expect(onChange).toHaveBeenCalledWith({
      any: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Lyon" } },
      ],
    });
  });
});

// ---------------------------------------------------------------------------
// Stable per-clause keys — the deep-review follow-up that needs this
// environment to verify
// ---------------------------------------------------------------------------

describe("FilterField — stable clause keys", () => {
  it("removing the first clause doesn't remount the second clause's text input", async () => {
    const filter: Filter = {
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Lyon" } },
      ],
    };
    const onChange = vi.fn();
    const { rerender } = render(
      <FilterField value={filter} onChange={onChange} sourceDef={SOURCE_DEF} />,
    );

    // Capture the second clause's literal input element before removal.
    const literalInputsBefore = screen.getAllByLabelText("Literal value");
    const secondInputBefore = literalInputsBefore[1];
    expect(secondInputBefore).toBeDefined();

    // Remove the first clause; FilterField calls onChange with the new
    // filter, simulating Puck's controlled-component round-trip.
    await userEvent.click(screen.getAllByRole("button", { name: "Remove clause" })[0]);
    const nextFilter = onChange.mock.calls.at(-1)?.[0] as Filter;

    rerender(<FilterField value={nextFilter} onChange={onChange} sourceDef={SOURCE_DEF} />);

    // The surviving clause's input must be the same DOM node (stable
    // key). If keys were index-based, the input would have remounted
    // and the reference would no longer match.
    const literalInputsAfter = screen.getAllByLabelText("Literal value");
    expect(literalInputsAfter).toHaveLength(1);
    expect(literalInputsAfter[0]).toBe(secondInputBefore);
    // And it should still hold the second clause's original value.
    expect((literalInputsAfter[0] as HTMLInputElement).value).toBe("Lyon");
  });

  it("mints a stable id for a clause added by an external value change", () => {
    const paris = { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } } as const;
    const lyon = { ...paris, value: { kind: "literal", value: "Lyon" } } as const;
    const onChange = vi.fn();
    const view = (value: Filter) => (
      <FilterField value={value} onChange={onChange} sourceDef={SOURCE_DEF} />
    );
    const { rerender } = render(view({ all: [paris] }));
    rerender(view({ all: [paris, lyon] }));
    const lyonInput = screen.getAllByLabelText("Literal value")[1];

    fireEvent.click(screen.getAllByRole("button", { name: "Remove clause" })[0]!);
    rerender(view(onChange.mock.calls.at(-1)?.[0] as Filter));

    expect(screen.getByLabelText("Literal value")).toBe(lyonInput);
  });

  it("editing a clause's content keeps the input element stable", async () => {
    const filter: Filter = {
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "P" } },
      ],
    };
    const onChange = vi.fn();
    const { rerender } = render(
      <FilterField value={filter} onChange={onChange} sourceDef={SOURCE_DEF} />,
    );
    const inputBefore = screen.getByLabelText("Literal value");

    await userEvent.type(inputBefore, "aris");
    const nextFilter = onChange.mock.calls.at(-1)?.[0] as Filter;
    rerender(<FilterField value={nextFilter} onChange={onChange} sourceDef={SOURCE_DEF} />);

    expect(screen.getByLabelText("Literal value")).toBe(inputBefore);
  });
});

// ---------------------------------------------------------------------------
// Raw JSON escape hatch
// ---------------------------------------------------------------------------

describe("FilterField — raw JSON pane", () => {
  it("keeps raw formatting on a controlled echo and resets errors on an external value", () => {
    const onChange = vi.fn();
    const view = (value: Filter | null) => (
      <StrictMode><FilterField value={value} onChange={onChange} sourceDef={SOURCE_DEF} /></StrictMode>
    );
    const { rerender } = render(view(null));
    const textarea = screen.getByLabelText("Filter JSON") as HTMLTextAreaElement;
    const raw = '{ "all": [{"field":"f_city","op":"equals","value":{"kind":"literal","value":"Paris"}}] }';
    fireEvent.change(textarea, { target: { value: raw } });
    const emitted = onChange.mock.calls.at(-1)?.[0] as Filter;
    rerender(view(structuredClone(emitted)));
    expect(textarea.value).toBe(raw);
    const input = screen.getByLabelText("Literal value");
    fireEvent.change(textarea, { target: { value: "{" } });
    expect(textarea.value).toBe("{");
    const next: Filter = { all: [
      { field: "f_city", op: "equals", value: { kind: "literal", value: "Tokyo" } },
      { field: "f_city", op: "isEmpty" },
    ] };
    rerender(view(next));
    expect(textarea.value).toBe(JSON.stringify(next, null, 2));
    expect(screen.getByLabelText("Literal value")).toBe(input);
    expect(screen.getAllByRole("button", { name: "Remove clause" })).toHaveLength(2);
    expect(screen.queryByRole("alert")).toBeNull();
    rerender(view(null));
    expect(textarea.value).toBe("");
    expect(screen.queryByRole("button", { name: "Remove clause" })).toBeNull();
  });

  it("editing the raw JSON pane to valid JSON emits the parsed filter", async () => {
    const onChange = vi.fn();
    render(<FilterField value={null} onChange={onChange} sourceDef={SOURCE_DEF} />);

    // The textarea is inside the <details>; jsdom doesn't auto-open
    // details when querying inside, but the textarea is in the DOM
    // either way and accessible by label.
    const textarea = screen.getByLabelText("Filter JSON");
    await userEvent.clear(textarea);
    await userEvent.paste(
      '{"all":[{"field":"f_city","op":"equals","value":{"kind":"literal","value":"Paris"}}]}',
    );

    expect(onChange).toHaveBeenLastCalledWith({
      all: [
        { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
      ],
    });
  });

  it("editing the raw JSON pane to invalid JSON shows an error and does not emit further", async () => {
    const onChange = vi.fn();
    render(
      <FilterField
        value={{
          all: [
            { field: "f_city", op: "equals", value: { kind: "literal", value: "Paris" } },
          ],
        }}
        onChange={onChange}
        sourceDef={SOURCE_DEF}
      />,
    );

    const textarea = screen.getByLabelText("Filter JSON");
    // Focus + type over the existing JSON with a deliberately invalid
    // payload. Don't clear first — `userEvent.clear` would emit null
    // (clearing the pane means "no filter") and we want to assert the
    // INVALID JSON didn't emit. Direct overtype keeps the call count
    // pinned to just the keystrokes that happened during paste.
    textarea.focus();
    (textarea as HTMLTextAreaElement).select();
    onChange.mockClear();
    await userEvent.paste("{ not valid json");

    expect(onChange).not.toHaveBeenCalled();
    // The alert lives inside the <details>, which jsdom keeps in the
    // DOM even when collapsed. Match with `hidden: true` so RTL's
    // visibility filter doesn't skip it.
    expect(screen.getByRole("alert", { hidden: true })).toBeDefined();
  });

  it("editing the raw JSON pane to valid JSON that fails schema validation shows an error", async () => {
    const onChange = vi.fn();
    render(<FilterField value={null} onChange={onChange} sourceDef={SOURCE_DEF} />);

    const textarea = screen.getByLabelText("Filter JSON");
    // Valid JSON but not a Filter shape — schema validation rejects.
    // user-event v14's `paste(text)` operates on the focused element;
    // focus the textarea first instead of passing it as an arg.
    textarea.focus();
    await userEvent.paste('{"nonsense":42}');

    expect(onChange).not.toHaveBeenCalled();
    const alert = screen.getByRole("alert", { hidden: true });
    expect(within(alert).queryByText(/./)).toBeTruthy();
  });
});
