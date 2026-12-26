// What /api/flights/live and /api/flights/conditions answer with, and the
// FAA and weather codes in words.
import { isFiniteNumber, isRecord } from "@/lib/utils";

export interface LivePosition {
  lat: number;
  lon: number;
  /** Feet, or null on the ground. */
  altitude: number | null;
  /** Knots over the ground. */
  speed: number | null;
  /** Degrees clockwise from north. */
  track: number | null;
  /** Feet a minute. */
  climb: number | null;
  tail: string | null;
  type: string | null;
}

export interface AirportConditions {
  /** One sentence per FAA event. Null when the FAA feed did not answer. */
  delays: string[] | null;
  weather: {
    observedAt: string;
    fahrenheit: number | null;
    windMph: number | null;
    gustMph: number | null;
    visibilityMiles: string | null;
    /** The report's own weather codes in words, such as "light rain". */
    sky: string;
  } | null;
}

const COVER: Record<string, string> = { CLR: "clear", SKC: "clear", CAVOK: "clear", FEW: "a few clouds", SCT: "scattered clouds", BKN: "mostly cloudy", OVC: "overcast", OVX: "sky hidden" };
const WEATHER: Record<string, string> = {
  RA: "rain", SN: "snow", DZ: "drizzle", FG: "fog", BR: "mist", HZ: "haze", FU: "smoke", TS: "thunderstorms",
  PL: "ice pellets", GR: "hail", SG: "snow grains", UP: "precipitation", SQ: "squalls", DU: "dust", SA: "sand",
};

/** METAR groups such as "-TSRA BR" in words. */
export function describeSky(codes: unknown, cover: unknown): string {
  const words = String(codes ?? "").split(" ").flatMap((group) => {
    const match = /^([-+]?)(VC)?(?:MI|BC|PR|DR|BL|SH|FZ)?((?:TS|RA|SN|DZ|FG|BR|HZ|FU|PL|GR|SG|UP|SQ|DU|SA)+)$/.exec(group);
    if (!match) return [];
    const named = (match[3].match(/../g) ?? []).map((code) => WEATHER[code]).join(" and ");
    const strength = match[1] === "-" ? "light " : match[1] === "+" ? "heavy " : "";
    const freezing = group.includes("FZ") ? "freezing " : "";
    return [`${strength}${freezing}${named}${match[2] ? " nearby" : ""}`];
  });
  return words.length ? words.join(", ") : (COVER[String(cover)] ?? "");
}

const minutes = (value: unknown) => (isFiniteNumber(Number(value)) && value !== null && value !== "" ? `${Math.round(Number(value))} minutes` : null);

/** The FAA's own causes for a delay, apart from the weather, which it names after "WX". */
const CAUSES: Record<string, string> = {
  vol: "traffic volume", volume: "traffic volume", wx: "weather", eq: "an equipment outage", rwy: "a runway closure or change",
};

/** The FAA's event for one airport as sentences. Skips closures that only bar private planes. */
export function describeEvents(event: unknown): string[] {
  if (!isRecord(event)) return [];
  // A reason can come with its center and a code in front, as in "ZDC / WX:Wind".
  const because = (value: unknown) => {
    const cause = typeof value === "string" ? value.slice(value.lastIndexOf(":") + 1).trim().toLowerCase() : "";
    return cause ? ` because of ${CAUSES[cause] ?? cause}` : "";
  };
  const { groundStop, groundDelay, arrivalDelay, departureDelay, airportClosure } = event;
  return [
    isRecord(groundStop) && `Ground stop${because(groundStop.impactingCondition)}. Flights headed here are held at their departure airports.`,
    isRecord(groundDelay) && `Ground delay program${because(groundDelay.impactingCondition)}${minutes(groundDelay.avgDelay) ? `, averaging ${minutes(groundDelay.avgDelay)}` : ""} for arriving flights.`,
    isRecord(arrivalDelay) && `Arrivals are delayed${minutes(arrivalDelay.averageDelay) ? ` ${minutes(arrivalDelay.averageDelay)} on average` : ""}${because(arrivalDelay.reason)}.`,
    isRecord(departureDelay) && `Departures are delayed${minutes(departureDelay.averageDelay) ? ` ${minutes(departureDelay.averageDelay)} on average` : ""}${because(departureDelay.reason)}.`,
    isRecord(airportClosure) && "The airport is closed.",
  ].filter((line): line is string => typeof line === "string");
}
