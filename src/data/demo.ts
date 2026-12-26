import { buildWeekdayDates, selectSchedule } from "@/lib/schedule";
import type {
  Sprint,
  Discipline,
  Presenter,
  PublicSchedule,
  Slot,
  Topic,
} from "@/types/schedule";

export const DEMO_COURSE_TITLE = "Intermediate Software Engineering";
export const DEMO_TIMEZONE = "Africa/Lagos";
export const DEMO_TODAY = "2026-03-31";
export const DEMO_MIDTERM_TODAY = "2026-03-11";

type TopicSeed = readonly [
  title: string,
  description: string,
  discipline: Discipline,
];

const DEMO_ROSTER = [
  "Amara Okafor",
  "Tunde Balogun",
  "Sofia Marquez",
  "Daniel Adeyemi",
  "Priya Nair",
  "Chidi Eze",
  "Lena Fischer",
  "Mateo Silva",
  "Zainab Bello",
  "Noah Kim",
  "Funmi Adebayo",
  "Arjun Mehta",
  "Clara Mensah",
  "Ibrahim Musa",
  "Hana Sato",
  "Emeka Nwosu",
  "Leila Haddad",
  "Tomiwa Ajayi",
  "Grace Chen",
  "Samuel Ojo",
] as const;

const PRESENTERS: Presenter[] = DEMO_ROSTER.map((name, index) => ({
  id: `person-${index + 1}`,
  name,
}));

const SPRINT_ONE_TOPICS: readonly TopicSeed[] = [
  [
    "What Happens When You Type a URL",
    "Follow a request from the browser’s address bar through DNS, TCP, TLS, and HTTP until the first byte arrives.",
    "Systems & Networking",
  ],
  [
    "Clean Code Is About Reading",
    "Why naming, small functions, and clear control flow matter more to teammates than clever tricks.",
    "Software Engineering",
  ],
  [
    "Tables, Rows, and Relationships",
    "The relational model explained through a simple class project: keys, foreign keys, and why structure matters.",
    "Databases & Information Systems",
  ],
  [
    "Password Hashing vs Encryption",
    "Why passwords should be hashed with salt, where encryption belongs, and how mistakes become breaches.",
    "Cybersecurity",
  ],
  [
    "What Is Machine Learning?",
    "A plain-language tour of features, labels, training, and the moment a prediction becomes a product decision.",
    "Data Science & AI",
  ],
  [
    "The Trouble With Buttons",
    "Why a button can look obvious to its designer and still confuse everyone else, and how labels fix it.",
    "HCI & UX",
  ],
  [
    "Git Merge vs Rebase",
    "Two ways to combine history, the mess each can create, and a simple rule for choosing between them.",
    "Software Engineering",
  ],
  [
    "Your First Deployment",
    "What actually happens between pushing code and a stranger opening your app in a browser.",
    "Cloud & DevOps",
  ],
  [
    "Cookies, Sessions, and Logins",
    "How a stateless web remembers who you are, and the security boundary behind a session cookie.",
    "Systems & Networking",
  ],
  [
    "Reading an ER Diagram",
    "Turning boxes, diamonds, and crow’s feet into tables you can confidently create.",
    "Databases & Information Systems",
  ],
  [
    "Input Validation at the Boundary",
    "Why every request is guilty until proven valid, and where validation belongs in a web application.",
    "Cybersecurity",
  ],
  [
    "Big-O in Everyday Code",
    "Recognising the loops and lookups that turn a fast feature into a spinning loader as data grows.",
    "Computer Science",
  ],
  [
    "What a Neural Network Actually Learns",
    "Weights, layers, and loss explained without calculus, using a handwritten-digit classifier as the guide.",
    "Data Science & AI",
  ],
  [
    "Why Users Don’t Read Instructions",
    "People scan, guess, and click before reading; design that expects this is kinder than a warning paragraph.",
    "HCI & UX",
  ],
  [
    "Writing a Useful Bug Report",
    "Steps, expected behaviour, and evidence that help a developer reproduce a problem on the first try.",
    "Software Engineering",
  ],
  [
    "What Docker Solves (and Doesn’t)",
    "Packaging an app with its environment is useful; pretending containers remove every operational problem is not.",
    "Cloud & DevOps",
  ],
  [
    "The Request–Response Loop",
    "What “stateless” really means, and how one browser tab can fetch a page while another waits on an API.",
    "Systems & Networking",
  ],
  [
    "Why Primary Keys Matter",
    "Choosing a stable identity for a row, and the quiet chaos that follows when a key changes.",
    "Databases & Information Systems",
  ],
  [
    "Authentication vs Authorization",
    "Proving who someone is and deciding what they may do are different questions with different failure modes.",
    "Cybersecurity",
  ],
  [
    "Color Contrast Is Not Optional",
    "Why low-contrast text excludes real people, and how to check a palette before it ships.",
    "HCI & UX",
  ],
  [
    "Recursion, Practically",
    "Base cases, call stacks, and when a recursive solution is clearer than a loop.",
    "Computer Science",
  ],
  [
    "Classifiers and Confusion Matrices",
    "Precision, recall, and accuracy explained through a spam filter that keeps getting it wrong.",
    "Data Science & AI",
  ],
  [
    "Interfaces Before Implementations",
    "Sketching the boundary of a module first makes the implementation smaller and the tests obvious.",
    "Software Engineering",
  ],
  [
    "Logs, Metrics, and Your First Dashboard",
    "Three questions an operator asks during an incident and the signals that answer them.",
    "Cloud & DevOps",
  ],
  [
    "IP Addresses, Ports, and NAT",
    "How packets find a laptop behind a home router and why port numbers matter.",
    "Systems & Networking",
  ],
  [
    "Transactions and the All-or-Nothing Promise",
    "Commits, rollbacks, and what happens when the connection drops halfway through a transfer.",
    "Databases & Information Systems",
  ],
  [
    "Social Engineering the Help Desk",
    "Why the friendliest path into an organisation is often a convincing phone call.",
    "Cybersecurity",
  ],
  [
    "Prototyping on Paper",
    "Why a ten-minute sketch beats a week of arguing about a screen nobody has used yet.",
    "HCI & UX",
  ],
  [
    "Data Cleaning Takes Most of the Time",
    "Missing values, duplicates, and inconsistent labels: the unglamorous work that decides model quality.",
    "Data Science & AI",
  ],
  [
    "Why Sorting Still Matters",
    "From phone contacts to leaderboards, sorting is the quiet operation behind interfaces we use every day.",
    "Computer Science",
  ],
];

