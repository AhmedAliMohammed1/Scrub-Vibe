import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useKeptForm } from "../../packages/shared/src/lib/use-kept-form";

function Form({ result }: { result: "error" | "success" }) {
  const [state, action, , keepTyped] = useKeptForm<{ status: string }>(async () => ({ status: result }), { status: "idle" });
  return (
    <form action={action} ref={keepTyped}>
      <input aria-label="name" name="name" />
      <button type="submit">Send</button>
      <p>{state.status}</p>
    </form>
  );
}

async function send(result: "error" | "success") {
  render(<Form result={result} />);
  fireEvent.change(screen.getByLabelText("name"), { target: { value: "Mona" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await screen.findByText(result);
}

afterEach(cleanup);

describe("a form after its action", () => {
  it("keeps what was typed when there is an error", async () => {
    await send("error");
    expect(screen.getByLabelText("name")).toHaveValue("Mona");
  });

  it("still empties after success", async () => {
    await send("success");
    expect(screen.getByLabelText("name")).toHaveValue("");
  });
});
