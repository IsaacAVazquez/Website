import { fireEvent, render, screen } from "@testing-library/react";
import ApplicationEditDialog from "../ApplicationEditDialog";
import type { MBAJob, MBATrackedApplication } from "@/types/mba-jobs";

function buildApplication(
  overrides: Partial<MBATrackedApplication> = {}
): MBATrackedApplication {
  const job: MBAJob = {
    id: "stripe-1",
    companyId: "stripe",
    companyName: "Stripe",
    title: "MBA Product Intern",
    location: "San Francisco, CA",
    department: "Product",
    applyUrl: "https://example.com/stripe/apply",
    postedAt: "2026-04-14T16:00:00.000Z",
    atsType: "greenhouse",
    category: "fintech",
    snippet: "Summer associate role for product-minded MBA students.",
    roleType: "internship",
    roleFamilies: ["product"],
  };
  return {
    id: "app-1",
    jobId: job.id,
    jobSnapshot: {
      ...job,
      capturedAt: "2026-04-14T18:30:00.000Z",
      source: "live-feed",
    },
    status: "saved",
    priority: "medium",
    notes: "",
    contact: "",
    sourceUrl: job.applyUrl,
    followUpDate: null,
    deadline: null,
    createdAt: "2026-04-14T18:30:00.000Z",
    updatedAt: "2026-04-14T18:30:00.000Z",
    appliedAt: null,
    archivedAt: null,
    ...overrides,
  };
}

