"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bell,
  ExternalLink,
  CheckCheck,
  FileCheck2,
  BadgeCheck,
  Eye,
  MessageSquareWarning,
  ShieldAlert,
  Calendar,
  Check,
  Clock,
  CircleHelp,
  UserPlus,
  Award,
} from "lucide-react";
import {
  accessRequestLabel,
  approveAnalysis,
  certificateReadyHref,
  certificateReadyLabel,
  completeAnalysisReview,
  getApprovalStatusLabel,
  getApprovalUiState,
  getMyNotifications,
  getNotificationKind,
  getReviewStageLabel,
  getReviewStageUiState,
  isAccessRequestedNotification,
  isApprovalCompleteNotification,
  isCertificateReadyNotification,
  isIncidentAssignedNotification,
  isFaqNotification,
  isSentBackNotification,
  isTaskComingUpNotification,
  isTaskPastDueNotification,
  markAllNotificationsRead,
  markNotificationRead,
  openReportForApproval,
  openReportForReview,
  requestAnalysisChanges,
  requestAnalysisRevision,
  shouldPreviewSignedLastPage,
  subscribeToNotifications,
  type AppNotification,
  type NotificationKind,
} from "@/lib/notifications";
import { resolveReportUrl } from "@/lib/service-report-file";
import { isMissingSignatureError } from "@/lib/user-signature";
import type { SignatureRect } from "@/lib/signature-placement";
import { getCurrentUser } from "@/lib/supabase";
import { routes } from "@/lib/routes";
import {
  comingUpWhenLabel,
  markReminderTaskCompleted,
  onTaskCompleted,
  taskComingUpHref,
  taskComingUpNotificationCopy,
  taskComingUpWhen,
  taskPastDueNotificationCopy,
  taskReminderHref,
} from "@/lib/task-reminders";
import RequestChangesModal from "./request-changes-modal";
import MySignatureModal from "./my-signature-modal";
import SignatureConfirmModal from "./signature-confirm-modal";
import ReportLastPageModal from "./report-last-page-modal";

function kindTitle(kind: NotificationKind, n: AppNotification): string {
  switch (kind) {
    case "revision_request":
      return "Revision requested";
    case "change_request":
      return "Changes requested";
    case "approval_complete":
      return "Report approved";
    case "review_request":
      return getReviewStageLabel(getReviewStageUiState(n.review_status));
    case "approval_request":
      return getApprovalStatusLabel(getApprovalUiState(n.submission_status));
    case "incident_assigned":
      return "Incident assigned to you";
    case "task_coming_up": {
      const when = taskComingUpWhen(n.payload);
      return when ? comingUpWhenLabel(when) : "Upcoming";
    }
    case "task_past_due":
      return "Past due";
    case "faq_answer_added":
      return "New answer in the Forum";
    case "faq_comment_added":
      return "New comment in the Forum";
    case "faq_question_added":
      return "New Forum question";
    case "access_requested":
      return "Access requested";
    case "certificate_ready":
      return "Certificate ready";
  }
}

