/**
 * prisma/seed.ts
 *
 * Populates the database with deterministic development fixtures.
 * All timestamps are fixed — no Date.now() or Math.random() to keep
 * seeding idempotent and test-friendly.
 *
 * Run:  npx prisma db seed
 */

import { PrismaClient, PrState, ReviewState, SyncStatus, SyncTrigger, Role } from "../src/generated/prisma/client";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import argon2 from "argon2";

const pool = new Pool({ connectionString: process.env["DATABASE_URL"] });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

// ---------------------------------------------------------------------------
// Fixed reference dates  (2025-01-01 baseline, offsets in days)
// ---------------------------------------------------------------------------
function daysAgo(days: number): Date {
  const d = new Date("2025-06-01T12:00:00Z");
  d.setUTCDate(d.getUTCDate() - days);
  return d;
}

async function main(): Promise<void> {
  console.log("🌱  Seeding development fixtures…");

  // ── Admin user ─────────────────────────────────────────────────────────────
  const hashedPassword = await argon2.hash("devpulse-admin");

  await prisma.user.upsert({
    where: { email: "admin@devpulse.local" },
    update: {},
    create: {
      email: "admin@devpulse.local",
      name: "DevPulse Admin",
      hashedPassword,
      role: Role.ADMIN,
    },
  });

  await prisma.user.upsert({
    where: { email: "viewer@devpulse.local" },
    update: {},
    create: {
      email: "viewer@devpulse.local",
      name: "DevPulse Viewer",
      hashedPassword: await argon2.hash("devpulse-viewer"),
      role: Role.VIEWER,
    },
  });

  // ── Organisation ───────────────────────────────────────────────────────────
  const org = await prisma.organization.upsert({
    where: { githubId: 1000001 },
    update: {},
    create: {
      githubId: 1000001,
      login: "acme-corp",
      name: "Acme Corporation",
      avatarUrl: "https://avatars.githubusercontent.com/u/1000001",
    },
  });

  // ── Repositories ───────────────────────────────────────────────────────────
  const repoAlpha = await prisma.repository.upsert({
    where: { githubId: 2000001 },
    update: {},
    create: {
      githubId: 2000001,
      orgId: org.id,
      name: "alpha",
      fullName: "acme-corp/alpha",
      defaultBranch: "main",
      isPrivate: false,
      githubCreatedAt: new Date("2024-01-15T10:00:00Z"),
      pushedAt: daysAgo(1),
    },
  });

  const repoBeta = await prisma.repository.upsert({
    where: { githubId: 2000002 },
    update: {},
    create: {
      githubId: 2000002,
      orgId: org.id,
      name: "beta",
      fullName: "acme-corp/beta",
      defaultBranch: "main",
      isPrivate: true,
      githubCreatedAt: new Date("2024-03-20T08:00:00Z"),
      pushedAt: daysAgo(2),
    },
  });

  // ── Contributors ───────────────────────────────────────────────────────────
  const alice = await prisma.contributor.upsert({
    where: { githubId: 3000001 },
    update: {},
    create: {
      githubId: 3000001,
      login: "alice",
      name: "Alice Smith",
      email: "alice@acme-corp.com",
      avatarUrl: "https://avatars.githubusercontent.com/u/3000001",
    },
  });

  const bob = await prisma.contributor.upsert({
    where: { githubId: 3000002 },
    update: {},
    create: {
      githubId: 3000002,
      login: "bob",
      name: "Bob Jones",
      email: "bob@acme-corp.com",
      avatarUrl: "https://avatars.githubusercontent.com/u/3000002",
    },
  });

  // Email-only contributor — no GitHub account linked
  const emailOnly = await prisma.contributor.upsert({
    where: { id: "email-only-contributor" },
    update: {},
    create: {
      id: "email-only-contributor",
      githubId: null,
      login: null,
      name: "Carol External",
      email: "carol@external.com",
      avatarUrl: null,
    },
  });

  // ── Commits — acme-corp/alpha (10 commits) ─────────────────────────────────
  const alphaCommits = [
    { sha: "aaa0001", authorId: alice.id, daysBack: 30, msg: "feat: initialise project", add: 120, del: 0 },
    { sha: "aaa0002", authorId: bob.id,   daysBack: 28, msg: "chore: add ESLint config",  add: 45,  del: 2 },
    { sha: "aaa0003", authorId: alice.id, daysBack: 25, msg: "feat: add user model",      add: 88,  del: 0 },
    { sha: "aaa0004", authorId: alice.id, daysBack: 22, msg: "fix: correct email unique constraint", add: 3, del: 3 },
    { sha: "aaa0005", authorId: bob.id,   daysBack: 20, msg: "feat: add repository model", add: 95, del: 0 },
    { sha: "aaa0006", authorId: emailOnly.id, daysBack: 18, msg: "docs: update README",   add: 30,  del: 10 },
    { sha: "aaa0007", authorId: alice.id, daysBack: 15, msg: "feat: add commit ingestion", add: 200, del: 0 },
    { sha: "aaa0008", authorId: bob.id,   daysBack: 12, msg: "refactor: extract fetcher", add: 55,  del: 80 },
    { sha: "aaa0009", authorId: alice.id, daysBack: 8,  msg: "test: add unit tests",      add: 140, del: 0 },
    { sha: "aaa0010", authorId: bob.id,   daysBack: 3,  msg: "chore: bump dependencies",  add: 15,  del: 15 },
  ] as const;

  for (const c of alphaCommits) {
    await prisma.commit.upsert({
      where: { repoId_sha: { repoId: repoAlpha.id, sha: c.sha } },
      update: {},
      create: {
        sha: c.sha,
        repoId: repoAlpha.id,
        authorId: c.authorId,
        authoredAt: daysAgo(c.daysBack),
        committedAt: daysAgo(c.daysBack),
        message: c.msg,
        additions: c.add,
        deletions: c.del,
      },
    });
  }

  // ── Commits — acme-corp/beta (10 commits) ──────────────────────────────────
  const betaCommits = [
    { sha: "bbb0001", authorId: bob.id,   daysBack: 29, msg: "feat: scaffold beta service", add: 180, del: 0 },
    { sha: "bbb0002", authorId: alice.id, daysBack: 27, msg: "feat: add API client",        add: 95,  del: 0 },
    { sha: "bbb0003", authorId: bob.id,   daysBack: 24, msg: "fix: handle null responses",  add: 12,  del: 4 },
    { sha: "bbb0004", authorId: alice.id, daysBack: 21, msg: "feat: add caching layer",     add: 110, del: 5 },
    { sha: "bbb0005", authorId: bob.id,   daysBack: 19, msg: "chore: add docker config",    add: 40,  del: 0 },
    { sha: "bbb0006", authorId: emailOnly.id, daysBack: 16, msg: "fix: typo in config",    add: 2,   del: 2 },
    { sha: "bbb0007", authorId: alice.id, daysBack: 13, msg: "feat: metrics endpoint",      add: 160, del: 0 },
    { sha: "bbb0008", authorId: bob.id,   daysBack: 10, msg: "test: integration tests",     add: 220, del: 0 },
    { sha: "bbb0009", authorId: alice.id, daysBack: 6,  msg: "refactor: simplify handlers", add: 30,  del: 75 },
    { sha: "bbb0010", authorId: bob.id,   daysBack: 2,  msg: "chore: update lock file",     add: 5,   del: 5 },
  ] as const;

  for (const c of betaCommits) {
    await prisma.commit.upsert({
      where: { repoId_sha: { repoId: repoBeta.id, sha: c.sha } },
      update: {},
      create: {
        sha: c.sha,
        repoId: repoBeta.id,
        authorId: c.authorId,
        authoredAt: daysAgo(c.daysBack),
        committedAt: daysAgo(c.daysBack),
        message: c.msg,
        additions: c.add,
        deletions: c.del,
      },
    });
  }

  // ── Pull requests — acme-corp/alpha (5 PRs) ────────────────────────────────
  const alphaPrs = [
    {
      githubId: 4000001, number: 1, authorId: alice.id, title: "feat: add user model",
      state: PrState.MERGED, createdAt: daysAgo(26), mergedAt: daysAgo(24), closedAt: daysAgo(24),
      add: 88, del: 0, files: 3,
    },
    {
      githubId: 4000002, number: 2, authorId: bob.id, title: "feat: add repository model",
      state: PrState.MERGED, createdAt: daysAgo(21), mergedAt: daysAgo(19), closedAt: daysAgo(19),
      add: 95, del: 0, files: 4,
    },
    {
      githubId: 4000003, number: 3, authorId: alice.id, title: "feat: add commit ingestion",
      state: PrState.MERGED, createdAt: daysAgo(16), mergedAt: daysAgo(14), closedAt: daysAgo(14),
      add: 200, del: 0, files: 6,
    },
    {
      githubId: 4000004, number: 4, authorId: bob.id, title: "refactor: extract fetcher",
      state: PrState.MERGED, createdAt: daysAgo(13), mergedAt: daysAgo(11), closedAt: daysAgo(11),
      add: 55, del: 80, files: 5,
    },
    {
      githubId: 4000005, number: 5, authorId: alice.id, title: "test: add unit tests",
      state: PrState.OPEN, createdAt: daysAgo(4), mergedAt: null, closedAt: null,
      add: 140, del: 0, files: 8,
    },
  ] as const;

  const alphaPrRecords: { id: string }[] = [];
  for (const pr of alphaPrs) {
    const record = await prisma.pullRequest.upsert({
      where: { githubId: pr.githubId },
      update: {},
      create: {
        githubId: pr.githubId,
        repoId: repoAlpha.id,
        number: pr.number,
        authorId: pr.authorId,
        title: pr.title,
        state: pr.state,
        createdAt: pr.createdAt,
        mergedAt: pr.mergedAt ?? undefined,
        closedAt: pr.closedAt ?? undefined,
        additions: pr.add,
        deletions: pr.del,
        changedFiles: pr.files,
      },
    });
    alphaPrRecords.push(record);
  }

  // ── Pull requests — acme-corp/beta (5 PRs) ─────────────────────────────────
  const betaPrs = [
    {
      githubId: 4000006, number: 1, authorId: bob.id, title: "feat: scaffold beta service",
      state: PrState.MERGED, createdAt: daysAgo(28), mergedAt: daysAgo(26), closedAt: daysAgo(26),
      add: 180, del: 0, files: 7,
    },
    {
      githubId: 4000007, number: 2, authorId: alice.id, title: "feat: add API client",
      state: PrState.MERGED, createdAt: daysAgo(24), mergedAt: daysAgo(22), closedAt: daysAgo(22),
      add: 95, del: 0, files: 4,
    },
    {
      githubId: 4000008, number: 3, authorId: bob.id, title: "feat: add caching layer",
      state: PrState.MERGED, createdAt: daysAgo(20), mergedAt: daysAgo(18), closedAt: daysAgo(18),
      add: 110, del: 5, files: 5,
    },
    {
      githubId: 4000009, number: 4, authorId: alice.id, title: "feat: metrics endpoint",
      state: PrState.CLOSED, createdAt: daysAgo(14), mergedAt: null, closedAt: daysAgo(12),
      add: 160, del: 0, files: 6,
    },
    {
      githubId: 4000010, number: 5, authorId: bob.id, title: "test: integration tests",
      state: PrState.OPEN, createdAt: daysAgo(5), mergedAt: null, closedAt: null,
      add: 220, del: 0, files: 9,
    },
  ] as const;

  const betaPrRecords: { id: string }[] = [];
  for (const pr of betaPrs) {
    const record = await prisma.pullRequest.upsert({
      where: { githubId: pr.githubId },
      update: {},
      create: {
        githubId: pr.githubId,
        repoId: repoBeta.id,
        number: pr.number,
        authorId: pr.authorId,
        title: pr.title,
        state: pr.state,
        createdAt: pr.createdAt,
        mergedAt: pr.mergedAt ?? undefined,
        closedAt: pr.closedAt ?? undefined,
        additions: pr.add,
        deletions: pr.del,
        changedFiles: pr.files,
      },
    });
    betaPrRecords.push(record);
  }

  // ── Reviews (5 reviews across both repos) ──────────────────────────────────
  const reviews = [
    // alpha PR #1 — bob approves alice's PR
    {
      githubId: 5000001,
      pullRequestId: alphaPrRecords[0]!.id,
      reviewerId: bob.id,
      state: ReviewState.APPROVED,
      submittedAt: daysAgo(25),
    },
    // alpha PR #2 — alice requests changes, then approves
    {
      githubId: 5000002,
      pullRequestId: alphaPrRecords[1]!.id,
      reviewerId: alice.id,
      state: ReviewState.CHANGES_REQUESTED,
      submittedAt: daysAgo(20),
    },
    // alpha PR #3 — bob approves
    {
      githubId: 5000003,
      pullRequestId: alphaPrRecords[2]!.id,
      reviewerId: bob.id,
      state: ReviewState.APPROVED,
      submittedAt: daysAgo(15),
    },
    // beta PR #1 — alice approves bob's PR
    {
      githubId: 5000004,
      pullRequestId: betaPrRecords[0]!.id,
      reviewerId: alice.id,
      state: ReviewState.APPROVED,
      submittedAt: daysAgo(27),
    },
    // beta PR #3 — bob leaves a comment
    {
      githubId: 5000005,
      pullRequestId: betaPrRecords[2]!.id,
      reviewerId: bob.id,
      state: ReviewState.COMMENTED,
      submittedAt: daysAgo(19),
    },
  ];

  for (const review of reviews) {
    await prisma.review.upsert({
      where: { githubId: review.githubId },
      update: {},
      create: review,
    });
  }

  // ── SyncRun audit entry ────────────────────────────────────────────────────
  await prisma.syncRun.create({
    data: {
      status: SyncStatus.SUCCESS,
      trigger: SyncTrigger.MANUAL,
      startedAt: daysAgo(1),
      finishedAt: new Date(daysAgo(1).getTime() + 12_000),
      reposSynced: 2,
      commitsIngested: 20,
      prsIngested: 10,
    },
  });

  console.log("✅  Seed complete.");
  console.log("   Users:        admin@devpulse.local / devpulse-admin");
  console.log("                 viewer@devpulse.local / devpulse-viewer");
  console.log("   Org:          acme-corp (2 repos, 3 contributors)");
  console.log("   Commits:      20 (10 per repo)");
  console.log("   Pull requests: 10 (5 per repo)");
  console.log("   Reviews:      5");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => {
    void prisma.$disconnect();
  });
