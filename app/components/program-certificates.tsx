"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileBadge,
  Lock,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import ConfirmModal from "@/app/components/confirm-modal";
import DataTable, { type Column } from "@/app/components/datatable";
import { usePortal } from "@/app/components/portal-context";
import { ErrorState, LoadingState } from "@/app/components/state-views";
import { useToast } from "@/app/components/toast";
import {
  CERTIFICATE_ACCEPT,
  formatCertificateFileSize,
  hasUploadedCertificate,
  validateCertificateFile,
} from "@/lib/certificate-file";
import {
  isCertificateAvailable,
  legacyCertificateLink,
  loadProgramCertificates,
  removeParticipantCertificate,
  resolveCertificateHref,
  saveParticipantCertificate,
} from "@/lib/certificates";
import {
  loadEvaluationStatus,
  loadEvaluationSubmitters,
} from "@/lib/evaluation-status";
import { isListedParticipant } from "@/lib/program-enrollment";
import { programRoutes, type ProgramType } from "@/lib/routes";
import { getRowsFromDB, getUsersFromDB } from "@/lib/supabase";
import type { Certificate, ProgramEnrollment, User } from "@/types/database";

type ProgramCertificatesProps = {
  programId: string;
  programType: ProgramType;
};

export function formatIssuedDate(value: string | null | undefined): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function teamLabelFor(programType: ProgramType): string {
  return programType === "training" ? "training team" : "internship team";
}

/** Open a certificate in a new tab (preview) or save it (download). */
async function openCertificate(
  certificate: Pick<Certificate, "file_path" | "file_name" | "pdf_link">,
  mode: "preview" | "download",
): Promise<boolean> {
  const href = await resolveCertificateHref(certificate, {
    download: mode === "download",
  });
  if (!href) return false;
  if (mode === "download" && hasUploadedCertificate(certificate.file_path)) {
    // The signed URL carries Content-Disposition: attachment, so the page
    // stays put while the browser saves the file.
    window.location.assign(href);
  } else {
    window.open(href, "_blank", "noopener,noreferrer");
  }
  return true;
}

export default function ProgramCertificates({
  programId,
  programType,
}: ProgramCertificatesProps) {
  const { isStaff, isLearnerView, loading } = usePortal();
  const routes = programRoutes(programType);
  const showStaffView = isStaff && !isLearnerView;

  if (loading) {
    return <LoadingState variant="spinner" message="Loading certificates…" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <Link
          href={routes.evaluation(programId)}
          className="px-4 py-2 text-xs font-bold rounded-lg text-slate-500 hover:bg-slate-50 transition-all flex items-center gap-1.5"
        >
          {showStaffView ? "1. Evaluation Summary" : "1. Submit Evaluation"}{" "}
          <BarChart3 className="w-3.5 h-3.5 text-[#2a7797]" />
        </Link>
        <span className="px-4 py-2 text-xs font-bold rounded-lg bg-[#2a7797]/10 text-[#2a7797]">
          {showStaffView ? "2. Certificates" : "2. My Certificate"}
        </span>
      </div>

      {showStaffView ? (
        <StaffCertificates programId={programId} programType={programType} />
      ) : (
        <LearnerCertificate programId={programId} programType={programType} />
      )}
    </div>
  );
}

/* ================= Staff: one row per participant ================= */

export type ParticipantCertificateRow = {
  /** Participant (user) id. */
  id: string;
  name: string;
  email: string;
  evaluationSubmitted: boolean;
  /** Has an uploaded file or a legacy link. */
  available: boolean;
  /** Has a certificate row but is no longer an enrolled learner. */
  notListed: boolean;
  certificate: Certificate | null;
};

type SortKey = "name" | "evaluationSubmitted" | "available";

