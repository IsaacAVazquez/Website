import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { RetryButton } from "../RetryButton";

it("hands focus to the block around it, which stays when the retry takes the button away", () => {
  function Block() {
    const [failed, setFailed] = useState(true);
    return (
      <section aria-label="Rankings" tabIndex={-1}>
        {failed ? <RetryButton className="ffb-btn" onRetry={() => setFailed(false)} /> : <p>Loading…</p>}
      </section>
    );
  }
  render(<Block />);
  const button = screen.getByRole("button", { name: "Try again" });
  button.focus();
  fireEvent.click(button);
  expect(button).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Rankings" })).toHaveFocus();
});

it("leaves focus alone where only the page's main could take it, so the next Tab goes on from this place", () => {
  render(<main tabIndex={-1}><RetryButton className="ffb-btn" onRetry={() => {}} /></main>);
  const button = screen.getByRole("button", { name: "Try again" });
  button.focus();
  fireEvent.click(button);
  expect(button).toHaveFocus();
});
