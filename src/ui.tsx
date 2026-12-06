import { useEffect, useRef } from "react";
import type { ReactNode } from "react";
import { AlertTriangle, Check, Circle, CircleX, GitBranch, GitFork, Layers2, ListFilter, LoaderCircle, SlidersHorizontal, X } from "lucide-react";
import { stageLabels } from "../shared/contracts.ts";
import type { Run } from "../shared/contracts.ts";

export const patternIcons = { rule: SlidersHorizontal, transition: GitFork, view: Layers2, aliases: GitBranch, provenance: ListFilter };
export const modeLabels: Record<Run["mode"], string> = {
  sample: "Sample task", guided: "Guided generation", model: "Model generation", replay: "Replay",
};
export const finished = (stage: Run["stage"]) => stage === "failed" || stage === "validated";

export function Status({ status, label }: { status: "pass" | "fail" | "error" | "skip" | "pending"; label?: string }) {
  const Icon = { pass: Check, fail: CircleX, error: AlertTriangle, skip: Circle, pending: LoaderCircle }[status];
  return <span className={`test-status ${status}`}><Icon size={14} aria-hidden="true" />
    {label ?? { pass: "Pass", fail: "Fail", error: "Error", skip: "Skipped", pending: "Running" }[status]}
  </span>;
}

export function RunStatus({ stage }: { stage: Run["stage"] }) {
  const status = stage === "validated" ? "pass" : stage === "failed" ? "error" : "pending";
  return <Status status={status} label={stageLabels[stage]} />;
}

export function Modal({ title, onClose, children, kind = "default" }: {
  title: string; onClose: () => void; children: ReactNode; kind?: "default" | "drawer" | "search";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
    return () => dialog.close();
  }, []);

  return <dialog ref={ref} className={`foundry-modal ${kind}`} aria-label={title}
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === ref.current) onClose(); }}>
    <div className="dialog-content">
      <div className="modal-heading">
        <h2>{title}</h2>
        <button type="button" className="icon-btn" aria-label="Close dialog" onClick={onClose}><X size={19} /></button>
      </div>
      {children}
    </div>
  </dialog>;
}