const SPRINT_TWO_TOPICS: readonly TopicSeed[] = [
  [
    "Why Monoliths Still Win",
    "When a single deployable codebase beats microservices, and the hidden costs of splitting too early.",
    "Software Engineering",
  ],
  [
    "Hash Tables: The Idea That Runs the Web",
    "How an array plus a hash function gives near-constant lookups, and why collisions still matter.",
    "Computer Science",
  ],
  [
    "SQL Is Not Legacy",
    "Why relational databases remain the default for most products, and when a document store is the wrong answer.",
    "Databases & Information Systems",
  ],
  [
    "Threat Modeling in 20 Minutes",
    "A lightweight way to spot trust boundaries, likely attackers, and the one control that matters most.",
    "Cybersecurity",
  ],
  [
    "The Cost of a Slow Query",
    "How one missing index turns a quiet screen into an outage, and how to read a query plan.",
    "Databases & Information Systems",
  ],
  [
    "Useful Tests, Fewer of Them",
    "Choosing the few tests that catch real regressions instead of chasing a coverage number.",
    "Software Engineering",
  ],
  [
    "What DNS Actually Does",
    "Follow a domain lookup from browser cache to root server and back, without hand-waving.",
    "Systems & Networking",
  ],
  [
    "Overfitting Is a Product Risk",
    "When a model memorises training data and fails the people it was built for.",
    "Data Science & AI",
  ],
  [
    "Designing for Thumb Reach",
    "Layout choices that make a phone app comfortable in one hand and honest about what it cannot fit.",
    "HCI & UX",
  ],
  [
    "Secrets Don’t Belong in Git",
    "How keys leak through commits and logs, and the habits that keep credentials out of history.",
    "Cybersecurity",
  ],
  [
    "Idempotency Keys Explained",
    "Why retrying a payment or signup request needs a receipt, and how one key prevents duplicate work.",
    "Software Engineering",
  ],
  [
    "Containers Are Just Processes",
    "Namespaces, cgroups, and images explained through the ordinary Linux process hiding inside a container.",
    "Cloud & DevOps",
  ],
  [
    "The Bias Hidden in Your Labels",
    "Where training labels come from, whose behaviour they encode, and how to audit a dataset before launch.",
    "Data Science & AI",
  ],
  [
    "Good Error Messages Are UX",
    "Turning ‘Invalid input’ into a sentence that tells someone what happened and what to do next.",
    "HCI & UX",
  ],
  [
    "TCP vs UDP in Plain English",
    "Reliable streams and fast datagrams compared through video calls, games, and ordinary web traffic.",
    "Systems & Networking",
  ],
  [
    "Feature Flags Without Fear",
    "Shipping dark code, turning features on gradually, and deleting flags before they fossilise.",
    "Software Engineering",
  ],
  [
    "Backups You Can Actually Restore",
    "Why a backup is only a backup after a restore test, and how to prove recovery before you need it.",
    "Cloud & DevOps",
  ],
  [
    "Prompt Injection Is an Input Bug",
    "Why untrusted text sent to an AI feature can hijack behaviour, and where to put the trust boundary.",
    "Cybersecurity",
  ],
  [
    "Normalisation, Then Denormalisation",
    "Start with a clean relational schema, then learn when duplicated data is a deliberate, measured trade-off.",
    "Databases & Information Systems",
  ],
  [
    "Empty States That Help",
    "Designing the first-run screen to explain what belongs here and how to add it, without filler.",
    "HCI & UX",
  ],
  [
    "Refactoring Without a Rewrite",
    "Small, reversible steps that let a team improve a working system while it stays in production.",
    "Software Engineering",
  ],
  [
    "Observability Beyond Logs",
    "Metrics, traces, and structured events that answer ‘what changed?’ faster than grepping a log file.",
    "Cloud & DevOps",
  ],
  [
    "RAG Is a Search Problem",
    "Why retrieval quality decides an AI assistant’s usefulness long before the prompt is tuned.",
    "Data Science & AI",
  ],
  [
    "Zero Trust Starts at Home",
    "Applying least privilege to internal tools and service accounts, not just the public login page.",
    "Cybersecurity",
  ],
  [
    "Choosing the Right Index",
    "B-tree, hash, and full-text indexes compared by the questions they answer quickly.",
    "Databases & Information Systems",
  ],
  [
    "Code Review as a Conversation",
    "Turning review comments into questions and constraints that improve the change, not the reviewer’s ego.",
    "Software Engineering",
  ],
  [
    "Rate Limits and Backpressure",
    "What healthy systems do when demand outruns capacity: queue, shed load, or say no clearly.",
    "Systems & Networking",
  ],
  [
    "Evaluating an AI Feature Honestly",
    "Choosing measures that reflect user outcomes instead of demo-day optimism.",
    "Data Science & AI",
  ],
  [
    "Accessible by Default on Mobile",
    "Contrast, touch targets, focus order, and reduced motion built into the first pass, not bolted on.",
    "HCI & UX",
  ],
  [
    "The First Five Minutes on Call",
    "A calm checklist for the moment an alert fires: confirm impact, protect users, then investigate.",
    "Cloud & DevOps",
  ],
];

