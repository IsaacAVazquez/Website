import { render, screen } from "@testing-library/react";
import { formatUpdatedAt } from "@/lib/date-formatters";
import { capturePickReview } from "@/lib/scorePools/pickReview";
import { analyzePoolFixtures } from "@/lib/scorePools/poolAnalysis";
import { createPool } from "@/lib/scorePools/persistence";
import { PickReview } from "../PickReview";
import { fixture, league } from "./fixtures/scorePoolsTestData";

it("prints the saved review stamps as dates with the year, not raw ISO strings", () => {
  const pool = createPool("test-league", "My pool");
  const game = fixture();
  const snapshot = league({ fixtures: [game] });
  const item = analyzePoolFixtures(
    [game],
    snapshot,
    pool,
    new Date().toISOString(),
  ).analyzed[0];
  const review = capturePickReview(item, pool, snapshot.generatedAt)!;
  pool.submissions[game.id] = {
    score: review.recommended.score,
    submittedAt: review.recordedAt,
    review,
  };

  const { container } = render(<PickReview pool={pool} league={snapshot} kept />);

  const text = container.textContent ?? "";
  expect(text).toContain(
    `Recorded ${formatUpdatedAt(review.recordedAt, { year: true })}`,
  );
  expect(text).toContain(
    `source snapshot ${formatUpdatedAt(review.sourceAt, { year: true })}`,
  );
  expect(text).toContain(formatUpdatedAt(review.odds!.fetchedAt, { year: true }));
  expect(text).not.toContain(review.recordedAt);
  expect(text).not.toContain(review.odds!.fetchedAt);
  expect(screen.getByText(/Recorded/).textContent).toMatch(/\d{4}/);
});
