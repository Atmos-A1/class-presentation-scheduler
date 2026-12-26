import { describe, expect, it } from "vitest";
import {
  archiveSprint,
  buildArchiveSnapshots,
  canEditSprint,
  canHardDeleteSprint,
  canRemovePresenter,
  checkPublishGate,
  completeSlot,
  invalidateOnDateEdit,
  isReadyToArchive,
  publishSprint,
  readArchivedSlot,
  reopenSprint,
  unpublishSprint,
  validateStage1Counts,
  validateStage1Assignments,
  validateStage2,
} from "@/lib/m3-rules";

describe("stage 1 validation", () => {
  it("requires presenterCount <= topicCount <= 2 * presenterCount", () => {
    expect(validateStage1Counts(10, 5)).toEqual([]);
    expect(validateStage1Counts(5, 5)).toEqual([]);
    expect(validateStage1Counts(4, 5).length).toBe(1);
    expect(validateStage1Counts(11, 5).length).toBe(1);
    expect(validateStage1Counts(0, 0).length).toBe(2);
  });

  it("accepts balanced assignments and rejects unbalanced ones", () => {
    const balanced = [
      { topicId: "t1", presenterId: "p1" },
      { topicId: "t2", presenterId: "p2" },
      { topicId: "t3", presenterId: "p1" },
      { topicId: "t4", presenterId: "p2" },
    ];
    expect(validateStage1Assignments(balanced, 4, 2)).toBe(true);
    expect(
      validateStage1Assignments(
        [
          { topicId: "t1", presenterId: "p1" },
          { topicId: "t2", presenterId: "p1" },
          { topicId: "t3", presenterId: "p1" },
          { topicId: "t4", presenterId: "p2" },
        ],
        4,
        2
      )
    ).toBe(false);
  });
});

describe("stage 2 validation", () => {
  const pairs = [
    { topicId: "t1", presenterId: "p1" },
    { topicId: "t2", presenterId: "p2" },
  ];
  const dates = [{ id: "d1" }, { id: "d2" }];

  it("assigns each accepted pair to exactly one known date", () => {
    const ok = [
      { topicId: "t1", presenterId: "p1", dateId: "d1" },
      { topicId: "t2", presenterId: "p2", dateId: "d2" },
    ];
    expect(validateStage2(ok, dates, pairs)).toEqual([]);
    expect(validateStage2(ok.slice(0, 1), dates, pairs).length).toBeGreaterThan(0);
    expect(
      validateStage2(
        [
          { topicId: "t1", presenterId: "p1", dateId: "d1" },
          { topicId: "t2", presenterId: "p2", dateId: "d1" },
        ],
        dates,
        pairs,
      ).length,
    ).toBeGreaterThan(0);
    expect(
      validateStage2(
        [
          { topicId: "t1", presenterId: "p1", dateId: "d1" },
          { topicId: "t2", presenterId: "p2", dateId: "missing" },
        ],
        dates,
        pairs,
      ).length,
    ).toBeGreaterThan(0);
  });
});

describe("publish gate", () => {
  it("passes once Stage 1 is accepted and slots exist, even before dates are assigned", () => {
    expect(
      checkPublishGate({
        stage1Accepted: true,
        slotCount: 4,
        topicCount: 4,
        topicTarget: 4,
      })
    ).toEqual({ canPublish: true, reasons: [] });
  });

  it("lists every blocking reason", () => {
    const r = checkPublishGate({
      stage1Accepted: false,
      slotCount: 0,
      topicCount: 6,
      topicTarget: 4,
    });
    expect(r.canPublish).toBe(false);
    expect(r.reasons.length).toBe(3);
  });
});

describe("archive immutability", () => {
  it("blocks edits on archived sprints only", () => {
    expect(canEditSprint({ status: "draft" })).toBe(true);
    expect(canEditSprint({ status: "published" })).toBe(true);
    expect(canEditSprint({ status: "archived" })).toBe(false);
  });

  it("only allows hard delete of draft sprints", () => {
    expect(canHardDeleteSprint({ status: "draft" })).toBe(true);
    expect(canHardDeleteSprint({ status: "published" })).toBe(false);
    expect(canHardDeleteSprint({ status: "archived" })).toBe(false);
  });

  it("requires all slots completed before archive", () => {
    expect(isReadyToArchive([])).toBe(false);
    expect(isReadyToArchive([{ completed_at: "x" }, { completed_at: null }])).toBe(false);
    expect(isReadyToArchive([{ completed_at: "x" }, { completed_at: "y" }])).toBe(true);
  });

  it("builds slot snapshots and reads them without live joins", () => {
    const snapshots = buildArchiveSnapshots([
      {
        slotId: "s1",
        presenterName: "Amara",
        topicTitle: "URLs",
        topicDescription: "desc",
        discipline: "Web",
      },
    ]);
    expect(snapshots[0].presenter_name_snapshot).toBe("Amara");
    const archived = {
      id: "s1",
      sprint_id: "sp1",
      topic_id: "t1",
      presenter_id: "p1",
      presentation_date: "2026-01-01",
      ...snapshots[0],
    };
    expect(readArchivedSlot(archived)?.topicTitle).toBe("URLs");
    expect(
      readArchivedSlot({
        ...archived,
        presenter_name_snapshot: null,
      })
    ).toBeNull();
  });
});