const SPRINT_THREE_TOPICS: readonly TopicSeed[] = [
  [
    "API Versioning Without Breaking Clients",
    "How to add fields, retire routes, and keep older mobile apps working while the server moves on.",
    "Software Engineering",
  ],
  [
    "Load Balancers in Practice",
    "Health checks, sticky sessions, and what happens when one server quietly stops answering.",
    "Systems & Networking",
  ],
  [
    "When to Say No to an ORM",
    "The queries an ORM makes easy, the ones it makes painful, and when plain SQL is the clearer tool.",
    "Databases & Information Systems",
  ],
  [
    "Passkeys Are Replacing Passwords",
    "How device-bound credentials stop phishing, and what still goes wrong when account recovery is poorly designed.",
    "Cybersecurity",
  ],
  [
    "Training Data Is a Supply Chain",
    "Provenance, licensing, and quality checks for the data that quietly shapes every prediction.",
    "Data Science & AI",
  ],
  [
    "Designing a Search Box",
    "Query suggestions, empty results, and filters that help people find things without guessing keywords.",
    "HCI & UX",
  ],
  [
    "Blue-Green and Canary Deploys",
    "Two ways to replace running software with little drama, and the trade-offs hidden in each.",
    "Cloud & DevOps",
  ],
  [
    "Bloom Filters: When Approximate Is Enough",
    "Tiny probabilistic sets that answer ‘probably present’ or ‘definitely not’, and when that trade is worth it.",
    "Computer Science",
  ],
  [
    "The Public Suffix and Cookies",
    "How browsers decide which domains share a cookie, and why that boundary is a security control.",
    "Systems & Networking",
  ],
  [
    "Schemas That Survive Change",
    "Designing tables and constraints so next term’s feature does not require a risky rewrite.",
    "Databases & Information Systems",
  ],
  [
    "Phishing-Resistant MFA",
    "Why one-time codes can be relayed by an attacker, and how hardware keys and passkeys change the game.",
    "Cybersecurity",
  ],
  [
    "Fine-Tuning vs Prompting",
    "When examples and instructions are enough, and when adapting model weights is worth the cost.",
    "Data Science & AI",
  ],
  [
    "Motion That Respects People",
    "Using movement to explain change while honouring reduced-motion settings and avoiding dizziness.",
    "HCI & UX",
  ],
  [
    "Infrastructure as Code Is Code",
    "Versioning, reviewing, and testing the configuration that creates servers instead of clicking them into existence.",
    "Cloud & DevOps",
  ],
  [
    "Scheduling Is Harder Than Sorting",
    "Greedy choices, priority queues, and why a fair timetable is a constraint problem in disguise.",
    "Computer Science",
  ],
  [
    "HTTP/3 and the QUIC Bet",
    "Why moving transport to UDP made the web faster on lossy mobile networks, and what it gave up.",
    "Systems & Networking",
  ],
  [
    "Transactions, Locks, and Isolation",
    "What actually happens when two transactions touch the same row at the same moment.",
    "Databases & Information Systems",
  ],
  [
    "The Security of ‘Small’ Features",
    "How password resets, invite links, and export buttons become the easiest way through the front door.",
    "Cybersecurity",
  ],
  [
    "Recommenders Without the Creepy",
    "Balancing relevance and privacy when personalisation depends on behavioural data.",
    "Data Science & AI",
  ],
  [
    "Forms People Can Finish",
    "Labels, validation timing, and error recovery that lower the effort of typing on a small screen.",
    "HCI & UX",
  ],
  [
    "On-Call Without Burnout",
    "Rotations, runbooks, and alert thresholds that let people sleep while still catching real incidents.",
    "Cloud & DevOps",
  ],
  [
    "Dependency Updates as a Habit",
    "Small frequent upgrades, lockfiles, and automated checks that reduce the pain of a big catch-up.",
    "Software Engineering",
  ],
  [
    "Consistent Hashing, Explained Slowly",
    "Why adding a server does not have to reshuffle every key, and how a ring makes distribution stable.",
    "Computer Science",
  ],
  [
    "Views, Materialized and Otherwise",
    "When to let the database precompute an answer, and how stale a cached view is allowed to be.",
    "Databases & Information Systems",
  ],
  [
    "Threat Modeling a Mobile App",
    "Looking past the server to local storage, deep links, and the phone that might be rooted.",
    "Cybersecurity",
  ],
  [
    "Human-in-the-Loop AI",
    "Designing moments where a person can review, correct, or refuse an automated decision.",
    "Data Science & AI",
  ],
  [
    "Research Is Part of Design",
    "Five quick conversations that reveal more than a week of guessing what users need.",
    "HCI & UX",
  ],
  [
    "Serverless Trade-offs",
    "Cold starts, execution limits, and whether paying per request matches your traffic shape.",
    "Cloud & DevOps",
  ],
  [
    "Technical Debt Is a Promise",
    "Tracking shortcuts with an owner and a trigger: what was deferred, and what forces repayment.",
    "Software Engineering",
  ],
  [
    "Reading a Packet Capture",
    "A first look at Wireshark: filtering noise and following one request across the network.",
    "Systems & Networking",
  ],
];

