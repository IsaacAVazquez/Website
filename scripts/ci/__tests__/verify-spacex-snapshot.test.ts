/**
 * @jest-environment node
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- fixtures are edited loosely per test */
import { assessSpacexSnapshot } from "../verify-spacex-snapshot.mjs";

function artifacts(): any {
  return {
    snapshot: {
      summary: { nextLaunch: "x" },
      generatedAt: "2026-12-08T21:28:28.636Z",
      upcomingLaunches: [{}, {}],
      pastLaunches: [{}],
      launchDetails: { a: {}, b: {} },
    },
    manifest: Object.fromEntries(
      Array.from({ length: 5 }, (_, i) => [`https://img.example/${i}.jpg`, `/data/spacex/images/${i}.webp`])
    ),
    referenceIndex: Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`launch-${i}`, {}])),
  };
}

const allExist = () => true;

describe("assessSpacexSnapshot", () => {
  it("passes complete artifacts and reports the step outputs", () => {
    const result = assessSpacexSnapshot(artifacts(), allExist);
    expect(result.error).toBeNull();
    expect(result.outputs).toEqual({ upcoming: 2, past: 1, details: 2, manifest_images: 5, reference_launches: 10 });
  });

  it("fails a board with no summary", () => {
    const input = artifacts();
    delete input.snapshot.summary;
    expect(assessSpacexSnapshot(input, allExist).error).toBe("SpaceX snapshot summary is missing.");
  });

  it("counts only local image entries toward the manifest floor", () => {
    const input = artifacts();
    input.manifest["https://img.example/4.jpg"] = "https://elsewhere.example/4.webp";
    expect(assessSpacexSnapshot(input, allExist).error).toBe(
      "SpaceX image manifest has only 4 local image entries."
    );
  });

  it("fails a thin reference index", () => {
    const input = artifacts();
    delete input.referenceIndex["launch-0"];
    expect(assessSpacexSnapshot(input, allExist).error).toBe("SpaceX image reference index has only 9 launches.");
  });

  it("fails a manifest entry whose file is not under public/", () => {
    const checked: string[] = [];
    const result = assessSpacexSnapshot(artifacts(), (filePath: string) => {
      checked.push(filePath);
      return filePath !== "public/data/spacex/images/3.webp";
    });
    expect(checked).toContain("public/data/spacex/images/0.webp");
    expect(result.error).toBe("SpaceX image manifest references missing local files: /data/spacex/images/3.webp");
  });
});
