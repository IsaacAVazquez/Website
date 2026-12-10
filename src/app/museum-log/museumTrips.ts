import type { Museum, MuseumExhibit } from "@/types/museum";
import type { Trip } from "@/types/travel";
import { addStopToTrip } from "@/lib/travelPlanner";
import { isLocalDateKey } from "@/lib/date-formatters";

export function museumExhibitsDuring(
  museum: Museum,
  start: string,
  end: string,
): MuseumExhibit[] {
  if (!isLocalDateKey(start) || !isLocalDateKey(end) || end < start)
    return [];
  return museum.exhibits.filter(
    (exhibit) =>
      exhibit.startDate <= end &&
      (!exhibit.endDate || exhibit.endDate >= start),
  );
}

export function addMuseumToTrip(
  trip: Trip,
  museum: Museum,
  date: string,
): Trip {
  return addStopToTrip(
    trip,
    {
      title: museum.name,
      location: museum.city,
      category: "sight",
      notes: [
        museum.websiteUrl,
        museum.admissionUSD === null
          ? "Listed general admission is free. Verify before visiting."
          : `Catalog general admission is USD ${museum.admissionUSD}. Check the current ticket price before budgeting.`,
      ]
        .filter(Boolean)
        .join("\n"),
    },
    date,
  );
}
