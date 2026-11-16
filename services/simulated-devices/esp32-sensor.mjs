/**
 * SmartSOC - ESP32 Simulated IoT Environmental Sensor
 * Demonstrates multi-device architectural scalability for SmartSOC IoT Module.
 * 
 * Simulates an ESP32-WROOM-32 with a BME280 multi-sensor module deployed in a server room.
 * Transmits real-time temperature, humidity, and atmospheric pressure telemetry to SmartSOC API.
 */

const SMARTSOC_API_URL = (process.env.SMARTSOC_API_URL || "http://localhost:3000").replace(/\/+$/, "");
const IOT_DEVICE_KEY = process.env.IOT_DEVICE_KEY || process.env.SOC_INGEST_KEY || "4d891c5779f104c3780fff42bf85dd22626132619538bd6be23f9116ee73d8e7";
const INTERVAL_MS = Number(process.env.TELEMETRY_INTERVAL_MS || 8000);

let registeredDevice = null;
let tickCount = 0;

// Base values for realistic server-room climate
let baseTemp = 21.8;
let baseHumidity = 44.5;
let basePressure = 1013.2;

async function registerDevice() {
  try {
    const res = await fetch(`${SMARTSOC_API_URL}/api/iot/devices`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
      },
      body: JSON.stringify({
        deviceId: "ESP32-SERVER-ROOM-01",
        name: "Server Room Climate & Environment Monitor",
        deviceType: "environmental_sensor",
        manufacturer: "Espressif",
        model: "ESP32-WROOM-32 / BME280",
        capabilities: ["temperature", "humidity", "atmospheric_pressure", "tamper_detection"],
        metadata: {
          location: "Server Room Rack B-04",
          firmware: "v2.1.4-espidf",
          ipAddress: "192.168.10.45",
          macAddress: "24:6F:28:B3:1C:8A",
          protocol: "MQTT/HTTPS",
        },
      }),
    });

    if (res.ok) {
      const data = await res.json();
      registeredDevice = data.device;
      console.log(`[ESP32 Simulator] Registered device '${registeredDevice.name}' (ID: ${registeredDevice.id})`);

      // Log initial connection event
      await fetch(`${SMARTSOC_API_URL}/api/iot/devices/${registeredDevice.id}/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
        },
        body: JSON.stringify({
          eventType: "connect",
          status: "info",
          sanitizedMessage: "ESP32 Environmental Sensor online (IP: 192.168.10.45, Rack B-04)",
          metadata: {
            ip: "192.168.10.45",
            firmware: "v2.1.4-espidf",
            sensors: ["BME280-Temp", "BME280-Humidity", "BME280-Pressure"],
          },
        }),
      });

      return true;
    } else {
      const err = await res.text();
      console.error(`[ESP32 Simulator] Registration failed (${res.status}):`, err);
    }
  } catch (err) {
    console.warn(`[ESP32 Simulator] Waiting for SmartSOC API at ${SMARTSOC_API_URL} (${err.message})`);
  }
  return false;
}

async function sendTelemetryTick() {
  if (!registeredDevice) {
    const success = await registerDevice();
    if (!success) return;
  }

  tickCount++;

  // Realistic random micro-variations
  const tempJitter = (Math.random() - 0.5) * 0.4;
  const humidityJitter = (Math.random() - 0.5) * 0.8;
  const pressureJitter = (Math.random() - 0.5) * 0.6;

  const currentTemp = +(baseTemp + tempJitter).toFixed(1);
  const currentHumidity = +(baseHumidity + humidityJitter).toFixed(1);
  const currentPressure = +(basePressure + pressureJitter).toFixed(1);

  try {
    // 1. Send Heartbeat
    await fetch(`${SMARTSOC_API_URL}/api/iot/devices/${registeredDevice.id}/heartbeat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
      },
      body: JSON.stringify({
        connectionStatus: "online",
        healthStatus: "healthy",
        serialNumber: "ESP32-B31C8A-REV2",
        metadata: {
          temperature: currentTemp,
          humidity: currentHumidity,
          pressure: currentPressure,
          uptimeSeconds: tickCount * (INTERVAL_MS / 1000),
          rssiDbm: -58,
        },
      }),
    });

    // 2. Post Temperature Telemetry
    await fetch(`${SMARTSOC_API_URL}/api/iot/devices/${registeredDevice.id}/telemetry`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
      },
      body: JSON.stringify({
        metricName: "temperature",
        metricValue: currentTemp,
      }),
    });

    // 3. Post Humidity Telemetry
    await fetch(`${SMARTSOC_API_URL}/api/iot/devices/${registeredDevice.id}/telemetry`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
      },
      body: JSON.stringify({
        metricName: "humidity",
        metricValue: currentHumidity,
      }),
    });

    // 4. Post Pressure Telemetry
    await fetch(`${SMARTSOC_API_URL}/api/iot/devices/${registeredDevice.id}/telemetry`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
      },
      body: JSON.stringify({
        metricName: "pressure",
        metricValue: currentPressure,
      }),
    });

    console.log(`[ESP32 Simulator] Telemetry sent: ${currentTemp}°C | ${currentHumidity}% RH | ${currentPressure} hPa (Heartbeat OK)`);

    // Periodic audit event every 6 ticks (approx ~48-60 seconds)
    if (tickCount % 6 === 0) {
      await fetch(`${SMARTSOC_API_URL}/api/iot/devices/${registeredDevice.id}/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
        },
        body: JSON.stringify({
          eventType: "telemetry_sync",
          status: "info",
          sanitizedMessage: `Climate parameters optimal: Temp ${currentTemp}°C, Humidity ${currentHumidity}%, Pressure ${currentPressure} hPa`,
          metadata: {
            temperature: currentTemp,
            humidity: currentHumidity,
            pressure: currentPressure,
            status: "optimal",
          },
        }),
      });
    }
  } catch (err) {
    console.error(`[ESP32 Simulator] Error sending telemetry:`, err.message);
  }
}

// Graceful shutdown handling
async function shutdown() {
  console.log("\n[ESP32 Simulator] Shutting down simulator...");
  if (registeredDevice) {
    try {
      await fetch(`${SMARTSOC_API_URL}/api/iot/devices/${registeredDevice.id}/heartbeat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
        },
        body: JSON.stringify({
          connectionStatus: "offline",
          healthStatus: "unknown",
        }),
      });

      await fetch(`${SMARTSOC_API_URL}/api/iot/devices/${registeredDevice.id}/events`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-IOT-DEVICE-KEY": IOT_DEVICE_KEY,
        },
        body: JSON.stringify({
          eventType: "disconnect",
          status: "info",
          sanitizedMessage: "ESP32 Environmental Sensor disconnected cleanly (System maintenance)",
        }),
      });
      console.log("[ESP32 Simulator] Sent offline status to SmartSOC API.");
    } catch (e) {
      // Ignored
    }
  }
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

console.log("=================================================");
console.log("  SmartSOC - ESP32 Environmental Sensor Simulator");
console.log(`  Target API: ${SMARTSOC_API_URL}`);
console.log(`  Telemetry interval: ${INTERVAL_MS / 1000}s`);
console.log("=================================================");

// Start simulator loop
registerDevice().then(() => {
  sendTelemetryTick();
  setInterval(sendTelemetryTick, INTERVAL_MS);
});

