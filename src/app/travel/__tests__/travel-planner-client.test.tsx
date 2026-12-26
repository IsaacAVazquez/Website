import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { resetBrowserStorageMemory } from "@/lib/browserStorage";
import { toLocalDateKey } from "@/lib/date-formatters";
import { TRAVEL_PLANNER_STORAGE_KEY, formatDayHeading } from "@/lib/travelPlanner";
import type { Trip } from "@/types/travel";
import { TravelPlannerClient } from "../travel-planner-client";

// Every day key counts from one fixed local noon, and each test holds the clock
// there, so a run that crosses midnight cannot move "today" under the fixtures.
const BASE = new Date(2026, 9, 10, 12);

function dayKey(offset: number): string {
  const date = new Date(BASE);
  date.setDate(date.getDate() + offset);
  return toLocalDateKey(date);
}

const TODAY = dayKey(0);

function makeTrip(overrides: Partial<Trip> & Pick<Trip, "id" | "name">): Trip {
  return {
    destination: "",
    startDate: TODAY,
    endDate: dayKey(2),
    notes: "",
    budget: 0,
    activities: [],
    journal: [],
    ...overrides,
  };
}

const LISBON = makeTrip({
  id: "trip-lisbon",
  name: "Lisbon weekend",
  destination: "Lisbon, Portugal",
  activities: [
    { id: "act-museum", date: TODAY, time: "09:00", endTime: "11:00", title: "Museum", location: "Belem", category: "sight", notes: "Buy tickets ahead", completed: false },
    { id: "act-lunch", date: TODAY, time: "10:30", endTime: "", title: "Lunch", location: "", category: "food", notes: "", completed: false },
    { id: "act-walk", date: dayKey(1), time: "", endTime: "", title: "Walk", location: "Alfama", category: "activity", notes: "", completed: true },
  ],
  journal: [
    { id: "jrn-a", date: TODAY, title: "Arrival", body: "Long flight.", mood: "tired" },
    { id: "jrn-b", date: dayKey(1), title: "Tram 28", body: "", mood: "amazing" },
  ],
});

const PORTO = makeTrip({
  id: "trip-porto",
  name: "Porto",
  destination: "",
  startDate: dayKey(10),
  endDate: dayKey(12),
});

function seed(trips: unknown) {
  window.localStorage.setItem(TRAVEL_PLANNER_STORAGE_KEY, typeof trips === "string" ? trips : JSON.stringify(trips));
}

function stored(): Trip[] {
  return JSON.parse(window.localStorage.getItem(TRAVEL_PLANNER_STORAGE_KEY) ?? "[]") as Trip[];
}

const region = (name: string) => screen.getByRole("region", { name });
const itinerary = () => region("Day-by-day itinerary");
const journal = () => region("Trip journal");
const manage = () => region("Trip management");

function stopForm() {
  return within(itinerary()).getByRole("button", { name: /^(Add|Save) stop$/ }).closest("form") as HTMLFormElement;
}

function journalForm() {
  return within(journal()).getByRole("button", { name: /^(Add|Save) entry$/ }).closest("form") as HTMLFormElement;
}

function change(element: HTMLElement, value: string) {
  fireEvent.change(element, { target: { value } });
}

function saveInAnotherTab(trips: Trip[]) {
  const payload = JSON.stringify(trips);
  window.localStorage.setItem(TRAVEL_PLANNER_STORAGE_KEY, payload);
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key: TRAVEL_PLANNER_STORAGE_KEY, newValue: payload }));
  });
}

const titleOf = (form: HTMLFormElement) => within(form).getByRole("textbox", { name: "Title" });
const pressIn = (form: HTMLFormElement, name: string) => fireEvent.click(within(form).getByRole("button", { name }));
const edit = (row: string) =>
  fireEvent.click(within(screen.getByText(row).closest("li") as HTMLElement).getByRole("button", { name: "Edit" }));