export function NotificationBell() {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sendBackTarget, setSendBackTarget] = useState<AppNotification | null>(
    null,
  );
  const [signaturePrompt, setSignaturePrompt] = useState<{
    analysisId: string;
    action: "review" | "approve";
  } | null>(null);
  const [signOff, setSignOff] = useState<{
    notification: AppNotification;
    action: "review" | "approve";
  } | null>(null);
  const [lastPageTarget, setLastPageTarget] = useState<AppNotification | null>(
    null,
  );
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    getCurrentUser().then((u) => setUserId(u?.id ?? null));
  }, []);

  useEffect(() => {
    getMyNotifications({ unreadOnly: true }).then(setNotifications);
  }, []);

  useEffect(() => {
    return onTaskCompleted((taskId) => {
      setNotifications((prev) =>
        prev.filter(
          (item) =>
            !(
              isTaskPastDueNotification(item) &&
              item.payload.task_id === taskId
            ),
        ),
      );
    });
  }, []);

  useEffect(() => {
    if (!userId) return;
    const unsub = subscribeToNotifications(userId, (n) => {
      setNotifications((prev) => {
        if (prev.some((item) => item.id === n.id)) return prev;
        return [{ ...n, is_read: false }, ...prev];
      });
    });
    return unsub;
  }, [userId]);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // After the panel closes, drop items already marked read so the next open
  // only shows whatever is still unread (usually nothing).
  useEffect(() => {
    if (isOpen) return;
    setNotifications((prev) => prev.filter((n) => !n.is_read));
  }, [isOpen]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const sendBackKind = sendBackTarget
    ? getNotificationKind(sendBackTarget)
    : null;

  async function markOneReadLocal(id: string) {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)),
    );
    try {
      await markNotificationRead(id);
    } catch (error) {
      console.error(error);
    }
  }

  async function handleOpenChange(nextOpen: boolean) {
    setIsOpen(nextOpen);
    if (!nextOpen) return;

    const hasUnread = notifications.some((n) => !n.is_read);
    if (!hasUnread) return;

    // Opening the bell counts as reading: clear the badge, keep the list
    // visible for this session so actions (review / approve) stay available.
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    try {
      await markAllNotificationsRead();
    } catch (error) {
      console.error(error);
    }
  }

  async function handleMarkRead(id: string) {
    setBusyId(id);
    try {
      await markNotificationRead(id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkTaskComplete(n: AppNotification) {
    const taskId = n.payload.task_id?.trim();
    if (!taskId) return;
    setBusyId(n.id);
    try {
      await markReminderTaskCompleted(taskId);
      await markNotificationRead(n.id);
      setNotifications((prev) => prev.filter((item) => item.id !== n.id));
    } catch (error) {
      console.error(error);
    } finally {
      setBusyId(null);
    }
  }

  async function handleMarkAllRead() {
    await markAllNotificationsRead();
    setNotifications([]);
  }

  async function handleOpenReport(n: AppNotification) {
    const kind = getNotificationKind(n);
    setBusyId(n.id);
    try {
      if (!n.is_read) {
        void markOneReadLocal(n.id);
      }
      if (shouldPreviewSignedLastPage(n)) {
        setIsOpen(false);
        setLastPageTarget(n);
        return;
      }
      if (kind === "review_request") {
        await openReportForReview(n);
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === n.id
              ? { ...item, review_status: "In review", is_read: true }
              : item,
          ),
        );
      } else if (kind === "approval_request") {
        await openReportForApproval(n);
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === n.id
              ? { ...item, submission_status: "Under review", is_read: true }
              : item,
          ),
        );
      }

      const url = await resolveReportUrl(
        n.payload.service_report_file_path,
        n.payload.service_report_link,
        n.payload.service_report_file_name,
      );
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      console.error(error);
    } finally {
      setBusyId(null);
    }
  }

  async function handleOpenApprovedReport(n: AppNotification) {
    setBusyId(n.id);
    try {
      if (!n.is_read) {
        void markOneReadLocal(n.id);
      }
      if (shouldPreviewSignedLastPage(n)) {
        setIsOpen(false);
        setLastPageTarget(n);
        return;
      }
      const url = await resolveReportUrl(
        n.payload.service_report_file_path,
        n.payload.service_report_link,
        n.payload.service_report_file_name,
      );
      if (url) {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      console.error(error);
    } finally {
      setBusyId(null);
    }
  }

  function openSignOff(n: AppNotification, action: "review" | "approve") {
    if (!n.payload.analysis_id) return;
    setIsOpen(false);
    setSignOff({ notification: n, action });
  }

  async function submitSignOff(rect: SignatureRect) {
    const target = signOff;
    const analysisId = target?.notification.payload.analysis_id;
    if (!target || !analysisId) {
      throw new Error("Missing analysis reference for this notification.");
    }
    setBusyId(target.notification.id);
    try {
      if (target.action === "review") {
        await completeAnalysisReview(analysisId, undefined, rect);
      } else {
        await approveAnalysis(analysisId, rect);
      }
      await markNotificationRead(target.notification.id);
      setNotifications((prev) =>
        prev.filter((item) => item.id !== target.notification.id),
      );
      setSignOff(null);
    } catch (error) {
      console.error(error);
      if (isMissingSignatureError(error)) {
        setSignaturePrompt({ analysisId, action: target.action });
      }
      throw error;
    } finally {
      setBusyId(null);
    }
  }

  async function handleSendBack(body: string) {
    const target = sendBackTarget;
    const analysisId = target?.payload.analysis_id;
    if (!target || !analysisId) return;

    const kind = getNotificationKind(target);
    if (kind === "review_request") {
      await requestAnalysisRevision(analysisId, body);
    } else {
      await requestAnalysisChanges(analysisId, body);
    }
    setNotifications((prev) => prev.filter((item) => item.id !== target.id));
  }

  return (
    <div className="relative flex-shrink-0" ref={dropdownRef}>
      <button
        type="button"
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ""}`}
        onClick={() => void handleOpenChange(!isOpen)}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 text-[#64748b] hover:bg-brand-tint hover:text-[#2a7797] transition-colors"
      >
        <Bell className="w-4 h-4 stroke-[2.5]" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] flex items-center justify-center bg-red-500 text-white text-[9px] font-black rounded-full px-1 leading-none">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute top-11 right-0 w-80 max-w-[calc(100vw-2rem)] bg-surface border border-[rgba(23,33,38,0.1)] rounded-2xl shadow-[0px_16px_40px_rgba(23,33,38,0.12)] z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <span className="text-[12px] font-extrabold text-[#1e293b] uppercase tracking-wider font-quicksand">
              Notifications
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="flex items-center gap-1 text-[10px] font-bold text-[#2a7797] hover:text-[#1c5c59] transition-colors font-aileron"
              >
                <CheckCheck className="w-3 h-3" /> Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-slate-400">
                <Bell className="w-6 h-6 opacity-40" />
                <p className="text-[12px] font-bold font-aileron">All caught up</p>
              </div>
            ) : (
              notifications.map((n) => {
                const isBusy = busyId === n.id;
                const kind = getNotificationKind(n);

                if (isTaskComingUpNotification(n) || kind === "task_coming_up") {
                  const copy = taskComingUpNotificationCopy(n.payload);
                  return (
                    <div
                      key={n.id}
                      className={`px-4 py-3 hover:bg-slate-50 transition-colors ${
                        n.is_read ? "opacity-70" : ""
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className={`mt-0.5 flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center ${
                            taskComingUpWhen(n.payload) === "today"
                              ? "bg-amber-100"
                              : "bg-sky-100"
                          }`}
                        >
                          <Calendar
                            className={`w-3.5 h-3.5 ${
                              taskComingUpWhen(n.payload) === "today"
                                ? "text-amber-800"
                                : "text-sky-800"
                            }`}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-extrabold text-[#1e293b] font-aileron leading-tight">
                            {kindTitle(kind, n)}
                          </p>
                          <p className="text-[11px] text-slate-500 font-aileron mt-0.5 truncate">
                            {n.payload.title ?? "Untitled task"}
                            {copy.body ? ` · ${copy.body}` : ""}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            <Link
                              href={taskComingUpHref(n.payload)}
                              onClick={() => {
                                void markOneReadLocal(n.id);
                                setIsOpen(false);
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2a7797] hover:text-[#1c5c59] transition-colors font-aileron"
                            >
                              <ExternalLink className="w-3 h-3" /> Open task
                            </Link>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleMarkRead(n.id)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-slate-600 disabled:opacity-60 transition-colors font-aileron ml-auto"
                            >
                              <CheckCheck className="w-3 h-3" /> Dismiss
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (isTaskPastDueNotification(n) || kind === "task_past_due") {
                  const copy = taskPastDueNotificationCopy(n.payload);
                  return (
                    <div
                      key={n.id}
                      className={`px-4 py-3 hover:bg-slate-50 transition-colors ${
                        n.is_read ? "opacity-70" : ""
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center bg-rose-100">
                          <Clock className="w-3.5 h-3.5 text-rose-800" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-extrabold text-[#1e293b] font-aileron leading-tight">
                            Past due
                          </p>
                          <p className="text-[11px] text-slate-500 font-aileron mt-0.5 truncate">
                            {n.payload.title ?? "Untitled task"}
                          </p>
                          <p className="text-[11px] text-slate-500 font-aileron mt-0.5">
                            {copy.body}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleMarkTaskComplete(n)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 disabled:opacity-60 transition-colors font-aileron"
                            >
                              <Check className="w-3 h-3" /> Mark complete
                            </button>
                            <Link
                              href={taskReminderHref(n.payload)}
                              onClick={() => {
                                void markOneReadLocal(n.id);
                                setIsOpen(false);
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2a7797] hover:text-[#1c5c59] transition-colors font-aileron"
                            >
                              <ExternalLink className="w-3 h-3" /> Open task
                            </Link>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleMarkRead(n.id)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-slate-600 disabled:opacity-60 transition-colors font-aileron ml-auto"
                            >
                              <CheckCheck className="w-3 h-3" /> Dismiss
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (isCertificateReadyNotification(n)) {
                  return (
                    <div
                      key={n.id}
                      className={`px-4 py-3 hover:bg-slate-50 transition-colors ${
                        n.is_read ? "opacity-70" : ""
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center bg-amber-100">
                          <Award className="w-3.5 h-3.5 text-amber-800" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-extrabold text-[#1e293b] font-aileron leading-tight">
                            {kindTitle(kind, n)}
                          </p>
                          <p className="text-[11px] text-slate-500 font-aileron mt-0.5">
                            {certificateReadyLabel(n.payload)}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            <Link
                              href={certificateReadyHref(n.payload)}
                              onClick={() => {
                                void markOneReadLocal(n.id);
                                setIsOpen(false);
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2a7797] hover:text-[#1c5c59] transition-colors font-aileron"
                            >
                              <ExternalLink className="w-3 h-3" /> Open certificate
                            </Link>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleMarkRead(n.id)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-slate-600 disabled:opacity-60 transition-colors font-aileron ml-auto"
                            >
                              <CheckCheck className="w-3 h-3" /> Dismiss
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (isAccessRequestedNotification(n)) {
                  return (
                    <div
                      key={n.id}
                      className={`px-4 py-3 hover:bg-slate-50 transition-colors ${
                        n.is_read ? "opacity-70" : ""
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center bg-amber-100">
                          <UserPlus className="w-3.5 h-3.5 text-amber-800" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-extrabold text-[#1e293b] font-aileron leading-tight">
                            {kindTitle(kind, n)}
                          </p>
                          <p className="text-[11px] text-slate-500 font-aileron mt-0.5 truncate">
                            {accessRequestLabel(n.payload)} needs a role
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            <Link
                              href={routes.accessRequests}
                              onClick={() => setIsOpen(false)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2a7797] hover:text-[#1c5c59] transition-colors font-aileron"
                            >
                              <ExternalLink className="w-3 h-3" /> Assign role
                            </Link>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleMarkRead(n.id)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-slate-600 disabled:opacity-60 transition-colors font-aileron ml-auto"
                            >
                              <CheckCheck className="w-3 h-3" /> Dismiss
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (isFaqNotification(n) || kind === "faq_answer_added" || kind === "faq_comment_added" || kind === "faq_question_added") {
                  const href = n.payload.faq_id
                    ? routes.forum.byId(n.payload.faq_id)
                    : routes.forum.list;
                  return (
                    <div
                      key={n.id}
                      className={`px-4 py-3 hover:bg-slate-50 transition-colors ${
                        n.is_read ? "opacity-70" : ""
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center bg-sky-100">
                          <CircleHelp className="w-3.5 h-3.5 text-sky-800" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-extrabold text-[#1e293b] font-aileron leading-tight">
                            {kindTitle(kind, n)}
                          </p>
                          <p className="text-[11px] text-slate-500 font-aileron mt-0.5 truncate">
                            {n.payload.title ?? "Forum"}
                            {n.payload.comment_author
                              ? ` · ${n.payload.comment_author}`
                              : ""}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            <Link
                              href={href}
                              onClick={() => {
                                void markOneReadLocal(n.id);
                                setIsOpen(false);
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2a7797] hover:text-[#1c5c59] transition-colors font-aileron"
                            >
                              <ExternalLink className="w-3 h-3" /> Open thread
                            </Link>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleMarkRead(n.id)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-slate-600 disabled:opacity-60 transition-colors font-aileron ml-auto"
                            >
                              <CheckCheck className="w-3 h-3" /> Dismiss
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                if (isIncidentAssignedNotification(n) || kind === "incident_assigned") {
                  const href = n.payload.incident_id
                    ? routes.incidents.byId(n.payload.incident_id)
                    : routes.incidents.list;
                  return (
                    <div
                      key={n.id}
                      className={`px-4 py-3 hover:bg-slate-50 transition-colors ${
                        n.is_read ? "opacity-70" : ""
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center bg-amber-100">
                          <ShieldAlert className="w-3.5 h-3.5 text-amber-800" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[11px] font-extrabold text-[#1e293b] font-aileron leading-tight">
                            Incident assigned to you
                          </p>
                          <p className="text-[11px] text-slate-500 font-aileron mt-0.5 truncate">
                            {n.payload.title ?? "Incident report"}
                            {n.payload.reporter_name
                              ? ` · ${n.payload.reporter_name}`
                              : ""}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            <Link
                              href={href}
                              onClick={() => {
                                void markOneReadLocal(n.id);
                                setIsOpen(false);
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2a7797] hover:text-[#1c5c59] transition-colors font-aileron"
                            >
                              <ExternalLink className="w-3 h-3" /> Open incident
                            </Link>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleMarkRead(n.id)}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-slate-600 disabled:opacity-60 transition-colors font-aileron ml-auto"
                            >
                              <CheckCheck className="w-3 h-3" /> Dismiss
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }

                const sentBack = isSentBackNotification(n);
                const approvalComplete = isApprovalCompleteNotification(n);
                const reviewState = getReviewStageUiState(n.review_status);
                const approvalState = getApprovalUiState(n.submission_status);
                const hasReport = Boolean(
                  n.payload.service_report_file_path?.trim() ||
                    n.payload.service_report_link?.trim(),
                );
                const canActOnReview =
                  kind === "review_request" &&
                  Boolean(n.payload.analysis_id) &&
                  (reviewState === "ready" || reviewState === "in_review");
                const canActOnApproval =
                  kind === "approval_request" &&
                  Boolean(n.payload.analysis_id) &&
                  (approvalState === "ready" || approvalState === "under_review");

                const StatusIcon = sentBack
                  ? MessageSquareWarning
                  : approvalComplete
                    ? BadgeCheck
                    : kind === "review_request"
                      ? reviewState === "in_review"
                        ? Eye
                        : FileCheck2
                      : approvalState === "under_review"
                        ? Eye
                        : approvalState === "approved" ||
                            approvalState === "submitted"
                          ? BadgeCheck
                          : FileCheck2;

                return (
                  <div
                    key={n.id}
                    className={`px-4 py-3 hover:bg-slate-50 transition-colors ${
                      n.is_read ? "opacity-70" : ""
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`mt-0.5 flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center ${
                          sentBack
                            ? "bg-amber-100"
                            : approvalComplete
                              ? "bg-emerald-100"
                              : "bg-emerald-100"
                        }`}
                      >
                        <StatusIcon
                          className={`w-3.5 h-3.5 ${
                            sentBack
                              ? "text-amber-700"
                              : approvalComplete
                                ? "text-emerald-700"
                                : "text-emerald-700"
                          }`}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-extrabold text-[#1e293b] font-aileron leading-tight">
                          {kindTitle(kind, n)}
                        </p>
                        <p className="text-[11px] text-slate-500 font-aileron mt-0.5 truncate">
                          {n.payload.client_name ?? "—"}
                          {n.payload.service_report_number
                            ? ` · ${n.payload.service_report_number}`
                            : ""}
                        </p>
                        {sentBack && n.payload.comment && (
                          <p className="mt-1.5 rounded-lg bg-amber-50 border border-amber-100 px-2 py-1.5 text-[11px] text-amber-900 font-aileron leading-relaxed line-clamp-3">
                            {n.payload.comment_author
                              ? `${n.payload.comment_author}: `
                              : ""}
                            {n.payload.comment}
                          </p>
                        )}
                        {approvalComplete && n.payload.approved_by && (
                          <p className="mt-1.5 rounded-lg bg-emerald-50 border border-emerald-100 px-2 py-1.5 text-[11px] text-emerald-900 font-aileron leading-relaxed">
                            Approved by {n.payload.approved_by}. Mark the report
                            Submitted once it goes out to the client.
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          {sentBack ? (
                            n.payload.analysis_id && (
                              <Link
                                href={routes.services.detail(
                                  n.payload.analysis_id,
                                )}
                                onClick={() => {
                                  void markOneReadLocal(n.id);
                                  setIsOpen(false);
                                }}
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 hover:text-amber-900 transition-colors font-aileron"
                              >
                                <ExternalLink className="w-3 h-3" /> Open record
                              </Link>
                            )
                          ) : approvalComplete ? (
                            <>
                              {hasReport && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleOpenApprovedReport(n)}
                                  className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 disabled:opacity-60 transition-colors font-aileron"
                                >
                                  <ExternalLink className="w-3 h-3" /> Open Report
                                </button>
                              )}
                              {n.payload.analysis_id && (
                                <Link
                                  href={routes.services.detail(
                                    n.payload.analysis_id,
                                  )}
                                  onClick={() => {
                                    void markOneReadLocal(n.id);
                                    setIsOpen(false);
                                  }}
                                  className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 transition-colors font-aileron"
                                >
                                  <ExternalLink className="w-3 h-3" /> Open record
                                </Link>
                              )}
                            </>
                          ) : (
                            <>
                              {hasReport && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleOpenReport(n)}
                                  className="inline-flex items-center gap-1 text-[10px] font-bold text-[#2a7797] hover:text-[#1c5c59] disabled:opacity-60 transition-colors font-aileron"
                                >
                                  <ExternalLink className="w-3 h-3" /> Open Report
                                </button>
                              )}
                              {canActOnReview ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => openSignOff(n, "review")}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 disabled:opacity-60 transition-colors font-aileron"
                                  >
                                    <BadgeCheck className="w-3 h-3" /> Complete review
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setSendBackTarget(n)}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 hover:text-amber-900 disabled:opacity-60 transition-colors font-aileron"
                                  >
                                    <MessageSquareWarning className="w-3 h-3" />{" "}
                                    Request revision
                                  </button>
                                </>
                              ) : null}
                              {canActOnApproval ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => openSignOff(n, "approve")}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:text-emerald-900 disabled:opacity-60 transition-colors font-aileron"
                                  >
                                    <BadgeCheck className="w-3 h-3" /> Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => setSendBackTarget(n)}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 hover:text-amber-900 disabled:opacity-60 transition-colors font-aileron"
                                  >
                                    <MessageSquareWarning className="w-3 h-3" />{" "}
                                    Request changes
                                  </button>
                                </>
                              ) : null}
                            </>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleMarkRead(n.id)}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-400 hover:text-slate-600 disabled:opacity-60 transition-colors font-aileron ml-auto"
                          >
                            <CheckCheck className="w-3 h-3" /> Dismiss
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60">
            <Link
              href="/dashboard/notifications"
              onClick={() => setIsOpen(false)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#2a7797] hover:text-[#1c5c59] transition-colors font-aileron"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}

      <RequestChangesModal
        isOpen={sendBackTarget !== null}
        onClose={() => setSendBackTarget(null)}
        mode={sendBackKind === "review_request" ? "revision" : "changes"}
        reportLabel={
          sendBackTarget?.payload.service_report_number ||
          sendBackTarget?.payload.client_name ||
          "Service report"
        }
        onSubmit={handleSendBack}
      />

      {lastPageTarget ? (
        <ReportLastPageModal
          isOpen
          analysisId={lastPageTarget.payload.analysis_id ?? null}
          reportLabel={
            lastPageTarget.payload.service_report_number ||
            lastPageTarget.payload.client_name ||
            "Service report"
          }
          filePath={lastPageTarget.payload.service_report_file_path}
          fileName={lastPageTarget.payload.service_report_file_name}
          fileLink={lastPageTarget.payload.service_report_link}
          onClose={() => setLastPageTarget(null)}
        />
      ) : null}

      {signOff && signaturePrompt === null ? (
        <SignatureConfirmModal
          key={`${signOff.notification.id}-${signOff.action}`}
          isOpen
          analysisId={signOff.notification.payload.analysis_id ?? null}
          action={signOff.action}
          reportLabel={
            signOff.notification.payload.service_report_number ||
            signOff.notification.payload.client_name ||
            "Service report"
          }
          onClose={() => setSignOff(null)}
          onMissingSignature={() => {
            const analysisId = signOff.notification.payload.analysis_id;
            if (!analysisId) return;
            setSignaturePrompt({ analysisId, action: signOff.action });
          }}
          onConfirm={submitSignOff}
        />
      ) : null}

      <MySignatureModal
        isOpen={signaturePrompt !== null}
        onClose={() => {
          setSignaturePrompt(null);
          setSignOff(null);
        }}
        requiredForAction
        onUploaded={() => setSignaturePrompt(null)}
      />
    </div>
  );
}
