import { type KeyboardEvent, type ReactNode, type RefObject, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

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

export function Dialog({ title, children, close, labelledBy, initialFocusRef }: {
  title: string;
  children: ReactNode;
  close: () => void;
  labelledBy: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
}) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    (initialFocusRef?.current ?? dialog.current?.querySelector<HTMLElement>("input, textarea, select, button"))?.focus();
  }, [initialFocusRef]);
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
      <div className="workspace-dialog__header"><h2 id={labelledBy}>{title}</h2><button className="icon-button" type="button" aria-label={t("common.closeDialog", { title })} onClick={close}>×</button></div>
      {children}
    </div>
  </div>;
}

export function Advanced({ label, children, open = false }: { label: string; children: ReactNode; open?: boolean }) {
  return <details className="advanced-disclosure" open={open}><summary>{label}</summary><div className="advanced-disclosure__content">{children}</div></details>;
}
