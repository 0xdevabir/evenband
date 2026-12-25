import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const now = () => new Date().toISOString();
const createdAt = () => text("created_at").notNull().$defaultFn(now);

export const users = sqliteTable("users", {
  id: id(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
  /** Demo accounts only: when the whole workspace is deleted. */
  expiresAt: text("expires_at"),
  createdAt: createdAt(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    /** SHA-256 of the cookie token. The token itself is never stored. */
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: text("expires_at").notNull(),
  },
  (t) => [index("sessions_user").on(t.userId)],
);

export const loginAttempts = sqliteTable(
  "login_attempts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    emailHash: text("email_hash").notNull(),
    at: text("at").notNull(),
  },
  (t) => [index("login_attempts_email").on(t.emailHash, t.at)],
);

export const companies = sqliteTable(
  "companies",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    country: text("country").notNull(),
    headcount: integer("headcount").notNull(),
    settings: text("settings", { mode: "json" }).$type<unknown>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("companies_user").on(t.userId)],
);

export const datasets = sqliteTable(
  "datasets",
  {
    id: id(),
    companyId: text("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    currency: text("currency").notNull(),
    periodStart: text("period_start").notNull(),
    periodEnd: text("period_end").notNull(),
    categorySource: text("category_source", { enum: ["file", "scored"] }).notNull(),
    categoryNote: text("category_note"),
    isSample: integer("is_sample", { mode: "boolean" }).notNull().default(false),
    rowsTotal: integer("rows_total").notNull(),
    deleteRowsAfter: text("delete_rows_after").notNull(),
    rowsDeletedAt: text("rows_deleted_at"),
    createdAt: createdAt(),
  },
  (t) => [index("datasets_company").on(t.companyId)],
);

export const jobs = sqliteTable(
  "jobs",
  {
    id: id(),
    datasetId: text("dataset_id").notNull().references(() => datasets.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    skills: integer("skills"),
    effort: integer("effort"),
    responsibility: integer("responsibility"),
    conditions: integer("conditions"),
    overrideBand: integer("override_band"),
    overrideReason: text("override_reason"),
  },
  (t) => [uniqueIndex("jobs_title").on(t.datasetId, t.title)],
);

/** Money is in cents, hours in hundredths. The paid hours H are worked out on read. */
export const workers = sqliteTable(
  "workers",
  {
    id: id(),
    datasetId: text("dataset_id").notNull().references(() => datasets.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    sex: text("sex", { enum: ["F", "M", "X"] }).notNull(),
    jobId: text("job_id").notNull().references(() => jobs.id, { onDelete: "cascade" }),
    categoryOverride: text("category_override"),
    baseCents: integer("base_cents").notNull(),
    varCents: integer("var_cents").notNull(),
    weeklyHoursH: integer("weekly_hours_h"),
    hoursGivenH: integer("hours_given_h"),
    unpaidH: integer("unpaid_h").notNull().default(0),
    overtimeH: integer("overtime_h").notNull().default(0),
    startDate: text("start_date"),
    endDate: text("end_date"),
    location: text("location"),
    performance: text("performance"),
  },
  (t) => [uniqueIndex("workers_code").on(t.datasetId, t.code), index("workers_job").on(t.jobId)],
);

export const flagReviews = sqliteTable(
  "flag_reviews",
  {
    id: id(),
    datasetId: text("dataset_id").notNull().references(() => datasets.id, { onDelete: "cascade" }),
    categoryKey: text("category_key").notNull(),
    factors: text("factors", { mode: "json" }).$type<string[]>().notNull(),
    reason: text("reason").notNull().default(""),
    repsView: text("reps_view", { enum: ["not_consulted", "agreed", "did_not_agree"] }),
    repsDate: text("reps_date"),
    readyAt: text("ready_at"),
    remedyNote: text("remedy_note"),
    remedyDue: text("remedy_due"),
    remediedAt: text("remedied_at"),
    remediedNote: text("remedied_note"),
  },
  (t) => [uniqueIndex("flag_reviews_category").on(t.datasetId, t.categoryKey)],
);

export const scenarios = sqliteTable(
  "scenarios",
  {
    id: id(),
    datasetId: text("dataset_id").notNull().references(() => datasets.id, { onDelete: "cascade" }),
    categoryKey: text("category_key").notNull(),
    name: text("name").notNull(),
    params: text("params", { mode: "json" }).$type<unknown>().notNull(),
    result: text("result", { mode: "json" }).$type<unknown>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("scenarios_category").on(t.datasetId, t.categoryKey)],
);

export const snapshots = sqliteTable(
  "snapshots",
  {
    id: id(),
    companyId: text("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    datasetId: text("dataset_id").references(() => datasets.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    /** Aggregates only. No worker codes and no single person's pay. */
    payload: text("payload", { mode: "json" }).$type<unknown>().notNull(),
    confirmedBy: text("confirmed_by"),
    confirmedAt: text("confirmed_at"),
    submittedOn: text("submitted_on"),
    createdAt: createdAt(),
  },
  (t) => [index("snapshots_company").on(t.companyId), index("snapshots_dataset").on(t.datasetId)],
);

export const infoRequests = sqliteTable(
  "info_requests",
  {
    id: id(),
    companyId: text("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    datasetId: text("dataset_id").references(() => datasets.id, { onDelete: "cascade" }),
    workerId: text("worker_id").references(() => workers.id, { onDelete: "set null" }),
    receivedOn: text("received_on").notNull(),
    dueOn: text("due_on").notNull(),
    channel: text("channel", { enum: ["worker", "representative", "equality_body"] }).notNull(),
    answeredOn: text("answered_on"),
    createdAt: createdAt(),
  },
  (t) => [index("info_requests_company").on(t.companyId), index("info_requests_worker").on(t.workerId)],
);

export const auditEvents = sqliteTable(
  "audit_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    companyId: text("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
    userId: text("user_id"),
    kind: text("kind").notNull(),
    detail: text("detail").notNull(),
    at: text("at").notNull().$defaultFn(now),
  },
  (t) => [index("audit_events_company").on(t.companyId, t.at)],
);
