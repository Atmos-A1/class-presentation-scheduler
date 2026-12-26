"use client";

import { C2Page } from "@/components/timetable/c2-chrome";
import { AdminNav } from "@/components/admin/admin-nav";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { C2_COPY } from "@/content/copy";
import { useState, useEffect } from "react";
import {
  copyTopicsFromSprint,
  generateTopics,
  addTopic,
  listTopics,
  removeTopic,
} from "@/actions/topics";
import { listSprints } from "@/actions/sprints";

interface TopicDraft {
  title: string;
  discipline: string;
}

interface TopicRow {
  id: string;
  sprint_id: string;
  title: string;
  description: string;
  discipline: string;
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

export default function TopicBankPage() {
  const [sprints, setSprints] = useState<SprintLite[]>([]);
  const [sprintId, setSprintId] = useState("");
  const [prompt, setPrompt] = useState("");
  const [count, setCount] = useState(30);
  const [drafts, setDrafts] = useState<TopicDraft[]>([]);
  const [saved, setSaved] = useState<TopicRow[]>([]);
  const [manualTitle, setManualTitle] = useState("");
  const [manualDiscipline, setManualDiscipline] = useState("Software Development");
  const [copySourceId, setCopySourceId] = useState("");
  const [inProgress, setInProgress] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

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
    setInProgress(true);
    setError(null);
    try {
      const generated = await generateTopics(prompt, count);
      setDrafts(generated.map((t) => ({ title: t.title, discipline: t.discipline })));
    } catch {
      setError("Could not generate topics. Check DEEPSEEK_API_KEY and try again.");
    } finally {
      setInProgress(false);
    }
  }

  async function saveDraft(index: number) {
    const topic = drafts[index];
    if (!topic || !sprintId) return;
    setInProgress(true);
    setError(null);
    try {
      const res = await addTopic(sprintId, topic.title, "", topic.discipline);
      if (!res.success) {
        setError(res.error ?? "Save failed.");
        return;
      }
      setDrafts((prev) => prev.filter((_, i) => i !== index));
      await refresh(sprintId);
    } catch {
      setError("Could not save the topic. Sign in again and retry.");
    } finally {
      setInProgress(false);
    }
  }

  async function saveAll() {
    if (!sprintId) return;
    setInProgress(true);
    setError(null);
    try {
      for (const d of drafts) {
        const res = await addTopic(sprintId, d.title, "", d.discipline);
        if (!res.success) {
          setError(res.error ?? "Save failed.");
          return;
        }
      }
      setDrafts([]);
      await refresh(sprintId);
    } catch {
      setError("Could not save the drafts. Sign in again and retry.");
    } finally {
      setInProgress(false);
    }
  }

  async function discard(index: number) {
    setDrafts((prev) => prev.filter((_, i) => i !== index));
  }

  async function removeTopicRow(id: string) {
    setInProgress(true);
    setError(null);
    try {
      const res = await removeTopic(id);
      if (!res.success) {
        setError(res.error ?? "Could not remove the topic.");
        return;
      }
      await refresh(sprintId);
    } catch {
      setError("Could not remove the topic. Sign in again and retry.");
    } finally {
      setInProgress(false);
    }
  }

  async function addManual(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sprintId || !manualTitle.trim()) return;
    setInProgress(true);
    setError(null);
    try {
      const res = await addTopic(sprintId, manualTitle, "", manualDiscipline);
      if (!res.success) {
        setError(res.error ?? "Could not add topic.");
        return;
      }
      setManualTitle("");
      await refresh(sprintId);
    } catch {
      setError("Could not add the topic. Sign in again and retry.");
    } finally {
      setInProgress(false);
    }
  }

  async function handleCopy(mode: "merge" | "replace") {
    if (!copySourceId || !sprintId) return;
    setInProgress(true);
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
    } catch {
      setError("Could not copy topics. Sign in again and retry.");
    } finally {
      setInProgress(false);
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
              onChange={(e) => {
                setError(null);
                setMessage(null);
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
              disabled={inProgress || !sprintId}
              required
            />
            <label htmlFor="manual-topic-discipline" className="c2-form-label">Discipline</label>
            <select
              id="manual-topic-discipline"
              className="c2-input"
              value={manualDiscipline}
              onChange={(e) => setManualDiscipline(e.target.value)}
              disabled={inProgress || !sprintId}
            >
              {DISCIPLINES.map((discipline) => (
                <option key={discipline} value={discipline}>{discipline}</option>
              ))}
            </select>
            <button
              type="submit"
              className="c2-btn c2-btn--primary"
              disabled={inProgress || !sprintId || !manualTitle.trim()}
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
                    disabled={inProgress}
                  >
                    {sprints.filter((s) => s.id !== sprintId).map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  className="c2-btn c2-btn--secondary"
                  disabled={inProgress}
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
                  disabled={inProgress}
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
              placeholder="e.g. web security, databases, UX"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </div>

          <div className="c2-form-group">
            <label htmlFor="topic-count" className="c2-form-label">Count</label>
            <input
              id="topic-count"
              type="number"
              min={1}
              max={60}
              className="c2-input"
              value={count}
              onChange={(e) => setCount(Number(e.target.value) || 30)}
            />
          </div>

          <button onClick={() => void generate()} className="c2-btn c2-btn--primary" disabled={inProgress}>
            {inProgress ? "Generating..." : "Generate Draft"}
          </button>

          {drafts.length > 0 && (
            <section aria-label="Draft topics">
              <h2 className="c2-heading-large">Draft — review before saving</h2>
              <ul>
                {drafts.map((d, i) => (
                  <li key={`${d.title}-${i}`} className="c2-form-row">
                    <span>
                      {d.title}{" "}
                      <span className="c2-muted-text">({d.discipline})</span>
                    </span>
                    <button onClick={() => discard(i)} className="c2-btn c2-btn--secondary">Discard</button>{" "}
                    <button onClick={() => void saveDraft(i)} className="c2-btn c2-btn--primary">Save</button>
                  </li>
                ))}
              </ul>
              <button onClick={() => void saveAll()} className="c2-btn c2-btn--primary">Save All Drafts</button>
            </section>
          )}

          <section aria-label="Saved topics">
            <h2 className="c2-heading-large">Topic Bank ({saved.length})</h2>
            {saved.length === 0 ? (
              <p className="c2-empty-state">No topics in the bank yet.</p>
            ) : (
              <ul>
                {saved.map((t) => (
                  <li key={t.id} className="c2-form-row">
                    <span>{t.title} <span className="c2-muted-text">({t.discipline})</span></span>
                    <button onClick={() => void removeTopicRow(t.id)} className="c2-btn c2-btn--secondary">Remove</button>
                  </li>
                ))}
              </ul>
            )}
          </section>
      </div>
    </C2Page>
  );
}