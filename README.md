# Smart-SOC --- AI-Powered Security Operations Center

> **Web-Based Real-Time Security Operations Center for Intrusion
> Detection, Risk Assessment, AI-Assisted Analysis, and Automated
> Response**

Smart-SOC is a Security Operations Center (SOC) platform designed to
bring **network monitoring, host monitoring, intrusion detection,
centralized security logging, visualization, AI-assisted analysis, risk
prioritization, and response workflows** into a unified environment.

Developed as a major project for the **B.E. CSE (IoT & Cyber Security
including Blockchain Technology)** program at **Guru Nanak Dev
Engineering College, Bidar**, under Visvesvaraya Technological
University (VTU).

------------------------------------------------------------------------

## Local Development

Set `DATABASE_URL` in the repository-root `.env` to a reachable PostgreSQL
database, then run:

```sh
pnpm install
pnpm --filter @workspace/db run push
pnpm dev
```

The root `pnpm dev` command starts both the API and frontend. Open
<http://localhost:5173> and create an account from the Register page. If the
system DNS cannot resolve the database hostname, the API retries through
Cloudflare DNS; set `DATABASE_DNS_SERVER` to use a different DNS resolver.

------------------------------------------------------------------------

## 🎯 Problem Statement

Modern organizations generate large volumes of security data from
endpoints, servers, and network infrastructure. Traditional monitoring
environments often depend on multiple isolated tools and manual
investigation.

This creates challenges such as:

-   Large volumes of raw security events and logs
-   Difficulty correlating network and host activity
-   Time-consuming manual investigation
-   Alert overload and repetitive analyst work
-   Limited visibility across security events
-   Slow incident response
-   Limited automation for repetitive response tasks
-   Difficulty determining which incidents require immediate attention
-   High cost and complexity of commercial SOC/SIEM platforms

Smart-SOC addresses the problem of not only **detecting attacks**, but
also helping analysts **understand, prioritize, investigate, and respond
to security events efficiently**.

------------------------------------------------------------------------

# 💡 Solution

Smart-SOC follows the security-operation lifecycle:

``` text
Security Events → Detection → Log Collection & Storage
        → AI-Assisted Analysis → Risk / Priority Assessment
        → Alert & Incident Management
        → Automated / Analyst-Driven Response
```

### Core capabilities

-   🔎 Network intrusion detection
-   🖥️ Host security monitoring
-   📥 Centralized log collection
-   🔍 Security-event search and analysis
-   📊 Security dashboards
-   🧠 AI-assisted security analysis
-   ⚠️ Risk and severity prioritization
-   ⚡ Automated response workflows
-   📝 Incident tracking and investigation
-   📈 Security monitoring and reporting

------------------------------------------------------------------------

# 🏗️ Architecture

``` text
Endpoints / Servers / Network Traffic
                 │
                 ▼
        ┌──────────────────┐
        │ Security Sensors │
        └───────┬──────────┘
                │
        ┌───────┴────────┐
        ▼                ▼
    Suricata           Wazuh
   Network IDS       Host HIDS
        │                │
        └───────┬────────┘
                ▼
             Filebeat
                │
                ▼
          Elasticsearch
           │          │
           ▼          ▼
        Kibana    Smart-SOC App
                      │
                      ▼
                AI Analysis
                      │
                      ▼
              Risk / Priority
                      │
                      ▼
          Automated / Analyst
                 Response
```

### Attack-testing environment

``` text
Kali Linux
Attacker / Tester
     │
     │ Nmap / Hydra
     ▼
Ubuntu Target / Server
     │
     ▼
Suricata + Wazuh
     │
     ▼
Filebeat
     │
     ▼
Elasticsearch
     │
 ┌───┴────────────┐
 ▼                ▼
Kibana       Smart-SOC App
```

------------------------------------------------------------------------

# 🔐 Security Monitoring

## Suricata

Suricata functions as the **Network Intrusion Detection System (NIDS)**.

It monitors network traffic and detects suspicious activities using
security rules, including reconnaissance and other suspicious network
behavior.

## Wazuh

Wazuh provides **host-based security monitoring**.

It monitors:

