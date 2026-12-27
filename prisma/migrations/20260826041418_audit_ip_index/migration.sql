-- CreateIndex
CREATE INDEX "AuditLog_ipAddress_action_createdAt_idx" ON "AuditLog"("ipAddress", "action", "createdAt");
