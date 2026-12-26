import { act, fireEvent, render, screen } from "@testing-library/react";
import { DetailStatus } from "../DetailStatus";

const FAILED = "Unable to load team snapshot.";
const onRetry = jest.fn();

function Drawer({ isLoading = false, error = null }: { isLoading?: boolean; error?: string | null }) {
  return (
    <div role="dialog" aria-label="Boston Celtics" tabIndex={-1}>
      <button type="button">Close details</button>
      <DetailStatus isLoading={isLoading} loadingText="Loading team snapshot…" error={error} onRetry={onRetry} />
    </div>
  );
}

const tryAgain = () => screen.getByRole("button", { name: "Try again" });

describe("DetailStatus", () => {
  beforeEach(() => onRetry.mockClear());

  it("has its status line in the panel before there is anything to say", () => {
    const { rerender } = render(<Drawer />);
    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();

    rerender(<Drawer error={FAILED} />);
    expect(status).toHaveTextContent(FAILED);
    expect(tryAgain()).toBeVisible();
  });

  it("keeps the button and its focus while the new request runs, and sends one request a press", () => {
    const { rerender } = render(<Drawer error={FAILED} />);
    const button = tryAgain();
    button.focus();
    fireEvent.click(button);
    rerender(<Drawer isLoading />);

    expect(screen.getByRole("status")).toHaveTextContent("Loading team snapshot…");
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(button);
    expect(onRetry).toHaveBeenCalledTimes(1);

    rerender(<Drawer error={FAILED} />);
    expect(screen.getByRole("status")).toHaveTextContent(FAILED);
    expect(button).toHaveFocus();
    expect(button).not.toHaveAttribute("aria-disabled");
  });

  it("hands focus to the dialog once the request works, unless focus has moved on", () => {
    const { rerender } = render(<Drawer error={FAILED} />);
    const retryThenLoad = () => {
      fireEvent.click(tryAgain());
      rerender(<Drawer isLoading />);
    };

    tryAgain().focus();
    retryThenLoad();
    rerender(<Drawer />);
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveFocus();

    rerender(<Drawer error={FAILED} />);
    retryThenLoad();
    const close = screen.getByRole("button", { name: "Close details" });
    close.focus();
    rerender(<Drawer />);
    expect(close).toHaveFocus();
  });

  it("holds focus the same way when the page's own refresh sends the request", () => {
    const { rerender } = render(<Drawer error={FAILED} />);
    act(() => tryAgain().focus());
    rerender(<Drawer isLoading />);
    expect(tryAgain()).toHaveFocus();
    rerender(<Drawer />);
    expect(screen.getByRole("dialog")).toHaveFocus();
  });
});