-   System logs
-   Authentication events
-   Failed login attempts
-   Security-related host activity
-   Suspicious behavior

Together, Suricata and Wazuh provide complementary **network-level and
host-level visibility**.

------------------------------------------------------------------------

# 📥 Log Pipeline

``` text
Suricata ──┐
           ├──> Filebeat ───> Elasticsearch ───> Kibana
Wazuh ─────┘
```

### Filebeat

Collects and forwards security logs.

### Elasticsearch

Indexes and stores security events for efficient search and analysis.

### Kibana

Provides interactive visualization of:

-   Security alerts
-   Event counts
-   Attack timelines
-   Attacker IP addresses
-   Severity levels
-   Attack trends

------------------------------------------------------------------------

# 🧠 AI-Assisted Analysis

Smart-SOC is designed to move beyond simply displaying alerts.

The intelligent layer is intended to transform raw security events into
information that is easier for analysts to understand.

``` text
Raw Event
   ↓
Context Extraction
   ↓
AI Analysis
   ↓
Threat Summary
   ↓
Security Context
   ↓
Risk / Priority
   ↓
Recommended Action
```

Potential capabilities include:

-   Security-alert summarization
-   Suspicious-activity explanation
-   Context enrichment
-   Investigation assistance
-   Alert prioritization
-   Mitigation recommendations
-   Threat-hunting assistance
-   Incident-report generation

> **Implementation status:** The academic report describes AI-based
> analysis as a future/extension capability, while the later Smart-SOC
> presentation defines AI-assisted analysis as part of the intended
> intelligent architecture. The repository should label AI features
> according to what is actually implemented in the current code.

------------------------------------------------------------------------

# ⚠️ Risk & Priority Assessment

Smart-SOC is designed to help answer:

> **Which security event needs attention first?**

Potential factors include:

-   Severity
-   Attack type
-   Source IP
-   Target system
-   Event frequency
-   Authentication failures
-   Potential impact
-   Security context

Conceptually:

``` text
Security Event
     ↓
Severity + Threat Context + Potential Impact
     ↓
Risk / Priority
     ↓
Critical / High / Medium / Low
```

This allows analysts to focus first on incidents with greater potential
impact.

> Risk scoring should be described as implemented only when the
> corresponding logic exists in the application.

------------------------------------------------------------------------

# ⚡ Automated Response

Smart-SOC is designed around:

``` text
Detect → Analyze → Prioritize → Respond → Record
```

Response workflows can reduce repetitive analyst work and improve
response time.

Documented response capabilities include:

-   Alert generation
-   Predefined response actions
-   Malicious-IP blocking
-   Reduced manual intervention
-   Faster incident handling
-   Response tracking

Production automation should include authentication, authorization,
validation, logging, and safe execution controls.

------------------------------------------------------------------------

# 🧪 Attack Simulation & Testing

## Nmap Reconnaissance

Nmap was used to simulate reconnaissance such as port scanning and
service enumeration.

``` text
Nmap
 ↓
Network Scan
 ↓
Suricata Detection
 ↓
Alert
 ↓
Filebeat
 ↓
Elasticsearch
 ↓
Kibana
```

The documented implementation successfully detected the scanning
activity and displayed the resulting event through the centralized
monitoring pipeline.

## Hydra Brute Force

Hydra was used to simulate brute-force activity against SSH.

``` text
Hydra
 ↓
Repeated SSH Login Attempts
 ↓
Wazuh Monitoring
 ↓
Security Alert
 ↓
Centralized Log Pipeline
 ↓
Kibana
```

Wazuh monitored authentication activity and detected repeated failed
login attempts.

------------------------------------------------------------------------

# 📊 Traditional SIEM vs Smart-SOC

  Traditional Approach          Smart-SOC
  ----------------------------- -------------------------------------
  Shows alerts                  Adds security context
  Manual investigation          AI-assisted investigation
  Large volumes of raw events   Prioritized security events
  Manual correlation            Centralized analysis
  Repetitive manual actions     Automated workflows
  Detection-focused             Detection + Intelligence + Response

The goal is to **reduce repetitive analyst effort and improve
decision-making**, not replace the analyst.

------------------------------------------------------------------------

# 🧰 Technology Stack