function toTopics(sprintId: string, seeds: readonly TopicSeed[]): Topic[] {
  return seeds.map(([title, description, discipline], index) => ({
    id: `${sprintId}-topic-${index + 1}`,
    title,
    description,
    discipline,
  }));
}

function buildPresenterOrder(offset: number): Presenter[] {
  const base = PRESENTERS.map(
    (_, index) => PRESENTERS[(index + offset) % PRESENTERS.length],
  );
  const repeats = base.filter((_, index) => index % 2 === 0).slice(0, 10);
  return [...base, ...repeats];
}

interface DemoSprintInput {
  id: string;
  name: string;
  startDate: string;
  topics: readonly TopicSeed[];
  presenterOffset: number;
  archived?: boolean;
  completedBefore?: string;
}

function buildDemoSprint(input: DemoSprintInput): Sprint {
  const topics = toTopics(input.id, input.topics);
  const dates = buildWeekdayDates(input.startDate, topics.length);
  const presenters = buildPresenterOrder(input.presenterOffset);
  const slots: Slot[] = topics.map((topic, index) => {
    const date = dates[index];
    return {
      id: `${input.id}-slot-${index + 1}`,
      sprintName: input.name,
      date,
      completed:
        input.archived === true ||
        (input.completedBefore !== undefined && date < input.completedBefore),
      topic,
      presenter: presenters[index],
    };
  });

  return {
    id: input.id,
    name: input.name,
    status: input.archived === true ? "archived" : "published",
    startDate: dates[0],
    endDate: dates[dates.length - 1],
    slotCount: slots.length,
    slots,
  };
}

