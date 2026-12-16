/**
 * Set a person's password from the server (when nobody can sign in to change it in the app).
 *   npx tsx scripts/set-password.ts <email> <new password>
 * Finds the person even if the stored address differs in letter case or has stray spaces or hidden
 * characters, cleans the stored address, re-activates the account, and ends their open sessions.
 */
import bcrypt from "bcryptjs";
import { prisma } from "../src/db.js";

const [emailArg, password] = process.argv.slice(2);
const clean = (s: string) => s.normalize("NFKC").replace(/[\s​-‍﻿]/g, "").toLowerCase();

async function main() {
  if (!emailArg || !password) {
    console.log("Use: npx tsx scripts/set-password.ts <email> <new password>");
    process.exitCode = 1; return;
  }
  if (password.length < 8) { console.log("The password must be at least 8 characters."); process.exitCode = 1; return; }
  const want = clean(emailArg);
  const users = await prisma.user.findMany({ select: { id: true, email: true, name: true, role: true } });
  const matches = users.filter((u) => clean(u.email) === want);
  if (matches.length !== 1) {
    console.log(matches.length ? "More than one person matches that email:" : `No one has the email ${want}. People on this server:`);
    for (const u of matches.length ? matches : users) console.log(`  ${JSON.stringify(u.email)}  ${u.role}  ${u.name}`);
    process.exitCode = 1; return;
  }
  const u = matches[0];
  if (u.email !== want) console.log(`Stored email was ${JSON.stringify(u.email)}; cleaned to ${JSON.stringify(want)}.`);
  await prisma.user.update({ where: { id: u.id }, data: { email: want, passwordHash: await bcrypt.hash(password, 10), active: true, deletedAt: null } });
  await prisma.loginSession.updateMany({ where: { userId: u.id, endedAt: null }, data: { endedAt: new Date(), endReason: "password_reset" } });
  await prisma.auditLog.create({ data: { userId: u.id, action: "password_reset", entity: "user", entityId: u.id, summary: "Password set on the server" } });
  console.log(`Done. ${u.name} can now sign in as ${want} with the new password.`);
}
main().catch((e) => { console.error(e?.message ?? e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