export function buildParticipantCertificateRows(options: {
  programId: string;
  enrollments: ProgramEnrollment[];
  users: User[];
  certificates: Certificate[];
  submitters: ReadonlySet<string>;
}): ParticipantCertificateRow[] {
  const { programId, enrollments, users, certificates, submitters } = options;
  const learnerIds = new Set(users.map((u) => u.id));
  const userMap = new Map(users.map((u) => [u.id, u]));
  const certByParticipant = new Map(
    certificates
      .filter((c) => c.program_id === programId)
      .map((c) => [c.participant_id, c]),
  );

  const rows: ParticipantCertificateRow[] = [];
  const seen = new Set<string>();
  for (const enrollment of enrollments) {
    if (enrollment.program_id !== programId) continue;
    if (!isListedParticipant(enrollment.status, enrollment.user_id, learnerIds)) {
      continue;
    }
    if (seen.has(enrollment.user_id)) continue;
    const user = userMap.get(enrollment.user_id);
    if (!user) continue;
    seen.add(user.id);
    const certificate = certByParticipant.get(user.id) ?? null;
    rows.push({
      id: user.id,
      name: user.name,
      email: user.email,
      evaluationSubmitted: submitters.has(user.id),
      available: isCertificateAvailable(certificate),
      notListed: false,
      certificate,
    });
  }

  // Keep certificates for people no longer listed visible, so staff can
  // still remove them.
  for (const certificate of certByParticipant.values()) {
    if (seen.has(certificate.participant_id)) continue;
    const user = userMap.get(certificate.participant_id);
    rows.push({
      id: certificate.participant_id,
      name: user?.name ?? "Unknown participant",
      email: user?.email ?? "",
      evaluationSubmitted: submitters.has(certificate.participant_id),
      available: isCertificateAvailable(certificate),
      notListed: true,
      certificate,
    });
  }

  return rows;
}