describe("ApplicationEditDialog", () => {
  it("keeps Save disabled until both company and role have non-blank values", () => {
    const onSave = jest.fn();
    render(
      <ApplicationEditDialog
        isOpen
        application={null}
        onClose={jest.fn()}
        onSave={onSave}
      />
    );

    const saveButton = screen.getByRole("button", { name: "Save application" });
    expect(saveButton).toBeDisabled();

    // Whitespace-only company does not satisfy the trim() gate.
    fireEvent.change(screen.getByLabelText("Company"), {
      target: { value: "   " },
    });
    fireEvent.change(screen.getByLabelText("Role"), {
      target: { value: "Product Intern" },
    });
    expect(saveButton).toBeDisabled();

    // Real company but blank role still blocks saving.
    fireEvent.change(screen.getByLabelText("Company"), {
      target: { value: "Stripe" },
    });
    fireEvent.change(screen.getByLabelText("Role"), {
      target: { value: "   " },
    });
    expect(saveButton).toBeDisabled();

    // Both non-blank enables it.
    fireEvent.change(screen.getByLabelText("Role"), {
      target: { value: "Product Intern" },
    });
    expect(saveButton).toBeEnabled();

    fireEvent.click(saveButton);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ companyName: "Stripe", title: "Product Intern" }),
      null
    );
  });

  it("says a rationale needs a fit score, since saving drops one without it", () => {
    render(<ApplicationEditDialog isOpen application={null} onClose={jest.fn()} onSave={jest.fn()} />);
    const status = screen.getAllByRole("status").at(-1);
    expect(status).toBeEmptyDOMElement();

    fireEvent.change(screen.getByLabelText("Fit rationale"), { target: { value: "Strong match." } });
    expect(status).toHaveTextContent("Add a fit score to keep this rationale");
    fireEvent.change(screen.getByLabelText("Fit score (0 to 100)"), { target: { value: "88" } });
    expect(status).toBeEmptyDOMElement();
  });

  it("holds a save over an address or a folder it can't read, and says so only once the field is left", () => {
    const onSave = jest.fn(() => true);
    render(<ApplicationEditDialog isOpen application={null} onClose={jest.fn()} onSave={onSave} />);
    const statuses = screen.getAllByRole("status");
    const type = (label: string, value: string) =>
      fireEvent.change(screen.getByLabelText(label), { target: { value } });
    const save = () => fireEvent.click(screen.getByRole("button", { name: "Save application" }));
    type("Company", "Acme");
    type("Role", "Analyst");

    [
      { label: "Application URL", bad: "see the email", says: "isn’t a web address", good: "jobs.example.com/role" },
      { label: "Source URL", bad: "a friend", says: "isn’t a web address", good: "https://example.com/post" },
      { label: "Materials folder", bad: "/Users/me/roles", says: "must look like private/job-search/roles/acme", good: "private/acme" },
    ].forEach(({ label, bad, says, good }, index) => {
      const field = screen.getByLabelText(label);
      type(label, bad);
      expect(statuses[index]).toBeEmptyDOMElement();
      fireEvent.blur(field);
      expect(statuses[index]).toHaveTextContent(`${label} ${says}`);
      type(label, bad.slice(0, -1));
      expect(statuses[index]).toBeEmptyDOMElement();

      save();
      expect(onSave).not.toHaveBeenCalled();
      expect(field).toHaveFocus();
      expect(field).toHaveValue(bad.slice(0, -1));
      expect(field).toHaveAccessibleDescription(`${label} ${says}`);
      type(label, good);
    });

    // The press leaves focus in the field, so a problem that takes a line can't move Save out from under it.
    expect(fireEvent.mouseDown(screen.getByRole("button", { name: "Save application" }))).toBe(false);
    save();
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        applyUrl: "jobs.example.com/role",
        sourceUrl: "https://example.com/post",
        materialsDir: "private/acme",
      }),
      null
    );
  });

  it("closes for a press on the backdrop, and not for a drag out of a field that ends there", () => {
    const onClose = jest.fn();
    render(<ApplicationEditDialog isOpen application={null} onClose={onClose} onSave={jest.fn()} />);
    const backdrop = screen.getByRole("presentation");
    fireEvent.mouseDown(screen.getByLabelText("Notes"));
    fireEvent.click(backdrop);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(backdrop);
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps what was typed when the application is gone, and saves it as a new one", () => {
    const application = buildApplication();
    const onSave = jest.fn().mockReturnValueOnce(false).mockReturnValue(true);
    render(<ApplicationEditDialog isOpen application={application} onClose={jest.fn()} onSave={onSave} />);
    fireEvent.change(screen.getByLabelText("Notes"), { target: { value: "Call back Friday." } });
    const typed = expect.objectContaining({ companyName: "Stripe", notes: "Call back Friday." });
    const save = screen.getByRole("button", { name: "Save application" });

    fireEvent.click(save);
    expect(onSave).toHaveBeenLastCalledWith(typed, application);
    const message = screen.getByRole("alert");
    expect(message).toHaveTextContent(/^This application is no longer in the pipeline/);
    expect(message).toHaveFocus();
    expect(screen.getByRole("heading", { name: "Add application" })).toBeVisible();
    expect(screen.getByLabelText("Notes")).toHaveValue("Call back Friday.");

    // The second half of a double click doesn't add what the first half just said is gone.
    fireEvent.click(save, { detail: 2 });
    expect(onSave).toHaveBeenCalledTimes(1);
    fireEvent.click(save);
    expect(onSave).toHaveBeenLastCalledWith(typed, null);
  });

  it("opens enabled when seeded with a populated application", () => {
    const application = buildApplication();
    const onSave = jest.fn();
    render(
      <ApplicationEditDialog
        isOpen
        application={application}
        onClose={jest.fn()}
        onSave={onSave}
      />
    );

    expect(screen.getByRole("heading", { name: "Edit application" })).toBeVisible();
    const saveButton = screen.getByRole("button", { name: "Save application" });
    expect(saveButton).toBeEnabled();

    fireEvent.change(screen.getByLabelText("Fit score (0 to 100)"), { target: { value: "88" } });
    fireEvent.change(screen.getByLabelText("Fit rationale"), { target: { value: "Strong match." } });
    fireEvent.change(screen.getByLabelText("Applied via"), { target: { value: "Referral" } });
    fireEvent.change(screen.getByLabelText("Materials folder"), {
      target: { value: "private/job-search/roles/stripe-pm" },
    });

    fireEvent.click(saveButton);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        companyName: "Stripe",
        title: "MBA Product Intern",
        fitScore: "88",
        fitRationale: "Strong match.",
        appliedVia: "Referral",
        materialsDir: "private/job-search/roles/stripe-pm",
      }),
      application
    );
  });
});
