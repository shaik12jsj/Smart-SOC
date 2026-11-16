import { Router, type IRouter } from "express";
import { db, responseHistoryTable, usersTable, assetsTable, alertsTable } from "@workspace/db";
import { sql, eq, inArray, desc } from "drizzle-orm";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

// In-memory active firewall blocklist with persistence across requests
interface BlockedIpEntry {
  ip: string;
  reason: string;
  blockedAt: string;
  blockedBy: string;
  active: boolean;
  commands: {
    linux: string;
    windows: string;
    wazuh: string;
  };
}

let activeBlocklist: BlockedIpEntry[] = [
  {
    ip: "192.168.56.106",
    reason: "Automated perimeter defense: Repeated Nmap reconnaissance and port scanning against 192.168.56.3",
    blockedAt: new Date(Date.now() - 3600000).toISOString(),
    blockedBy: "SmartSOC SOAR Rule #01",
    active: true,
    commands: {
      linux: "sudo iptables -I INPUT -s 192.168.56.106 -j DROP",
      windows: 'netsh advfirewall firewall add rule name="SmartSOC Block 192.168.56.106" dir=in action=block remoteip=192.168.56.106',
      wazuh: '{"command":"firewall-drop","parameters":{"extra_args":["192.168.56.106"]}}',
    },
  },
];

const AVAILABLE_ACTIONS = [
  {
    id: "block_ip",
    name: "Block IP Address",
    description: "Add malicious IP to firewall blocklist (iptables, Windows Defender Firewall, and Wazuh active-response)",
    category: "network",
    requiresApproval: false,
    isHighRisk: false,
  },
  {
    id: "unblock_ip",
    name: "Unblock IP Address",
    description: "Remove IP from active firewall blocklist and restore perimeter routing",
    category: "network",
    requiresApproval: false,
    isHighRisk: false,
  },
  {
    id: "isolate_host",
    name: "Isolate Endpoint / Host",
    description: "Quarantine endpoint from network — sever all inbound/outbound traffic except secure SOC management tunnel",
    category: "network",
    requiresApproval: true,
    isHighRisk: true,
  },
  {
    id: "kill_process",
    name: "Terminate Malicious Process",
    description: "Kill unauthorized or suspicious execution process (e.g. reverse shell, cryptominer) on target host",
    category: "process",
    requiresApproval: true,
    isHighRisk: true,
  },
  {
    id: "disable_user",
    name: "Disable Compromised Account",
    description: "Lock out compromised user account or SSH key to prevent lateral movement",
    category: "user",
    requiresApproval: true,
    isHighRisk: true,
  },
  {
    id: "reset_password",
    name: "Force Credential Invalidation",
    description: "Invalidate active session tokens and force immediate password reset upon next login",
    category: "user",
    requiresApproval: false,
    isHighRisk: false,
  },
  {
    id: "restart_service",
    name: "Restart Hardened Service",
    description: "Safely restart compromised daemon (e.g. nginx, sshd, elasticsearch) with sanitized config",
    category: "service",
    requiresApproval: false,
    isHighRisk: false,
  },
  {
    id: "collect_forensics",
    name: "Collect Endpoint Forensic Artifacts",
    description: "Trigger automated memory snapshot, process list, and auth log archive for forensic analysis",
    category: "process",
    requiresApproval: false,
    isHighRisk: false,
  },
  {
    id: "send_email",
    name: "Send Emergency SOC Broadcast",
    description: "Send high-priority email notification to incident response commander and CISO",
    category: "notification",
    requiresApproval: false,
    isHighRisk: false,
  },
  {
    id: "create_incident",
    name: "Escalate to Major Incident",
    description: "Automatically create an incident ticket linked to active attack sequence with SLA tracking",
    category: "incident",
    requiresApproval: false,
    isHighRisk: false,
  },
];

router.get("/response/actions", requireAuth, async (_req, res): Promise<void> => {
  res.json(AVAILABLE_ACTIONS);
});

router.get("/response/blocklist", requireAuth, async (_req, res): Promise<void> => {
  res.json({
    activeCount: activeBlocklist.filter((b) => b.active).length,
    blocklist: activeBlocklist,
  });
});

router.post("/response/blocklist/unblock", requireAuth, async (req, res): Promise<void> => {
  const { ip } = req.body;
  if (!ip) {
    res.status(400).json({ error: "IP address required" });
    return;
  }

  const existing = activeBlocklist.find((b) => b.ip === ip);
  if (existing) {
    existing.active = false;
  }

  const user = (req as any).user;
  await db.insert(responseHistoryTable).values({
    actionId: "unblock_ip",
    actionName: "Unblock IP Address",
    targetValue: ip,
    success: true,
    executedBy: user.id,
    reason: `Analyst unblocked IP from active perimeter list`,
  });

  res.json({
    success: true,
    message: `IP ${ip} removed from firewall blocklist.`,
    command: `sudo iptables -D INPUT -s ${ip} -j DROP`,
  });
});

