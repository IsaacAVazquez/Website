#!/usr/bin/env node
/**
 * The quality gate update-spacex.yml runs on the launch board and its image
 * artifacts before it commits them.
 *
 * assessSpacexSnapshot takes the three parsed artifacts and a file-exists
 * check, and returns what the step prints, so the rules can be tested on small
 * fixtures. The CLI reads the files, prints the result, writes the step
 * outputs, and sets the exit code.
 */
import fs from "node:fs";
import path from "node:path";

const SNAPSHOT_PATH = "src/data/spacexSnapshot.generated.json";
const MANIFEST_PATH = "src/data/spacexImageManifest.generated.json";
const REFERENCE_INDEX_PATH = "public/data/spacex/image-reference-index.json";
const MIN_MANIFEST_IMAGES = 5;
const MIN_REFERENCE_LAUNCHES = 10;

/**
 * @param {{ snapshot: any, manifest: any, referenceIndex: any }} artifacts
 * @param {(filePath: string) => boolean} exists whether a file under public/ exists
 * @returns {{ lines: string[], error: string | null, outputs: Record<string, number> | null }}
 */
export function assessSpacexSnapshot({ snapshot, manifest, referenceIndex }, exists) {
  const upcoming = Array.isArray(snapshot.upcomingLaunches) ? snapshot.upcomingLaunches.length : 0;
  const past = Array.isArray(snapshot.pastLaunches) ? snapshot.pastLaunches.length : 0;
  const detailCount = snapshot.launchDetails ? Object.keys(snapshot.launchDetails).length : 0;
  const manifestEntries = Object.entries(manifest).filter(
    ([, localPath]) => typeof localPath === "string" && localPath.startsWith("/data/spacex/images/")
  );
  const referenceLaunches =
    referenceIndex && typeof referenceIndex === "object" ? Object.keys(referenceIndex).length : 0;
  const missingImages = manifestEntries
    .map(([, localPath]) => localPath)
    .filter((localPath) => !exists(path.join("public", localPath.replace(/^\/+/, ""))));

  const lines = [
    "Upcoming launches: " + upcoming,
    "Past launches: " + past,
    "Launch details: " + detailCount,
    "Manifest images: " + manifestEntries.length,
    "Reference launches: " + referenceLaunches,
    "Snapshot generatedAt: " + (snapshot.generatedAt || "(missing)"),
  ];
  const fail = (message) => ({ lines, error: message, outputs: null });

  if (!snapshot.summary) {
    return fail("SpaceX snapshot summary is missing.");
  }
  if (manifestEntries.length < MIN_MANIFEST_IMAGES) {
    return fail("SpaceX image manifest has only " + manifestEntries.length + " local image entries.");
  }
  if (referenceLaunches < MIN_REFERENCE_LAUNCHES) {
    return fail("SpaceX image reference index has only " + referenceLaunches + " launches.");
  }
  if (missingImages.length > 0) {
    return fail("SpaceX image manifest references missing local files: " + missingImages.slice(0, 10).join(", "));
  }

  return {
    lines,
    error: null,
    outputs: {
      upcoming,
      past,
      details: detailCount,
      manifest_images: manifestEntries.length,
      reference_launches: referenceLaunches,
    },
  };
}

function readJson(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error("::error::Required SpaceX artifact is missing at " + filePath);
    process.exit(1);
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (err) {
    console.error("::error::Failed to parse " + filePath + ": " + String(err));
    process.exit(1);
  }
}

function main() {
  const { lines, error, outputs } = assessSpacexSnapshot(
    {
      snapshot: readJson(SNAPSHOT_PATH),
      manifest: readJson(MANIFEST_PATH),
      referenceIndex: readJson(REFERENCE_INDEX_PATH),
    },
    fs.existsSync
  );
  for (const line of lines) console.log(line);
  if (error) {
    console.error("::error::" + error);
    process.exit(1);
  }
  if (process.env.GITHUB_OUTPUT) {
    const body = Object.entries(outputs).map(([name, value]) => name + "=" + value + "\n").join("");
    fs.appendFileSync(process.env.GITHUB_OUTPUT, body);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
