/* eslint-disable @typescript-eslint/no-require-imports -- CJS Node script resolves Playwright via require */
/*
 * End-to-end check for the class timetable against the real Supabase database:
 * auth/rate limit, settings, roster, sprint CRUD, dates, topic bank, Stage 1/2
 * draws, date-edit invalidation, publish lifecycle, archive snapshots,
 * remove/restore, public pages, empty state, 404s, and mobile reflow.
 *
 * Run against a built preview on :3100 (or PREVIEW_URL):
 *   npm run build && npm run start -- -p 3100
 *   npm run check:ui
 *
 * The script creates uniquely named E2E rows and removes them in a finally block.
 */
const fs = require("node:fs");
const path = require("node:path");

function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    "playwright",
    `${process.env.HOME}/.local/lib/node_modules/@playwright/mcp/node_modules/playwright`,
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch {
      // Try the next location.
    }
  }
  console.error(
    "Playwright not found. Install it or set PLAYWRIGHT_MODULE to the playwright package.",
  );
  process.exit(1);
}

const { chromium } = loadPlaywright();
const BASE = (process.env.PREVIEW_URL ?? "http://localhost:3100").replace(/\/$/, "");
const RUN_ID = Date.now().toString(36);
const STARTED_ISO = new Date(Date.now() - 2000).toISOString();

function readEnv(name) {
  if (process.env[name]) return process.env[name];
  const raw = fs.readFileSync(path.resolve(__dirname, "../.env"), "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const idx = line.indexOf("=");
    if (idx === -1) continue;
    if (line.slice(0, idx).trim() !== name) continue;
    let value = line.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value;
  }
  return undefined;
}

async function dbQuery(fn) {
  const url = readEnv("DATABASE_URL");
  if (!url) throw new Error("DATABASE_URL is required for check:ui cleanup");
  const mod = await import("postgres");
  const postgres = mod.default ?? mod;
  const sql = postgres(url, { prepare: false, ssl: "require", max: 1 });
  try {
    return await fn(sql);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

function addDaysIso(iso, days) {
  const date = new Date(`${iso}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function lagosTodayIso() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function activeWeekdayIso(iso) {
  let date = iso;
  while ([0, 6].includes(new Date(`${date}T12:00:00.000Z`).getUTCDay())) {
    date = addDaysIso(date, 1);
  }
  return date;
}

// Sprint start dates must be today or later in the current year.
const START_DATE = activeWeekdayIso(lagosTodayIso());
const END_DATE = activeWeekdayIso(addDaysIso(START_DATE, 1));
const EXTRA_DATE = activeWeekdayIso(addDaysIso(END_DATE, 1));

const TEST = {
  courseTitle: `E2E Course ${RUN_ID}`,
  sprintName: `E2E Sprint ${RUN_ID}`,
  sprintName2: `E2E Copy Target ${RUN_ID}`,
  presenterA: `E2E Presenter A ${RUN_ID}`,
  presenterB: `E2E Presenter B ${RUN_ID}`,
  topic1: `E2E Topic One ${RUN_ID}`,
  topic2: `E2E Topic Two ${RUN_ID}`,
};

const results = [];
let lastPassed = "start";
function log(name, pass, detail = "") {
  if (pass) lastPassed = name;
  results.push({ name, pass: Boolean(pass), detail });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail ? " — " + detail : ""}`);
}

async function gotoPage(page, route, waitMs = 600) {
  const response = await page.goto(`${BASE}${route}`, { waitUntil: "load" });
  await page.waitForTimeout(waitMs);
  return response;
}

async function waitText(page, text, timeout = 60000) {
  try {
    await page.waitForFunction(
      (needle) =>
        document.body.innerText.toLowerCase().includes(needle.toLowerCase()),
      text,
      { timeout },
    );
  } catch {
    throw new Error(`waitText(${JSON.stringify(text)}) timed out at ${page.url()}`);
  }
}

async function waitSelectorText(page, selector, text, timeout = 60000) {
  try {
    await page.waitForFunction(
      ([sel, needle]) => {
        const els = Array.from(document.querySelectorAll(sel));
        return els.some((el) => (el.textContent ?? "").includes(needle));
      },
      [selector, text],
      { timeout },
    );
  } catch {
    throw new Error(`waitSelectorText(${selector}, ${JSON.stringify(text)}) timed out at ${page.url()}`);
  }
}

async function gotoPublicUntil(page, selector, text, timeout = 60000) {
  // cacheLife("minutes") is stale-while-revalidate: the first request after a
  // save may return the previous HTML while regeneration runs. Refetch on a
  // deadline instead of polling the already-loaded stale document.
  const deadline = Date.now() + timeout;
  for (;;) {
    await gotoPage(page, "/");
    const found = await page.evaluate(
      ([sel, needle]) =>
        Array.from(document.querySelectorAll(sel)).some((el) =>
          (el.textContent ?? "").includes(needle),
        ),
      [selector, text],
    );
    if (found) {
      return;
    }
    if (Date.now() >= deadline) {
      throw new Error(
        `gotoPublicUntil(${selector}, ${JSON.stringify(text)}) timed out at ${page.url()}`,
      );
    }
    await page.waitForTimeout(400);
  }
}

async function gotoPublicUntilTitle(page, title, timeout = 15000) {
  await gotoPublicUntil(page, ".c2-course-link", title, timeout);
}

function buttonByRole(page, name) {
  return typeof name === "string"
    ? page.getByRole("button", { name, exact: true }).first()
    : page.getByRole("button", { name }).first();
}

async function clickButton(page, name) {
  const btn = buttonByRole(page, name);
  await btn.waitFor({ state: "visible" });
  await btn.click();
}


async function pickStartDate(page, date) {
  await page.waitForFunction(
    () => !document.body.innerText.includes("Checking next sprint number"),
    null,
    { timeout: 60000 },
  );
  await page.locator("#start-date").click();
  await page.locator(`[data-date="${date}"]`).click();
  await waitText(page, `Start: ${date}`);
}

async function selectTestSprint(page, selector) {
  const select = page.locator(selector);
  await page.waitForFunction(
    ([sel, name]) => {
      const el = document.querySelector(sel);
      return Boolean(
        el && [...el.options].some((o) => (o.textContent ?? "").includes(name)),
      );
    },
    [selector, TEST.sprintName],
    { timeout: 60000 },
  );
  const option = select.locator("option", { hasText: TEST.sprintName }).first();
  const value = await option.getAttribute("value");
  const currentValue = await select.inputValue();
  if (currentValue !== value) {
    await select.selectOption(value);
    await page.waitForFunction(
      ([sel, val]) => {
        const el = document.querySelector(sel);
        return Boolean(el && el.value === val);
      },
      [selector, value],
    );
  }
}

async function submitLogin(page, passphrase) {
  await page.fill("#passphrase", passphrase);
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) =>
        r.request().method() === "POST" &&
        r.url().includes("/admin/login"),
    ),
    buttonByRole(page, "Sign In").click(),
  ]);
  return response;
}

