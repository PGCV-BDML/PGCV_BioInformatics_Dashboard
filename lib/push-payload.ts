import {
  NOTIFICATION_ACCESS_REQUESTED,
  NOTIFICATION_APPROVED,
  NOTIFICATION_CERTIFICATE_READY,
  NOTIFICATION_CHANGES_REQUESTED,
  NOTIFICATION_FAQ_ANSWER_ADDED,
  NOTIFICATION_FAQ_COMMENT_ADDED,
  NOTIFICATION_FAQ_QUESTION_ADDED,
  NOTIFICATION_INCIDENT_ASSIGNED,
  NOTIFICATION_READY_FOR_APPROVAL,
  NOTIFICATION_READY_FOR_REVIEW,
  NOTIFICATION_REVISION_REQUESTED,
  NOTIFICATION_TASK_COMING_UP,
  NOTIFICATION_TASK_PAST_DUE,
  accessRequestLabel,
  certificateReadyHref,
  certificateReadyLabel,
} from "@/lib/notifications";
import {
  taskComingUpNotificationCopy,
  taskPastDueNotificationCopy,
} from "@/lib/task-reminders";
import { routes } from "@/lib/routes";

export type PushNotificationInput = {
  id: string;
  type: string;
  payload: {
    analysis_id?: string;
    client_name?: string | null;
    service_report_number?: string | null;
    comment?: string | null;
    comment_author?: string | null;
    incident_id?: string;
    faq_id?: string;
    title?: string | null;
    severity?: string | null;
    task_id?: string;
    start_date?: string | null;
    due_date?: string | null;
    task_time?: string | null;
    categories?: unknown;
    when?: string | null;
    user_name?: string | null;
    user_email?: string | null;
    program_id?: string;
    program_title?: string | null;
    program_type?: string | null;
  };
};

export type WebPushPayload = {
  title: string;
  body: string;
  path: string;
  tag: string;
};

function reportLabel(payload: PushNotificationInput["payload"]): string {
  const number = payload.service_report_number?.trim();
  const client = payload.client_name?.trim();
  if (number && client) return `${number} · ${client}`;
  return number || client || "a service report";
}

function clip(text: string, max = 140): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1)}…`;
}

/** Copy + deep-link for a Web Push banner from an in-app notification row. */
export function buildWebPushPayload(
  notification: PushNotificationInput,
): WebPushPayload {
  const tag = notification.id;
  const report = reportLabel(notification.payload);

  switch (notification.type) {
    case NOTIFICATION_READY_FOR_REVIEW:
      return {
        title: "Report ready for review",
        body: clip(report),
        path: "/dashboard/notifications",
        tag,
      };
    case NOTIFICATION_REVISION_REQUESTED:
      return {
        title: "Revision requested",
        body: clip(
          notification.payload.comment?.trim()
            ? `${report}: ${notification.payload.comment}`
            : report,
        ),
        path: "/dashboard/notifications",
        tag,
      };
    case NOTIFICATION_READY_FOR_APPROVAL:
      return {
        title: "Report ready for approval",
        body: clip(report),
        path: "/dashboard/notifications",
        tag,
      };
    case NOTIFICATION_CHANGES_REQUESTED:
      return {
        title: "Changes requested",
        body: clip(
          notification.payload.comment?.trim()
            ? `${report}: ${notification.payload.comment}`
            : report,
        ),
        path: "/dashboard/notifications",
        tag,
      };
    case NOTIFICATION_APPROVED:
      return {
        title: "Report approved",
        body: clip(report),
        path: "/dashboard/notifications",
        tag,
      };
    case NOTIFICATION_INCIDENT_ASSIGNED: {
      const incidentTitle = notification.payload.title?.trim() || "Incident assigned to you";
      const severity = notification.payload.severity?.trim();
      const incidentId = notification.payload.incident_id?.trim();
      return {
        title: "Incident assigned to you",
        body: clip(severity ? `${severity}: ${incidentTitle}` : incidentTitle),
        path: incidentId
          ? `/dashboard/incidents?id=${encodeURIComponent(incidentId)}`
          : "/dashboard/incidents",
        tag,
      };
    }
    case NOTIFICATION_TASK_COMING_UP: {
      const copy = taskComingUpNotificationCopy(notification.payload);
      return {
        title: copy.title,
        body: clip(copy.body),
        path: copy.path,
        tag,
      };
    }
    case NOTIFICATION_TASK_PAST_DUE: {
      const copy = taskPastDueNotificationCopy(notification.payload);
      return {
        title: copy.title,
        body: clip(copy.body),
        path: copy.path,
        tag,
      };
    }
    case NOTIFICATION_FAQ_ANSWER_ADDED: {
      const faqId = notification.payload.faq_id?.trim();
      const title = notification.payload.title?.trim() || "your question";
      return {
        title: "New answer in the Forum",
        body: clip(title),
        path: faqId ? routes.forum.byId(faqId) : routes.forum.list,
        tag,
      };
    }
    case NOTIFICATION_FAQ_COMMENT_ADDED: {
      const faqId = notification.payload.faq_id?.trim();
      const title = notification.payload.title?.trim() || "a Forum thread";
      const comment = notification.payload.comment?.trim();
      return {
        title: "New comment in the Forum",
        body: clip(comment ? `${title}: ${comment}` : title),
        path: faqId ? routes.forum.byId(faqId) : routes.forum.list,
        tag,
      };
    }
    case NOTIFICATION_FAQ_QUESTION_ADDED: {
      const faqId = notification.payload.faq_id?.trim();
      const title = notification.payload.title?.trim() || "a new question";
      const author = notification.payload.comment_author?.trim();
      return {
        title: "New Forum question",
        body: clip(author ? `${author}: ${title}` : title),
        path: faqId ? routes.forum.byId(faqId) : routes.forum.list,
        tag,
      };
    }
    case NOTIFICATION_ACCESS_REQUESTED: {
      return {
        title: "Access requested",
        body: clip(
          `${accessRequestLabel(notification.payload)} signed in and needs a role.`,
        ),
        path: routes.accessRequests,
        tag,
      };
    }
    case NOTIFICATION_CERTIFICATE_READY: {
      return {
        title: "Certificate ready",
        body: clip(certificateReadyLabel(notification.payload)),
        path: certificateReadyHref(notification.payload),
        tag,
      };
    }
    default:
      return {
        title: "PGCV Dashboard",
        body: "You have a new notification.",
        path: "/dashboard/notifications",
        tag,
      };
  }
}
