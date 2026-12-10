/**
 * @jest-environment node
 */
import fs from "fs";
import path from "path";

describe("update-investments workflow contract", () => {
  const workflow = fs.readFileSync(
    path.join(process.cwd(), ".github", "workflows", "update-investments.yml"),
    "utf8"
  );

  it("runs the morning after each trading day, once the dataset has published", () => {
    // The dataset lands between 05:09 and 07:32 UTC. At 22:15 the evening run
    // on Monday 2026-09-14 fetched prices dated the Friday before.
    expect(workflow).toContain('cron: "30 8 * * 2-6"');
    expect(workflow).toContain("workflow_dispatch:");
  });

  it("runs the investments refresh command", () => {
    expect(workflow).toContain("run: npm run update:investments");
    expect(workflow).toContain("pip install -r scripts/requirements-investments.txt");
    expect(workflow).toContain("hashFiles('scripts/requirements-investments.txt')");
    const requirements = fs.readFileSync(
      path.join(process.cwd(), "scripts", "requirements-investments.txt"),
      "utf8"
    );
    expect(requirements).toMatch(/^defeatbeta-api==\d+\.\d+\.\d+$/m);
  });

  // The gate's rules are tested on fixtures in
  // scripts/ci/__tests__/verify-investments-snapshot.test.ts.
  it("rejects provider responses whose last market date is more than a week old", () => {
    expect(workflow).toContain('MAX_PRICE_AGE_DAYS: "7"');
  });

  it("reports a rotation that has fallen behind, after the commit", () => {
    // On 2026-09-29 PNC and USB were 74 days past their last full fetch and
    // nothing reported it. The check must not hold the snapshots back, so the
    // step that fails the run sits after the commit.
    expect(workflow).toContain("steps.verify_freshness.outputs.rotation_overdue");
    const commitStep = workflow.indexOf(
      "name: Commit and push refreshed investments data"
    );
    const rotationStep = workflow.indexOf(
      "name: Fail the run when the rotation is behind"
    );
    expect(commitStep).toBeGreaterThan(-1);
    expect(rotationStep).toBeGreaterThan(commitStep);
  });

  it("commits only deployable snapshots, not raw provider responses", () => {
    expect(workflow).toContain("bash scripts/ci/commit-and-push-snapshot.sh");
    expect(workflow).toContain("public/data/investments");
    expect(workflow).not.toContain("data/investments-raw");
  });

  it("keeps stale symbols on their prior snapshot timestamps", () => {
    const builder = fs.readFileSync(
      path.join(process.cwd(), "scripts", "buildInvestmentsSnapshots.ts"),
      "utf8"
    );

    expect(builder).toContain("staleSymbols.has");
    expect(builder).toContain("keeping the existing snapshot and freshness metadata");
  });
});
