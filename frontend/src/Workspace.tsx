import { type KeyboardEvent, type ReactNode, useEffect, useRef } from "react";

export function PageHeader({ eyebrow, title, description, actions }: {
  eyebrow: string;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return <header className="page-header workspace-header">
    <div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {actions && <div className="workspace-header__actions">{actions}</div>}
  </header>;
}

export function Dialog({ title, children, close, labelledBy }: {
  title: string;
  children: ReactNode;
  close: () => void;
  labelledBy: string;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => dialog.current?.querySelector<HTMLElement>("input, textarea, select, button")?.focus(), []);
  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") { event.preventDefault(); close(); return; }
    if (event.key !== "Tab") return;
    const focusable = [...(dialog.current?.querySelectorAll<HTMLElement>("input:not(:disabled), textarea:not(:disabled), select:not(:disabled), button:not(:disabled), a[href]") ?? [])];
    if (!focusable.length) return;
    const first = focusable[0], last = focusable.at(-1)!;
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
    <div ref={dialog} className="workspace-dialog" role="dialog" aria-modal="true" aria-labelledby={labelledBy} onKeyDown={keys}>
      <div className="workspace-dialog__header"><h2 id={labelledBy}>{title}</h2><button className="icon-button" type="button" aria-label={`Close ${title}`} onClick={close}>×</button></div>
      {children}
    </div>
  </div>;
}

export function Advanced({ label, children, open = false }: { label: string; children: ReactNode; open?: boolean }) {
  return <details className="advanced-disclosure" open={open}><summary>{label}</summary><div className="advanced-disclosure__content">{children}</div></details>;
}
