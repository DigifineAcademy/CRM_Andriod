import "dotenv/config";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const config = {
  databaseUrl: required("DATABASE_URL"),
  jwtSecret: required("JWT_SECRET"),
  leadApiKey: required("LEAD_API_KEY"),
  port: Number(process.env.PORT ?? 4000),
  // Speed-to-lead: first call is due this many minutes after a lead arrives
  firstCallSlaMinutes: Number(process.env.FIRST_CALL_SLA_MINUTES ?? 5),
  // Reassign an untouched new lead after this many minutes (working hours only)
  reassignAfterMinutes: Number(process.env.REASSIGN_AFTER_MINUTES ?? 15),
  ownerLockDays: Number(process.env.OWNER_LOCK_DAYS ?? 30),
  runJobs: process.env.RUN_JOBS !== "false",
  // A signed-in device is signed out after this many hours without activity
  idleSignOutHours: Number(process.env.IDLE_SIGN_OUT_HOURS ?? 24),
};

/** Outgoing email (Google Workspace mailbox, e.g. crm@adbizit.com, with an App Password). Read on each use. */
export function mailConfig() {
  const user = process.env.SMTP_USER ?? "";
  return {
    host: process.env.SMTP_HOST ?? "smtp.gmail.com",
    port: Number(process.env.SMTP_PORT ?? 465),
    user,
    pass: (process.env.SMTP_PASS ?? "").replace(/\s+/g, ""), // Google shows App Passwords in groups of four
    from: process.env.MAIL_FROM ?? (user ? `Digifine Academy <${user}>` : ""),
    configured: !!(user && process.env.SMTP_PASS),
  };
}

/**
 * Email code at sign-in. LOGIN_CODE=on|off; when not set, it is on as soon as email is configured.
 */
export function loginCodeRequired() {
  const v = (process.env.LOGIN_CODE ?? "").toLowerCase();
  if (v === "on" || v === "true") return true;
  if (v === "off" || v === "false") return false;
  return mailConfig().configured;
}

/**
 * New leads from the website, ads and imports are left unassigned for the founder, CSO and CFO to assign.
 * AUTO_ASSIGN_LEADS=on brings back automatic routing to the least-busy counsellor.
 */
export const autoAssignLeads = () => (process.env.AUTO_ASSIGN_LEADS ?? "").toLowerCase() === "on";
