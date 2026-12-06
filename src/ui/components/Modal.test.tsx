import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";

function Harness({ onClose = vi.fn() }: { onClose?: () => void }) {
  const [open, setOpen] = useState(true);

  const close = () => {
    onClose();
    setOpen(false);
  };

  return (
    <>
      <button type="button">Außerhalb</button>
      {open ? (
        <Modal
          title="Testdialog"
          onClose={close}
          footer={
            <>
              <button type="button">Abbrechen</button>
              <button type="button">Bestätigen</button>
            </>
          }
        >
          <label>
            Name
            <input autoFocus />
          </label>
        </Modal>
      ) : null}
    </>
  );
}

describe("Modal", () => {
  it("setzt den Fokus in den Dialog und schließt mit Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);

    const input = screen.getByLabelText("Name");
    expect(input).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("hält den Tastaturfokus innerhalb des Dialogs", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const close = screen.getByRole("button", { name: "Schließen" });
    const confirm = screen.getByRole("button", { name: "Bestätigen" });

    confirm.focus();
    await user.tab();
    expect(close).toHaveFocus();

    await user.tab({ shift: true });
    expect(confirm).toHaveFocus();
  });
});
