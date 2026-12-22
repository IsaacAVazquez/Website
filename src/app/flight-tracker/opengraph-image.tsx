import { createEditorialOgImage } from "@/lib/og";

export const contentType = "image/png";
export const size = {
  width: 1200,
  height: 630,
};
export const alt = "Flight Tracker";

export default function Image() {
  return createEditorialOgImage({
    eyebrow: "Travel Tool",
    title: "Flight Tracker",
    description:
      "A flight log that fills in past US flights from the federal on-time records, with a map, totals, and each flight's record of delays.",
    accent: "cobalt",
    footer: "isaacvazquez.com/flight-tracker",
  });
}
