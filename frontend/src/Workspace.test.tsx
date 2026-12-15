import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { setLanguage } from "./i18n";
import { Dialog } from "./Workspace";

afterEach(async () => {
  cleanup();
  await setLanguage("en");
});

describe("shared workspace components", () => {
  it("localizes the dialog close name and keeps an interpolated title inert", async () => {
    const title = '<img src=x onerror="alert(1)"> מסמך';
    const close = vi.fn();
    await setLanguage("he");
    render(<Dialog title={title} labelledBy="shared-dialog-title" close={close}><button>תוכן</button></Dialog>);

    expect(screen.getByRole("dialog", { name: title })).toBeInTheDocument();
    const closeButton = screen.getByRole("button", { name: `סגירת ${title}` });
    expect(closeButton).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
    expect(closeButton.getAttribute("aria-label")).toContain(title);
    await userEvent.click(closeButton);
    expect(close).toHaveBeenCalledOnce();
  });
});