(async () => {
  let browser;
  let context;
  let page;
  let originalTitle = null;
  const pageErrors = [];

  try {
    // Clear rate-limit rows for this run and the localhost "unknown" key only
    // (same hash the login action derives); never wipe other clients' lockouts.
    const localKey = require("node:crypto")
      .createHash("sha256")
      .update("unknown")
      .digest("hex")
      .slice(0, 32);
    await dbQuery(async (sql) => {
      await sql`
        delete from admin_login_attempts
        where key = ${localKey} or last_attempt_at >= ${STARTED_ISO}
      `;
    });

    browser = await chromium.launch();
    context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    page = await context.newPage();
    page.setDefaultTimeout(60000);
    page.on("pageerror", (error) => pageErrors.push(String(error)));

    // ---- Auth ----
    await gotoPage(page, "/admin");
    log(
      "auth: unauthenticated /admin redirects to login",
      page.url().includes("/admin/login") &&
        new URL(page.url()).searchParams.get("from") === "/admin",
      page.url(),
    );

    await submitLogin(page, "definitely-wrong-passphrase");
    await waitSelectorText(page, ".c2-error", "That passphrase did not match");
    log("auth: wrong passphrase rejected", true);

    await submitLogin(page, "admin123");
    await page.waitForURL((url) => url.pathname === "/admin");
    await page.getByRole("heading", { name: "Admin Dashboard" }).waitFor();
    log("auth: valid passphrase reaches /admin dashboard", true);

    const adminRoutes = [
      ["/admin", "Admin Dashboard"],
      ["/admin/settings", "Settings"],
      ["/admin/roster", "Roster"],
      ["/admin/topics", "Topic Bank"],
      ["/admin/sprints", "Sprints"],
      ["/admin/sprint-dates", "Sprint Dates"],
      ["/admin/holidays", "Holidays"],
      ["/admin/stage-1", "Stage 1: Topics → Presenters"],
      ["/admin/stage-2", "Stage 2: Pairs → Dates"],
      ["/admin/sprint-lifecycle", "Sprint Lifecycle"],
      ["/admin/usage", "Usage & improvements"],
    ];
    for (const [route, heading] of adminRoutes) {
      await gotoPage(page, route);
      await waitSelectorText(page, "h1", heading);
      await page.waitForFunction(
        () => Boolean(document.querySelector('meta[name="robots"]')),
        null,
        { timeout: 10000 },
      );
      const adminChrome = await page.evaluate(() => ({
        guides: document.querySelectorAll(".c2-ruler, .c2-guides").length,
        active:
          document.querySelector('.c2-admin-nav-link[aria-current="page"]')?.textContent?.trim() ??
          "",
        robots: document.querySelector('meta[name="robots"]')?.getAttribute("content") ?? "",
      }));
      log(`admin route: ${route} renders`, true);
      log(
        `admin route: ${route} active nav, no guides, noindex`,
        adminChrome.active.length > 0 && adminChrome.guides === 0 && adminChrome.robots.includes("noindex"),
        `active=${adminChrome.active} guides=${adminChrome.guides}`,
      );
    }

    // ---- Settings + empty public state ----
    await gotoPage(page, "/admin/settings");
    await page.locator("#course-title").waitFor();
    await page.waitForFunction(() => {
      const el = document.querySelector("#course-title");
      return Boolean(el && el.value.length > 0);
    });
    originalTitle = await page.inputValue("#course-title");

    // Re-save so the public cache tag revalidates even if a previous run's
    // cleanup restored site_settings directly in the DB.
    await clickButton(page, "Save settings");
    await waitSelectorText(page, ".c2-success", "Settings saved.");

    await gotoPublicUntilTitle(page, originalTitle);
    await waitText(page, "Nothing on the grid yet.");
    const publicBefore = await page.evaluate(() => ({
      text: document.body.innerText,
      demoNodes: document.querySelectorAll(".c2-strip-demo").length,
      guides: document.querySelectorAll(".c2-ruler, .c2-guides").length,
    }));
    log(
      "public: empty state shows DB course title with no demo chrome",
      publicBefore.text.includes(originalTitle) &&
        !publicBefore.text.includes("Demo preview") &&
        !publicBefore.text.includes("sample presenters") &&
        publicBefore.demoNodes === 0,
    );
    log(
      "public: no grid guide lines, ruler, or colophon",
      publicBefore.guides === 0 &&
        !publicBefore.text.includes("Colophon") &&
        !publicBefore.text.includes("Laid out") &&
        !publicBefore.text.includes("West Africa"),
      `guides=${publicBefore.guides}`,
    );

    await gotoPage(page, "/archive");
    await waitText(page, "No past sprints to show.");
    log("public: archive empty state renders", true);

    const privacyResponse = await page.goto(`${BASE}/privacy`, {
      waitUntil: "domcontentloaded",
    });
    const privacyBody = await page.locator("body").innerText();
    const privacyLinks = await page.locator('a[href="/privacy"]').count();
    log(
      "public: privacy page removed and no privacy links or notices remain",
      privacyResponse?.status() === 404 &&
        privacyLinks === 0 &&
        !/privacy/i.test(privacyBody) &&
        !privacyBody.includes("Nigeria Data Protection Act"),
      `status=${privacyResponse?.status()} links=${privacyLinks}`,
    );

    await gotoPage(page, "/admin/settings");
    await page.locator("#course-title").waitFor();
    await page.waitForFunction(() => {
      const el = document.querySelector("#course-title");
      return Boolean(el && el.value.length > 0);
    });
    await page.fill("#course-title", TEST.courseTitle);
    await clickButton(page, "Save settings");
    await waitSelectorText(page, ".c2-success", "Settings saved.");
    await gotoPublicUntilTitle(page, TEST.courseTitle);
    log("settings: save persists and invalidates public cache", true);

    // ---- Roster ----
    await gotoPage(page, "/admin/roster");
    await page.locator("#roster-empty").waitFor();
    for (const presenter of [TEST.presenterA, TEST.presenterB]) {
      await page.fill('input[placeholder="Presenter name"]', presenter);
      await clickButton(page, "Add");
      await page
        .locator("li.c2-form-row", { hasText: presenter })
        .waitFor({ timeout: 60000 });
    }
    log("roster: add two presenters", true);

    // ---- Sprints ----
    await gotoPage(page, "/admin/sprints/new");
    await page.locator("#sprint-name").waitFor();
    await page.fill("#sprint-name", TEST.sprintName);
    await page.fill("#topic-target", "2");
    await pickStartDate(page, START_DATE);
    await clickButton(page, "Create sprint");
    await page.waitForURL((url) => url.pathname === "/admin/topics");
    await waitSelectorText(page, ".c2-success", "Sprint created");
    await gotoPage(page, "/admin/sprints");
    await page
      .locator("li.c2-form-row", { hasText: TEST.sprintName })
      .waitFor({ timeout: 60000 });
    const sprintRowText = await page
      .locator("li.c2-form-row", { hasText: TEST.sprintName })
      .innerText();
    log(
      "sprints: create undated draft and land on topic bank",
      sprintRowText.toLowerCase().includes("draft"),
    );

    // ---- Sprint dates ----
    await gotoPage(page, "/admin/sprint-dates");
    await selectTestSprint(page, "#dates-sprint");
    await page.locator("#dates-start").click();
    await page.locator(`[data-date="${START_DATE}"]`).click();
    await waitText(page, `Start: ${START_DATE}`);
    await clickButton(page, "Generate dates from range");
    await page.waitForFunction(
      () => /Generated \d+ dates\./.test(document.body.innerText),
      null,
      { timeout: 60000 },
    );
    await page.waitForFunction(
      () => document.querySelectorAll("li.c2-form-row").length > 2,
      null,
      { timeout: 60000 },
    );
    const generatedDates = await page.locator("li.c2-form-row").count();
    await page.locator("li.c2-form-row", { hasText: START_DATE }).waitFor();
    await page.locator("li.c2-form-row", { hasText: END_DATE }).waitFor();
    log(
      "dates: picker generates a 30-active-weekday window",
      generatedDates > 2 && generatedDates <= 30,
      `generated=${generatedDates}`,
    );

    // Keep two dates for the two-slot draw; trim the rest in the test setup.
    await dbQuery(async (sql) => {
      const [sprint] = await sql`
        select id from sprints where name = ${TEST.sprintName} limit 1
      `;
      const rows = await sql`
        select id from sprint_dates where sprint_id = ${sprint.id} order by date
      `;
      for (const row of rows.slice(2)) {
        await sql`delete from sprint_dates where id = ${row.id}`;
      }
      for (let index = 0; index < Math.min(2, rows.length); index += 1) {
        await sql`
          update sprint_dates set position = ${index + 1}
          where id = ${rows[index].id}
        `;
      }
    });
    await gotoPage(page, "/admin/sprint-dates");
    await selectTestSprint(page, "#dates-sprint");
    await waitText(page, "Date list (2)");
    await page.locator("li.c2-form-row", { hasText: START_DATE }).waitFor();
    await page.locator("li.c2-form-row", { hasText: END_DATE }).waitFor();
    log("dates: keep two dates for the two-slot draw", true);

    await page.fill("#dates-add", EXTRA_DATE);
    await clickButton(page, "Add date");
    await waitSelectorText(page, ".c2-success", `Added ${EXTRA_DATE}`);
    await page.locator("li.c2-form-row", { hasText: EXTRA_DATE }).waitFor();
    log("dates: add individual date", true);

    await page
      .locator("li.c2-form-row", { hasText: EXTRA_DATE })
      .getByRole("button", { name: "Remove", exact: true })
      .click();
    await page
      .locator("li.c2-form-row", { hasText: EXTRA_DATE })
      .waitFor({ state: "detached", timeout: 60000 });
    await waitSelectorText(page, ".c2-success", "Removed date.");
    log("dates: remove individual date", true);

    // ---- Topic bank (manual add) ----
    await gotoPage(page, "/admin/topics");
    await page.fill("#topic-count", "");
    const countStaysEmpty = (await page.inputValue("#topic-count")) === "";
    log("topics: count input stays empty while typing", countStaysEmpty);
    await selectTestSprint(page, "#topics-sprint");
    for (const [topic, count] of [
      [TEST.topic1, 1],
      [TEST.topic2, 2],
    ]) {
      await page.fill("#manual-topic-title", topic);
      await page.selectOption("#manual-topic-discipline", "Software Development");
      await clickButton(page, "Add topic");
      await waitText(page, `Topic Bank (${count})`);
    }
    log("topics: add two topics manually to the bank", true);

    // ---- Stage 1 ----
    await gotoPage(page, "/admin/stage-1");
    await selectTestSprint(page, "#stage1-sprint");
    await page.waitForFunction(() => {
      const b = [...document.querySelectorAll("button")].find((el) =>
        (el.textContent ?? "").includes("Stage 1 Draw"),
      );
      return Boolean(b && !b.disabled);
    });
    await clickButton(page, /Stage 1 Draw/);
    await waitSelectorText(
      page,
      ".c2-success",
      "Preview generated. Accept to save it, or rerun.",
    );
    const stage1Count = await page
      .locator('section[aria-label="Stage 1 preview"] li')
      .count();
    await clickButton(page, "Accept Stage 1");
    await page.waitForURL((url) => url.pathname === "/admin/sprint-dates");
    await waitSelectorText(page, ".c2-success", "Stage 1 accepted and persisted");
    log("stage 1: draw preview and accept", stage1Count === 2, `assignments=${stage1Count}`);

    // ---- Topics visible before dates: publish after Stage 1 only ----
    await gotoPage(page, "/admin/sprint-lifecycle");
    await selectTestSprint(page, "#lifecycle-sprint");
    await waitText(page, "Publish gate passes.");
    await waitText(page, "Topics: 2 · Slots: 0/2 scheduled");
    await clickButton(page, "Publish");
    await waitSelectorText(page, ".c2-success", "Published.");
    await waitText(page, "Status: published");
    log("lifecycle: publish before dates (topics assigned only)", true);

    await gotoPublicUntil(page, "main", "Who presents what");
    await waitText(page, "Dates are to be announced");
    await waitText(page, TEST.topic1);
    await waitText(page, TEST.topic2);
    await waitText(page, TEST.presenterA);
    await waitText(page, TEST.presenterB);
    const tbaNoGrid = await page.evaluate(
      () => document.querySelector(".c2-timetable") === null,
    );
    log("public: topics assigned with dates TBA before Stage 2", tbaNoGrid);

    // ---- Stage 2 ----
    await gotoPage(page, "/admin/stage-2");
    await selectTestSprint(page, "#stage2-sprint");
    await waitText(page, "2 accepted pairs");
    await page.waitForFunction(() => {
      const b = [...document.querySelectorAll("button")].find((el) =>
        (el.textContent ?? "").includes("Stage 2 Draw"),
      );
      return Boolean(b && !b.disabled);
    });
    await clickButton(page, /Stage 2 Draw/);
    await waitSelectorText(
      page,
      ".c2-success",
      "Preview generated. Accept to save it, or rerun.",
    );
    const stage2Count = await page
      .locator('section[aria-label="Stage 2 preview"] li')
      .count();
    await clickButton(page, "Accept Stage 2");
    await page.waitForURL((url) => url.pathname === "/admin/sprint-lifecycle");
    await waitSelectorText(page, ".c2-success", "Stage 2 accepted and slots scheduled.");
    await waitText(page, "Stage 2 accepted:");
    log("stage 2: draw preview and accept", stage2Count === 2, `slots=${stage2Count}`);

    // ---- UC-CPS-10: manual Stage 2 override ----
    // Mark both slots complete first; overriding a changed slot must clear completion.
    await gotoPage(page, "/admin/sprint-lifecycle");
    await selectTestSprint(page, "#lifecycle-sprint");
    await clickButton(page, "Mark complete");
    await waitText(page, "Slots (1/2 completed)");
    await clickButton(page, "Mark complete");
    await waitText(page, "Slots (2/2 completed)");

    await gotoPage(page, "/admin/stage-2");
    await selectTestSprint(page, "#stage2-sprint");
    await page.locator('section[aria-label="Manual Stage 2 override"]').waitFor();
    const overrideData = await dbQuery(async (sql) => {
      const [sp] = await sql`select id from sprints where name = ${TEST.sprintName} limit 1`;
      const slotRows = await sql`select id, presentation_date from slots where sprint_id = ${sp.id}`;
      const dateRows = await sql`select id, date from sprint_dates where sprint_id = ${sp.id} order by position`;
      return { slotRows, dateRows };
    });
    const slotA = overrideData.slotRows[0].id;
    const slotB = overrideData.slotRows[1].id;
    const isoDay = (value) =>
      value instanceof Date
        ? value.toISOString().slice(0, 10)
        : String(value ?? "").slice(0, 10);
    const currentDate = overrideData.dateRows.find(
      (d) => isoDay(d.date) === isoDay(overrideData.slotRows[0].presentation_date),
    );
    if (!currentDate) throw new Error("Could not resolve the first slot's current date.");
    const otherDate = overrideData.dateRows.find((d) => d.id !== currentDate.id);

    await page.selectOption("#override-slot-a", slotA);
    await page.selectOption("#override-slot-b", slotA);
    const swapDisabled = await page.getByRole("button", { name: "Swap topics" }).isDisabled();
    await page.selectOption("#override-slot-b", slotB);
    await clickButton(page, "Swap topics");
    await page.getByRole("button", { name: "Confirm", exact: true }).waitFor();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await waitSelectorText(page, ".c2-success", "Topics swapped and saved.");

    await gotoPage(page, "/admin/sprint-lifecycle");
    await selectTestSprint(page, "#lifecycle-sprint");
    await waitText(page, "Slots (0/2 completed)");
    log("stage 2: override clears completion on changed slots", swapDisabled);

    await gotoPage(page, "/admin/stage-2");
    await selectTestSprint(page, "#stage2-sprint");
    await page.locator('section[aria-label="Manual Stage 2 override"]').waitFor();
    await page.selectOption("#override-slot-a", slotA);
    await page.selectOption("#override-slot-b", slotB);
    await clickButton(page, "Swap topics");
    await waitSelectorText(page, ".c2-success", "Topics swapped and saved.");

    await page.selectOption("#override-move-slot", slotA);
    await page.selectOption("#override-move-date", currentDate.id);
    const moveNoopDisabled = await page
      .getByRole("button", { name: "Move pair to date" })
      .isDisabled();
    await page.selectOption("#override-move-date", otherDate.id);
    await clickButton(page, "Move pair to date");
    await waitSelectorText(page, ".c2-success", "Pair moved to the selected date and saved.");
    await page.selectOption("#override-move-slot", slotA);
    await page.selectOption("#override-move-date", currentDate.id);
    await clickButton(page, "Move pair to date");
    await waitSelectorText(page, ".c2-success", "Pair moved to the selected date and saved.");
    log(
      "stage 2: manual override swaps topics and moves pair to date",
      moveNoopDisabled,
    );

    // ---- ADR-007: date edit invalidates Stage 2 only ----
    await gotoPage(page, "/admin/sprint-dates");
    await selectTestSprint(page, "#dates-sprint");
    await page.fill("#dates-add", EXTRA_DATE);
    await clickButton(page, "Add date");
    await waitSelectorText(page, ".c2-success", `Added ${EXTRA_DATE}`);

    await gotoPage(page, "/admin/stage-1");
    await selectTestSprint(page, "#stage1-sprint");
    await waitText(page, "Stage 1 accepted at");

    await gotoPage(page, "/admin/stage-2");
    await selectTestSprint(page, "#stage2-sprint");
    await waitText(page, "Stage 2 is not accepted yet.");
    await waitText(page, "3 dates");
    const stage2Invalidation = await page.evaluate(() => {
      const b = [...document.querySelectorAll("button")].find((el) =>
        (el.textContent ?? "").includes("Stage 2 Draw"),
      );
      return Boolean(b && b.disabled);
    });
    log(
      "dates: edit clears Stage 2 acceptance and keeps Stage 1 accepted",
      stage2Invalidation,
    );

    await gotoPage(page, "/admin/sprint-dates");
    await selectTestSprint(page, "#dates-sprint");
    await page
      .locator("li.c2-form-row", { hasText: EXTRA_DATE })
      .getByRole("button", { name: "Remove", exact: true })
      .click();
    await page
      .locator("li.c2-form-row", { hasText: EXTRA_DATE })
      .waitFor({ state: "detached", timeout: 60000 });
    await waitSelectorText(page, ".c2-success", "Removed date.");

    await gotoPage(page, "/admin/stage-2");
    await selectTestSprint(page, "#stage2-sprint");
    await waitText(page, "2 dates");
    await page.waitForFunction(() => {
      const b = [...document.querySelectorAll("button")].find((el) =>
        (el.textContent ?? "").includes("Stage 2 Draw"),
      );
      return Boolean(b && !b.disabled);
    });
    await clickButton(page, /Stage 2 Draw/);
    await waitSelectorText(
      page,
      ".c2-success",
      "Preview generated. Accept to save it, or rerun.",
    );
    await clickButton(page, "Accept Stage 2");
    await page.waitForURL((url) => url.pathname === "/admin/sprint-lifecycle");
    await waitSelectorText(page, ".c2-success", "Stage 2 accepted and slots scheduled.");
    log("stage 2: re-draw and re-accept after date edit", true);

    // ---- Published sprint is already live; dates complete the timed timetable ----
    await gotoPage(page, "/admin/sprint-lifecycle");
    await selectTestSprint(page, "#lifecycle-sprint");
    await waitText(page, "Status: published");
    await waitText(page, "Publish gate passes.");
    await waitText(page, "Topics: 2 · Slots: 2/2 scheduled");
    log("lifecycle: publish gate passes and stays published after Stage 2", true);

    // Public current sprint, rows, and topic brief dialog
    await gotoPublicUntil(page, ".c2-timetable", TEST.topic1);
    await waitSelectorText(page, ".c2-hero-name", TEST.sprintName);
    await waitText(page, TEST.topic1);
    await waitText(page, TEST.topic2);
    await waitText(page, TEST.presenterA);
    await waitText(page, TEST.presenterB);
    log("public: published sprint and its slots render from DB", true);

    await page.locator(".c2-spotlight:visible").click();
    await page.locator("dialog[open]").waitFor();
    await page.waitForFunction(() => {
      const dialog = document.querySelector("dialog[open]");
      const text = dialog?.innerText ?? "";
      return text.includes("E2E Topic") && text.includes("E2E Presenter");
    });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.querySelector("dialog[open]"));
    log("public: topic brief dialog opens and closes", true);

    // ---- Completion, undo, archive ----
    await gotoPage(page, "/admin/sprint-lifecycle");
    await selectTestSprint(page, "#lifecycle-sprint");
    await waitText(page, "Status: published");
    await clickButton(page, "Mark complete");
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("button")].filter((b) =>
          (b.textContent ?? "").includes("Undo completion"),
        ).length === 1,
    );
    await page
      .getByRole("button", { name: "Undo completion", exact: true })
      .first()
      .click();
    await clickButton(page, "Confirm undo");
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("button")].filter((b) =>
          (b.textContent ?? "").includes("Mark complete"),
        ).length === 2,
    );
    log("lifecycle: complete slot and undo completion", true);

    for (let completed = 1; completed <= 2; completed += 1) {
      await clickButton(page, "Mark complete");
      await page.waitForFunction(
        (count) =>
          [...document.querySelectorAll("button")].filter((b) =>
            (b.textContent ?? "").includes("Undo completion"),
          ).length === count,
        completed,
      );
    }
    await clickButton(page, "Archive");
    await waitSelectorText(page, ".c2-success", "Archived with snapshots.");
    await waitText(page, "Status: archived");
    log("lifecycle: archive after all slots completed", true);

    const snapshots = await dbQuery(async (sql) => {
      return sql`
        select s.presenter_name_snapshot, s.topic_title_snapshot,
               s.topic_description_snapshot, s.discipline_snapshot
        from slots s
        join sprints sp on sp.id = s.sprint_id
        where sp.name = ${TEST.sprintName}
      `;
    });
    const snapshotsOk =
      snapshots.length === 2 &&
      snapshots.every(
        (row) =>
          row.presenter_name_snapshot &&
          row.topic_title_snapshot &&
          row.topic_description_snapshot !== null &&
          row.discipline_snapshot,
      );
    log("archive: snapshot columns written for every slot", snapshotsOk);

    await gotoPage(page, "/archive");
    const archiveRow = page.locator(".c2-archive-row", { hasText: TEST.sprintName });
    await archiveRow.waitFor({ timeout: 60000 });
    const archiveRowText = await archiveRow.innerText();
    await archiveRow.click();
    await page.waitForURL((url) => url.pathname.startsWith("/archive/") && url.pathname !== "/archive");
    await waitSelectorText(page, "h1", TEST.sprintName);
    await waitText(page, TEST.topic1);
    await waitText(page, TEST.presenterA);
    await waitText(page, "ARCHIVED");
    log(
      "public: archive list and sprint detail read snapshots",
      archiveRowText.toUpperCase().includes("PRESENTED"),
      JSON.stringify(archiveRowText),
    );

    // ---- Reopen, soft remove/restore, unpublish, hard delete ----
    await gotoPage(page, "/admin/sprint-lifecycle");
    await selectTestSprint(page, "#lifecycle-sprint");
    await waitText(page, "Status: archived");
    await clickButton(page, "Reopen");
    await clickButton(page, "Confirm reopen");
    await waitSelectorText(page, ".c2-success", "Reopened to published.");
    await waitText(page, "Status: published");
    log("lifecycle: reopen archived sprint to published", true);

    await gotoPage(page, "/admin/sprints");
    let sprintRow = page.locator("li.c2-form-row", { hasText: TEST.sprintName });
    await sprintRow.waitFor({ timeout: 60000 });
    await sprintRow.getByRole("button", { name: "Remove", exact: true }).click();
    await clickButton(page, "Confirm remove");
    await waitSelectorText(page, ".c2-success", "Sprint removed (restorable).");
    await waitText(page, "removed");
    await gotoPublicUntil(page, "main", "Nothing on the grid yet.");
    log("public: soft-removed sprint hidden from schedule", true);

    await gotoPage(page, "/admin/sprints");
    sprintRow = page.locator("li.c2-form-row", { hasText: TEST.sprintName });
    await sprintRow.waitFor({ timeout: 60000 });
    await sprintRow.getByRole("button", { name: "Restore", exact: true }).click();
    await waitSelectorText(page, ".c2-success", "Sprint restored.");
    await gotoPublicUntil(page, ".c2-hero-name", TEST.sprintName);
    log("lifecycle: restore soft-removed sprint back to public", true);

    // ---- UC-CPS-06: copy topics from a past sprint ----
    await gotoPage(page, "/admin/sprints/new");
    await page.locator("#sprint-name").waitFor();
    await page.fill("#sprint-name", TEST.sprintName2);
    await page.fill("#topic-target", "2");
    await pickStartDate(page, START_DATE);
    await clickButton(page, "Create sprint");
    await page.waitForURL((url) => url.pathname === "/admin/topics");
    // Give target one duplicate title to verify merge skipping.
    await page.fill("#manual-topic-title", TEST.topic1);
    await clickButton(page, "Add topic");
    await waitText(page, "Topic Bank (1)");
    const sourceOption = page.locator("#copy-source option", { hasText: TEST.sprintName }).first();
    await page.selectOption("#copy-source", await sourceOption.getAttribute("value"));
    await clickButton(page, "Merge topics");
    await waitSelectorText(page, ".c2-success", "Copied 1 topic (1 skipped as duplicates)");
    await waitText(page, "Topic Bank (2)");
    await clickButton(page, "Replace bank");
    await clickButton(page, "Cancel");
    await waitText(page, "Topic Bank (2)");
    await clickButton(page, "Replace bank");
    await clickButton(page, "Confirm replace");
    await waitSelectorText(page, ".c2-success", "Replaced topics with 2 copied topics");
    await waitText(page, "Topic Bank (2)");
    log("topics: copy from past sprint merge skips duplicates and replace confirms", true);

    await clickButton(page, "Delete all drafts");
    await clickButton(page, "Delete all");
    await waitSelectorText(page, ".c2-success", "Deleted all topic drafts.");
    await waitText(page, "Topic Bank (0)");
    log("topics: delete all drafts clears unassigned topics", true);

    await gotoPage(page, "/admin/sprints");
    const copyTargetRow = page.locator("li.c2-form-row", { hasText: TEST.sprintName2 });
    await copyTargetRow.waitFor({ timeout: 60000 });
    await copyTargetRow.getByRole("button", { name: "Delete", exact: true }).click();
    await clickButton(page, "Confirm delete");
    await copyTargetRow.waitFor({ state: "detached" });

    await gotoPage(page, "/admin/sprint-lifecycle");
    await selectTestSprint(page, "#lifecycle-sprint");
    await waitText(page, "Status: published");
    await clickButton(page, "Unpublish");
    await waitSelectorText(page, ".c2-success", "Unpublished to draft.");
    await waitText(page, "Status: draft");
    log("lifecycle: unpublish returns to draft", true);

    await gotoPage(page, "/admin/sprints");
    sprintRow = page.locator("li.c2-form-row", { hasText: TEST.sprintName });
    await sprintRow.waitFor({ timeout: 60000 });
    await sprintRow.getByRole("button", { name: "Delete", exact: true }).click();
    await clickButton(page, "Confirm delete");
    await waitSelectorText(page, ".c2-success", "Draft sprint deleted.");
    await sprintRow.waitFor({ state: "detached" });
    log("sprints: draft hard delete removes the sprint", true);

    // ---- Restore settings ----
    await gotoPage(page, "/admin/settings");
    await page.locator("#course-title").waitFor();
    await page.waitForFunction(() => {
      const el = document.querySelector("#course-title");
      return Boolean(el && el.value.length > 0);
    });
    await page.fill("#course-title", originalTitle);
    await clickButton(page, "Save settings");
    await waitSelectorText(page, ".c2-success", "Settings saved.");
    await gotoPublicUntilTitle(page, originalTitle);
    await waitText(page, "Nothing on the grid yet.");
    log("settings: original course title restored", true);

    // ---- Admin narrow viewport, active nav, no guides (still signed in) ----
    await page.setViewportSize({ width: 320, height: 640 });
    const adminNarrow = [];
    const adminProbes = [
      ["/admin", ".c2-admin-nav"],
      ["/admin/sprints/new", "#sprint-name"],
      ["/admin/settings", "#course-title"],
      ["/admin/roster", "#presenter-name"],
    ];
    for (const [route, ready] of adminProbes) {
      await gotoPage(page, route);
      await page.locator(ready).first().waitFor({ timeout: 10000 });
      await page.waitForTimeout(150);
      const state = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        guides: document.querySelectorAll(".c2-ruler, .c2-guides").length,
        active:
          document.querySelector('.c2-admin-nav-link[aria-current="page"]')?.textContent?.trim() ??
          "",
      }));
      adminNarrow.push({ route, ...state });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    log(
      "admin: 320px reflow, no grid guides, active nav",
      adminNarrow.every((s) => s.overflow <= 0 && s.guides === 0 && s.active.length > 0),
      JSON.stringify(adminNarrow),
    );

    // ---- Logout + DB-backed rate limit ----
    await gotoPage(page, "/admin");
    await page.getByRole("heading", { name: "Admin Dashboard" }).waitFor();
    await Promise.all([
      page.waitForURL((url) => url.pathname === "/admin/login"),
      clickButton(page, "Log out"),
    ]);
    log("auth: logout clears session and returns to login", true);

    await page.waitForTimeout(500);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await submitLogin(page, `wrong-attempt-${attempt}`);
      await waitSelectorText(page, ".c2-error", "That passphrase did not match");
    }
    await submitLogin(page, "admin123");
    await waitSelectorText(page, ".c2-error", "Too many attempts");
    log("auth: five failed logins rate-limit even the correct passphrase", true);

    // ---- Public 404s, narrow viewport, no page errors ----
    const missingResponse = await gotoPage(page, "/archive/does-not-exist");
    await waitText(page, "This page isn");
    const archiveNotFoundText = await page.locator("body").innerText();
    log(
      "not-found: unknown archive sprint renders shared 404",
      archiveNotFoundText.includes("This page isn"),
      `status=${missingResponse?.status()}`,
    );
    const rootMissing = await gotoPage(page, "/not-a-real-page");
    log(
      "not-found: unknown path renders shared 404",
      rootMissing?.status() === 404,
      `status=${rootMissing?.status()}`,
    );

    const narrowContext = await browser.newContext({
      viewport: { width: 320, height: 640 },
    });
    const narrowPage = await narrowContext.newPage();
    await narrowPage.goto(`${BASE}/`, { waitUntil: "load" });
    await narrowPage.waitForTimeout(250);
    await waitText(narrowPage, "Nothing on the grid yet.");
    const narrow = await narrowPage.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
    await narrowContext.close();
    log("320px: empty home reflows without horizontal overflow", narrow.overflow <= 0, JSON.stringify(narrow));
  } catch (error) {
    let where = "";
    try {
      const body = await page.locator("body").innerText();
      where = ` | after="${lastPassed}" url=${page.url()} text=${body.replace(/\s+/g, " ").slice(0, 700)}`;
    } catch {
      // Page state unavailable.
    }
    log("check:ui script completed without unexpected errors", false, `${String(error)}${where}`);
  } finally {
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});

    try {
      await dbQuery(async (sql) => {
        await sql`delete from sprints where name in (${TEST.sprintName}, ${TEST.sprintName2})`;
        await sql`delete from presenters where name in (${TEST.presenterA}, ${TEST.presenterB})`;
        await sql`delete from audit_log where created_at >= ${STARTED_ISO}`;
        await sql`delete from usage_events where created_at >= ${STARTED_ISO}`;
        await sql`delete from usage_daily where updated_at >= ${STARTED_ISO}`;
        await sql`delete from admin_login_attempts where last_attempt_at >= ${STARTED_ISO}`;
        if (originalTitle) {
          await sql`
            update site_settings
            set course_title = ${originalTitle}, updated_at = ${new Date().toISOString()}
            where id = (select id from site_settings limit 1)
          `;
        }
      });
      const leftovers = await dbQuery(async (sql) => {
        const [sprintCount] = await sql`
          select count(*)::int as count from sprints
          where name in (${TEST.sprintName}, ${TEST.sprintName2})
        `;
        const [presenterCount] = await sql`
          select count(*)::int as count from presenters
          where name in (${TEST.presenterA}, ${TEST.presenterB})
        `;
        return { sprints: sprintCount.count, presenters: presenterCount.count };
      });
      log(
        "cleanup: E2E rows removed and settings restored",
        leftovers.sprints === 0 && leftovers.presenters === 0,
        JSON.stringify(leftovers),
      );
    } catch (error) {
      log("cleanup: E2E rows removed and settings restored", false, String(error));
    }
    log(
      "page errors: none during the flow",
      pageErrors.length === 0,
      pageErrors.join(" | "),
    );
  }

  const failed = results.filter((result) => !result.pass);
  console.log(`\nSUMMARY ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    console.log(JSON.stringify(failed, null, 2));
    process.exit(1);
  }
})();
