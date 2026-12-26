import { expect, test, type Page } from "@playwright/test";

// The records themselves are committed files, so every flight here is a real
// row from the DOT. Only the live feeds are stubbed.
const LOG_KEY = "flight_log_v1";

async function open(page: Page, query = "") {
  await page.goto(`/flight-tracker${query}`);
  await expect(page.getByText("Opening your log.")).toHaveCount(0);
}

async function addByNumber(page: Page, flight: string, date: string) {
  await page.getByLabel("Flight number").fill(flight);
  await page.getByLabel("Date it left").fill(date);
  await page.getByRole("button", { name: "Add flight" }).click();
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/flights/live**", (route) =>
    route.fulfill({ json: { position: { lat: 39.5, lon: -98, altitude: 35000, speed: 450, track: 80, climb: 0, tail: "N12345", type: "B739" }, checkedAt: "2026-12-21T20:00:00Z" } }));
  await page.route("**/api/flights/conditions**", (route) =>
    route.fulfill({ json: { conditions: { KSFO: { delays: ["Ground stop because of fog. Flights headed here are held at their departure airports."], weather: { observedAt: "2026-12-21T20:00:00Z", fahrenheit: 52, windMph: 12, gustMph: null, visibilityMiles: "0.5", sky: "fog" } }, KJFK: { delays: [], weather: null } } } }));
});

test("a past flight fills itself in, survives a reload, and can be undone", async ({ page }) => {
  await open(page);
  await expect(page.getByText("This is a sample log")).toBeVisible();

  await addByNumber(page, "b6 816", "2025-06-13");
  await expect(page.getByText("Added B6 816 on Jun 13, 2025.")).toBeVisible();
  await expect(page.getByText("This is a sample log")).toHaveCount(0);
  const row = page.getByRole("button", { name: /SFO to JFK/ });
  await expect(row).toContainText("2 h 10 min late");
  await expect(row).toContainText("Airbus A321");
  await expect(page.getByText(/The plane was N967JT, built in 2016/)).toBeVisible();

  await page.getByLabel("Seat").fill("12A");
  await page.getByLabel("Notes").pressSequentially("Long wait at the gate");
  await page.getByLabel("Cabin").selectOption("Economy");
  await page.reload();
  await page.getByRole("button", { name: /SFO to JFK/ }).click();
  await expect(page.getByLabel("Seat")).toHaveValue("12A");
  await expect(page.getByLabel("Notes")).toHaveValue("Long wait at the gate");
  await expect(page.getByLabel("Cabin")).toHaveValue("Economy");

  await page.getByRole("button", { name: "Remove flight" }).click();
  await expect(page.getByText("This is a sample log")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: /SFO to JFK/ })).toBeVisible();
});

test("a forgotten flight number is found by airline, route, and day", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "By route" }).click();
  await page.getByLabel("Airline on the ticket").selectOption("DL");
  await page.getByLabel("From").fill("SFO");
  await page.getByLabel("To", { exact: true }).fill("San Francisco");
  await page.getByLabel("Date it left").fill("2026-10-16");
  await page.getByRole("button", { name: "Find flights" }).click();
  await expect(page.getByText("Pick both airports.")).toBeVisible();

  await page.getByLabel("To", { exact: true }).fill("BOS");
  await page.getByRole("button", { name: "Find flights" }).click();
  const choice = page.locator(".ft-choices li").filter({ hasText: "DL 1655" });
  await expect(choice).toContainText("3 min early");
  await choice.getByRole("button", { name: "Add" }).click();
  await expect(page.getByText("Added DL 1655 on Oct 16, 2026.")).toBeVisible();
});

test("a flight outside the records is added by hand", async ({ page }) => {
  await open(page);
  await addByNumber(page, "BA 286", "2019-05-02");
  await expect(page.getByText("The DOT records don't include British Airways.")).toBeVisible();
  await expect(page.getByLabel("From")).toHaveValue("SFO");
  await expect(page.getByLabel("To", { exact: true })).toHaveValue("LHR");
  await page.getByRole("button", { name: "Add BA 286" }).click();
  await expect(page.getByRole("button", { name: /SFO to LHR/ })).toBeVisible();
  await page.getByRole("tab", { name: "Totals" }).click();
  await expect(page.getByText(/1 flight, 5,3\d\d miles/)).toBeVisible();
  await expect(page.getByText(/so I worked out the hours from distance/)).toBeVisible();
});

test("a Flighty export imports, fills its gaps, and exports again", async ({ page }) => {
  await open(page);
  await page.getByText("Import and export").click();
  const header = "Date,Airline,Flight,From,To,Canceled,Diverted To,Gate Departure (Scheduled),Gate Departure (Actual),Take off (Scheduled),Take off (Actual),Landing (Scheduled),Landing (Actual),Gate Arrival (Scheduled),Gate Arrival (Actual),Aircraft Type Name,Tail Number,Seat,Cabin Class,Flight Reason,Notes";
  await page.getByLabel("Import a CSV").setInputFiles({
    name: "FlightyExport.csv", mimeType: "text/csv",
    buffer: Buffer.from(`${header}\n2025-08-15,UAL,1141,HNL,SFO,false,,2025-08-15T13:00,,,,,,2025-08-15T21:00,,,,31K,ECONOMY,LEISURE,Honeymoon\n2018-03-01,SIA,31,SFO,SIN,false,,2018-03-01T23:25,,,,,,2018-03-03T07:35,,Airbus A350-900,9V-SMA,,,,\n`),
  });
  await expect(page.getByText(/Read 2 flights from Flighty and added 2\. Filled in 1 flight from the DOT records\./)).toBeVisible();
  const row = page.getByRole("button", { name: /HNL to SFO/ });
  await expect(row).toContainText("Boeing 777-200");
  await row.click();
  await expect(page.getByLabel("Notes")).toHaveValue("Honeymoon");
  await expect(page.getByLabel("Seat")).toHaveValue("31K");

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export a CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(/^flights-\d{4}-\d{2}-\d{2}\.csv$/);
});

test("looking up a flight shows the live position, both airports, and its past", async ({ page }) => {
  await open(page, "?view=lookup");
  await page.getByLabel("Flight number").fill("UA 1741");
  await page.getByRole("button", { name: "Look up", exact: true }).click();
  await expect(page).toHaveURL(/flight=UA1741/);
  await expect(page.getByText(/UA 1741 is in the air at 35,000 feet.*That is as of \d+:\d\d [AP]M your time/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Its record" })).toBeVisible();
  await expect(page.getByText(/came in 15 or more minutes late/)).toBeVisible();
  const past = page.getByRole("region", { name: "Past flights" });
  await expect(past.getByRole("row")).not.toHaveCount(0);
  await past.getByRole("button", { name: /^Add to log, UA 1741/ }).first().click();
  await expect(past.getByText("In your log")).toBeVisible();
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "[]").length, LOG_KEY)).toBe(1);
});

test("a broken saved log does not take the page down", async ({ page }) => {
  await page.addInitScript((key) => localStorage.setItem(key, '[{"date":"nope"},{"date":"2026-10-04","from":"SFO","to":"JFK"},5'), LOG_KEY);
  await open(page);
  await expect(page.getByText("This is a sample log")).toBeVisible();
});
