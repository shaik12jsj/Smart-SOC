# Smart-SOC — AI-Powered Autonomous Security Operations Center

> **Real-time web-based Security Operations Center unifying Suricata network intrusion detection, Wazuh host telemetry, physical biometric IoT defense, deterministic risk scoring, MITRE ATT&CK sequence correlation, Google Gemini AI triage, and SOAR response workflows.**

[![Live Demo](https://img.shields.io/badge/Live%20App-smart--soc.onrender.com-0ea5e9?style=for-the-badge)](https://smart-soc.onrender.com/)
[![Stack](https://img.shields.io/badge/Stack-React%2019%20%7C%20Express%20%7C%20PostgreSQL-1e293b?style=for-the-badge)](#technology-stack)
[![AI](https://img.shields.io/badge/AI%20Engine-Google%20Gemini-6366f1?style=for-the-badge)](#ai-assisted-analysis)
[![Sensors](https://img.shields.io/badge/Telemetry-Suricata%20%2B%20Wazuh%20%2B%20Mantra%20MFS100-10b981?style=for-the-badge)](#security-monitoring--telemetry)

---

## Overview

Modern security environments generate noisy, disconnected logs across network interfaces, endpoints, and edge hardware. Traditional monitoring setups often force analysts to manually correlate raw alerts across multiple tools before taking action.

**Smart-SOC** consolidates detection, normalization, correlation, AI-assisted investigation, hardware authentication monitoring, and response tracking into one unified platform:

| Traditional Approach | Smart-SOC Platform |
| :--- | :--- |
| Isolated raw NIDS/HIDS logs | Unified Suricata + Wazuh + IoT/Biometric ingestion pipeline |
| Manual alert deduplication | Transaction-safe PostgreSQL correlation (`pg_advisory_xact_lock`, 10-min window) |
| Static severity labels | Deterministic `0–100` risk scoring + cross-source MITRE ATT&CK sequences |
| Time-consuming manual triage | Live telemetry-grounded **Google Gemini AI Assistant** |
| Disconnected response tracking | RBAC-gated **SOAR Response Center** with 12 playbooks & audit trail |
| Software-only lab demos | Physical **Mantra MFS100** USB biometric hardware bridge with privacy enforcement |

---

## System Architecture

```mermaid
flowchart LR
    K[Kali Linux<br/>Nmap / Hydra] -->|Network & Auth Attacks| U[Ubuntu Target Server<br/>Suricata NIDS + Wazuh HIDS]
    U -->|eve.json / alerts.json<br/>Node.js Collectors| API[Smart-SOC API Server<br/>Express + TypeScript :3000]
    HW[Mantra MFS100 Scanner<br/>& Edge ESP32 Simulator] -->|Privacy-Filtered Events<br/>Bridge :8088| API
    API --> DB[(Neon PostgreSQL<br/>Drizzle ORM)]
    API --> RISK[Risk Engine 0-100<br/>+ MITRE Attack Sequences]
    API --> AI[Google Gemini AI<br/>Live DB Context Triage]
    API --> SOAR[SOAR Response Center<br/>12 Actions + Audit Log]
    API --> UI[React 19 + Tailwind CSS<br/>SOC Dashboard]
```

### End-to-End Pipeline

1. **Attack & Telemetry Generation:** Network scans (`Nmap`) and authentication brute-force attempts (`Hydra`/SSH) hit the monitored Ubuntu host running **Suricata** and **Wazuh**, while the **Mantra MFS100** bridge and edge device simulator stream physical/IoT telemetry.
2. **Real-Time Ingestion (`/api/events/ingest`):** Lightweight Node.js collectors stream normalized events over authenticated HTTP headers (`X-SOC-INGEST-KEY` / `X-IOT-DEVICE-KEY`) into the Express API with automatic VM clock-skew clamping.
3. **Deterministic Risk Scoring:** `risk-engine.ts` assigns an auditable `0–100` score (`Low` events are archived in `security_events`; `Medium` / `High` / `Critical` events promote to correlated alerts).
4. **Concurrency-Safe Correlation & MITRE Mapping:** PostgreSQL advisory locks prevent race-condition duplicates across parallel collector requests, group related Wazuh SSH rules (`5710`, `5503`, `5712`, `2502`) into unified alerts, and link multi-stage detections (`T1046`, `T1110`, etc.) into active Incidents.
5. **AI Investigation & SOAR Response:** Analysts investigate alerts with the **Gemini AI Assistant** (fed with live PostgreSQL context) and trigger audited **SOAR** response playbooks with role-based approval controls.

---

## Core Modules & Capabilities

### Security Monitoring & Telemetry
- **Suricata NIDS Integration:** Captures reconnaissance, port scans, suspicious network traffic, and protocol anomalies from `eve.json`.
- **Wazuh HIDS/EDR Integration:** Monitors SSH authentication failures, invalid user attempts, brute-force bursts, and host alerts from `alerts.json`.
- **IoT & Biometric Defense (`services/mantra-bridge`):** Connects a physical **Mantra MFS100** USB optical fingerprint scanner over a local Windows bridge (`port 8088`), supporting multi-fingerprint gallery enrollment/verification while enforcing strict backend privacy checks (`enforceBiometricPrivacy` rejects raw fingerprint templates or images from cloud storage).
- **Edge Sensor Simulation (`services/simulated-devices`):** Includes an `ESP32` telemetry simulator and attack-simulation scripts for repeatable demonstrations.

### Intelligence, Risk & Correlation
- **Deterministic Risk Scoring (`artifacts/api-server/src/services/risk-engine.ts`):** Predictable, transparent scoring rules (`0–100`) separate from LLM output so severity levels are never hallucinated.
- **Attack Sequence Engine (`artifacts/api-server/src/services/attack-sequence-engine.ts`):** Correlates cross-source detections into multi-stage **MITRE ATT&CK** chains across a rolling 10-minute window.
- **Google Gemini AI Assistant (`artifacts/api-server/src/routes/ai.ts`):** Answers analyst questions, summarizes live alerts/incidents, and recommends containment steps using live database telemetry with multi-model fallback and timeout protection.

### Incident Response & Governance
- **SOAR Response Center (`artifacts/api-server/src/routes/response.ts`):** Provides 12 predefined response workflows (`block_ip`, `unblock_ip`, `isolate_host`, `kill_process`, `disable_user`, `reset_password`, `restart_service`, `send_email`, `send_slack`, `create_incident`, `execute_playbook`, `collect_forensics`), active perimeter blocklist tracking, manager/admin approval enforcement, and full PostgreSQL audit history.
- **SOC Dashboard & Views (`artifacts/smart-soc/src/pages`):** Dedicated views for Dashboard, Alerts, Alert Detail, Incidents, Incident Detail, Assets, IoT Devices, Threat Intel, AI Assistant, Response, Reports, Users, and Settings.
- **Role-Based Access Control (`RBAC`):** Supports `admin`, `manager`, and `analyst` roles.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 7, Tailwind CSS v4, TanStack Query, Wouter, Lucide Icons |
| **Backend** | Node.js, Express, TypeScript, Pino Logger |
| **Database & ORM** | Neon Serverless PostgreSQL, Drizzle ORM, Zod Validation |
| **AI Engine** | Google GenAI SDK (`@google/genai`, Gemini Flash models) |
| **Security Sensors** | Suricata (NIDS), Wazuh (HIDS/EDR), Kali Linux (`Nmap`, `Hydra`) |
| **Hardware & IoT** | Mantra MFS100 USB Fingerprint Scanner (Windows 32-bit SDK Bridge), ESP32 Simulator |
| **Tooling & Hosting** | pnpm Workspaces, OpenAPI/Orval Client Generation, Render Cloud Deployment |

---

## Repository Structure

```text
Smart-SOC/
├── artifacts/
│   ├── api-server/          # Express REST API, risk engine, MITRE correlation, Gemini AI, SOAR
│   ├── smart-soc/           # React + Vite + Tailwind CSS SOC frontend
│   └── mockup-sandbox/      # UI component sandbox
├── lib/
│   ├── db/                  # Drizzle ORM schema & PostgreSQL connection (with DNS fallback)
│   ├── api-spec/            # OpenAPI specification & Orval codegen config
│   ├── api-zod/             # Shared Zod schemas
│   └── api-client-react/    # Generated React Query API client hooks
├── services/
│   ├── mantra-bridge/       # Local USB biometric scanner HTTP bridge (port 8088)
│   └── simulated-devices/   # ESP32 IoT edge telemetry simulator
├── scripts/                 # Attack & enterprise simulation / maintenance utilities
├── package.json             # Workspace scripts
└── pnpm-workspace.yaml      # Monorepo workspace definition
```

---

## Getting Started (Local Development)

### Prerequisites
- **Node.js 20+** and **pnpm** (`npm i -g pnpm`)
- **PostgreSQL** database (e.g., [Neon](https://neon.tech/))
- *(Optional)* VirtualBox lab VMs (Kali Linux + Ubuntu Server with Suricata & Wazuh) for live network/host telemetry
- *(Optional)* Windows host with **Mantra MFS100** RD/SDK drivers for physical biometric hardware integration

### 1. Configure Environment Variables

Create a `.env` file in the repository root:

```env
DATABASE_URL=postgresql://<user>:<password>@<host>/<db>?sslmode=require
PORT=3000
SOC_INGEST_KEY=your_secure_ingest_key
SESSION_SECRET=your_random_session_secret
IOT_DEVICE_KEY=your_iot_bridge_secret
# Optional if local DNS fails resolving Neon hostnames:
# DATABASE_DNS_SERVER=1.1.1.1
```

*(Configure your Gemini API key in the in-app **Settings** page or environment as needed by your deployment.)*

### 2. Install Dependencies & Push Schema

```sh
pnpm install
pnpm --filter @workspace/db run push
```

### 3. Run in Development or Production

```sh
# Start API server + React Vite dev server concurrently
pnpm dev
```

Open `http://localhost:5173` and create your analyst/admin account via the Register page.

To build and run the unified production bundle:

```sh
pnpm run build
node artifacts/api-server/dist/index.mjs
```

### 4. Optional Hardware Bridge & Simulation Scripts

```sh
# Start local Mantra MFS100 biometric bridge (Windows, port 8088)
pnpm run bridge:mantra

# Simulate ESP32 edge telemetry
pnpm run sim:esp32

# Run multi-stage attack simulation against the local API
pnpm run sim:attack
```

---

## Controlled Attack Lab Setup

In a VirtualBox Host-Only lab (`192.168.56.0/24`):

1. **Ubuntu Target VM:** Runs **Suricata** (`af-packet` on the Host-Only interface, logging to `/var/log/suricata/eve.json`) and **Wazuh Manager** (logging to `/var/ossec/logs/alerts/alerts.json`), forwarded via Node.js collectors to `http://<HOST_IP>:3000/api/events/ingest`.
2. **Kali Linux Attacker VM:** Executes controlled reconnaissance and brute-force scenarios:
   - **Reconnaissance (`T1046`):** `sudo nmap -sS -sV -p 1-1000 <UBUNTU_IP>`
   - **Brute Force (`T1110`):** `hydra` / repeated SSH login attempts against `<UBUNTU_IP>`
3. **Smart-SOC Dashboard:** Correlates alerts within seconds, maps MITRE ATT&CK stages into Incidents, and enables AI triage + SOAR response actions.

---

## Academic Context & Team

Developed as a **B.E. Major Project** in the **Department of Computer Science & Engineering (IoT & Cyber Security including Blockchain Technology)** at **Guru Nanak Dev Engineering College (GNDEC), Bidar**, affiliated with **Visvesvaraya Technological University (VTU)**.

- **Shaik Umair** (`3GN23IC046`) — Team Leader
- **Syed Mohammad Ali** (`3GN23IC054`) — Team Member
- **Syed Viqar Ahmed** (`3GN23IC056`) — Team Member
- **Prathik Kulkarni** (`3GN23IC034`) — Team Member

---

## Disclaimer

Smart-SOC is developed for **academic research, defensive monitoring, and authorized laboratory testing only**. Attack tools such as Nmap and Hydra must only be executed against systems and networks for which you hold explicit authorization.
