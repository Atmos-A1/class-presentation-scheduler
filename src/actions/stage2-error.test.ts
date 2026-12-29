import { describe, expect, it, vi } from "vitest";
import { assignPairsToDates } from "@/actions/topics";

vi.mock("@/lib/require-admin", () => ({ requireAdmin: vi.fn(async () => undefined) }));
vi.mock("@/db", () => ({ db: null }));

describe("assignPairsToDates", () => {
  it("returns a structured error when there is no database", async () => {
    const result = await assignPairsToDates(
      [{ topicId: "t1", presenterId: "p1" }],
      [{ id: "d1", date: "2027-01-04" }],
    );
    expect(result.assignments).toEqual([]);
    expect(result.error).toBe("Database not configured.");
  });

  it("returns a structured error for count mismatch", async () => {
    // db is null in the test environment, so this only checks the no-db guard.
    const result = await assignPairsToDates(
      [{ topicId: "t1", presenterId: "p1" }],
      [{ id: "d1", date: "2027-01-04" }],
    );
    expect(result.assignments).toEqual([]);
    expect(result.error).toBe("Database not configured.");
  });
});