function buildDemoSprints(today: string): Sprint[] {
  return [
    buildDemoSprint({
      id: "sprint-1",
      name: "Sprint 1",
      startDate: "2026-01-12",
      topics: SPRINT_ONE_TOPICS,
      presenterOffset: 0,
      archived: true,
    }),
    buildDemoSprint({
      id: "sprint-2",
      name: "Sprint 2",
      startDate: "2026-02-23",
      topics: SPRINT_TWO_TOPICS,
      presenterOffset: 7,
      completedBefore: today,
    }),
    buildDemoSprint({
      id: "sprint-3",
      name: "Sprint 3",
      startDate: "2026-04-06",
      topics: SPRINT_THREE_TOPICS,
      presenterOffset: 13,
    }),
  ];
}

/** Builds the showcase schedule: Sprint 2 mid-flight on a revealed week with Sprint 3 up next. */
export function getDemoSchedule(today = DEMO_TODAY): PublicSchedule {
  return selectSchedule(
    buildDemoSprints(today),
    DEMO_COURSE_TITLE,
    DEMO_TIMEZONE,
    today,
  );
}

/** Builds a preview state where every current-sprint slot is complete but not yet archived. */
export function getDemoCompleteSchedule(): PublicSchedule {
  const base = getDemoSchedule();
  const current = base.current;
  if (!current) {
    return base;
  }
  const finished: Sprint = {
    ...current,
    slots: current.slots.map((slot) => ({ ...slot, completed: true })),
  };
  const sprints = [
    finished,
    ...base.archive,
    ...(base.upNext ? [base.upNext] : []),
  ];
  return selectSchedule(sprints, DEMO_COURSE_TITLE, DEMO_TIMEZONE, DEMO_TODAY);
}

/** Returns archived demo sprints newest first. */
export function getDemoArchivedSprints(): Sprint[] {
  return getDemoSchedule().archive;
}

/** Looks up one archived demo sprint for archive detail pages. */
export function getDemoArchivedSprint(sprintId: string): Sprint | undefined {
  return getDemoArchivedSprints().find((sprint) => sprint.id === sprintId);
}

/** Builds the empty public state used when no sprint has been published. */
export function getEmptyDemoSchedule(): PublicSchedule {
  return selectSchedule([], DEMO_COURSE_TITLE, DEMO_TIMEZONE, DEMO_TODAY);
}
