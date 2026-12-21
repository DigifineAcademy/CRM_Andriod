/**
 * Seed: organizations, branches, courses, WhatsApp templates and one login per role.
 * Safe to run more than once. The test logins (@digifine.test) are only created in an empty database
 * (a new test or development setup) or when SEED_TEST_USERS=yes, so updating a live server never adds them.
 */
import bcrypt from "bcryptjs";
import { prisma } from "../src/db.js";
import { CENTRES, DEFAULT_TEMPLATES } from "../src/lib/templates.js";
import { DEFAULT_ACCESS, defaultPermissions } from "../src/lib/access.js";

const PASSWORD = process.env.SEED_PASSWORD ?? "Digifine@2026";

/** Programs by group. "General enquiry" names are for leads and website forms, not offered at registration. */
const COURSES: [string, string][] = [
  ["Ai Powered Digital Marketing Post Graduate Program", "Digital Marketing"],
  ["Ai Powered Digital Marketing Master Program", "Digital Marketing"],
  ["Digital Marketing Graduate Program", "Digital Marketing"],
  ["Digital Marketing Advance Executive Program", "Digital Marketing"],
  ["Digifine Digital Marketing Corporate Simulation Program", "Digital Marketing"],
  ["MBA Level Ai Powered Marketing & Analytics Program", "Digital Marketing"],
  ["Graphic Design Graduate Program", "Graphic Design"],
  ["Graphic Design Master's Program", "Graphic Design"],
  ["Video Editing Master's Program", "Graphic Design"],
  ["Digifine Graphic Design Corporate Simulation Program", "Graphic Design"],
  ["Multi-Media Program in Graphic Design", "Graphic Design"],
  ["Graphic Design with Ai Animation Program", "Graphic Design"],
  ["UI/UX Designing Graduate Program", "UI/UX"],
  ["Data Science with Ai", "IT Programs"],
  ["Data Science", "IT Programs"],
  ["Data Analytics", "IT Programs"],
  ["Data Science, Machine Learning Program & Ai", "IT Programs"],
  ["Data Science & Machine Learning Program", "IT Programs"],
  ["Full Stack Development", "IT Programs"],
  ["Full Stack Development with Python", "IT Programs"],
  ["Digifine Full Stack Development Corporate Simulation Program", "IT Programs"],
  ["Digifine Data Science, Machine Learning & Ai Corporate Simulation Program", "IT Programs"],
  ["Digifine Data Analytics with Gen Ai Corporate Simulation Program", "IT Programs"],
  ["Digital Marketing", "General enquiry"],
  ["Graphic Design", "General enquiry"],
  ["Video Editing", "General enquiry"],
  ["Machine Learning and AI", "General enquiry"],
  ["Data Science, Machine Learning and AI", "General enquiry"],
];

const ORGS = [
  { code: "MUM-NM", name: "Digifine Mumbai + Navi Mumbai (Vashi)", branches: ["Mumbai", "Vashi"] },
  { code: "HYD", name: "Digifine Hyderabad", branches: ["Hyderabad"] },
];

async function main() {
  const hash = await bcrypt.hash(PASSWORD, 10);
  const orgIds: Record<string, string> = {};
  for (const o of ORGS) {
    const org = await prisma.organization.upsert({ where: { code: o.code }, create: { code: o.code, name: o.name }, update: { name: o.name } });
    orgIds[o.code] = org.id;
    for (const b of o.branches) {
      const exists = await prisma.branch.findFirst({ where: { organizationId: org.id, name: b } });
      if (!exists) await prisma.branch.create({ data: { organizationId: org.id, name: b, ...CENTRES[b] } });
    }
    for (const [name, group] of COURSES) {
      await prisma.course.upsert({
        where: { organizationId_name: { organizationId: org.id, name } },
        create: { organizationId: org.id, name, group }, update: { group },
      });
    }
    for (const { group: _, ...t } of DEFAULT_TEMPLATES) {
      await prisma.template.upsert({
        where: { organizationId_key: { organizationId: org.id, key: t.key } },
        create: { organizationId: org.id, ...t }, update: {},
      });
    }
  }

  const user = async (email: string, name: string, role: any, orgs: string[], managerId?: string) => {
    const accessLevel = DEFAULT_ACCESS[role as keyof typeof DEFAULT_ACCESS];
    const u = await prisma.user.upsert({
      where: { email }, create: { email, name, role, accessLevel, passwordHash: hash, managerId, ...defaultPermissions(role as any) }, update: { name, role, managerId },
    });
    for (const code of orgs) {
      await prisma.userOrganization.upsert({
        where: { userId_organizationId: { userId: u.id, organizationId: orgIds[code] } },
        create: { userId: u.id, organizationId: orgIds[code] }, update: {},
      });
    }
    return u;
  };

  const anyUser = await prisma.user.findFirst({ select: { id: true } });
  if (anyUser && process.env.SEED_TEST_USERS !== "yes") {
    console.log("Seeded organizations, branches, courses and templates. Test logins skipped: this database already has users.");
    return;
  }

  const founder = await user("founder@digifine.test", "Founder", "SUPER_ADMIN", ["MUM-NM", "HYD"]);
  const cso = await user("cso@digifine.test", "CSO", "ADMIN", ["MUM-NM", "HYD"], founder.id);
  const mgr = await user("manager.mumbai@digifine.test", "Mumbai Manager", "SALES_MANAGER", ["MUM-NM"], cso.id);
  const lead = await user("lead.mumbai@digifine.test", "Mumbai Team Lead", "SALES_LEAD", ["MUM-NM"], mgr.id);
  await user("exec1.mumbai@digifine.test", "Asha (Counsellor)", "SALES_EXECUTIVE", ["MUM-NM"], lead.id);
  await user("exec2.mumbai@digifine.test", "Rahul (Counsellor)", "SALES_EXECUTIVE", ["MUM-NM"], lead.id);
  await user("intern.mumbai@digifine.test", "Sneha (Intern)", "SALES_INTERN", ["MUM-NM"], lead.id);
  const hmgr = await user("manager.hyd@digifine.test", "Hyderabad Manager", "SALES_MANAGER", ["HYD"], cso.id);
  await user("exec1.hyd@digifine.test", "Kiran (Counsellor)", "SALES_EXECUTIVE", ["HYD"], hmgr.id);

  console.log(`Seeded. Test logins use password: ${PASSWORD}`);
}

main().finally(() => prisma.$disconnect());
