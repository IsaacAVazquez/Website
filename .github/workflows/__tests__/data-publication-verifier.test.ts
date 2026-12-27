/**
 * @jest-environment node
 */
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import { promisify } from "node:util";
import path from "node:path";

interface LedgerPayload {
  revision: string;
  publicationRevision: string | null;
  deploymentCommit: string | null;
}

type Reply = { body: string; status?: number; headers?: Record<string, string> } | { error: string };
const ledger = (data: LedgerPayload): Reply => ({ body: JSON.stringify(data) });

// Run the real CLI, including its exit status, polling and git comparisons. Only
// the endpoint is simulated, so the suite needs no network access or open port.
function runVerifier(expectedRevision: string, expectedCommit: string, ...replies: Reply[]) {
  return promisify(execFile)(
    process.execPath,
    [
      "--import", path.join(__dirname, "fixtures/ledger-fetch.mjs"),
      path.resolve("scripts/ci/ensure-production-data-ledger.mjs"),
      expectedRevision, "https://publication.test/ledger", expectedCommit,
    ],
    {
      env: {
        ...process.env,
        TEST_LEDGER_REPLIES: JSON.stringify(replies),
        DATA_LEDGER_POLL_ATTEMPTS: "2",
        DATA_LEDGER_POLL_INTERVAL_MS: "1",
        DATA_LEDGER_REQUEST_TIMEOUT_MS: "2000",
      },
      timeout: 10_000,
    }
  );
}

describe("production data publication verifier", () => {
  const expectedRevision = "a".repeat(64);
  const headCommit = execFileSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf8",
  }).trim();

  const current = ledger({
    revision: "b".repeat(64),
    publicationRevision: expectedRevision,
    deploymentCommit: null,
  });
  const stale = ledger({
    revision: "b".repeat(64),
    publicationRevision: "c".repeat(64),
    deploymentCommit: null,
  });

  it("ignores mutable runtime heartbeat state when committed data matches", async () => {
    const result = await runVerifier(expectedRevision, headCommit, current);
    expect(result.stdout).toContain("already serves the expected committed data revision");
  });

  it("accepts a newer main deployment that contains the expected commit", async () => {
    const expectedAncestor = execFileSync("git", ["rev-parse", "HEAD^"], { encoding: "utf8" }).trim();
    const newer = ledger({
      revision: "b".repeat(64),
      publicationRevision: "c".repeat(64),
      deploymentCommit: headCommit,
    });
    const result = await runVerifier(expectedRevision, expectedAncestor, newer);
    expect(result.stdout).toContain("expected newer deployment commit");
  });

  it("polls until the published deploy serves the committed data", async () => {
    const published = ledger({
      revision: "d".repeat(64),
      publicationRevision: expectedRevision,
      deploymentCommit: headCommit,
    });
    const result = await runVerifier(expectedRevision, headCommit, stale, published);
    expect(result.stdout).toContain("Deploy already published. Confirming ledger");
    expect(result.stdout).toContain("Production serves the expected committed data revision");
  });

  it("accepts the exact deployment commit when the publication revision is missing", async () => {
    const deployed = ledger({
      revision: "b".repeat(64),
      publicationRevision: null,
      deploymentCommit: headCommit,
    });
    const result = await runVerifier(expectedRevision, headCommit, deployed);
    expect(result.stdout).toContain("already serves the expected deployment commit");
  });

  it("keeps polling when the ledger read is unreachable", async () => {
    await expect(runVerifier(expectedRevision, headCommit, { error: "connection reset" }))
      .rejects.toMatchObject({
        code: 1,
        stdout: expect.stringMatching(/connection reset[\s\S]*Attempt 2\/2: HTTP 0/),
        stderr: expect.stringContaining("Production did not serve data ledger"),
      });
  });

  it("recovers from a temporary HTTP error and malformed JSON on successive reads", async () => {
    const result = await runVerifier(expectedRevision, headCommit,
      { status: 503, body: "busy" }, { body: "<html>" }, current);
    expect(result.stdout).toContain("unparseable JSON");
    expect(result.stdout).toContain("Production serves the expected committed data revision");
  });

  it("rejects a matching aggregate revision when the publication and deployment do not match", async () => {
    const wrong = ledger({
      revision: expectedRevision,
      publicationRevision: "c".repeat(64),
      deploymentCommit: "malformed",
    });
    await expect(runVerifier(expectedRevision, headCommit, wrong)).rejects.toMatchObject({
      code: 1,
      stdout: expect.stringContaining("Attempt 2/2: HTTP 200"),
      stderr: expect.stringContaining("Production did not serve data ledger"),
    });
  });

  it("is called with the revision, the endpoint, and the commit, in that order", () => {
    // The arguments are positional. A fourth one, or an empty one left in the
    // middle, would shift the commit out of place and skip the commit match.
    const workflow = fs.readFileSync(
      path.join(process.cwd(), ".github", "workflows", "publish-data.yml"),
      "utf8"
    );
    expect(workflow).toContain(
      'node scripts/ci/ensure-production-data-ledger.mjs \\\n            "$EXPECTED_REVISION" "$revision_url" "$EXPECTED_COMMIT"\n'
    );
  });

  it("names the layer that rejected the check and stops polling immediately", async () => {
    // Incident #500 was a Cloudflare challenge, and the error said only HTTP 403.
    const challenge = {
      status: 403,
      headers: { Server: "cloudflare", "cf-mitigated": "challenge" },
      body: "<title>Just a moment...</title>",
    };
    await expect(runVerifier(expectedRevision, headCommit, challenge, current)).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("HTTP 403 from cloudflare (cf-mitigated: challenge)"),
    });
  });
});
