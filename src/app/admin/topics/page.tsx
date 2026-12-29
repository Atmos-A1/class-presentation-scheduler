"use client";

import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { C2_COPY } from "@/content/copy";
import { useEffect, useState } from "react";
import {
  copyTopicsFromSprint,
  deleteAllTopicDrafts,
  generateTopics,
  addTopic,
  listTopics,
  removeTopic,
  saveTopicDrafts,
} from "@/actions/topics";
import { listSprints } from "@/actions/sprints";

interface TopicDraft {
  title: string;
  area: string;
  concept: string;
  brief: string;
  product_link: string;
  context: string | null;
  discipline: string;
}

interface TopicRow {
  id: string;
  sprint_id: string;
  title: string;
  description: string;
  discipline: string;
  area: string | null;
  concept: string | null;
  product_link: string | null;
  context: string | null;
  position: number | null;
  removed_at: string | null;
}

interface SprintLite {
  id: string;
  name: string;
}

const DISCIPLINES = [
  "Computing Systems",
  "Data Networks",
  "Software Development",
  "Human-Computer Interaction",
  "Visual Design",
  "Audio Production",
  "Information Management",
  "Security and Privacy",
];

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export default function TopicBankPage() {
  const [sprints, setSprints] = useState<SprintLite[]>([]);
  const [sprintId, setSprintId] = useState("");
  const [prompt, setPrompt] = useState("");
  const [count, setCount] = useState("30");
  const [drafts, setDrafts] = useState<TopicDraft[]>([]);
  const [saved, setSaved] = useState<TopicRow[]>([]);
  const [manualTitle, setManualTitle] = useState("");
  const [manualDiscipline, setManualDiscipline] = useState("Software Development");
  const [copySourceId, setCopySourceId] = useState("");
  // Pending operation label drives disabled state for every mutating control.
  const [pending, setPending] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countError, setCountError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const busy = pending !== null;

  async function refresh(sId?: string) {
    try {
      const list = await listSprints();
      setSprints(list);
      const target = sId ?? sprintId ?? list[0]?.id ?? "";
      const sources = list.filter((row) => row.id !== target);
      setCopySourceId((prev) =>
        sources.some((row) => row.id === prev) ? prev : (sources[0]?.id ?? ""),
      );
      if (target) {
        setSprintId(target);
        const rows = await listTopics(target);
        setSaved(rows.filter((r) => !r.removed_at));
      }
    } catch {
      setError("Could not load topics. Sign in again and retry.");
    }
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const list = await listSprints();
        if (cancelled) return;
        setSprints(list);
        const params = new URLSearchParams(window.location.search);
        const wanted = params.get("sprint") ?? "";
        const target = list.find((s) => s.id === wanted)?.id ?? list[0]?.id ?? "";
        const sources = list.filter((row) => row.id !== target);
        setCopySourceId(sources[0]?.id ?? "");
        if (params.get("created") === "1") {
          setMessage("Sprint created. Add or generate topics, then continue to Stage 1.");
        }
        if (!target) return;
        setSprintId(target);
        const rows = await listTopics(target);
        if (!cancelled) setSaved(rows.filter((row) => !row.removed_at));
      } catch {
        if (!cancelled) setError("Could not load topics. Sign in again and retry.");
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function generate() {
    const trimmed = count.trim();
    const parsedCount = Number(trimmed);
    if (
      !/^\d+$/.test(trimmed) ||
      !Number.isInteger(parsedCount) ||
      parsedCount < 1 ||
      parsedCount > 60
    ) {
      setCountError(C2_COPY.admin.topics.countInvalid);
      setMessage(null);
      return;
    }
    setCountError(null);
    setPending("generate");
    setError(null);
    setMessage(null);
    try {
      const generated = await generateTopics(prompt, parsedCount);
      setDrafts(
        generated.map((t) => ({
          title: t.title,
          area: t.area,
          concept: t.concept,
          brief: t.brief,
          product_link: t.product_link,
          context: t.context,
          discipline: t.discipline,
        })),
      );
      setMessage(C2_COPY.admin.topics.generateSuccess(generated.length));
    } catch (e) {
      setError(errorMessage(e, "Could not generate topics. Check DEEPSEEK_API_KEY and try again."));
    } finally {
      setPending(null);
    }
  }

  async function saveDraft(index: number) {
    const topic = drafts[index];
    if (!topic || !sprintId) return;
    setPending("save");
    setError(null);
    setMessage(null);
    try {
      const res = await saveTopicDrafts(sprintId, [
        {
          title: topic.title,
          description: topic.brief,
          discipline: topic.discipline,
          area: topic.area,
          concept: topic.concept,
          product_link: topic.product_link,
          context: topic.context,
        },
      ]);
      if (!res.success) {
        setError(res.error ?? "Save failed.");
        return;
      }
      if ((res.saved ?? 0) === 0) {
        setError("A topic with that title is already in this sprint.");
        return;
      }
      setDrafts((prev) => prev.filter((_, i) => i !== index));
      setMessage(C2_COPY.admin.topics.saveSuccess(res.saved ?? 0, res.skipped ?? 0));
      const rows = await listTopics(sprintId);
      setSaved(rows.filter((row) => !row.removed_at));
    } catch (e) {
      setError(errorMessage(e, "Could not save the topic. Sign in again and retry."));
    } finally {
      setPending(null);
    }
  }

  async function saveAll() {
    if (!sprintId || drafts.length === 0) return;
    setPending("save");
    setError(null);
    setMessage(null);
    try {
      const res = await saveTopicDrafts(
        sprintId,
        drafts.map((draft) => ({
          title: draft.title,
          description: draft.brief,
          discipline: draft.discipline,
          area: draft.area,
          concept: draft.concept,
          product_link: draft.product_link,
          context: draft.context,
        })),
      );
      if (!res.success) {
        setError(res.error ?? "Save failed.");
        return;
      }
      // Keep skipped duplicates in the review list; remove only saved drafts.
      const skippedTitles = new Set(res.skippedTitles ?? []);
      if (skippedTitles.size > 0) {
        const kept: TopicDraft[] = [];
        const consumed = new Set<string>();
        for (const draft of drafts) {
          const key = draft.title.trim().toLowerCase();
          if (skippedTitles.has(key) && !consumed.has(key)) {
            consumed.add(key);
            kept.push(draft);
          }
        }
        setDrafts(kept);
      } else {
        setDrafts([]);
      }
      setMessage(C2_COPY.admin.topics.saveSuccess(res.saved ?? 0, res.skipped ?? 0));
      const rows = await listTopics(sprintId);
      setSaved(rows.filter((row) => !row.removed_at));
    } catch (e) {
      setError(errorMessage(e, "Could not save the drafts. Sign in again and retry."));
    } finally {
      setPending(null);
    }
  }

  function discard(index: number) {
    setDrafts((prev) => prev.filter((_, i) => i !== index));
  }

  async function removeTopicRow(id: string) {
    if (busy) return;
    const previous = saved;
    setSaved((prev) => prev.filter((row) => row.id !== id));
    setPending("remove");
    setError(null);
    setMessage(null);
    try {
      const res = await removeTopic(id);
      if (!res.success) {
        setSaved(previous);
        setError(res.error ?? "Could not remove the topic.");
        return;
      }
      setMessage("Topic removed.");
    } catch (e) {
      setSaved(previous);
      setError(errorMessage(e, "Could not remove the topic. Sign in again and retry."));
    } finally {
      setPending(null);
    }
  }

  async function deleteAllDrafts() {
    if (!sprintId) return;
    setPending("deleteAll");
    setError(null);
    setMessage(null);
    try {
      const res = await deleteAllTopicDrafts(sprintId);
      if (!res.success) {
        setError(res.error ?? "Could not delete topic drafts.");
        return;
      }
      const deleted = res.deleted ?? 0;
      const kept = res.kept ?? 0;
      if (kept === 0) {
        setSaved([]);
        setMessage(C2_COPY.admin.topics.deleteAllDraftsSuccess);
      } else {
        setMessage(C2_COPY.admin.topics.deleteAllDraftsPartial(deleted, kept));
        const rows = await listTopics(sprintId);
        setSaved(rows.filter((row) => !row.removed_at));
      }
    } catch (e) {
      setError(errorMessage(e, "Could not delete topic drafts. Sign in again and retry."));
    } finally {
      setPending(null);
    }
  }

  async function addManual(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sprintId || !manualTitle.trim() || busy) return;
    setPending("manual");
    setError(null);
    setMessage(null);
    try {
      const res = await addTopic(sprintId, manualTitle, "", manualDiscipline);
      if (!res.success) {
        setError(res.error ?? "Could not add topic.");
        return;
      }
      setManualTitle("");
      await refresh(sprintId);
    } catch (e) {
      setError(errorMessage(e, "Could not add the topic. Sign in again and retry."));
    } finally {
      setPending(null);
    }
  }

  async function handleCopy(mode: "merge" | "replace") {
    if (!copySourceId || !sprintId || busy) return;
    setPending("copy");
    setError(null);
    setMessage(null);
    try {
      const res = await copyTopicsFromSprint(copySourceId, sprintId, mode);
      if (!res.success) {
        setError(res.error ?? "Could not copy topics.");
        return;
      }
      setMessage(
        mode === "merge"
          ? `Copied ${res.added ?? 0} topic${res.added === 1 ? "" : "s"} (${res.skipped ?? 0} skipped as duplicates).`
          : `Replaced topics with ${res.added ?? 0} copied topics.`,
      );
      await refresh(sprintId);
    } catch (e) {
      setError(errorMessage(e, "Could not copy topics. Sign in again and retry."));
    } finally {
      setPending(null);
    }
  }

  return (
    <C2Page courseTitle="Topic Bank" idPrefix="admin-topics" variant="admin">
      <div className="c2-page-header">
        <h1 className="c2-heading-xlarge">Topic Bank</h1>
      </div>

      <div className="c2-form-screen">
        <AdminNav />
        {message && (
          <p className="c2-success" role="status">
            {message}
          </p>
        )}
        {error && (
          <p className="c2-error" role="alert">
            {error}
          </p>
        )}
        <div className="c2-form-group">
          <label htmlFor="topics-sprint" className="c2-form-label">Sprint</label>
          <select
            id="topics-sprint"
            className="c2-input"
            value={sprintId}
            disabled={busy}
            onChange={(e) => {
              setError(null);
              setMessage(null);
              setDrafts([]);
              void refresh(e.target.value);
            }}
          >
            {sprints.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>
        {!loaded && <p className="c2-muted-text">Loading topics…</p>}
        {loaded && !error && sprints.length === 0 && (
          <p className="c2-empty-state">No sprints yet. Create a sprint first.</p>
        )}

        <h2 className="c2-heading-large">Add a topic manually</h2>
        <form onSubmit={addManual} className="c2-form-row">
          <label htmlFor="manual-topic-title" className="c2-form-label">Title</label>
          <input
            id="manual-topic-title"
            type="text"
            className="c2-input"
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            disabled={busy || !sprintId}
            required
          />
          <label htmlFor="manual-topic-discipline" className="c2-form-label">Discipline</label>
          <select
            id="manual-topic-discipline"
            className="c2-input"
            value={manualDiscipline}
            onChange={(e) => setManualDiscipline(e.target.value)}
            disabled={busy || !sprintId}
          >
            {DISCIPLINES.map((discipline) => (
              <option key={discipline} value={discipline}>{discipline}</option>
            ))}
          </select>
          <button
            type="submit"
            className="c2-btn c2-btn--primary"
            disabled={busy || !sprintId || !manualTitle.trim()}
          >
            Add topic
          </button>
        </form>

        <h2 className="c2-heading-large">Copy from a past sprint</h2>
        {copySourceId && sprintId ? (
          <>
            <div className="c2-form-row">
              <div className="c2-form-group">
                <label htmlFor="copy-source" className="c2-form-label">Source sprint</label>
                <select
                  id="copy-source"
                  className="c2-input"
                  value={copySourceId}
                  onChange={(e) => setCopySourceId(e.target.value)}
                  disabled={busy}
                >
                  {sprints.filter((s) => s.id !== sprintId).map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                className="c2-btn c2-btn--secondary"
                disabled={busy}
                onClick={() => void handleCopy("merge")}
              >
                Merge topics
              </button>
              <ConfirmButton
                label={C2_COPY.admin.confirm.replaceBank.label}
                confirmLabel={C2_COPY.admin.confirm.replaceBank.confirmLabel}
                cancelLabel={C2_COPY.admin.confirm.cancel}
                message={C2_COPY.admin.confirm.replaceBank.message(
                  sprints.find((s) => s.id === copySourceId)?.name ?? "that sprint",
                )}
                className="c2-btn c2-btn--danger"
                disabled={busy}
                onConfirm={() => handleCopy("replace")}
              />
            </div>
            <p className="c2-muted-text">
              Merge appends only topics whose titles are not already in this sprint.
              Replace removes this sprint’s current topics first.
            </p>
          </>
        ) : (
          <p className="c2-empty-state">No other sprints to copy from yet.</p>
        )}

        <h2 className="c2-heading-large">Generate topics with DeepSeek</h2>
        <p className="c2-muted-text">
          Generate a draft, review it, then save only the topics you want in the bank.
        </p>

        <div className="c2-form-group">
          <label htmlFor="topic-prompt" className="c2-form-label">Topic guidance (optional)</label>
          <input
            id="topic-prompt"
            type="text"
            className="c2-input"
            placeholder="e.g. databases, testing, product teams"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            disabled={busy}
          />
        </div>

        <div className="c2-form-group">
          <label htmlFor="topic-count" className="c2-form-label">Count</label>
          <p id="topic-count-hint" className="c2-muted-text">
            Whole number from 1 to 60.
          </p>
          {countError && (
            <p id="topic-count-error" className="c2-error" role="alert">
              {countError}
            </p>
          )}
          <input
            id="topic-count"
            type="number"
            min={1}
            max={60}
            step={1}
            className="c2-input"
            aria-invalid={countError ? true : undefined}
            aria-describedby={countError ? "topic-count-error" : "topic-count-hint"}
            value={count}
            onChange={(e) => {
              setCount(e.target.value);
              setCountError(null);
            }}
            disabled={busy}
          />
        </div>

        <button
          onClick={() => void generate()}
          className="c2-btn c2-btn--primary"
          disabled={busy}
        >
          {pending === "generate" ? "Generating..." : "Generate Draft"}
        </button>

        {drafts.length > 0 && (
          <section aria-label="Draft topics">
            <h2 className="c2-heading-large">{C2_COPY.admin.topics.draftHeading}</h2>
            <ul>
              {drafts.map((d, i) => (
                <li key={`${d.title}-${i}`} className="c2-form-row">
                  <span>
                    <strong>{d.title}</strong>{" "}
                    <span className="c2-muted-text">({d.area} · {d.discipline})</span>
                    <br />
                    <span className="c2-muted-text">Concept: {d.concept}</span>
                    <br />
                    <span className="c2-muted-text">{d.brief}</span>
                    <br />
                    <span className="c2-muted-text">Product link: {d.product_link}</span>
                    {d.context && (
                      <>
                        <br />
                        <span className="c2-muted-text">Context: {d.context}</span>
                      </>
                    )}
                  </span>
                  <button
                    onClick={() => discard(i)}
                    className="c2-btn c2-btn--secondary"
                    disabled={busy}
                  >
                    Discard
                  </button>{" "}
                  <button
                    onClick={() => void saveDraft(i)}
                    className="c2-btn c2-btn--primary"
                    disabled={busy}
                  >
                    Save
                  </button>
                </li>
              ))}
            </ul>
            <button
              onClick={() => void saveAll()}
              className="c2-btn c2-btn--primary"
              disabled={busy}
            >
              {pending === "save" ? "Saving..." : "Save All Drafts"}
            </button>
          </section>
        )}

        <section aria-label="Saved topics">
          <h2 className="c2-heading-large">{C2_COPY.admin.topics.bankHeading(saved.length)}</h2>
          {saved.length > 0 && (
            <ConfirmButton
              label={C2_COPY.admin.topics.deleteAllDraftsLabel}
              confirmLabel={C2_COPY.admin.topics.deleteAllDraftsConfirmLabel}
              cancelLabel={C2_COPY.admin.confirm.cancel}
              message={C2_COPY.admin.topics.deleteAllDraftsMessage(saved.length)}
              className="c2-btn c2-btn--danger"
              disabled={busy}
              onConfirm={deleteAllDrafts}
            />
          )}
          {saved.length === 0 ? (
            <p className="c2-empty-state">No topics in the bank yet.</p>
          ) : (
            <ul>
              {saved.map((t) => (
                <li key={t.id} className="c2-form-row">
                  <span>
                    <strong>{t.title}</strong>{" "}
                    <span className="c2-muted-text">
                      ({t.area ? `${t.area} · ` : ""}{t.discipline})
                    </span>
                    {t.concept && (
                      <>
                        <br />
                        <span className="c2-muted-text">Concept: {t.concept}</span>
                      </>
                    )}
                    {t.description && (
                      <>
                        <br />
                        <span className="c2-muted-text">{t.description}</span>
                      </>
                    )}
                    {t.product_link && (
                      <>
                        <br />
                        <span className="c2-muted-text">Product link: {t.product_link}</span>
                      </>
                    )}
                    {t.context && (
                      <>
                        <br />
                        <span className="c2-muted-text">Context: {t.context}</span>
                      </>
                    )}
                  </span>
                  <button
                    onClick={() => void removeTopicRow(t.id)}
                    className="c2-btn c2-btn--secondary"
                    disabled={busy}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </C2Page>
  );
}
