import { act, fireEvent, render, screen } from "@testing-library/react";
import { resetBrowserStorageMemory, writeBrowserStorageJson } from "@/lib/browserStorage";
import type { TechStartupSnapshot } from "@/types/techStartup";
import { COMPANY_RESEARCH_KEY, FOLLOWED_COMPANIES_KEY, parseCompanyResearch } from "../companyResearch";
import { CompanyResearch } from "../StartupResearchWorkspace";

const snapshot = {
  asOf: "2026-09-15",
  startups: [
    { id: "orbit", name: "Orbit", lastRound: { stage: "Series E", amount: null, date: "2026-02", leadInvestors: [] } },
    { id: "harbor", name: "Harbor", lastRound: { stage: "Seed", amount: null, date: "2026-01", leadInvestors: [] } },
  ],
} as unknown as TechStartupSnapshot;

const saved = () => parseCompanyResearch(localStorage.getItem(COMPANY_RESEARCH_KEY) ?? "");
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  localStorage.clear();
  resetBrowserStorageMemory();
  localStorage.setItem(FOLLOWED_COMPANIES_KEY, JSON.stringify(["orbit", "harbor"]));
  localStorage.setItem(
    COMPANY_RESEARCH_KEY,
    JSON.stringify([
      {
        id: "orbit",
        notes: "Read the filing.",
        rounds: [{ id: "r1", date: "2026-10-20", stage: "Bridge", amount: null, sourceUrl: "https://example.com/a" }],
      },
    ]),
  );
  render(<CompanyResearch snapshot={snapshot} />);
});

it("asks before it deletes a funding round, then says which one went", () => {
  press("Delete round Bridge on 2026-10-20");
  expect(saved()[0].rounds).toHaveLength(1);
  expect(screen.getByRole("button", { name: "Keep it" })).toHaveFocus();

  press("Confirm delete round Bridge on 2026-10-20");
  expect(saved()[0]).toMatchObject({ notes: "Read the filing.", rounds: [] });
  expect(screen.getByText("Deleted Bridge dated 2026-10-20.")).toHaveAttribute("role", "status");
  // The catalog's own round has no button, so focus goes to the form under the list.
  expect(screen.getByLabelText("Round name")).toHaveFocus();
});

it("changes its status text for every round saved, so the second one is announced too", () => {
  const add = (stage: string) => {
    fireEvent.change(screen.getByLabelText("Round name"), { target: { value: stage } });
    fireEvent.change(screen.getByLabelText("Announcement date"), { target: { value: "2026-11-05" } });
    fireEvent.change(screen.getByLabelText("Announcement source link"), { target: { value: "https://example.com/b" } });
    press("Add funding round");
  };
  add("Series F");
  expect(screen.getByLabelText("Announcement date")).toHaveValue("");
  const line = screen.getByText("Funding round saved.");
  const first = line.textContent;
  add("Series G");
  expect(saved()[0].rounds).toHaveLength(3);
  expect(line).toHaveTextContent("Funding round saved.");
  expect(line.textContent).not.toBe(first);
});

it("keeps each company's unsaved notes and round while another company is open", () => {
  type("Research notes", "Half a page of notes.");
  type("Round name", "Series F");
  type("Announcement date", "2026-11-05");
  // Firefox reports the whole date as empty while one part of it is being changed.
  type("Announcement date", "");
  type("Research company", "harbor");
  expect(screen.getByLabelText("Research notes")).toHaveValue("");
  expect(screen.getByLabelText("Round name")).toHaveValue("");

  type("Research company", "orbit");
  expect(screen.getByLabelText("Research notes")).toHaveValue("Half a page of notes.");
  expect(screen.getByLabelText("Round name")).toHaveValue("Series F");
  expect(screen.getByLabelText("Announcement date")).toHaveValue("2026-11-05");

  type("Announcement source link", "https://example.com/b");
  press("Add funding round");
  expect(saved()[0].rounds).toHaveLength(2);
  expect(screen.getByLabelText("Round name")).toHaveValue("");
});

it("leaves the date empty once it was cleared whole", () => {
  type("Announcement date", "2026-11-05");
  type("Announcement date", "");
  fireEvent.blur(screen.getByLabelText("Announcement date"));
  type("Research company", "harbor");
  type("Research company", "orbit");
  expect(screen.getByLabelText("Announcement date")).toHaveValue("");
});

it("says that another tab deleted the research, and saves what was typed as a new record on the next press", () => {
  type("Research notes", "Half a page of notes.");
  act(() => { writeBrowserStorageJson(COMPANY_RESEARCH_KEY, []); });
  press("Save notes");
  expect(saved()).toEqual([]);
  expect(screen.getByText(/^Another tab deleted your research for Orbit/)).toHaveAttribute("role", "status");
  press("Save notes");
  expect(saved()).toEqual([{ id: "orbit", notes: "Half a page of notes.", rounds: [] }]);
});

it("asks before it deletes a company's notes and rounds", () => {
  press("Delete personal research for Orbit");
  expect(saved()).toHaveLength(1);

  press("Confirm delete personal research for Orbit");
  expect(saved()).toEqual([]);
  expect(screen.getByLabelText("Research notes")).toHaveValue("");
  expect(screen.getByLabelText("Research notes")).toHaveFocus();
  expect(screen.getByText("Personal notes and rounds deleted.")).toHaveAttribute("role", "status");
});
