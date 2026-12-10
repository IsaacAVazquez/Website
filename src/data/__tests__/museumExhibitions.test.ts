import { MUSEUM_EXHIBITIONS_CHECKED_AT, museumSnapshot } from "../museumSnapshot";
import { museumExhibitsDuring } from "@/app/museum-log/museumTrips";
import { isLocalDateKey } from "@/lib/date-formatters";

it("ships sourced exhibition dates that connect to the museum catalog", () => {
  const sourced = museumSnapshot.museums.flatMap(museum =>
    museum.exhibits.filter(exhibit => exhibit.sourceUrl),
  );
  expect(sourced.length).toBeGreaterThan(0);
  for (const exhibit of sourced) {
    expect(isLocalDateKey(exhibit.startDate)).toBe(true);
    expect(exhibit.endDate && isLocalDateKey(exhibit.endDate)).toBe(true);
    expect(exhibit.endDate! >= exhibit.startDate).toBe(true);
    expect(exhibit.sourceUrl).toMatch(/^https:\/\//);
    expect(exhibit.checkedAt).toBe(MUSEUM_EXHIBITIONS_CHECKED_AT);
  }
  for (const museum of museumSnapshot.museums) {
    const titles = museum.exhibits.map(exhibit => exhibit.title);
    expect(new Set(titles).size).toBe(titles.length);
  }
  const sfmoma = museumSnapshot.museums.find(museum => museum.id === "m-sfmoma")!;
  expect(museumExhibitsDuring(sfmoma, "2026-10-24", "2026-10-24").map(exhibit => exhibit.title)).toContain("New Work: Raven Chacon");
});