## Security & Monitoring

  Technology          Purpose
  ------------------- ----------------------------------
  **Suricata**        Network intrusion detection
  **Wazuh**           Host security monitoring
  **Filebeat**        Log collection and forwarding
  **Elasticsearch**   Log indexing, storage and search
  **Kibana**          Security visualization
  **Nmap**            Reconnaissance testing
  **Hydra**           Brute-force testing

## Smart-SOC Application

The later application architecture defines:

  Technology               Purpose
  ------------------------ --------------------------
  **React + TypeScript**   Frontend
  **Tailwind CSS**         UI and responsive design
  **Node.js + Express**    Backend and REST APIs
  **Neon PostgreSQL**      Application database
  **Vite**                 Frontend build tooling
  **Render**               Cloud deployment

------------------------------------------------------------------------

# 🔄 End-to-End Workflow

``` text
1. Security event occurs
        ↓
2. Suricata / Wazuh detect activity
        ↓
3. Security logs are generated
        ↓
4. Filebeat forwards logs
        ↓
5. Elasticsearch indexes and stores events
        ↓
6. Kibana / Smart-SOC consumes telemetry
        ↓
7. AI analyzes and contextualizes events
        ↓
8. Risk assessment prioritizes incidents
        ↓
9. Analyst or automation initiates response
        ↓
10. Incident / response information is recorded
```

------------------------------------------------------------------------

# 📌 Key Features

### Detection

-   Network-based intrusion detection
-   Host-based monitoring
-   Reconnaissance detection
-   Brute-force detection
-   Authentication-event monitoring

### Centralized Visibility

-   Centralized security-event storage
-   Searchable security logs
-   Real-time dashboards
-   Attack timelines
-   Attacker-IP visibility
-   Severity-based monitoring

### Intelligence

-   AI-assisted alert analysis
-   Event summarization
-   Security-context enrichment
-   Threat prioritization
-   Risk assessment

### Response

-   Alert generation
-   Automated workflows
-   Malicious-IP blocking capability
-   Analyst-driven response
-   Incident handling

------------------------------------------------------------------------

# 📈 Results

The documented implementation demonstrated:

-   **Nmap reconnaissance detection**
-   **Hydra SSH brute-force detection**
-   Suricata and Wazuh event collection
-   Filebeat log forwarding
-   Elasticsearch indexing and storage
-   Kibana security visualization
-   Centralized monitoring
-   Alert generation containing attack type, source IP, timestamp and
    severity

The project demonstrates practical integration of open-source security
technologies into a SOC environment.

------------------------------------------------------------------------

# 🚀 Future Scope

### Advanced AI / ML

-   AI-based anomaly detection
-   Machine-learning-based unknown-threat detection
-   Intelligent alert prioritization
-   Predictive security analytics
-   AI-assisted threat hunting

### Generative AI & Security Agents

Future AI agents could assist with:

-   Incident summarization
-   Mitigation recommendations
-   Security-report generation
-   Threat hunting
-   Conversational SOC assistance

### Threat Intelligence

Integration can enrich alerts with:

-   Malicious IPs
-   Domains
-   Hashes
-   Threat context
-   Known indicators of compromise

### Advanced Automated Response

Smart-SOC can evolve toward SOAR-style workflows that execute predefined
response actions.

### Cloud Deployment

Potential deployment on:

-   AWS
-   Microsoft Azure
-   Google Cloud

### Enterprise Monitoring

Future versions can support multiple endpoints, servers, networks and
security sensors from a centralized platform.

------------------------------------------------------------------------

# 🗂️ Project Modules

``` text
Smart-SOC
│
├── Security Sensors
│   ├── Suricata
│   └── Wazuh
│
├── Log Collection
│   └── Filebeat
│
├── Security Data Platform
│   └── Elasticsearch
│
├── Visualization
│   └── Kibana
│
├── Smart-SOC Application
│   ├── Frontend
│   ├── Backend
│   ├── REST APIs
│   └── Application Database
│
├── Intelligence
│   ├── AI Analysis
│   └── Risk Assessment
│
└── Response
    ├── Alert Management
    ├── Automated Workflows
    └── Incident Handling
```

------------------------------------------------------------------------

