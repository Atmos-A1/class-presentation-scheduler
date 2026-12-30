import { describe, expect, it } from "vitest";
import {
  arrangeStage2Assignments,
  arrangeStage2Sequence,
  archiveSprint,
  buildArchiveSnapshots,
  canEditSprint,
  canHardDeleteSprint,
  canRemovePresenter,
  checkPublishGate,
  completeSlot,
  findBackToBackConflicts,
  planDateAttachment,
  invalidateOnDateEdit,
  isReadyToArchive,
  publishSprint,
  readArchivedSlot,
  reopenSprint,
  unpublishSprint,
  validateStage1Counts,
  validateStage1Assignments,
  validateStage1BackToBackFeasibility,
  validateStage2,
  validateNoBackToBack,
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

describe("no back-to-back presenting", () => {
  const dates = [
    { id: "d1", date: "2026-03-02", position: 1 },
    { id: "d2", date: "2026-03-03", position: 2 },
    { id: "d3", date: "2026-03-04", position: 3 },
  ];
  const pairs = [
    { topicId: "t1", presenterId: "p1" },
    { topicId: "t2", presenterId: "p1" },
    { topicId: "t3", presenterId: "p2" },
  ];

  it("flags the same presenter on consecutive dates", () => {
    const bad = [
      { topicId: "t1", presenterId: "p1", dateId: "d1" },
      { topicId: "t2", presenterId: "p1", dateId: "d2" },
      { topicId: "t3", presenterId: "p2", dateId: "d3" },
    ];
    expect(findBackToBackConflicts(bad, dates)).toHaveLength(1);
    expect(validateStage2(bad, dates, pairs, { p1: "Amara" }).join(" ")).toContain("Amara");
  });

  it("arranges pairs so no presenter sits back-to-back", () => {
    const arranged = arrangeStage2Assignments(pairs, dates, { p1: "Amara" }, () => 0.5);
    expect(arranged.error).toBeNull();
    expect(arranged.assignments).toHaveLength(3);
    // N=2, D=3: the two-topic presenter (p1) opens and repeats last.
    expect(arranged.assignments.map((a) => a.presenterId)).toEqual(["p1", "p2", "p1"]);
    expect(findBackToBackConflicts(arranged.assignments, dates)).toEqual([]);
    expect(validateNoBackToBack(arranged.assignments, dates)).toEqual([]);
    expect(validateStage2(arranged.assignments, dates, pairs, { p1: "Amara" })).toEqual([]);
  });

  it("reports when back-to-back cannot be avoided", () => {
    const stuck = arrangeStage2Assignments(
      [
        { topicId: "t1", presenterId: "p1" },
        { topicId: "t2", presenterId: "p1" },
      ],
      dates.slice(0, 2),
      { p1: "Amara" },
    );
    expect(stuck.error).toContain("Amara");
  });
});

describe("Stage 1 back-to-back feasibility", () => {
  it("allows a presenter to have several topics when feasible", () => {
    const twoOfFour = [
      { topicId: "t1", presenterId: "p1" },
      { topicId: "t2", presenterId: "p1" },
      { topicId: "t3", presenterId: "p2" },
      { topicId: "t4", presenterId: "p2" },
    ];
    const threeOfFive = [
      { topicId: "t1", presenterId: "p1" },
      { topicId: "t2", presenterId: "p1" },
      { topicId: "t3", presenterId: "p1" },
      { topicId: "t4", presenterId: "p2" },
      { topicId: "t5", presenterId: "p2" },
    ];
    expect(validateStage1BackToBackFeasibility(twoOfFour, 4, { p1: "Amara", p2: "Bola" })).toEqual([]);
    expect(validateStage1BackToBackFeasibility(threeOfFive, 5, { p1: "Amara", p2: "Bola" })).toEqual([]);
  });

  it("blocks only when one presenter has more than ceil(total / 2)", () => {
    const threeOfFour = [
      { topicId: "t1", presenterId: "p1" },
      { topicId: "t2", presenterId: "p1" },
      { topicId: "t3", presenterId: "p1" },
      { topicId: "t4", presenterId: "p2" },
    ];
    const result = validateStage1BackToBackFeasibility(threeOfFour, 4, { p1: "Amara", p2: "Bola" });
    expect(result).toHaveLength(1);
    expect(result[0]).toContain("Amara");
    expect(result[0]).not.toContain("Add dates");

    const lonePresenterOneSlot = [{ topicId: "t1", presenterId: "p1" }];
    expect(validateStage1BackToBackFeasibility(lonePresenterOneSlot, 1, { p1: "Amara" })).toEqual([]);
  });
});

describe("Stage 2 error messages", () => {
  it("uses presenter names and does not suggest adding dates", () => {
    const dates = [
      { id: "d1", date: "2027-01-04", position: 1 },
      { id: "d2", date: "2027-01-05", position: 2 },
      { id: "d3", date: "2027-01-06", position: 3 },
      { id: "d4", date: "2027-01-07", position: 4 },
    ];
    const pairs = [
      { topicId: "t1", presenterId: "p1" },
      { topicId: "t2", presenterId: "p1" },
      { topicId: "t3", presenterId: "p1" },
      { topicId: "t4", presenterId: "p2" },
    ];
    const result = arrangeStage2Assignments(pairs, dates, { p1: "Amara", p2: "Bola" });
    expect(result.error).toContain("Amara");
    expect(result.error).not.toContain("Add dates");
  });
});

describe("segmented Stage 2 order", () => {
  function segmentedFixture(presenterCount: number, dateCount: number) {
    const repeatCount = dateCount - presenterCount;
    const pairs: Array<{ topicId: string; presenterId: string }> = [];
    for (let i = 1; i <= presenterCount; i += 1) {
      pairs.push({ topicId: `p${i}-a`, presenterId: `p${i}` });
      if (i <= repeatCount) pairs.push({ topicId: `p${i}-b`, presenterId: `p${i}` });
    }
    const dates = Array.from({ length: dateCount }, (_, i) => ({
      id: `d${i + 1}`,
      date: `2027-01-${String((i % 28) + 1).padStart(2, "0")}`,
      position: i + 1,
    }));
    const names = Object.fromEntries(
      Array.from({ length: presenterCount }, (_, i) => [`p${i + 1}`, `Presenter ${i + 1}`]),
    );
    const doubles = new Set(Array.from({ length: repeatCount }, (_, i) => `p${i + 1}`));
    return { pairs, dates, names, doubles, presenterCount, dateCount, repeatCount };
  }

  function expectSegmented(
    assignments: Array<{ presenterId: string; dateId: string }>,
    fixture: ReturnType<typeof segmentedFixture>,
  ) {
    const byDate = new Map(assignments.map((a) => [a.dateId, a.presenterId]));
    const sequence = fixture.dates.map((d) => byDate.get(d.id)!);
    expect(new Set(sequence.slice(0, fixture.presenterCount)).size).toBe(fixture.presenterCount);
    expect(new Set(sequence.slice(0, fixture.repeatCount))).toEqual(fixture.doubles);
    expect(new Set(sequence.slice(fixture.presenterCount))).toEqual(fixture.doubles);
    for (let i = 1; i < sequence.length; i += 1) {
      expect(sequence[i]).not.toBe(sequence[i - 1]);
    }
    return sequence;
  }

  it("D=30, N=20: everyone once in days 1-20, the ten two-topic presenters repeat in days 21-30", () => {
    const fixture = segmentedFixture(20, 30);
    for (const random of [() => 0.5, () => 0, () => 0.99]) {
      const result = arrangeStage2Assignments(fixture.pairs, fixture.dates, fixture.names, random);
      expect(result.error).toBeNull();
      expect(validateStage2(result.assignments, fixture.dates, fixture.pairs, fixture.names)).toEqual([]);
      expectSegmented(result.assignments, fixture);
    }
  });

  it("D=N: nobody repeats", () => {
    const fixture = segmentedFixture(4, 4);
    const result = arrangeStage2Assignments(fixture.pairs, fixture.dates, fixture.names, () => 0.5);
    expect(result.error).toBeNull();
    const sequence = expectSegmented(result.assignments, fixture);
    expect(new Set(sequence).size).toBe(4);
    expect(validateStage2(result.assignments, fixture.dates, fixture.pairs, fixture.names)).toEqual([]);
  });

  it("D=2N: everyone presents twice, once in each segment", () => {
    const fixture = segmentedFixture(4, 8);
    const result = arrangeStage2Assignments(fixture.pairs, fixture.dates, fixture.names, () => 0.5);
    expect(result.error).toBeNull();
    expectSegmented(result.assignments, fixture);
    expect(validateStage2(result.assignments, fixture.dates, fixture.pairs, fixture.names)).toEqual([]);
  });

  it("D=N+1: the sole two-topic presenter opens and closes", () => {
    const fixture = segmentedFixture(4, 5);
    const result = arrangeStage2Assignments(fixture.pairs, fixture.dates, fixture.names, () => 0.5);
    expect(result.error).toBeNull();
    const sequence = expectSegmented(result.assignments, fixture);
    expect(sequence[0]).toBe("p1");
    expect(sequence[4]).toBe("p1");
  });

  it("N=2, D=4: both presenters present twice and never back-to-back", () => {
    const fixture = segmentedFixture(2, 4);
    for (let run = 0; run < 20; run += 1) {
      const result = arrangeStage2Assignments(fixture.pairs, fixture.dates, fixture.names);
      expect(result.error).toBeNull();
      expectSegmented(result.assignments, fixture);
      expect(validateStage2(result.assignments, fixture.dates, fixture.pairs, fixture.names)).toEqual([]);
    }
  });

  it("allows the repeat order to match the first segment order", () => {
    const fixture = segmentedFixture(2, 4);
    const assignments = [
      { topicId: "p1-a", presenterId: "p1", dateId: "d1" },
      { topicId: "p2-a", presenterId: "p2", dateId: "d2" },
      { topicId: "p1-b", presenterId: "p1", dateId: "d3" },
      { topicId: "p2-b", presenterId: "p2", dateId: "d4" },
    ];
    expect(validateStage2(assignments, fixture.dates, fixture.pairs, fixture.names)).toEqual([]);
  });

  it("undated sequence uses the same segmented order", () => {
    const fixture = segmentedFixture(20, 30);
    const result = arrangeStage2Sequence(fixture.pairs, fixture.names, () => 0.5);
    expect(result.error).toBeNull();
    const assignments = result.sequence.map((pair, i) => ({ ...pair, dateId: fixture.dates[i].id }));
    expectSegmented(assignments, fixture);
  });

  it("rejects a two-topic presenter repeating before everyone has presented once", () => {
    const fixture = segmentedFixture(3, 4);
    const assignments = [
      { topicId: "p1-a", presenterId: "p1", dateId: "d1" },
      { topicId: "p1-b", presenterId: "p1", dateId: "d2" },
      { topicId: "p2-a", presenterId: "p2", dateId: "d3" },
      { topicId: "p3-a", presenterId: "p3", dateId: "d4" },
    ];
    const errors = validateStage2(assignments, fixture.dates, fixture.pairs, fixture.names).join(" ");
    expect(errors).toContain("more than once in the first 3 days");
    expect(errors).toContain("Presenter 1");
  });

  it("rejects a one-topic presenter in the repeat days", () => {
    const fixture = segmentedFixture(3, 4);
    const assignments = [
      { topicId: "p1-a", presenterId: "p1", dateId: "d1" },
      { topicId: "p2-a", presenterId: "p2", dateId: "d2" },
      { topicId: "p1-b", presenterId: "p1", dateId: "d3" },
      { topicId: "p3-a", presenterId: "p3", dateId: "d4" },
    ];
    const errors = validateStage2(assignments, fixture.dates, fixture.pairs, fixture.names).join(" ");
    expect(errors).toContain("presents again in the repeat days");
    expect(errors).toContain("Presenter 3");
  });

  it("rejects a one-topic presenter in the opening days", () => {
    const fixture = segmentedFixture(3, 4);
    const assignments = [
      { topicId: "p2-a", presenterId: "p2", dateId: "d1" },
      { topicId: "p1-a", presenterId: "p1", dateId: "d2" },
      { topicId: "p3-a", presenterId: "p3", dateId: "d3" },
      { topicId: "p1-b", presenterId: "p1", dateId: "d4" },
    ];
    const errors = validateStage2(assignments, fixture.dates, fixture.pairs, fixture.names).join(" ");
    expect(errors).toContain("opening days");
    expect(errors).toContain("Presenter 2");
  });

  it("rejects back-to-back talks across the segment boundary", () => {
    const fixture = segmentedFixture(2, 4);
    const assignments = [
      { topicId: "p1-a", presenterId: "p1", dateId: "d1" },
      { topicId: "p2-a", presenterId: "p2", dateId: "d2" },
      { topicId: "p2-b", presenterId: "p2", dateId: "d3" },
      { topicId: "p1-b", presenterId: "p1", dateId: "d4" },
    ];
    const errors = validateStage2(assignments, fixture.dates, fixture.pairs, fixture.names).join(" ");
    expect(errors).toContain("Back-to-back presenting is not allowed");
    expect(errors).toContain("Presenter 2");
  });
});

describe("undated Stage 2 and date attachment", () => {
  it("orders a 30-topic sprint without adjacent presenters", () => {
    // N=20, D=30: p1..p10 have two topics, p11..p20 have one.
    const pairs = [
      ...Array.from({ length: 10 }, (_, i) => ({ topicId: `d${i + 1}a`, presenterId: `p${i + 1}` })),
      ...Array.from({ length: 10 }, (_, i) => ({ topicId: `d${i + 1}b`, presenterId: `p${i + 1}` })),
      ...Array.from({ length: 10 }, (_, i) => ({ topicId: `s${i + 1}`, presenterId: `p${i + 11}` })),
    ];
    const names = Object.fromEntries(
      Array.from({ length: 20 }, (_, i) => [`p${i + 1}`, `Presenter ${i + 1}`]),
    );
    const result = arrangeStage2Sequence(pairs, names, () => 0.5);
    expect(result.error).toBeNull();
    expect(result.sequence).toHaveLength(30);
    for (let i = 1; i < result.sequence.length; i += 1) {
      expect(result.sequence[i].presenterId).not.toBe(result.sequence[i - 1].presenterId);
    }
    const presenters = result.sequence.map((pair) => pair.presenterId);
    expect(new Set(presenters.slice(0, 20)).size).toBe(20);
    expect(new Set(presenters.slice(0, 10))).toEqual(
      new Set(Array.from({ length: 10 }, (_, i) => `p${i + 1}`)),
    );
    expect(new Set(presenters.slice(20))).toEqual(
      new Set(Array.from({ length: 10 }, (_, i) => `p${i + 1}`)),
    );
  });

  it("plans 30 dates onto 30 slots in order", () => {
    // Segmented slot order for N=20, D=30: p1..p20, then p1..p10 again.
    const slotPresenters = [
      ...Array.from({ length: 20 }, (_, i) => `p${i + 1}`),
      ...Array.from({ length: 10 }, (_, i) => `p${i + 1}`),
    ];
    const slots = slotPresenters.map((presenterId, i) => ({
      id: `s${i + 1}`,
      topicId: `t${i + 1}`,
      presenterId,
    }));
    const dates = Array.from({ length: 30 }, (_, i) => ({
      id: `d${i + 1}`,
      date: `2027-01-${String((i % 28) + 1).padStart(2, "0")}`,
    }));
    const names = Object.fromEntries(
      Array.from({ length: 20 }, (_, i) => [`p${i + 1}`, `Presenter ${i + 1}`]),
    );
    const plan = planDateAttachment(slots, dates, names);
    expect(plan.error).toBeNull();
    expect(plan.attachments).toHaveLength(30);
    expect(plan.attachments[0].slotId).toBe("s1");
    expect(plan.attachments[29].slotId).toBe("s30");
  });

  it("refuses too few dates without changing anything", () => {
    const slots = [
      { id: "s1", topicId: "t1", presenterId: "p1" },
      { id: "s2", topicId: "t2", presenterId: "p2" },
    ];
    const plan = planDateAttachment(slots, [{ id: "d1", date: "2027-01-04" }], {
      p1: "Amara",
      p2: "Bola",
    });
    expect(plan.attachments).toEqual([]);
    expect(plan.error).toContain("Not enough dates");
    expect(plan.error).toContain("Nothing changed");
  });

  it("refuses back-to-back presenters in the existing slot order", () => {
    const slots = [
      { id: "s1", topicId: "t1", presenterId: "p1" },
      { id: "s2", topicId: "t2", presenterId: "p1" },
    ];
    const dates = [
      { id: "d1", date: "2027-01-04" },
      { id: "d2", date: "2027-01-05" },
    ];
    const plan = planDateAttachment(slots, dates, { p1: "Amara" });
    expect(plan.attachments).toEqual([]);
    expect(plan.error).toContain("Amara");
    expect(plan.error).toContain("No back-to-back");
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
