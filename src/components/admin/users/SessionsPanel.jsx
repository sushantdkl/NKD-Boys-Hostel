"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  DataTable,
  EmptyState,
  KpiRow,
  MiniStat,
  Toast,
  useToast,
} from "@/components/admin/ui";
import { Can } from "@/components/admin/ViewerContext";
import { revokeSessionAction } from "@/server/actions/admin";

/* Active sessions.

   Sessions live in the database, not in a signed cookie, precisely so they can
   be ended from here. Revoking one takes effect on that device's very next
   request — there is no window where an old cookie still works. */

const iso = (value) => (value ? new Date(value) : null);

function ago(value) {
  if (!value) return "—";
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}

function device(userAgent) {
  if (!userAgent) return "Unknown device";
  if (/android/i.test(userAgent)) return "Android";
  if (/iphone|ipad/i.test(userAgent)) return "iOS";
  if (/edg\//i.test(userAgent)) return "Edge";
  if (/chrome/i.test(userAgent)) return "Chrome";
  if (/firefox/i.test(userAgent)) return "Firefox";
  if (/safari/i.test(userAgent)) return "Safari";
  return "Browser";
}

export default function SessionsPanel({ sessions, currentUserId }) {
  const router = useRouter();
  const [revoking, setRevoking] = useState(null);
  const [pending, startTransition] = useTransition();
  const [toast, pushToast] = useToast();

  const live = sessions.filter((s) => s.isLive);

  function revoke(target) {
    startTransition(async () => {
      const result = await revokeSessionAction({ sessionId: target.id, reason: "Revoked from the sessions screen" });
      if (result.ok) {
        pushToast({ tone: "ok", message: `Session ended for ${target.userName}.` });
        setRevoking(null);
        router.refresh();
      } else pushToast({ tone: "bad", message: result.error.message });
    });
  }

  const columns = [
    {
      key: "userName",
      label: "User",
      render: (row) => (
        <div>
          <span className="font-semibold text-ink">
            {row.userName}
            {row.userId === currentUserId && (
              <span className="ml-1.5 text-caption font-normal text-muted">(you)</span>
            )}
          </span>
          <span className="block text-xs text-muted">
            {row.userEmail} · {row.roleName}
          </span>
        </div>
      ),
    },
    {
      key: "userAgent",
      label: "Device",
      sortValue: (row) => device(row.userAgent),
      render: (row) => (
        <div>
          <span className="text-xs text-ink">{device(row.userAgent)}</span>
          <span className="tnum block text-caption text-faint">{row.ipAddress ?? "no address recorded"}</span>
        </div>
      ),
    },
    {
      key: "lastActiveAt",
      label: "Last active",
      sortValue: (row) => new Date(row.lastActiveAt).getTime(),
      render: (row) => <span className="text-xs text-muted">{ago(row.lastActiveAt)}</span>,
    },
    {
      key: "expiresAt",
      label: "Expires",
      sortValue: (row) => new Date(row.expiresAt).getTime(),
      render: (row) => (
        <span className="text-xs text-muted">
          {iso(row.expiresAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
        </span>
      ),
    },
    {
      key: "status",
      label: "Status",
      sortValue: (row) => (row.isLive ? 0 : 1),
      render: (row) =>
        row.isLive ? (
          <Badge tone="ok">live</Badge>
        ) : (
          <div>
            <Badge tone="slate">{row.revokedAt ? "revoked" : "expired"}</Badge>
            {row.revokedReason && (
              <span className="mt-0.5 block max-w-[180px] truncate text-caption text-faint">
                {row.revokedReason}
              </span>
            )}
          </div>
        ),
    },
    {
      key: "actions",
      label: "",
      render: (row) =>
        row.isLive ? (
          <div className="flex justify-end">
            <Can do="users.session.revoke">
              <Button size="sm" variant="dangerOutline" disabled={pending} onClick={() => setRevoking(row)}>
                {row.userId === currentUserId ? "Sign out this device" : "Revoke"}
              </Button>
            </Can>
          </div>
        ) : null,
    },
  ];

  return (
    <>
      <KpiRow cols={3}>
        <MiniStat label="Live sessions" value={live.length} tone="ok" icon="glyph-Signal" />
        <MiniStat
          label="People signed in"
          value={new Set(live.map((s) => s.userId)).size}
          tone="info"
          icon="glyph-UserCheck"
        />
        <MiniStat label="Recorded (last 200)" value={sessions.length} tone="slate" icon="glyph-History" />
      </KpiRow>

      <Card padded={false} className="mt-4">
        <DataTable
          title="Sessions"
          rows={sessions}
          columns={columns}
          searchable
          searchKeys={["userName", "userEmail", "roleName", "ipAddress"]}
          searchPlaceholder="User, email or address…"
          exportable
          pageSize={20}
          initialSort={{ key: "lastActiveAt", dir: "desc" }}
          empty={<EmptyState icon="glyph-Signal" title="No sessions recorded" hint="Sessions appear here as people sign in." />}
        />
      </Card>

      <ConfirmDialog pending={pending}
        open={Boolean(revoking)}
        onClose={() => setRevoking(null)}
        onConfirm={() => revoke(revoking)}
        title="End this session?"
        message={
          revoking?.userId === currentUserId
            ? "That is one of your own sessions. If it is this browser, you will be asked to sign in again on your next click."
            : `${revoking?.userName} will be signed out on that device immediately. They can sign back in unless their account is switched off.`
        }
        confirmLabel={pending ? "Working…" : "Yes, end it"}
      />

      <Toast toast={toast} />
    </>
  );
}