describe("date edit invalidation (ADR-007)", () => {
  it("clears Stage 2 acceptance but keeps Stage 1 accepted", () => {
    const after = invalidateOnDateEdit({
      draw_topic_accepted_at: "2026-01-01T00:00:00Z",
      draw_date_accepted_at: "2026-01-02T00:00:00Z",
    });
    expect(after.draw_topic_accepted_at).toBe("2026-01-01T00:00:00Z");
    expect(after.draw_date_accepted_at).toBeNull();
  });
});

describe("roster removal guards", () => {
  const presenterId = "p1";
  it("blocks removal when assigned to a published sprint", () => {
    const r = canRemovePresenter({
      presenterId,
      slots: [{ sprint_id: "sp1", presenter_id: "p1" }],
      sprints: [
        {
          id: "sp1",
          status: "published",
          draw_topic_accepted_at: null,
          draw_date_accepted_at: null,
        },
      ],
    });
    expect(r.allowed).toBe(false);
    expect(r.reason).toContain("Cannot remove");
  });

  it("blocks removal in an accepted draft sprint", () => {
    const r = canRemovePresenter({
      presenterId,
      slots: [{ sprint_id: "sp1", presenter_id: "p1" }],
      sprints: [
        {
          id: "sp1",
          status: "draft",
          draw_topic_accepted_at: "2026-01-01T00:00:00Z",
          draw_date_accepted_at: null,
        },
      ],
    });
    expect(r.allowed).toBe(false);
  });

  it("allows removal from archived or untouched draft sprints", () => {
    expect(
      canRemovePresenter({
        presenterId,
        slots: [{ sprint_id: "sp1", presenter_id: "p1" }],
        sprints: [
          {
            id: "sp1",
            status: "archived",
            draw_topic_accepted_at: "x",
            draw_date_accepted_at: "y",
          },
        ],
      }).allowed
    ).toBe(true);
    expect(
      canRemovePresenter({
        presenterId,
        slots: [{ sprint_id: "sp2", presenter_id: "p1" }],
        sprints: [
          {
            id: "sp2",
            status: "draft",
            draw_topic_accepted_at: null,
            draw_date_accepted_at: null,
          },
        ],
      }).allowed
    ).toBe(true);
  });
});

describe("lifecycle transitions", () => {
  const draftSprint = {
    id: "sp1",
    status: "draft" as const,
    topic_target: 4,
    draw_topic_accepted_at: "2026-01-01T00:00:00Z",
    draw_date_accepted_at: "2026-01-02T00:00:00Z",
  };

  it("publishes only draft sprints that pass the gate", () => {
    const ok = publishSprint(draftSprint, { canPublish: true, reasons: [] }, "2026-01-03T00:00:00Z");
    expect(ok.error).toBeNull();
    expect(ok.sprint.status).toBe("published");
    expect(ok.sprint.published_at).toBe("2026-01-03T00:00:00Z");

    const blocked = publishSprint(draftSprint, { canPublish: false, reasons: ["Stage 2 not accepted"] }, "x");
    expect(blocked.sprint.status).toBe("draft");
    expect(blocked.error).toContain("Stage 2 not accepted");
  });

  it("unpublish returns to draft and keeps accepts", () => {
    const published = { ...draftSprint, status: "published" as const, published_at: "2026-01-03T00:00:00Z" };
    const after = unpublishSprint(published);
    expect(after.status).toBe("draft");
    expect(after.published_at).toBeNull();
    expect(after.draw_topic_accepted_at).toBe("2026-01-01T00:00:00Z");
    expect(after.draw_date_accepted_at).toBe("2026-01-02T00:00:00Z");
  });

  it("completing a slot is idempotent", () => {
    expect(completeSlot({ completed_at: null }, "t1").completed_at).toBe("t1");
    expect(completeSlot({ completed_at: "t0" }, "t1").completed_at).toBe("t0");
  });

  it("archives only when all slots completed and builds snapshots", () => {
    const slots = [
      { completed_at: "t1", slotId: "s1" },
      { completed_at: "t2", slotId: "s2" },
    ];
    const sources = [
      { slotId: "s1", presenterName: "A", topicTitle: "T1", topicDescription: "D1", discipline: "X" },
      { slotId: "s2", presenterName: "B", topicTitle: "T2", topicDescription: "D2", discipline: "X" },
    ];
    const done = archiveSprint({ ...draftSprint, status: "published" }, slots, sources, "now");
    expect(done.error).toBeNull();
    expect(done.sprint.status).toBe("archived");
    expect(done.snapshots.length).toBe(2);

    const notDone = archiveSprint(
      { ...draftSprint, status: "published" },
      [{ completed_at: null, slotId: "s1" }],
      [sources[0]],
      "now"
    );
    expect(notDone.error).toContain("completed");
    expect(notDone.sprint.status).toBe("published");
  });

  it("reopen returns archived sprint to published", () => {
    const archived = { ...draftSprint, status: "archived" as const, archived_at: "t" };
    expect(reopenSprint(archived).status).toBe("published");
  });
});
