export const DISCIPLINES = [
  "Software Engineering",
  "Computer Science",
  "Systems & Networking",
  "Cybersecurity",
  "Data Science & AI",
  "Databases & Information Systems",
  "HCI & UX",
  "Cloud & DevOps",
] as const;

export type Discipline = (typeof DISCIPLINES)[number];

export type SprintStatus = "draft" | "published" | "archived";

export interface Topic {
  id: string;
  title: string;
  description: string;
  discipline: Discipline;
}

export interface Presenter {
  id: string;
  name: string;
}

export interface Slot {
  id: string;
  sprintName: string;
  date: string;
  completed: boolean;
  topic: Topic;
  presenter: Presenter;
}

export interface Sprint {
  id: string;
  name: string;
  status: SprintStatus;
  startDate: string;
  endDate: string;
  /** Epoch/ISO publish timestamp; orders undated published sprints after dated ones. */
  publishedAt?: string | null;
  slotCount: number;
  slots: Slot[];
}

export interface PublicSchedule {
  courseTitle: string;
  timezone: string;
  today: string;
  current: Sprint | null;
  upNext: Sprint | null;
  nextSlot: Slot | null;
  archive: Sprint[];
}

export interface WeekGroup {
  weekNumber: number;
  startDate: string;
  endDate: string;
  slots: Slot[];
}
