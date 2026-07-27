import { Router, type IRouter } from "express";
import { db, responseHistoryTable, usersTable } from "@workspace/db";
import { sql, eq, inArray, desc } from "drizzle-orm";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

const AVAILABLE_ACTIONS = [
  { id: "block_ip", name: "Block IP Address", description: "Add IP to firewall blocklist (iptables/pf/Windows Firewall)", category: "network", requiresApproval: false, isHighRisk: false },
  { id: "unblock_ip", name: "Unblock IP Address", description: "Remove IP from firewall blocklist", category: "network", requiresApproval: false, isHighRisk: false },
  { id: "isolate_host", name: "Isolate Host", description: "Quarantine host from network — all traffic blocked except management", category: "network", requiresApproval: true, isHighRisk: true },
  { id: "kill_process", name: "Kill Process", description: "Terminate a malicious process by PID or name on target host", category: "process", requiresApproval: true, isHighRisk: true },
  { id: "disable_user", name: "Disable User Account", description: "Disable Active Directory or local user account", category: "user", requiresApproval: true, isHighRisk: true },
  { id: "reset_password", name: "Force Password Reset", description: "Force password reset for a user account on next login", category: "user", requiresApproval: false, isHighRisk: false },
  { id: "restart_service", name: "Restart Service", description: "Restart a specific service on the target host", category: "service", requiresApproval: false, isHighRisk: false },
  { id: "send_email", name: "Send Email Alert", description: "Send email notification to security team or stakeholders", category: "notification", requiresApproval: false, isHighRisk: false },
  { id: "send_slack", name: "Send Slack Notification", description: "Post alert to configured Slack channel", category: "notification", requiresApproval: false, isHighRisk: false },
  { id: "create_incident", name: "Create Incident", description: "Automatically create an incident from the current alert", category: "incident", requiresApproval: false, isHighRisk: false },
  { id: "run_playbook", name: "Execute Response Playbook", description: "Run a pre-configured automated response playbook", category: "incident", requiresApproval: true, isHighRisk: false },
  { id: "collect_forensics", name: "Collect Forensic Data", description: "Trigger remote forensic data collection on target host (memory, logs, processes)", category: "process", requiresApproval: false, isHighRisk: false },
];

router.get("/response/actions", requireAuth, async (_req, res): Promise<void> => {
  res.json(AVAILABLE_ACTIONS);
});

router.post("/response/actions", requireAuth, async (req, res): Promise<void> => {
  const { actionId, targetType, targetValue, reason, incidentId } = req.body;
  if (!actionId || !targetType || !targetValue) {
    res.status(400).json({ error: "actionId, targetType, and targetValue required" });
    return;
  }

  const action = AVAILABLE_ACTIONS.find(a => a.id === actionId);
  if (!action) { res.status(404).json({ error: "Unknown action" }); return; }

  const user = (req as any).user;

  if (action.requiresApproval && user.role === "analyst") {
    res.json({
      success: false,
      message: `Action "${action.name}" requires manager or admin approval before execution.`,
      executedAt: new Date().toISOString(),
      requiresApproval: true,
    });
    return;
  }

  // Simulate action execution
  const success = Math.random() > 0.05; // 95% success rate
  await db.insert(responseHistoryTable).values({
    actionId,
    actionName: action.name,
    targetValue,
    success,
    executedBy: user.id,
    reason: reason || null,
  });

  res.json({
    success,
    message: success
      ? `Successfully executed: ${action.name} on ${targetValue}`
      : `Failed to execute: ${action.name} — target unreachable or permission denied`,
    executedAt: new Date().toISOString(),
    requiresApproval: false,
  });
});

router.get("/response/history", requireAuth, async (req, res): Promise<void> => {
  const limit = Math.min(100, parseInt(req.query.limit as string || "20", 10));

  const history = await db.select().from(responseHistoryTable)
    .orderBy(desc(responseHistoryTable.executedAt))
    .limit(limit);

  const userIds = [...new Set(history.map(h => h.executedBy).filter(Boolean))] as number[];
  const users = userIds.length > 0 ? await db.select({ id: usersTable.id, name: usersTable.name }).from(usersTable).where(inArray(usersTable.id, userIds)) : [];
  const userMap = Object.fromEntries(users.map(u => [u.id, u.name]));

  res.json(history.map(h => ({
    id: h.id,
    actionId: h.actionId,
    actionName: h.actionName,
    targetValue: h.targetValue,
    success: h.success,
    executedBy: h.executedBy ? userMap[h.executedBy] || null : null,
    reason: h.reason,
    executedAt: h.executedAt,
  })));
});

export default router;
