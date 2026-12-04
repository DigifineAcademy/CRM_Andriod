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
};