router.post("/response/actions", requireAuth, async (req, res): Promise<void> => {
  const { actionId, targetType, targetValue, reason, incidentId } = req.body;
  if (!actionId || !targetValue) {
    res.status(400).json({ error: "actionId and targetValue required" });
    return;
  }

  const action = AVAILABLE_ACTIONS.find((a) => a.id === actionId);
  if (!action) {
    res.status(404).json({ error: "Unknown action" });
    return;
  }

  const user = (req as any).user;

  if (action.requiresApproval && user.role === "analyst") {
    res.json({
      success: false,
      message: `Action "${action.name}" requires manager or administrator authorization before execution.`,
      executedAt: new Date().toISOString(),
      requiresApproval: true,
    });
    return;
  }

  // Generate realistic CLI execution command
  let generatedCliCommand = "";
  if (actionId === "block_ip") {
    generatedCliCommand = `sudo iptables -I INPUT -s ${targetValue} -j DROP`;

    // Add or activate in active blocklist
    const existing = activeBlocklist.find((b) => b.ip === targetValue);
    if (existing) {
      existing.active = true;
      existing.reason = reason || existing.reason;
      existing.blockedAt = new Date().toISOString();
    } else {
      activeBlocklist.unshift({
        ip: targetValue,
        reason: reason || "Manual analyst block from SmartSOC Automated Response",
        blockedAt: new Date().toISOString(),
        blockedBy: user.name || "SOC Analyst",
        active: true,
        commands: {
          linux: `sudo iptables -I INPUT -s ${targetValue} -j DROP`,
          windows: `netsh advfirewall firewall add rule name="SmartSOC Block ${targetValue}" dir=in action=block remoteip=${targetValue}`,
          wazuh: `{"command":"firewall-drop","parameters":{"extra_args":["${targetValue}"]}}`,
        },
      });
    }
  } else if (actionId === "unblock_ip") {
    generatedCliCommand = `sudo iptables -D INPUT -s ${targetValue} -j DROP`;
    const existing = activeBlocklist.find((b) => b.ip === targetValue);
    if (existing) existing.active = false;
  } else if (actionId === "isolate_host") {
    generatedCliCommand = `sudo iptables -P INPUT DROP && sudo iptables -A INPUT -p tcp --dport 22 -s 10.0.0.1 -j ACCEPT`;

    // Update asset status to offline / isolated if target is an IP or hostname
    await db
      .update(assetsTable)
      .set({ status: "offline" })
      .where(sql`${assetsTable.ipAddress} = ${targetValue} OR ${assetsTable.hostname} = ${targetValue}`);
  } else if (actionId === "kill_process") {
    generatedCliCommand = `sudo kill -9 $(pgrep -f ${targetValue})`;
  } else if (actionId === "collect_forensics") {
    generatedCliCommand = `sudo tar -czf /tmp/forensics-${Date.now()}.tar.gz /var/log/ /etc/passwd`;
  }

  // Record action in response audit trail
  const [historyEntry] = await db
    .insert(responseHistoryTable)
    .values({
      actionId,
      actionName: action.name,
      targetValue,
      success: true,
      executedBy: user.id,
      reason: reason || null,
    })
    .returning();

  res.json({
    success: true,
    message: `Successfully executed: ${action.name} on ${targetValue}`,
    generatedCommand: generatedCliCommand,
    executedAt: new Date().toISOString(),
    historyId: historyEntry.id,
    requiresApproval: false,
  });
});

router.get("/response/history", requireAuth, async (req, res): Promise<void> => {
  const limit = Math.min(100, parseInt((req.query.limit as string) || "20", 10));

  const history = await db
    .select()
    .from(responseHistoryTable)
    .orderBy(desc(responseHistoryTable.executedAt))
    .limit(limit);

  const userIds = [...new Set(history.map((h) => h.executedBy).filter(Boolean))] as number[];
  const users =
    userIds.length > 0
      ? await db
          .select({ id: usersTable.id, name: usersTable.name })
          .from(usersTable)
          .where(inArray(usersTable.id, userIds))
      : [];
  const userMap = Object.fromEntries(users.map((u) => [u.id, u.name]));

  res.json(
    history.map((h) => ({
      id: h.id,
      actionId: h.actionId,
      actionName: h.actionName,
      targetValue: h.targetValue,
      success: h.success,
      executedBy: h.executedBy ? userMap[h.executedBy] || null : null,
      reason: h.reason,
      executedAt: h.executedAt,
    }))
  );
});

export default router;