function StaffCertificates({ programId, programType }: ProgramCertificatesProps) {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ParticipantCertificateRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortConfig, setSortConfig] = useState<{
    key: keyof ParticipantCertificateRow;
    direction: "asc" | "desc";
  } | null>({ key: "name", direction: "asc" });
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploadTarget, setUploadTarget] =
    useState<ParticipantCertificateRow | null>(null);
  const [removeTarget, setRemoveTarget] =
    useState<ParticipantCertificateRow | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  const learnerNoun = programType === "training" ? "trainee" : "intern";

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [enrollments, users, certificates, submitters] =
          await Promise.all([
            getRowsFromDB<ProgramEnrollment>("program_enrollment"),
            getUsersFromDB<User>(["trainee", "intern"]),
            loadProgramCertificates(programId),
            loadEvaluationSubmitters(programId),
          ]);
        if (cancelled) return;
        setRows(
          buildParticipantCertificateRows({
            programId,
            enrollments,
            users,
            certificates,
            submitters,
          }),
        );
        setLoadError(null);
      } catch (error) {
        console.error("Error loading certificates:", error);
        if (!cancelled) {
          setLoadError("Couldn't load certificates. Please try again.");
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [programId, reloadKey]);

  const updateRow = (participantId: string, certificate: Certificate | null) => {
    setRows((prev) =>
      prev.flatMap((row) => {
        if (row.id !== participantId) return [row];
        if (!certificate && row.notListed) return [];
        return [
          {
            ...row,
            certificate,
            available: isCertificateAvailable(certificate),
          },
        ];
      }),
    );
  };

  const chooseFile = (row: ParticipantCertificateRow) => {
    setUploadTarget(row);
    fileInputRef.current?.click();
  };

  const handleFileChosen = async (file: File | undefined) => {
    const target = uploadTarget;
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file || !target) return;

    const validationError = validateCertificateFile(file);
    if (validationError) {
      showToast(validationError, "error");
      return;
    }

    setBusyId(target.id);
    try {
      const saved = await saveParticipantCertificate({
        programId,
        participantId: target.id,
        file,
      });
      updateRow(target.id, saved);
      showToast(
        target.evaluationSubmitted
          ? `Uploaded ${target.name}'s certificate. They can download it now.`
          : `Uploaded ${target.name}'s certificate. They can download it once they submit the evaluation.`,
        "success",
      );
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Couldn't upload the certificate. Please try again.",
        "error",
      );
    } finally {
      setBusyId(null);
      setUploadTarget(null);
    }
  };

  const handleView = async (row: ParticipantCertificateRow) => {
    if (!row.certificate) return;
    setBusyId(row.id);
    try {
      const opened = await openCertificate(row.certificate, "preview");
      if (!opened) {
        showToast("Couldn't open that certificate. Please try again.", "error");
      }
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async () => {
    const target = removeTarget;
    if (!target?.certificate) return;
    setIsRemoving(true);
    try {
      await removeParticipantCertificate(target.certificate);
      updateRow(target.id, null);
      showToast(`Removed ${target.name}'s certificate.`, "success");
      setRemoveTarget(null);
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Couldn't remove the certificate. Please try again.",
        "error",
      );
    } finally {
      setIsRemoving(false);
    }
  };

  const handleSort = (key: keyof ParticipantCertificateRow) => {
    setSortConfig((prev) => ({
      key,
      direction:
        prev && prev.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
  };

  const visibleRows = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    const filtered = term
      ? rows.filter(
          (row) =>
            row.name.toLowerCase().includes(term) ||
            row.email.toLowerCase().includes(term),
        )
      : rows;
    if (!sortConfig) return filtered;
    const key = sortConfig.key as SortKey;
    const dir = sortConfig.direction === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const valA = a[key];
      const valB = b[key];
      if (typeof valA === "boolean" && typeof valB === "boolean") {
        if (valA !== valB) return (valA ? 1 : -1) * dir;
        return a.name.localeCompare(b.name);
      }
      return String(valA).localeCompare(String(valB)) * dir;
    });
  }, [rows, searchTerm, sortConfig]);

  const listedRows = rows.filter((row) => !row.notListed);
  const uploadedCount = listedRows.filter((row) => row.available).length;

  const columns: Column<ParticipantCertificateRow>[] = [
    {
      key: "name",
      label: "Participant",
      width: "30%",
      sortable: true,
      render: (row) => (
        <div className="min-w-0">
          <p className="font-bold text-slate-800 truncate">{row.name}</p>
          <p className="text-[11px] text-slate-400 truncate">
            {row.notListed ? "No longer enrolled" : row.email}
          </p>
        </div>
      ),
    },
    {
      key: "evaluationSubmitted",
      label: "Evaluation",
      width: "16%",
      sortable: true,
      render: (row) =>
        row.evaluationSubmitted ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded-full text-[10px] font-bold uppercase tracking-wider font-quicksand">
            <CheckCircle2 className="w-3 h-3" /> Submitted
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-50 text-slate-400 border border-slate-200 rounded-full text-[10px] font-bold uppercase tracking-wider font-quicksand">
            <XCircle className="w-3 h-3" /> Not yet
          </span>
        ),
    },
    {
      key: "available",
      label: "Certificate",
      width: "28%",
      sortable: true,
      render: (row) => {
        const cert = row.certificate;
        if (cert && hasUploadedCertificate(cert.file_path)) {
          const issued = formatIssuedDate(cert.issued_at);
          return (
            <div className="min-w-0">
              <p className="flex items-center gap-1 font-semibold text-slate-700 truncate">
                <FileBadge className="w-3.5 h-3.5 shrink-0 text-[#2a7797]" />
                <span className="truncate">{cert.file_name ?? "Certificate"}</span>
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                {formatCertificateFileSize(cert.file_size)}
                {issued ? ` · Uploaded ${issued}` : ""}
              </p>
            </div>
          );
        }
        if (cert && legacyCertificateLink(cert)) {
          return (
            <span className="text-[11px] font-semibold text-slate-500">
              External link (older record)
            </span>
          );
        }
        return (
          <span className="text-[11px] font-semibold text-slate-400 italic">
            Not uploaded
          </span>
        );
      },
    },
    {
      key: "actions",
      label: "",
      width: "26%",
      render: (row) => {
        const isBusy = busyId === row.id;
        const hasFile = hasUploadedCertificate(row.certificate?.file_path);
        return (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {row.available && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleView(row)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-[#eaf7f6] text-[#247974] hover:bg-[#deefed] disabled:opacity-60 transition-colors"
                aria-label={`View ${row.name}'s certificate`}
              >
                {hasFile ? (
                  <Eye className="w-3.5 h-3.5" />
                ) : (
                  <ExternalLink className="w-3.5 h-3.5" />
                )}
                View
              </button>
            )}
            {!row.notListed && (
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => chooseFile(row)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg bg-[#2a7797] text-white hover:bg-[#1f5a73] disabled:opacity-60 transition-colors"
                aria-label={`${hasFile ? "Replace" : "Upload"} ${row.name}'s certificate`}
              >
                {isBusy && uploadTarget?.id === row.id ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : hasFile ? (
                  <RefreshCw className="w-3.5 h-3.5" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {isBusy && uploadTarget?.id === row.id
                  ? "Uploading…"
                  : hasFile
                    ? "Replace"
                    : "Upload"}
              </button>
            )}
            {row.certificate && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setRemoveTarget(row)}
                className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg disabled:opacity-60 transition-colors"
                aria-label={`Remove ${row.name}'s certificate`}
                title="Remove certificate"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="font-aileron bg-surface border border-slate-300/60 rounded-[24px] p-4 md:p-6 shadow-xl shadow-slate-400/10 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-100">
        <div className="flex items-start gap-2">
          <Award className="w-5 h-5 mt-0.5 text-[#f57f17]" />
          <div>
            <h2 className="text-sm font-extrabold text-slate-800 uppercase tracking-wide">
              Certificates
            </h2>
            <p className="text-[11px] font-semibold text-slate-400 max-w-xl">
              Upload each {learnerNoun}&apos;s certificate as a PDF, PNG, or
              JPEG. They can download it once they have submitted the
              evaluation, and get a notification when it&apos;s uploaded.
            </p>
          </div>
        </div>
        <div className="flex flex-col sm:items-end gap-2">
          <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
            {uploadedCount} of {listedRows.length} uploaded
          </span>
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search participants…"
              aria-label="Search participants"
              className="w-full h-9 pl-9 pr-3 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 placeholder:text-slate-400 outline-none focus:ring-4 focus:ring-[#4ec2bb]/10 focus:border-[#4ec2bb]"
            />
          </div>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={CERTIFICATE_ACCEPT}
        className="hidden"
        data-testid="certificate-file-input"
        onChange={(e) => void handleFileChosen(e.target.files?.[0])}
      />

      {isLoading ? (
        <LoadingState message="Loading certificates…" />
      ) : loadError ? (
        <ErrorState
          message={loadError}
          onRetry={() => {
            setIsLoading(true);
            setReloadKey((key) => key + 1);
          }}
        />
      ) : (
        <DataTable
          columns={columns}
          data={visibleRows}
          sortConfig={sortConfig}
          onSort={handleSort}
          emptyMessage={
            rows.length === 0
              ? `No ${learnerNoun}s are enrolled in this program yet.`
              : "No participants match your search."
          }
        />
      )}

      <ConfirmModal
        isOpen={removeTarget !== null}
        title="Remove certificate?"
        message={
          removeTarget ? (
            <>
              This deletes {removeTarget.name}&apos;s certificate file. They
              won&apos;t be able to download it until you upload it again.
            </>
          ) : (
            ""
          )
        }
        confirmLabel="Remove"
        tone="danger"
        icon={Trash2}
        isConfirming={isRemoving}
        onClose={() => {
          if (!isRemoving) setRemoveTarget(null);
        }}
        onConfirm={() => void handleRemove()}
      />
    </div>
  );
}

/* ================= Learner: My Certificate ================= */

type LearnerState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "evaluation_pending"; evaluationOpen: boolean }
  | { kind: "not_ready" }
  | { kind: "ready"; certificate: Certificate };

function LearnerCertificate({ programId, programType }: ProgramCertificatesProps) {
  const { showToast } = useToast();
  const routes = programRoutes(programType);
  const teamLabel = teamLabelFor(programType);
  const [state, setState] = useState<LearnerState>({ kind: "loading" });
  const [busy, setBusy] = useState<"preview" | "download" | null>(null);

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<LearnerState> => {
      const status = await loadEvaluationStatus(programId);
      if (!status.submitted) {
        return {
          kind: "evaluation_pending",
          evaluationOpen: status.evaluation?.is_open ?? false,
        };
      }
      const userId = status.user?.id;
      const certificates = await loadProgramCertificates(programId);
      const mine =
        certificates.find((c) => c.participant_id === userId) ?? null;
      return mine && isCertificateAvailable(mine)
        ? { kind: "ready", certificate: mine }
        : { kind: "not_ready" };
    };
    load()
      .catch((error: unknown): LearnerState => {
        console.error("Error loading your certificate:", error);
        return { kind: "error" };
      })
      .then((next) => {
        if (!cancelled) setState(next);
      });
    return () => {
      cancelled = true;
    };
  }, [programId, reloadKey]);

  const handleOpen = async (mode: "preview" | "download") => {
    if (state.kind !== "ready") return;
    setBusy(mode);
    try {
      const opened = await openCertificate(state.certificate, mode);
      if (!opened) {
        showToast(
          "Couldn't open your certificate. Please refresh the page and try again.",
          "error",
        );
      }
    } finally {
      setBusy(null);
    }
  };

  const card =
    "bg-surface border border-slate-300/60 rounded-[24px] p-6 shadow-xl shadow-slate-400/10";

  if (state.kind === "loading") {
    return (
      <div className={card}>
        <LoadingState variant="spinner" message="Loading your certificate…" />
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className={card}>
        <ErrorState
          message="Couldn't load your certificate. Please try again."
          onRetry={() => {
            setState({ kind: "loading" });
            setReloadKey((key) => key + 1);
          }}
        />
      </div>
    );
  }

  if (state.kind === "evaluation_pending") {
    return (
      <div className={card}>
        <div className="bg-[#f2f2f2] border border-slate-300/60 rounded-[24px] p-8 text-center space-y-4 max-w-md mx-auto">
          <Lock className="w-10 h-10 text-slate-400 mx-auto" />
          <div>
            <h3 className="text-lg font-bold text-slate-800 font-sans">
              Submit the Evaluation First
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {state.evaluationOpen
                ? "Your certificate unlocks once you submit the program evaluation."
                : `Your certificate unlocks once you submit the program evaluation. The ${teamLabel} will open it at the end of the program.`}
            </p>
          </div>
          {state.evaluationOpen && (
            <Link
              href={routes.evaluation(programId)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2a7797] text-white hover:bg-[#1f5a73] rounded-xl text-xs font-bold shadow-sm transition-all"
            >
              <BarChart3 className="w-3.5 h-3.5" /> Go to the evaluation
            </Link>
          )}
        </div>
      </div>
    );
  }

  if (state.kind === "not_ready") {
    return (
      <div className={card}>
        <div className="bg-[#f2f2f2] border border-slate-300/60 rounded-[24px] p-8 text-center space-y-4 max-w-md mx-auto">
          <Clock className="w-10 h-10 text-[#2a7797] mx-auto" />
          <div>
            <h3 className="text-lg font-bold text-slate-800 font-sans">
              Certificate Not Ready Yet
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Thank you for submitting the evaluation. The {teamLabel} will
              upload your certificate soon, and you&apos;ll get a notification
              when it&apos;s ready.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const { certificate } = state;
  const hasFile = hasUploadedCertificate(certificate.file_path);
  const issued = formatIssuedDate(certificate.issued_at);

  return (
    <div className={card}>
      <div className="bg-[#f2f2f2] border border-slate-300/60 rounded-[24px] p-8 text-center space-y-4 max-w-md mx-auto">
        <Award className="w-12 h-12 text-[#f57f17] mx-auto" />
        <div>
          <h3 className="text-lg font-bold text-slate-800 font-sans">
            Your Certificate Is Ready
          </h3>
          {hasFile && (
            <p className="text-xs font-semibold text-slate-600 mt-1 break-all">
              {certificate.file_name ?? "Certificate"}
            </p>
          )}
          {issued && (
            <p className="text-[11px] text-slate-400 mt-0.5">Issued {issued}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {hasFile ? (
            <>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleOpen("preview")}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold shadow-sm disabled:opacity-60 transition-all"
              >
                <Eye className="w-3.5 h-3.5" /> Preview
              </button>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void handleOpen("download")}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2a7797] text-white hover:bg-[#1f5a73] rounded-xl text-xs font-bold shadow-sm disabled:opacity-60 transition-all"
              >
                <Download className="w-3.5 h-3.5" />
                {busy === "download" ? "Preparing…" : "Download"}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void handleOpen("preview")}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#2a7797] text-white hover:bg-[#1f5a73] rounded-xl text-xs font-bold shadow-sm disabled:opacity-60 transition-all"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Open certificate
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
