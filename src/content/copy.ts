/** User-visible copy for the class timetable, kept in one place. */
export const C2_COPY = {
  kickers: {
    current: "00",
    timetable: "01",
    revealed: "02",
    archive: "A",
  },
  weekChip: (weekNumber: number) => `W${weekNumber}`,
  slotCode: (slotNumber: number) => `S${String(slotNumber).padStart(2, "0")}`,
  site: {
    skipToContent: "Skip to content",
    scheduleLabel: "Class schedule",
    gridLabel: "Timetable grid",
    tagline: "Who presents what, when. Tap any talk for its brief.",
    description: (courseTitle: string) =>
      `A grid-driven class timetable for ${courseTitle}: who presents which topic, and when.`,
    archiveLink: "Past sprints",
    currentLink: "Current sprint",
    indexLabel: "Index",
    themeToDark: "Dark",
    themeToLight: "Light",
    themeAriaToDark: "Switch to dark theme",
    themeAriaToLight: "Switch to light theme",
  },
  home: {
    currentSprint: "Current sprint",
    gridMeta: (weeks: number, slots: number) => `${weeks} weeks · ${slots} slots`,
    progressLabel: "Sprint progress",
    presentedLabel: "Presented",
    progressPercent: (percent: number) => `${percent}%`,
    progressValueText: (done: number, total: number, percent: number) =>
      `${done} of ${total} talks presented, ${percent}%`,
    progressNote: (done: number, total: number) =>
      `${done} of ${total} talks presented. One tick per weekday slot.`,
    spotlightLabel: "Next up",
    today: "Today",
    nextUp: "Next up",
    spotlightNoteToday: "Today’s slot. Tap the card for the topic brief.",
    spotlightNoteNext: "Next scheduled slot. Tap the card for the topic brief.",
    presentedBy: "Presented by",
    openBrief: "Open brief",
    legendLabel: "Read the grid",
    legend: [
      {
        key: "done",
        title: "Done",
        text: "Already presented. Faded in place so the order stays clear.",
      },
      {
        key: "today",
        title: "Today / Next",
        text: "The next talk up: orange on today’s date, blue on a later day.",
      },
      {
        key: "upcoming",
        title: "Upcoming",
        text: "Scheduled and waiting. Plain rows show their slot code, like S27.",
      },
      {
        key: "brief",
        title: "Topic brief",
        text: "Tap any row or the spotlight for the full description.",
      },
    ],
    thisSprintKicker: "Timetable",
    thisSprint: "This sprint",
    thisSprintNote: (weeks: number, slots: number) =>
      `${slots} slots across ${weeks} weeks. Completed talks fade in place; today’s slot stays flagged.`,
    weekPrefix: "Week",
    tableDate: "Date",
    tableTalk: "Talk / Presenter",
    tableStatus: "Status",
    done: "Done",
    upNext: "Up next",
    upNextKicker: "Revealed sprint",
    upNextNote: (currentName: string, nextName: string) =>
      `${nextName} appears here three days before ${currentName} ends. Its full agenda is already published.`,
    completeKicker: "Sprint complete",
    completeTitle: "All slots presented.",
    completeNote: (done: number, sprintName: string) =>
      `Every one of ${done} talks in ${sprintName} is marked done. The sprint is ready for the archive.`,
    emptyKicker: "No published sprint",
    emptyTitle: "Nothing on the grid yet.",
    emptyNote:
      "When the class admin publishes a sprint, the full timetable will appear here. Past sprints stay in the archive.",
    emptyCta: "Browse past sprints",
    tbaKicker: "Topics assigned",
    tbaTitle: "Who presents what",
    tbaNote:
      "Dates are to be announced. Everyone can already see the topics they are taking — tap any talk for its brief.",
    tbaMeta: (count: number) => `${count} talks · dates to be announced`,
    tbaDateLabel: "Dates to be announced",
    currentAnchor: "Go to current sprint",
  },
  sheet: {
    kicker: "Topic brief",
    closeLabel: "Close topic details",
    presents: "Presents",
    presented: "Presented",
    hintDesktop: "Tap outside or press Esc to close.",
    hintMobile: "Drag down or tap outside to close.",
  },
  archive: {
    kicker: "Archive",
    title: "Past sprints",
    note: "Finished sprints stay here as a permanent record, newest first.",
    countLabel: (count: number) => `${count} archived`,
    tableLabel: "Archived sprints",
    columnNo: "No.",
    columnSprint: "Sprint",
    columnDates: "Dates",
    columnPresented: "Presented",
    presentedValue: (done: number, total: number) => `${done} / ${total} presented`,
    emptyKicker: "Nothing archived yet",
    emptyTitle: "No past sprints to show.",
    emptyNote:
      "When a sprint finishes, it moves here automatically and stays readable.",
    emptyCta: "Current schedule",
    backLink: "Past sprints",
    archivedStamp: "Archived",
    detailNote:
      "This sprint is archived. Every slot was presented and stays readable.",
    notFoundTitle: "Sprint not found",
    sprintDescription: (
      sprintName: string,
      range: string,
      done: number,
      total: number,
    ) =>
      `${sprintName} archive: ${range}, ${done} of ${total} talks presented.`,
  },
  notFound: {
    kicker: "404 / Not on the sheet",
    title: "This page isn’t on the grid.",
    body: "The link may have moved, or the sprint was never published. Jump back to the current schedule or check the archive.",
    homeCta: "Current schedule",
    archiveCta: "Past sprints",
    metaTitle: "Page not found",
  },
  admin: {
    navAria: "Admin sections",
    logoutLabel: "Log out",
    dashboardStartNote:
      "Start with Settings and Roster, then create a sprint, build its topic bank, run the Stage 1 and Stage 2 draws, and publish from Lifecycle.",
    dashboardWorkflowAria: "Admin workflow",
    dashboard: {
      jumpToCurrent: "Jump to current sprint",
      currentKicker: "Current sprint",
      currentTitle: "Live now",
      currentEmpty: "No sprint is published yet. Publish one from Lifecycle to make it current.",
      scheduledKicker: "Scheduled",
      scheduledTitle: "Scheduled and drafts",
      scheduledEmpty: "Nothing scheduled or drafted yet.",
      pastKicker: "Past",
      pastTitle: "Past sprints",
      pastEmpty: "No archived or removed sprints yet.",
      noDates: "No dates yet",
      slotsProgress: (done: number, total: number) =>
        `${done} of ${total} slots presented`,
      openLifecycle: "Open lifecycle",
      openTopics: "Open topic bank",
      removedTag: "removed",
      archivedTag: "archived",
      usageLink: "Usage and improvement notes",
    },
    topics: {
      deleteAllDraftsLabel: "Delete all drafts",
      deleteAllDraftsConfirmLabel: "Delete all",
      deleteAllDraftsMessage: (count: number) =>
        `Delete all ${count} topic draft${count === 1 ? "" : "s"} from this sprint? Assigned topics cannot be deleted.`,
      deleteAllDraftsSuccess: "Deleted all topic drafts.",
      deleteAllDraftsPartial: (deleted: number, kept: number) =>
        `Deleted ${deleted} topic draft${deleted === 1 ? "" : "s"}. Kept ${kept} assigned topic${kept === 1 ? "" : "s"}.`,
      saveSuccess: (saved: number, skipped: number) =>
        `Saved ${saved} topic${saved === 1 ? "" : "s"}.${skipped > 0 ? ` Skipped ${skipped} duplicate${skipped === 1 ? "" : "s"}.` : ""}`,
      countInvalid: "Count must be a whole number between 1 and 60.",
      generateSuccess: (count: number) =>
        `Generated ${count} draft topic${count === 1 ? "" : "s"}. Review and save the ones you want.`,
      draftHeading: "Draft — review before saving",
      bankHeading: (count: number) => `Topic Bank (${count})`,
    },
    usage: {
      kicker: "Anonymous usage",
      title: "Usage & improvements",
      note:
        "Counts only: no IP addresses, cookies, user agents, or personal identifiers are stored.",
      rangeNote: "Last 30 days · raw events kept 30 days · daily totals kept 12 months",
      empty: "No usage has been recorded in the last 30 days yet.",
      pageViews: "Page views",
      clicks: "Taps",
      avgTime: "Average time on page",
      totalTime: "Total time on page",
      topPages: "Pages",
      topLabels: "Most tapped controls",
      improvements: "Improvement notes",
      columnPage: "Page",
      columnViews: "Views",
      columnClicks: "Taps",
      columnTime: "Avg time",
      columnControl: "Control",
      columnCount: "Taps",
    },
    loginInvalidPassphrase:
      "That passphrase did not match. Check it and try again.",
    confirm: {
      cancel: "Cancel",
      undo: {
        label: "Undo completion",
        confirmLabel: "Confirm undo",
        message: (date: string) =>
          `Undo completion for ${date}? The slot returns to pending.`,
      },
      reopen: {
        label: "Reopen",
        confirmLabel: "Confirm reopen",
        message: (name: string) =>
          `Reopen ${name}? It returns to published and leaves the archive.`,
      },
      deleteDraft: {
        label: "Delete",
        confirmLabel: "Confirm delete",
        message: (name: string) =>
          `Permanently delete ${name} and all its topics, dates, and slots? This cannot be undone.`,
      },
      removeSprint: {
        label: "Remove",
        confirmLabel: "Confirm remove",
        message: (name: string) =>
          `Remove ${name} from the public schedule and archive? It can be restored later.`,
      },
      replaceBank: {
        label: "Replace bank",
        confirmLabel: "Confirm replace",
        message: (source: string) =>
          `Replace this sprint’s topics with those from ${source}? Current topics will be removed from this sprint.`,
      },
    },
    sections: [
      {
        href: "/admin",
        label: "Dashboard",
        note: "The owner workflow, step by step.",
      },
      {
        href: "/admin/sprints",
        label: "Sprints",
        note: "Create sprints and set a topic target.",
      },
      {
        href: "/admin/settings",
        label: "Settings",
        note: "Course title, timezone, weekdays, reveal lead.",
      },
      {
        href: "/admin/roster",
        label: "Roster",
        note: "Add, rename, and remove presenters.",
      },
      {
        href: "/admin/topics",
        label: "Topic bank",
        note: "Generate or add topics per sprint.",
      },
      {
        href: "/admin/stage-1",
        label: "Stage 1",
        note: "Draw topics → presenters, then accept.",
      },
      {
        href: "/admin/sprint-dates",
        label: "Sprint dates",
        note: "Generate and edit the weekday date list.",
      },
      {
        href: "/admin/holidays",
        label: "Holidays",
        note: "Manage global public holidays.",
      },
      {
        href: "/admin/stage-2",
        label: "Stage 2",
        note: "Draw accepted pairs → dates, then accept.",
      },
      {
        href: "/admin/sprint-lifecycle",
        label: "Lifecycle",
        note: "Publish, complete, archive, reopen.",
      },
      {
        href: "/admin/usage",
        label: "Usage",
        note: "Anonymous counts and improvement notes.",
      },
    ],
  },
} as const;
