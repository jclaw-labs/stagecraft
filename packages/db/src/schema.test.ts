import { Prisma } from "@prisma/client";
import { describe, expect, it } from "vitest";

// Guards on the generated client, built from prisma/schema.prisma.

describe("generated client: Site", () => {
  // #445: Site.blueprintType was dropped. A client that knows the field would
  // select and insert a column production no longer has.
  it("does not know Site.blueprintType", () => {
    const fields = Object.keys(Prisma.SiteScalarFieldEnum);
    expect(fields).toContain("status");
    expect(fields).not.toContain("blueprintType");
  });
});