# 🔒 Security Considerations

A production deployment should include:

-   Role-based access control
-   Strong authentication
-   Secure API authentication
-   Input validation
-   Audit logging
-   Least-privilege access
-   Secure credential/API-key storage
-   Protected Elasticsearch/Kibana endpoints
-   Validation before automated response actions
-   API rate limiting
-   Network segmentation

Automated response must be carefully controlled because an incorrect
action can affect legitimate systems or users.

------------------------------------------------------------------------

# 💻 Laboratory Deployment

A controlled laboratory can use separate virtual machines:

``` text
┌─────────────────┐
│   Kali Linux    │
│ Attack Machine  │
└────────┬────────┘
         │
         │ Authorized Testing
         ▼
┌─────────────────┐
│ Ubuntu Target   │
│ Victim / Server │
└────────┬────────┘
         │
         │ Security Events
         ▼
┌─────────────────────────┐
│ SOC Environment         │
│ Suricata + Wazuh        │
│ Filebeat                │
│ Elasticsearch + Kibana  │
└─────────────────────────┘
```

This isolated environment supports controlled attack simulation and
security monitoring.

------------------------------------------------------------------------

# 🎓 Academic Context

This project was developed as a **VTU major project** under the
Department of CSE (IoT & Cyber Security including Blockchain
Technology), demonstrating practical application of:

-   Security Operations
-   Network Security
-   Intrusion Detection
-   Host Security Monitoring
-   SIEM concepts
-   Log Management
-   Security Visualization
-   Incident Response
-   Risk Assessment
-   Security Automation
-   AI-assisted cybersecurity

------------------------------------------------------------------------

# 📚 Documentation

The academic report covers:

1.  Introduction
2.  Problem Statement
3.  Objectives
4.  Literature Review
5.  Methodology
6.  Implementation
7.  Output and Testing
8.  Conclusion
9.  Future Scope

The documented implementation and testing cover **Suricata, Wazuh,
Filebeat, Elasticsearch, Kibana, Nmap and Hydra**.

------------------------------------------------------------------------

# ⚙️ Project Status

## Core SOC --- Implemented / Tested

-   Suricata network detection
-   Wazuh host monitoring
-   Filebeat log forwarding
-   Elasticsearch indexing/storage
-   Kibana visualization
-   Nmap reconnaissance testing
-   Hydra brute-force testing
-   Centralized security monitoring
-   Alert generation

## Intelligent SOC Layer --- Architecture / Extension

-   Custom web application
-   AI-assisted event analysis
-   Risk-based prioritization
-   Automated response workflows
-   Application-level incident management
-   Threat-intelligence enrichment
-   Cloud deployment

**Important:** Keep the repository status synchronized with the actual
code. Mark features as **implemented**, **in development**, or
**planned** rather than presenting planned functionality as completed.

------------------------------------------------------------------------

# 🌟 Vision

``` text
                    SMART-SOC
                        │
        ┌───────────────┼───────────────┐
        ▼               ▼               ▼
     DETECT          UNDERSTAND      PRIORITIZE
        │               │               │
 Suricata/Wazuh         AI         Risk Assessment
        │               │               │
        └───────────────┼───────────────┘
                        ▼
                     RESPOND
                        │
             Automated / Analyst
                        │
                        ▼
                     RECORD
                        │
                        ▼
                  INVESTIGATE
```

> **Detect faster. Understand better. Prioritize intelligently. Respond
> smarter.**

------------------------------------------------------------------------

## ⚠️ Disclaimer

Smart-SOC is an academic cybersecurity project and must only be used in
**authorized and controlled environments**. Tools such as Nmap and Hydra
must only be used against systems for which you have explicit permission
to test.


# Smart-SOC — AI-Powered Security Operations Center

> Web-Based Real-Time Security Operations Center for Intrusion Detection, Risk Assessment, AI-Assisted Analysis, and Automated Response

[🚀 Live Application](https://smart-soc.onrender.com/)

Smart-SOC is a Security Operations Center (SOC) platform designed to bring
network monitoring, host monitoring, intrusion detection, centralized security
logging, visualization, AI-assisted analysis, risk prioritization, and response
workflows into a unified environment.