describe("TravelPlannerClient", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: BASE });
    window.localStorage.clear();
    resetBrowserStorageMemory();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  // On a first visit the only task is creating a trip, so its form is the
  // page and nothing that needs a trip is on it.
  function expectFirstVisit() {
    expect(screen.getByRole("form", { name: "Create a new trip" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Day-by-day itinerary" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Trip journal" })).toBeNull();
    expect(screen.queryByRole("region", { name: "Trip management" })).toBeNull();
  }

  it("starts empty, with one trip form and a sample day, and nothing else until a trip exists", () => {
    render(<TravelPlannerClient />);

    expect(screen.getByRole("heading", { level: 1, name: "Travel Planner" })).toBeInTheDocument();
    expectFirstVisit();
    const form = screen.getByRole("form", { name: "Create a new trip" });
    expect(screen.getAllByRole("form")).toHaveLength(1);
    // The sample day illustrates the itinerary and has no controls of its own.
    const sample = screen.getByText(/A sample day/).closest("figure") as HTMLElement;
    expect(within(sample).queryAllByRole("button")).toHaveLength(0);
    expect(within(form).getByText("The day-by-day itinerary and the journal open once a trip is saved.")).toBeInTheDocument();
    // There is nothing to cancel back to before the first trip.
    expect(within(form).queryByRole("button", { name: "Cancel" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add stop" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add entry" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete trip" })).toBeNull();
  });

  it("opens a saved return visit on the itinerary, the journal, and trip management", () => {
    seed([PORTO]);
    render(<TravelPlannerClient />);

    expect(screen.queryByRole("form", { name: "Create a new trip" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Start a trip" })).toBeNull();
    expect(within(stopForm()).getByRole("textbox", { name: "Title" })).toBeEnabled();
    expect(within(journalForm()).getByRole("textbox", { name: "Title" })).toBeEnabled();
    expect(within(manage()).getByText("All trips (1)")).toBeInTheDocument();
  });

  it.each([
    ["unreadable JSON", "{not json"],
    ["a non-array payload", JSON.stringify({ trips: [] })],
  ])("treats %s in storage as no trips", (_label, raw) => {
    seed(raw);
    render(<TravelPlannerClient />);
    expectFirstVisit();
  });

  it("creates a trip from the first-visit form and saves it to this browser", () => {
    render(<TravelPlannerClient />);

    const form = screen.getByRole("form", { name: "Create a new trip" });
    // The dates default to today once the page has mounted.
    expect(within(form).getByLabelText("Start date")).toHaveValue(TODAY);
    change(within(form).getByRole("textbox", { name: "Trip name" }), "  Kyoto  ");
    change(within(form).getByRole("textbox", { name: "Destination" }), "Kyoto, Japan");
    change(within(form).getByLabelText("End date"), dayKey(1));
    // Moving the start past the end pulls the end along with it.
    change(within(form).getByLabelText("Start date"), dayKey(3));
    expect(within(form).getByLabelText("End date")).toHaveValue(dayKey(3));
    fireEvent.click(within(form).getByRole("button", { name: "Save trip" }));

    expect(screen.queryByRole("form", { name: "Create a new trip" })).toBeNull();
    expect(stored()).toEqual([
      expect.objectContaining({ name: "Kyoto", destination: "Kyoto, Japan", startDate: dayKey(3), endDate: dayKey(3) }),
    ]);
    expect(within(manage()).getByText("All trips (1)")).toBeInTheDocument();
    expect(within(manage()).getByText("Kyoto (active)")).toBeInTheDocument();
    expect(screen.getByText("Kyoto, Japan", { selector: ".tp-destination" })).toBeInTheDocument();
    expect(screen.getByText("3 days to go")).toBeInTheDocument();
    expect(within(itinerary()).getByText("No stops yet. Add the first one with the Add stop form.")).toBeInTheDocument();
    expect(within(journal()).getByText(/Journal is empty/)).toBeInTheDocument();
    expect(within(journal()).getByText("0 entries")).toBeInTheDocument();
  });

  it("toggles and cancels the new trip form without saving", () => {
    seed([PORTO]);
    render(<TravelPlannerClient />);
    const newTrip = within(manage()).getByRole("button", { name: "New trip" });
    expect(newTrip).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(newTrip);
    expect(newTrip).toHaveAttribute("aria-expanded", "true");
    // After the first trip the form opens under its own button, in trip management.
    const form = within(manage()).getByRole("form", { name: "Create a new trip" });
    // A blank name never saves.
    fireEvent.submit(form);
    expect(stored()).toHaveLength(1);

    fireEvent.click(within(form).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("form", { name: "Create a new trip" })).toBeNull();

    fireEvent.click(newTrip);
    fireEvent.click(newTrip);
    expect(screen.queryByRole("form", { name: "Create a new trip" })).toBeNull();
  });

  it("lays out a stored trip by day with overlaps, progress, and a timeline", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);

    expect(screen.getByText("Lisbon, Portugal", { selector: ".tp-destination" })).toBeInTheDocument();
    expect(screen.getByText("Stops").nextElementSibling).toHaveTextContent("1/3");
    expect(screen.getByText("Day 1 of 3")).toBeInTheDocument();

    expect(within(itinerary()).getByRole("heading", { name: `${formatDayHeading(TODAY)} · Today` })).toBeInTheDocument();
    expect(within(itinerary()).getByText("0/2 done")).toBeInTheDocument();
    expect(within(itinerary()).getByText("1/1 done")).toBeInTheDocument();
    expect(within(itinerary()).getByText("0 stops")).toBeInTheDocument();
    expect(within(itinerary()).getByText("Nothing planned yet.")).toBeInTheDocument();
    expect(within(itinerary()).getAllByText("Overlap")).toHaveLength(2);
    expect(within(itinerary()).getByText("Buy tickets ahead")).toBeInTheDocument();
    expect(within(itinerary()).getByText("9:00 AM – 11:00 AM")).toBeInTheDocument();
    expect(within(itinerary()).getByRole("button", { name: "Mark Walk as not done" })).toBeInTheDocument();

    expect(
      screen.getByRole("img", { name: "Itinerary across 3 days, 3 stops placed by time and category, 2 overlapping." })
    ).toBeInTheDocument();
    const key = screen.getByRole("list", { name: "Timeline key" });
    expect(within(key).getByText("Food")).toBeInTheDocument();
    expect(within(key).getByText("Overlaps another stop")).toBeInTheDocument();
    expect(screen.getByText("1 untimed")).toBeInTheDocument();
    expect(screen.queryByText("Scroll to see every day")).toBeNull();
  });

  it("refuses a stop without a title or with an end before its start", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);
    const form = stopForm();
    const title = within(form).getByRole("textbox", { name: "Title" });

    fireEvent.click(within(form).getByRole("button", { name: "Add stop" }));
    expect(within(form).getByRole("alert")).toHaveTextContent("Give the stop a title to add it.");
    expect(title).toHaveAttribute("aria-invalid", "true");
    expect(title).toHaveAttribute("aria-describedby", "travel-stop-title-error");

    change(title, "Fado show");
    expect(within(form).queryByRole("alert")).toBeNull();

    const ends = within(form).getByLabelText("Ends");
    expect(ends).toBeDisabled();
    change(within(form).getByLabelText("Starts"), "21:00");
    change(ends, "20:00");
    expect(within(form).getByRole("alert")).toHaveTextContent("The end time has to come after the start.");
    fireEvent.click(within(form).getByRole("button", { name: "Add stop" }));
    expect(stored()[0].activities).toHaveLength(3);

    // Moving the start past the end clears the end instead of keeping a bad range.
    change(within(form).getByLabelText("Starts"), "20:30");
    expect(ends).toHaveValue("");
    expect(within(form).queryByRole("alert")).toBeNull();
  });

  it("holds a stop whose date was cleared, through the date field's own required check", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);
    const form = stopForm();
    const date = within(form).getByLabelText("Date");

    change(within(form).getByRole("textbox", { name: "Title" }), "Fado show");
    change(date, "");
    expect(date).toBeRequired();
    expect(date).toBeInvalid();
    fireEvent.click(within(form).getByRole("button", { name: "Add stop" }));
    expect(stored()[0].activities).toHaveLength(3);
    expect(within(form).getByRole("textbox", { name: "Title" })).toHaveValue("Fado show");
  });

  it("adds a stop and clears the form", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);
    const form = stopForm();

    change(within(form).getByRole("textbox", { name: "Title" }), "Fado show");
    change(within(form).getByLabelText("Date"), dayKey(2));
    change(within(form).getByLabelText("Starts"), "21:00");
    change(within(form).getByLabelText("Ends"), "23:00");
    change(within(form).getByRole("combobox", { name: "Category" }), "food");
    change(within(form).getByRole("textbox", { name: "Location" }), "Bairro Alto");
    change(within(form).getByRole("textbox", { name: "Notes" }), "Book a table");
    fireEvent.click(within(form).getByRole("button", { name: "Add stop" }));

    const added = stored()[0].activities.find((activity) => activity.title === "Fado show");
    expect(added).toEqual(
      expect.objectContaining({ date: dayKey(2), time: "21:00", endTime: "23:00", category: "food", location: "Bairro Alto", notes: "Book a table" })
    );
    expect(screen.getByText("Stops").nextElementSibling).toHaveTextContent("1/4");
    expect(within(form).getByRole("textbox", { name: "Title" })).toHaveValue("");
  });

  it("edits a stop in place and cancels an edit", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);

    const museumRow = within(itinerary()).getByText("Museum").closest("li") as HTMLElement;
    fireEvent.click(within(museumRow).getByRole("button", { name: "Edit" }));
    expect(within(itinerary()).getByText("Edit stop")).toBeInTheDocument();
    const form = stopForm();
    expect(within(form).getByRole("textbox", { name: "Title" })).toHaveValue("Museum");
    expect(within(form).getByRole("textbox", { name: "Title" })).toHaveFocus();
    expect(within(form).getByLabelText("Starts")).toHaveValue("09:00");

    change(within(form).getByRole("textbox", { name: "Title" }), "Gulbenkian Museum");
    fireEvent.click(within(form).getByRole("button", { name: "Save stop" }));
    expect(stored()[0].activities.find((activity) => activity.id === "act-museum")?.title).toBe("Gulbenkian Museum");
    expect(within(itinerary()).getByText("Gulbenkian Museum")).toBeInTheDocument();
    expect(within(itinerary()).getByText("Add stop", { selector: "p" })).toBeInTheDocument();

    const lunchRow = within(itinerary()).getByText("Lunch").closest("li") as HTMLElement;
    fireEvent.click(within(lunchRow).getByRole("button", { name: "Edit" }));
    fireEvent.click(within(stopForm()).getByRole("button", { name: "Cancel" }));
    expect(within(stopForm()).getByRole("textbox", { name: "Title" })).toHaveValue("");
  });

  it("checks a stop off and deletes one, resetting the form when it was being edited", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);

    fireEvent.click(within(itinerary()).getByRole("button", { name: "Mark Museum as done" }));
    expect(within(itinerary()).getByRole("button", { name: "Mark Museum as not done" })).toBeInTheDocument();
    expect(stored()[0].activities.find((activity) => activity.id === "act-museum")?.completed).toBe(true);
    expect(screen.getByText("Stops").nextElementSibling).toHaveTextContent("2/3");

    const lunchRow = within(itinerary()).getByText("Lunch").closest("li") as HTMLElement;
    fireEvent.click(within(lunchRow).getByRole("button", { name: "Edit" }));
    fireEvent.click(within(itinerary()).getByRole("button", { name: "Delete Lunch" }));
    fireEvent.click(within(itinerary()).getByRole("button", { name: "Confirm delete Lunch" }));
    expect(within(itinerary()).queryByText("Lunch")).toBeNull();
    expect(within(itinerary()).queryByText("Overlap")).toBeNull();
    expect(within(stopForm()).getByRole("button", { name: "Add stop" })).toBeInTheDocument();
    expect(stored()[0].activities.map((activity) => activity.id)).toEqual(["act-museum", "act-walk"]);
  });

  it("lists journal entries newest first and adds, edits, and deletes them", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);

    expect(within(journal()).getByText("2 entries")).toBeInTheDocument();
    const cards = within(journal()).getAllByRole("listitem");
    expect(cards.map((card) => card.querySelector(".tp-postcard-title")?.textContent)).toEqual(["Tram 28", "Arrival"]);
    expect(within(cards[0]).getByText("Amazing")).toHaveClass("c97-chip-positive");
    expect(within(cards[1]).getByText("Long flight.")).toBeInTheDocument();

    const form = journalForm();
    fireEvent.click(within(form).getByRole("button", { name: "Add entry" }));
    expect(within(form).getByRole("alert")).toHaveTextContent("Add a title or a note to save the entry.");
    expect(within(form).getByRole("textbox", { name: "Title" })).toHaveFocus();
    change(within(form).getByRole("textbox", { name: "Notes" }), "Pasteis de nata.");
    expect(within(form).queryByRole("alert")).toBeNull();
    change(within(form).getByRole("combobox", { name: "Mood" }), "good");
    fireEvent.click(within(form).getByRole("button", { name: "Add entry" }));
    expect(stored()[0].journal).toHaveLength(3);
    expect(within(journal()).getByText("3 entries")).toBeInTheDocument();
    expect(within(journal()).getByText("Pasteis de nata.")).toBeInTheDocument();

    const arrival = within(journal()).getByText("Arrival").closest("li") as HTMLElement;
    fireEvent.click(within(arrival).getByRole("button", { name: "Edit" }));
    expect(within(journal()).getByText("Edit entry")).toBeInTheDocument();
    expect(within(journalForm()).getByRole("textbox", { name: "Title" })).toHaveFocus();
    change(within(journalForm()).getByRole("textbox", { name: "Title" }), "Arrival day");
    fireEvent.click(within(journalForm()).getByRole("button", { name: "Save entry" }));
    expect(stored()[0].journal.find((entry) => entry.id === "jrn-a")?.title).toBe("Arrival day");

    const tram = within(journal()).getByText("Tram 28").closest("li") as HTMLElement;
    fireEvent.click(within(tram).getByRole("button", { name: "Edit" }));
    fireEvent.click(within(journal()).getByRole("button", { name: "Delete journal entry Tram 28" }));
    fireEvent.click(within(journal()).getByRole("button", { name: "Confirm delete journal entry Tram 28" }));
    expect(within(journal()).queryByText("Tram 28")).toBeNull();
    expect(within(journalForm()).getByRole("button", { name: "Add entry" })).toBeInTheDocument();

    fireEvent.click(within(journal()).getByRole("button", { name: "Delete journal entry Arrival day" }));
    fireEvent.click(within(journal()).getByRole("button", { name: "Confirm delete journal entry Arrival day" }));
    fireEvent.click(within(journal()).getByRole("button", { name: /Delete journal entry Untitled entry/ }));
    fireEvent.click(within(journal()).getByRole("button", { name: /Confirm delete journal entry Untitled entry/ }));
    expect(within(journal()).getByText(/Journal is empty/)).toBeInTheDocument();
  });

  it("asks before deleting a stop or a journal entry and can back out", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);

    fireEvent.click(within(itinerary()).getByRole("button", { name: "Delete Lunch" }));
    expect(within(itinerary()).getByText("Lunch")).toBeInTheDocument();
    expect(stored()[0].activities).toHaveLength(3);
    fireEvent.click(within(itinerary()).getByRole("button", { name: "Keep it" }));
    expect(within(itinerary()).getByRole("button", { name: "Delete Lunch" })).toHaveFocus();
    expect(within(itinerary()).queryByRole("button", { name: "Keep it" })).toBeNull();

    // The second half of a double click lands on the confirm button, and it only asks.
    fireEvent.click(within(journal()).getByRole("button", { name: "Delete journal entry Arrival" }));
    const confirm = within(journal()).getByRole("button", { name: "Confirm delete journal entry Arrival" });
    expect(confirm).toHaveTextContent("Confirm delete");
    fireEvent.click(confirm, { detail: 2 });
    expect(stored()[0].journal).toHaveLength(2);
  });

  it("keeps the typing when the stop or entry being edited was deleted in another tab", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);
    edit("Lunch");
    change(titleOf(stopForm()), "Long lunch");
    edit("Arrival");
    change(titleOf(journalForm()), "Late arrival");
    saveInAnotherTab([
      { ...LISBON, activities: LISBON.activities.filter((stop) => stop.id !== "act-lunch"), journal: LISBON.journal.slice(1) },
    ]);

    pressIn(stopForm(), "Save stop");
    // Under the heading, which has the focus, so the line is on the screen.
    expect(stopForm().firstElementChild).toBe(within(stopForm()).getByRole("alert"));
    expect(within(stopForm()).getByRole("alert")).toHaveTextContent("This stop is no longer in the trip");
    expect(screen.queryByText("Updated Long lunch.")).toBeNull();
    expect(titleOf(stopForm())).toHaveValue("Long lunch");
    // Neither a second Enter nor the second half of a double click puts it back before the line is read.
    expect(within(itinerary()).getByText("Add stop", { selector: "p" })).toHaveFocus();
    fireEvent.click(within(stopForm()).getByRole("button", { name: "Add stop" }), { detail: 2 });
    expect(stored()[0].activities).toHaveLength(2);
    pressIn(stopForm(), "Add stop");
    expect(stored()[0].activities.map((stop) => stop.title)).toEqual(["Museum", "Walk", "Long lunch"]);
    expect(within(stopForm()).queryByRole("alert")).toBeNull();

    pressIn(journalForm(), "Save entry");
    expect(within(journalForm()).getByRole("alert")).toHaveTextContent("This entry is no longer in the journal");
    expect(titleOf(journalForm())).toHaveValue("Late arrival");
    expect(within(journal()).getByText("Journal entry", { selector: "p" })).toHaveFocus();
    pressIn(journalForm(), "Add entry");
    expect(stored()[0].journal.map((entry) => entry.title)).toEqual(["Tram 28", "Late arrival"]);
  });

  it("keeps the form under a deleted stop's own day, and drops the typing on Cancel", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);
    edit("Walk");
    change(titleOf(stopForm()), "Long walk");
    saveInAnotherTab([{ ...LISBON, activities: LISBON.activities.slice(0, 2) }]);
    pressIn(stopForm(), "Save stop");
    pressIn(stopForm(), "Cancel");
    expect(titleOf(stopForm())).toHaveValue("");
    expect(within(stopForm()).queryByRole("alert")).toBeNull();
    expect(within(stopForm()).getByLabelText("Date")).toHaveValue(dayKey(1));
  });

  it("keeps another tab's change to a field that wasn't touched here", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);
    edit("Museum");
    change(titleOf(stopForm()), "Tile museum");
    edit("Arrival");
    change(titleOf(journalForm()), "Late arrival");
    saveInAnotherTab([
      {
        ...LISBON,
        activities: LISBON.activities.map((stop) => (stop.id === "act-museum" ? { ...stop, notes: "Closed Mondays" } : stop)),
        journal: LISBON.journal.map((entry) => (entry.id === "jrn-a" ? { ...entry, body: "Longer flight." } : entry)),
      },
    ]);
    pressIn(stopForm(), "Save stop");
    pressIn(journalForm(), "Save entry");
    expect(stored()[0].activities[0]).toMatchObject({ title: "Tile museum", notes: "Closed Mondays" });
    expect(stored()[0].journal[0]).toMatchObject({ title: "Late arrival", body: "Longer flight." });
  });

  it("gives an unsaved stop back, under its own day, once the stop opened over it is done", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);
    change(titleOf(stopForm()), "Fado");
    edit("Walk");
    expect(titleOf(stopForm())).toHaveValue("Walk");
    expect(within(itinerary()).getByText(/^The stop you were typing comes back/)).toBeInTheDocument();
    // Pressing Edit on the stop that is already open keeps what was typed in it.
    change(titleOf(stopForm()), "Long walk");
    edit("Walk");
    expect(titleOf(stopForm())).toHaveValue("Long walk");

    // A changed edit waits its turn too, and the last one set aside comes back first.
    edit("Museum");
    pressIn(stopForm(), "Cancel");
    expect(titleOf(stopForm())).toHaveValue("Long walk");
    pressIn(stopForm(), "Save stop");
    expect(stored()[0].activities.find((stop) => stop.id === "act-walk")?.title).toBe("Long walk");
    expect(titleOf(stopForm())).toHaveValue("Fado");
    expect(within(itinerary()).getByText("Add stop", { selector: "p" })).toHaveFocus();
    expect(within(stopForm()).getByLabelText("Date")).toHaveValue(TODAY);
    expect(within(itinerary()).queryByText(/^The stop you were typing/)).toBeNull();
  });

  it("gives a held edit back as a new stop once another trip is open", () => {
    seed([LISBON, PORTO]);
    render(<TravelPlannerClient />);
    edit("Walk");
    change(titleOf(stopForm()), "Long walk");
    edit("Lunch");
    change(screen.getByRole("combobox", { name: "Trip" }), "trip-porto");
    pressIn(stopForm(), "Cancel");
    expect(titleOf(stopForm())).toHaveValue("Long walk");
    // It keeps its day, and the date field asks for one of Porto's before the stop can be saved.
    const date = () => within(stopForm()).getByLabelText("Date");
    expect(date()).toHaveValue(dayKey(1));
    change(date(), dayKey(11));
    pressIn(stopForm(), "Add stop");
    expect(within(stopForm()).queryByRole("alert")).toBeNull();
    expect(date()).toHaveValue(dayKey(10));
    expect(stored().find((trip) => trip.id === "trip-lisbon")?.activities).toHaveLength(LISBON.activities.length);
  });

  it("gives an unsaved journal entry back once the entry opened over it is done", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);
    change(within(journalForm()).getByRole("textbox", { name: "Notes" }), "A page about the tiles.");
    const title = titleOf(journalForm()) as HTMLInputElement;
    let titleOnFocus = "";
    title.addEventListener("focus", () => { titleOnFocus = title.value; });
    edit("Tram 28");
    // A screen reader reads the field as focus lands, so it holds the entry by then.
    expect(titleOnFocus).toBe("Tram 28");
    expect(within(journal()).getByText(/^The entry you were typing comes back/)).toBeInTheDocument();
    pressIn(journalForm(), "Cancel");
    expect(within(journalForm()).getByRole("textbox", { name: "Notes" })).toHaveValue("A page about the tiles.");
    expect(within(journal()).getByText("Journal entry", { selector: "p" })).toHaveFocus();
  });

  it("moves focus to a control that stays when Cancel goes away", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);
    const press = (button: HTMLElement) => {
      button.focus();
      fireEvent.click(button);
    };
    edit("Lunch");
    press(within(stopForm()).getByRole("button", { name: "Cancel" }));
    expect(within(stopForm()).getByRole("button", { name: "Add stop" })).toHaveFocus();
    edit("Arrival");
    press(within(journalForm()).getByRole("button", { name: "Cancel" }));
    expect(within(journalForm()).getByRole("button", { name: "Add entry" })).toHaveFocus();
    fireEvent.click(within(manage()).getByRole("button", { name: "New trip" }));
    press(within(screen.getByRole("form", { name: "Create a new trip" })).getByRole("button", { name: "Cancel" }));
    expect(within(manage()).getByRole("button", { name: "New trip" })).toHaveFocus();
  });

  it("moves focus to the new trip's destination after a save and to a nearby control after a delete", () => {
    const frames: FrameRequestCallback[] = [];
    jest.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    const flush = () => act(() => frames.splice(0).forEach((frame) => frame(0)));
    render(<TravelPlannerClient />);

    const form = screen.getByRole("form", { name: "Create a new trip" });
    change(within(form).getByRole("textbox", { name: "Trip name" }), "Kyoto");
    change(within(form).getByRole("textbox", { name: "Destination" }), "Kyoto, Japan");
    fireEvent.click(within(form).getByRole("button", { name: "Save trip" }));
    flush();
    expect(screen.getByText("Kyoto, Japan", { selector: ".tp-destination" })).toHaveFocus();

    cleanup();
    resetBrowserStorageMemory();
    seed([LISBON]);
    render(<TravelPlannerClient />);
    fireEvent.click(within(itinerary()).getByRole("button", { name: "Delete Museum" }));
    fireEvent.click(within(itinerary()).getByRole("button", { name: "Confirm delete Museum" }));
    flush();
    expect(within(itinerary()).getByRole("button", { name: "Mark Lunch as done" })).toHaveFocus();

    // The last stop of a day hands focus to that day's heading.
    fireEvent.click(within(itinerary()).getByRole("button", { name: "Delete Walk" }));
    fireEvent.click(within(itinerary()).getByRole("button", { name: "Confirm delete Walk" }));
    flush();
    expect(within(itinerary()).getByRole("heading", { level: 3, name: formatDayHeading(dayKey(1)) })).toHaveFocus();

    fireEvent.click(within(journal()).getByRole("button", { name: "Delete journal entry Tram 28" }));
    fireEvent.click(within(journal()).getByRole("button", { name: "Confirm delete journal entry Tram 28" }));
    flush();
    expect(within(journal()).getByRole("button", { name: "Edit" })).toHaveFocus();
  });

  it("lists entries from the same day with the latest written first", () => {
    seed([
      makeTrip({
        id: "trip-day",
        name: "One day",
        journal: ["First", "Second", "Third"].map((title, index) => ({
          // Ids that would sort the other way, since the order comes from when an entry was written.
          id: `jrn-${3 - index}`,
          date: TODAY,
          title,
          body: "",
          mood: "good" as const,
        })),
      }),
    ]);
    render(<TravelPlannerClient />);
    const titles = within(journal())
      .getAllByRole("listitem")
      .map((card) => card.querySelector(".tp-postcard-title")?.textContent);
    expect(titles).toEqual(["Third", "Second", "First"]);
  });

  it("cancels a journal edit back to a blank entry", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);
    const arrival = within(journal()).getByText("Arrival").closest("li") as HTMLElement;
    fireEvent.click(within(arrival).getByRole("button", { name: "Edit" }));
    fireEvent.click(within(journalForm()).getByRole("button", { name: "Cancel" }));
    expect(within(journalForm()).getByRole("textbox", { name: "Title" })).toHaveValue("");
  });

  it("switches the active trip from the list and the trip header", () => {
    seed([LISBON, PORTO]);
    render(<TravelPlannerClient />);

    expect(within(manage()).getByText("Lisbon weekend (active)")).toBeInTheDocument();
    expect(within(manage()).getByText(/No destination ·/)).toBeInTheDocument();

    fireEvent.click(within(manage()).getByRole("button", { name: /^Porto/ }));
    expect(within(manage()).getByRole("button", { name: /^Porto \(active\)/ })).toHaveAttribute("aria-current", "true");
    // With no destination the header prints the trip name.
    expect(screen.getByText("Porto", { selector: ".tp-destination" })).toBeInTheDocument();
    expect(screen.getByText("10 days to go")).toBeInTheDocument();

    change(screen.getByRole("combobox", { name: "Trip" }), "trip-lisbon");
    expect(within(manage()).getByText("Lisbon weekend (active)")).toBeInTheDocument();
  });

  it("asks before deleting the active trip and can back out", () => {
    seed([LISBON, PORTO]);
    render(<TravelPlannerClient />);

    fireEvent.click(within(manage()).getByRole("button", { name: "Delete trip" }));
    const keep = within(manage()).getByRole("button", { name: "Keep it" });
    fireEvent.click(keep);
    expect(within(manage()).getByRole("button", { name: "Delete trip" })).toHaveFocus();
    expect(stored()).toHaveLength(2);

    fireEvent.click(within(manage()).getByRole("button", { name: "Delete trip" }));
    fireEvent.click(within(manage()).getByRole("button", { name: "Confirm delete trip" }));
    act(() => jest.runOnlyPendingTimers());
    expect(stored().map((trip) => trip.id)).toEqual(["trip-porto"]);
    expect(within(manage()).getByRole("button", { name: "New trip" })).toHaveFocus();
    expect(within(manage()).getByText("Porto (active)")).toBeInTheDocument();
  });

  it("returns to the first-visit form with focus in it when the last trip is deleted", () => {
    const frames: FrameRequestCallback[] = [];
    jest.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    seed([PORTO]);
    render(<TravelPlannerClient />);

    fireEvent.click(within(manage()).getByRole("button", { name: "Delete trip" }));
    fireEvent.click(within(manage()).getByRole("button", { name: "Confirm delete trip" }));
    act(() => frames.forEach((frame) => frame(0)));

    expect(stored()).toEqual([]);
    expectFirstVisit();
    expect(screen.getByRole("textbox", { name: "Trip name" })).toHaveFocus();
  });

  it("deletes a trip from its row after a confirm", () => {
    seed([LISBON, PORTO]);
    render(<TravelPlannerClient />);

    fireEvent.click(within(manage()).getByRole("button", { name: "Delete trip Porto" }));
    const confirm = within(manage()).getByRole("button", { name: "Confirm delete trip Porto" });
    fireEvent.click(within(confirm.parentElement as HTMLElement).getByRole("button", { name: "Keep it" }));
    expect(within(manage()).getByRole("button", { name: "Delete trip Porto" })).toHaveFocus();

    fireEvent.click(within(manage()).getByRole("button", { name: "Delete trip Porto" }));
    fireEvent.click(within(manage()).getByRole("button", { name: "Confirm delete trip Porto" }));
    expect(stored().map((trip) => trip.id)).toEqual(["trip-lisbon"]);
    expect(within(manage()).getByText("All trips (1)")).toBeInTheDocument();
  });

  it("commits trip details on blur and keeps stored dates valid", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);
    const details = within(manage()).getByRole("spinbutton", { name: /Budget/ }).closest(".tp-details") as HTMLElement;

    const name = within(details).getByRole("textbox", { name: "Trip name" });
    change(name, "Lisbon long weekend");
    expect(stored()[0].name).toBe("Lisbon weekend");
    fireEvent.blur(name);
    expect(stored()[0].name).toBe("Lisbon long weekend");
    expect(within(manage()).getByText("Lisbon long weekend (active)")).toBeInTheDocument();

    const destination = within(details).getByRole("textbox", { name: "Destination" });
    change(destination, "Lisboa");
    fireEvent.blur(destination);
    expect(stored()[0].destination).toBe("Lisboa");

    const budget = within(details).getByRole("spinbutton", { name: /Budget/ });
    change(budget, "1250.5");
    fireEvent.blur(budget);
    expect(stored()[0].budget).toBe(1250.5);
    // An amount the planner saves is never off a step, so the field does not read as an error.
    expect(budget).toBeValid();
    // Cents print as a pair, never as a lone tenth.
    expect(within(details).getByText("$1,250.50")).toBeInTheDocument();
    change(budget, "");
    expect(within(details).getByText("$0")).toBeInTheDocument();
    change(budget, "1250");
    expect(within(details).getByText("$1,250")).toBeInTheDocument();

    const notes = within(details).getByRole("textbox", { name: "Trip notes" });
    change(notes, "Pack layers");
    fireEvent.blur(notes);
    expect(stored()[0].notes).toBe("Pack layers");

    // A valid start after the end saves at once and pulls the end along.
    const start = within(details).getByLabelText("Start date");
    const end = within(details).getByLabelText("End date");
    change(start, dayKey(5));
    expect(end).toHaveValue(dayKey(5));
    expect(stored()[0]).toEqual(expect.objectContaining({ startDate: dayKey(5), endDate: dayKey(5) }));

    // A cleared date never reaches storage and snaps back on blur.
    change(end, "");
    expect(stored()[0].endDate).toBe(dayKey(5));
    fireEvent.blur(end);
    expect(end).toHaveValue(dayKey(5));
    fireEvent.blur(start);
    expect(start).toHaveValue(dayKey(5));
  });

  it("keeps the trip's name when the field is left blank, and saves nothing for a field that wasn't changed", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);
    const details = within(manage()).getByRole("spinbutton", { name: /Budget/ }).closest(".tp-details") as HTMLElement;
    const name = within(details).getByRole("textbox", { name: "Trip name" });
    change(name, "   ");
    fireEvent.blur(name);
    expect(name).toHaveValue("Lisbon weekend");
    expect(within(details).getByRole("status")).toHaveTextContent("A trip needs a name, so this one is still Lisbon weekend.");
    change(name, "Lisbon in June");
    expect(within(details).getByRole("status")).toBeEmptyDOMElement();
    fireEvent.blur(name);
    expect(stored()[0].name).toBe("Lisbon in June");

    // Passing through a field puts no older value over what another tab saved.
    window.localStorage.setItem(TRAVEL_PLANNER_STORAGE_KEY, JSON.stringify([{ ...LISBON, destination: "Porto" }]));
    for (const field of within(details).getAllByRole("textbox")) fireEvent.blur(field);
    fireEvent.blur(within(details).getByRole("spinbutton", { name: /Budget/ }));
    expect(stored()[0].destination).toBe("Porto");
  });

  it("picks up a trip saved in another tab", () => {
    render(<TravelPlannerClient />);
    expectFirstVisit();

    const payload = JSON.stringify([PORTO]);
    window.localStorage.setItem(TRAVEL_PLANNER_STORAGE_KEY, payload);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: TRAVEL_PLANNER_STORAGE_KEY, newValue: payload }));
    });
    expect(within(manage()).getByText("Porto (active)")).toBeInTheDocument();
  });

  it("warns when browser storage refuses the write but keeps the trip in this tab", () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    render(<TravelPlannerClient />);
    const regions = screen.getAllByRole("status");

    const form = screen.getByRole("form", { name: "Create a new trip" });
    change(within(form).getByRole("textbox", { name: "Trip name" }), "Offline trip");
    fireEvent.click(within(form).getByRole("button", { name: "Save trip" }));

    // The region was in the page before its words were, so the warning is read out.
    expect(regions).toContain(screen.getByText(/browser storage is unavailable/).closest("[role=status]"));
    expect(screen.queryByText(/saved in this browser/)).toBeNull();
    expect(within(manage()).getByText("Offline trip (active)")).toBeInTheDocument();
  });

  it("says each save and delete in one status line that is there from the start", () => {
    render(<TravelPlannerClient />);
    const status = document.querySelector('.sr-only[role="status"]') as HTMLElement;
    expect(status).toBeEmptyDOMElement();

    const first = screen.getByRole("form", { name: "Create a new trip" });
    change(within(first).getByRole("textbox", { name: "Trip name" }), "Rome");
    fireEvent.click(within(first).getByRole("button", { name: "Save trip" }));
    expect(status).toHaveTextContent("Added Rome.");

    const addStop = (title: string) => {
      change(within(stopForm()).getByRole("textbox", { name: "Title" }), title);
      fireEvent.click(within(stopForm()).getByRole("button", { name: /^(Add|Save) stop$/ }));
    };
    addStop("Colosseum");
    expect(status).toHaveTextContent(`Added Colosseum to ${formatDayHeading(TODAY)}.`);
    fireEvent.click(within(itinerary()).getByRole("button", { name: "Edit" }));
    addStop("Forum");
    expect(status).toHaveTextContent("Updated Forum.");
    fireEvent.click(within(itinerary()).getByRole("button", { name: "Delete Forum" }));
    fireEvent.click(within(itinerary()).getByRole("button", { name: "Confirm delete Forum" }));
    expect(status).toHaveTextContent("Deleted Forum.");

    const addEntry = (title: string) => {
      change(within(journalForm()).getByRole("textbox", { name: "Title" }), title);
      fireEvent.click(within(journalForm()).getByRole("button", { name: /^(Add|Save) entry$/ }));
    };
    addEntry("Rain");
    expect(status).toHaveTextContent("Added an entry to the journal.");
    fireEvent.click(within(journal()).getByRole("button", { name: "Edit" }));
    addEntry("Sun");
    expect(status).toHaveTextContent("Updated the journal entry.");
    fireEvent.click(within(journal()).getByRole("button", { name: "Delete journal entry Sun" }));
    fireEvent.click(within(journal()).getByRole("button", { name: "Confirm delete journal entry Sun" }));
    expect(status).toHaveTextContent("Deleted the journal entry.");

    fireEvent.click(within(manage()).getByRole("button", { name: "Delete trip" }));
    fireEvent.click(within(manage()).getByRole("button", { name: "Confirm delete trip" }));
    expect(status).toHaveTextContent("Deleted Rome.");
    expect(stored()).toEqual([]);
  });

  it("marks a trip name of only spaces as invalid, so the browser explains the refused save", () => {
    render(<TravelPlannerClient />);
    const name = screen.getByRole("textbox", { name: "Trip name" });
    change(name, "   ");
    expect(name).toBeInvalid();
    expect(name).toHaveAttribute("title", "Type the trip's name");
    change(name, " Rome ");
    expect(name).toBeValid();
  });

  it("prints no date in the server render, so a browser a day ahead of the server still hydrates", () => {
    // Today is read after mount; the first-trip form's dates fill in on the client.
    const html = renderToString(<TravelPlannerClient />);
    expect(html).toContain("Create a new trip");
    expect(html).not.toContain(TODAY);
  });

  it("moves the one stop form to the day whose Add a stop was pressed", () => {
    seed([LISBON]);
    render(<TravelPlannerClient />);
    // It starts under today, the trip's first day.
    expect(itinerary().querySelectorAll("form")).toHaveLength(1);
    fireEvent.click(within(itinerary()).getByRole("button", { name: `Add a stop on ${formatDayHeading(dayKey(1))}` }));

    const form = stopForm();
    expect(within(form).getByRole("textbox", { name: "Title" })).toHaveFocus();
    expect(within(form).getByLabelText("Date")).toHaveValue(dayKey(1));
    // Today now ends with its own Add a stop button, and the form sits after the Walk stop.
    expect(within(itinerary()).getByRole("button", { name: `Add a stop on ${formatDayHeading(TODAY)}` })).toBeInTheDocument();
    const walk = within(itinerary()).getByText("Walk");
    expect(walk.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    change(within(form).getByRole("textbox", { name: "Title" }), "Tram 28");
    fireEvent.click(within(form).getByRole("button", { name: "Add stop" }));
    expect(stored()[0].activities.find((activity) => activity.title === "Tram 28")?.date).toBe(dayKey(1));
  });

  it("runs the countdown and the Today marker on one clock across midnight", () => {
    // Render on the evening before the trip, then cross midnight. The keys are
    // taken before the clock is faked, since dayKey reads the clock.
    const tomorrow = dayKey(1);
    const after = dayKey(2);
    jest.useFakeTimers({ now: new Date(`${TODAY}T23:59:30`) });
    try {
      seed([makeTrip({ id: "trip-next", name: "Tomorrow", startDate: tomorrow, endDate: after })]);
      render(<TravelPlannerClient />);
      expect(screen.getByText("1 day to go")).toBeInTheDocument();
      expect(within(itinerary()).queryByRole("heading", { name: / · Today$/ })).toBeNull();

      act(() => {
        jest.advanceTimersByTime(60_000);
      });
      expect(screen.getByText("Day 1 of 2")).toBeInTheDocument();
      expect(within(itinerary()).getByRole("heading", { name: `${formatDayHeading(tomorrow)} · Today` })).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
    }
  });

  it("leaves a cleared date cleared in the new trip form", () => {
    render(<TravelPlannerClient />);
    const form = screen.getByRole("form", { name: "Create a new trip" });
    const start = within(form).getByLabelText("Start date");
    const end = within(form).getByLabelText("End date");
    expect(start).toHaveValue(TODAY);

    // A browser reports "" for a cleared segment or a half-typed date.
    change(start, "");
    expect(start).toHaveValue("");
    change(end, "");
    expect(end).toHaveValue("");

    // A trip with no start never saves.
    change(within(form).getByRole("textbox", { name: "Trip name" }), "Undated");
    fireEvent.submit(form);
    expect(stored()).toEqual([]);
  });

  it("requires the trip dates only once today has filled them in", () => {
    // An empty required date is invalid, so the server render must not print one.
    expect(renderToString(<TravelPlannerClient />)).not.toMatch(/type="date"[^>]*required/);

    render(<TravelPlannerClient />);
    const form = screen.getByRole("form", { name: "Create a new trip" });
    expect(within(form).getByLabelText("Start date")).toBeRequired();
    expect(within(form).getByLabelText("End date")).toBeRequired();
  });

  it("numbers the days from the trip's start and leaves a stop outside the trip unnumbered", () => {
    seed([
      makeTrip({
        id: "trip-moved",
        name: "Moved",
        startDate: dayKey(5),
        endDate: dayKey(6),
        activities: [
          { id: "act-early", date: dayKey(4), time: "", endTime: "", title: "Early", location: "", category: "other", notes: "", completed: false },
        ],
      }),
    ]);
    render(<TravelPlannerClient />);

    const dayNumber = (offset: number) =>
      within(itinerary()).getByRole("heading", { name: formatDayHeading(dayKey(offset)) }).previousElementSibling;
    expect(dayNumber(5)).toHaveTextContent("Day 1");
    expect(dayNumber(6)).toHaveTextContent("Day 2");
    expect(dayNumber(4)).toBeEmptyDOMElement();
  });

  it("puts the trip's budget and notes where a print can reach them, outside the disclosure", () => {
    seed([makeTrip({ id: "trip-notes", name: "Noted", budget: 1250, notes: "Hotel Avenida\nPack layers" })]);
    const { unmount } = render(<TravelPlannerClient />);

    const printed = manage().querySelector(".tp-print-details") as HTMLElement;
    expect(printed.closest("details")).toBeNull();
    expect(printed).toHaveTextContent("$1,250");
    expect(printed).toHaveTextContent("Pack layers");
    unmount();

    // A trip with neither prints no block.
    seed([LISBON]);
    resetBrowserStorageMemory();
    render(<TravelPlannerClient />);
    expect(manage().querySelector(".tp-print-details")).toBeNull();
  });

  it("keeps an edit an edit when the default day moves at midnight", () => {
    const yesterday = dayKey(-1);
    const later = dayKey(3);
    jest.useFakeTimers({ now: new Date(`${TODAY}T23:59:30`) });
    try {
      seed([
        makeTrip({
          id: "trip-late",
          name: "Late night",
          startDate: yesterday,
          endDate: later,
          activities: [
            { id: "act-bar", date: TODAY, time: "22:00", endTime: "", title: "Bar", location: "", category: "food", notes: "", completed: false },
          ],
          journal: [{ id: "jrn-late", date: TODAY, title: "Late entry", body: "", mood: "good" }],
        }),
      ]);
      render(<TravelPlannerClient />);
      fireEvent.click(within(within(journal()).getByText("Late entry").closest("li") as HTMLElement).getByRole("button", { name: "Edit" }));
      fireEvent.click(within(within(itinerary()).getByText("Bar").closest("li") as HTMLElement).getByRole("button", { name: "Edit" }));

      act(() => {
        jest.advanceTimersByTime(60_000);
      });

      change(within(journalForm()).getByRole("textbox", { name: "Title" }), "Late entry, finished");
      fireEvent.click(within(journalForm()).getByRole("button", { name: "Save entry" }));
      expect(stored()[0].journal.map((entry) => entry.title)).toEqual(["Late entry, finished"]);

      fireEvent.click(within(stopForm()).getByRole("button", { name: "Save stop" }));
      expect(stored()[0].activities).toHaveLength(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("caps a very long trip's itinerary and offers a scroll cue", () => {
    seed([makeTrip({ id: "trip-long", name: "Sabbatical", startDate: dayKey(0), endDate: dayKey(399) })]);
    render(<TravelPlannerClient />);

    expect(within(itinerary()).getByText(/This trip spans 400 days, so the itinerary shows the first 366/)).toBeInTheDocument();
    expect(screen.getByText("Scroll to see every day")).toHaveAttribute("data-many", "true");
  });
});
