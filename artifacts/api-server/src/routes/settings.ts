import { Router, type IRouter } from "express";
import { db, settingsTable } from "@workspace/db";
import { requireAuth } from "../lib/auth";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

async function getSettings() {
  const [settings] = await db.select().from(settingsTable).limit(1);
  return settings ?? null;
}

// Get current settings.
// Secrets are intentionally never returned to the frontend.
router.get("/settings", requireAuth, async (_req, res): Promise<void> => {
  try {
    const settings = await getSettings();

    if (!settings) {
      res.json({
        elasticsearchUrl: "",
        elasticsearchIndex: "",
        wazuhUrl: "",
        wazuhUsername: "",
        wazuhConfigured: false,
        suricataLogPath: "/var/log/suricata/eve.json",
        suricataEnabled: false,
        aiProvider: "",
        aiConfigured: false,
        emailNotifications: true,
        slackNotifications: false,
      });
      return;
    }

    res.json({
      elasticsearchUrl: settings.elasticsearchUrl ?? "",
      elasticsearchIndex: settings.elasticsearchIndex ?? "",
      wazuhUrl: settings.wazuhUrl ?? "",
      wazuhUsername: settings.wazuhUsername ?? "",
      wazuhConfigured: Boolean(settings.wazuhPassword),
      suricataLogPath: settings.suricataLogPath ?? "/var/log/suricata/eve.json",
      suricataEnabled: settings.suricataEnabled,
      aiProvider: settings.aiProvider ?? "",
      aiConfigured: Boolean(settings.aiApiKey),
      emailNotifications: settings.emailNotifications,
      slackNotifications: settings.slackNotifications,
    });
  } catch (error) {
    console.error("Failed to load settings:", error);
    res.status(500).json({ error: "Failed to load settings" });
  }
});

async function saveSettings(values: Record<string, unknown>) {
  const existing = await getSettings();

  if (existing) {
    const [updated] = await db
      .update(settingsTable)
      .set({
        ...values,
        updatedAt: new Date(),
      })
      .where(
        // There is only one global Smart SOC configuration record.
        // The first row is therefore the settings record.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        eq(settingsTable.id, existing.id),
      )
      .returning();

    return updated;
  }

  const [created] = await db
    .insert(settingsTable)
    .values(values as any)
    .returning();

  return created;
}

router.put("/settings/elasticsearch", requireAuth, async (req, res): Promise<void> => {
  try {
    const { url, indexPattern } = req.body;

    if (typeof url !== "string" || typeof indexPattern !== "string") {
      res.status(400).json({ error: "URL and index pattern are required" });
      return;
    }

    await saveSettings({
      elasticsearchUrl: url.trim(),
      elasticsearchIndex: indexPattern.trim(),
    });

    res.json({ success: true, message: "Elasticsearch settings saved" });
  } catch (error) {
    console.error("Failed to save Elasticsearch settings:", error);
    res.status(500).json({ error: "Failed to save Elasticsearch settings" });
  }
});

router.put("/settings/wazuh", requireAuth, async (req, res): Promise<void> => {
  try {
    const { url, username, password } = req.body;

    if (typeof url !== "string" || typeof username !== "string") {
      res.status(400).json({ error: "URL and username are required" });
      return;
    }

    const values: Record<string, unknown> = {
      wazuhUrl: url.trim(),
      wazuhUsername: username.trim(),
    };

    // Only replace the stored password when a new one is provided.
    if (typeof password === "string" && password.length > 0) {
      values.wazuhPassword = password;
    }

    await saveSettings(values);

    res.json({ success: true, message: "Wazuh settings saved" });
  } catch (error) {
    console.error("Failed to save Wazuh settings:", error);
    res.status(500).json({ error: "Failed to save Wazuh settings" });
  }
});

router.put("/settings/suricata", requireAuth, async (req, res): Promise<void> => {
  try {
    const { logPath, enabled } = req.body;

    if (typeof logPath !== "string" || typeof enabled !== "boolean") {
      res.status(400).json({ error: "Log path and enabled state are required" });
      return;
    }

    await saveSettings({
      suricataLogPath: logPath.trim(),
      suricataEnabled: enabled,
    });

    res.json({ success: true, message: "Suricata settings saved" });
  } catch (error) {
    console.error("Failed to save Suricata settings:", error);
    res.status(500).json({ error: "Failed to save Suricata settings" });
  }
});

router.put("/settings/ai", requireAuth, async (req, res): Promise<void> => {
  try {
    const { provider, apiKey } = req.body;

    if (typeof provider !== "string") {
      res.status(400).json({ error: "AI provider is required" });
      return;
    }

    const values: Record<string, unknown> = {
      aiProvider: provider.trim().toLowerCase(),
    };

    if (typeof apiKey === "string" && apiKey.length > 0) {
      values.aiApiKey = apiKey;
    }

    await saveSettings(values);

    res.json({ success: true, message: "AI settings saved" });
  } catch (error) {
    console.error("Failed to save AI settings:", error);
    res.status(500).json({ error: "Failed to save AI settings" });
  }
});

router.put("/settings/notifications", requireAuth, async (req, res): Promise<void> => {
  try {
    const { email, slack } = req.body;

    if (typeof email !== "boolean" || typeof slack !== "boolean") {
      res.status(400).json({ error: "Notification settings are invalid" });
      return;
    }

    await saveSettings({
      emailNotifications: email,
      slackNotifications: slack,
    });

    res.json({ success: true, message: "Notification settings saved" });
  } catch (error) {
    console.error("Failed to save notification settings:", error);
    res.status(500).json({ error: "Failed to save notification settings" });
  }
});

export default router;
