import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TopicFold } from "../TopicFold";

it("opens when the address says so, and writes each change back beside the rest of the address", async () => {
  window.history.replaceState(null, "", "/?utm_source=a&archive=all");
  render(
    <TopicFold count={4}>
      <p>Older article</p>
    </TopicFold>,
  );
  const fold = screen.getByRole("group");
  expect(fold).toHaveAttribute("open");

  fireEvent.click(screen.getByText("Hide the other 4 articles"));
  await waitFor(() => expect(window.location.search).toBe("?utm_source=a"));
  expect(fold).not.toHaveAttribute("open");

  fireEvent.click(screen.getByText("Show the other 4 articles"));
  await waitFor(() => expect(window.location.search).toBe("?utm_source=a&archive=all"));
  expect(fold).toHaveAttribute("open");
});
