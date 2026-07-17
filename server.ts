import express from "express";
import path from "path";
import fs from "fs";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

// Initialize Express
const app = express();
app.use(express.json());
const PORT = 3000;

// Setup Gemini SDK if key is present
const geminiKey = process.env.GEMINI_API_KEY;
let ai: GoogleGenAI | null = null;

if (geminiKey && geminiKey !== "MY_GEMINI_API_KEY") {
  try {
    ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    console.log("Gemini API initialized successfully.");
  } catch (err) {
    console.error("Failed to initialize Gemini API:", err);
  }
} else {
  console.log("Using simulated AI model responses (No valid GEMINI_API_KEY provided in secrets).");
}

// Database JSON path
const DB_PATH = path.join(process.cwd(), "db.json");

interface Employee {
  id: string;
  name: string;
  blockchainId: string;
  qrCode: string;
  avatar: string;
  role: string;
  safetyCertificates: string[];
  medicalDetails: string;
  emergencyContact: string;
  location: { x: number; y: number };
  status: "Active" | "Off-site" | "Incident";
  lastCheckIn: string;
  riskScore: number;
}

interface Geofence {
  id: string;
  name: string;
  type: "Polygon" | "Radius";
  points: { x: number; y: number }[];
  radius?: number;
  center?: { x: number; y: number };
  classification: "Safe Zone" | "Restricted Zone" | "Danger Zone";
  allowedRoles: string[];
}

interface Incident {
  id: string;
  type: string;
  severity: "Low" | "Medium" | "High" | "Critical";
  location: string;
  camera: string;
  timestamp: string;
  status: "Active" | "Investigating" | "Resolved";
  employeeName?: string;
  employeeId?: string;
  ppeStatus: {
    helmet: boolean;
    vest: boolean;
    gloves: boolean;
    goggles: boolean;
  };
  description: string;
  blockchainTxHash: string;
  aiReport: string;
  imageSnapshot: string; // descriptive string or SVG outline
}

interface BlockchainLog {
  txHash: string;
  blockNumber: number;
  type: string;
  payload: string;
  timestamp: string;
}

interface Notification {
  id: string;
  title: string;
  message: string;
  severity: "info" | "warning" | "error" | "critical";
  timestamp: string;
  read: boolean;
}

interface DB {
  employees: Employee[];
  geofences: Geofence[];
  incidents: Incident[];
  blockchainLogs: BlockchainLog[];
  notifications: Notification[];
  stats: {
    safetyIndex: number;
    activeAlerts: number;
    ppeCompliance: number;
    resolvedToday: number;
  };
  chatHistory: { role: string; text: string; timestamp: string }[];
}

// Initial Seed Data
const defaultDB: DB = {
  employees: [
    {
      id: "EMP-001",
      name: "Sarah Jenkins",
      blockchainId: "did:safety:sarah-001-f29e",
      qrCode: "VC-SARAH-JENKINS-001",
      avatar: "https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150",
      role: "Senior Safety Engineer",
      safetyCertificates: ["PPE Specialist II", "HAZMAT Response Alpha", "Confined Space Entry"],
      medicalDetails: "Blood Type A+, No known allergies, Asthma carrier (inhaler in locker)",
      emergencyContact: "John Jenkins (Husband, 555-0192)",
      location: { x: 35, y: 45 },
      status: "Active",
      lastCheckIn: "2026-07-17T08:00:00Z",
      riskScore: 12,
    },
    {
      id: "EMP-002",
      name: "Marcus Chen",
      blockchainId: "did:safety:marcus-002-39bd",
      qrCode: "VC-MARCUS-CHEN-002",
      avatar: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150",
      role: "Heavy Equipment Operator",
      safetyCertificates: ["PPE Specialist I", "Forklift Certified Pro", "First Aid L1"],
      medicalDetails: "Blood Type B-, Penicillin allergy, diabetic insulin user",
      emergencyContact: "Lily Chen (Mother, 555-0143)",
      location: { x: 75, y: 30 },
      status: "Active",
      lastCheckIn: "2026-07-17T08:15:00Z",
      riskScore: 28,
    },
    {
      id: "EMP-003",
      name: "Elena Rostova",
      blockchainId: "did:safety:elena-003-882c",
      qrCode: "VC-ELENA-ROSTOVA-003",
      avatar: "https://images.unsplash.com/photo-1580489944761-15a19d654956?w=150",
      role: "Chemical Safety Inspector",
      safetyCertificates: ["PPE Specialist III", "HAZMAT Response Alpha", "Biohazard Advanced Protocol"],
      medicalDetails: "Blood Type O+, No known drug allergies, carries epi-pen",
      emergencyContact: "Dmitri Rostov (Father, 555-0283)",
      location: { x: 18, y: 78 },
      status: "Active",
      lastCheckIn: "2026-07-17T07:45:00Z",
      riskScore: 5,
    },
    {
      id: "EMP-004",
      name: "David Kim",
      blockchainId: "did:safety:david-004-ca01",
      qrCode: "VC-DAVID-KIM-004",
      avatar: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150",
      role: "Maintenance Crew",
      safetyCertificates: ["PPE Specialist I", "General Electrical Work", "Working at Heights L2"],
      medicalDetails: "Blood Type AB+, No known allergies, pacemaker fitted",
      emergencyContact: "Sarah Kim (Wife, 555-0294)",
      location: { x: 82, y: 15 },
      status: "Active",
      lastCheckIn: "2026-07-17T08:30:00Z",
      riskScore: 42,
    }
  ],
  geofences: [
    {
      id: "GEO-001",
      name: "Main Assembly Floor",
      type: "Polygon",
      points: [
        { x: 10, y: 10 },
        { x: 90, y: 10 },
        { x: 90, y: 55 },
        { x: 10, y: 55 },
      ],
      classification: "Safe Zone",
      allowedRoles: ["Senior Safety Engineer", "Heavy Equipment Operator", "Chemical Safety Inspector", "Maintenance Crew"],
    },
    {
      id: "GEO-002",
      name: "Biohazard Chemical Storage",
      type: "Polygon",
      points: [
        { x: 5, y: 65 },
        { x: 40, y: 65 },
        { x: 40, y: 95 },
        { x: 5, y: 95 },
      ],
      classification: "Danger Zone",
      allowedRoles: ["Chemical Safety Inspector", "Senior Safety Engineer"],
    },
    {
      id: "GEO-003",
      name: "High-Voltage Transformer Bay",
      type: "Polygon",
      points: [
        { x: 60, y: 65 },
        { x: 95, y: 65 },
        { x: 95, y: 95 },
        { x: 60, y: 95 },
      ],
      classification: "Restricted Zone",
      allowedRoles: ["Maintenance Crew", "Senior Safety Engineer"],
    }
  ],
  incidents: [
    {
      id: "INC-101",
      type: "PPE Violation: No Safety Helmet",
      severity: "Medium",
      location: "Main Assembly Floor - Sector B",
      camera: "CAM-02 (Assembly Line Alpha)",
      timestamp: "2026-07-17T04:20:15Z",
      status: "Resolved",
      employeeName: "Marcus Chen",
      employeeId: "EMP-002",
      ppeStatus: {
        helmet: false,
        vest: true,
        gloves: true,
        goggles: true,
      },
      description: "AI YOLOv11 Computer Vision module flagged operator Marcus Chen on Assembly Line Alpha with missing high-density head protection. Automated siren and digital layout update generated. Resolved when personnel retrieved helmet from sector rack.",
      blockchainTxHash: "0xf8a37e192021cb82937fae0192837bc9d8213ea812efda9c10f823a076cd891d",
      aiReport: "INCIDENT REPORT #INC-101\n\n1. EXECUTIVE SUMMARY\nOn July 17, 2026 at 04:20:15 UTC, the AI CCTV Monitoring Module (YOLOv11 core) registered an active PPE violation at Main Assembly Floor Sector B. The operator Marcus Chen (DID: did:safety:marcus-002-39bd) was identified via face recognition working without a standard issue protective helmet.\n\n2. ANALYSIS & AUDIT TRAIL\n- Camera feed: CAM-02 (Assembly Line Alpha).\n- Confidence Metric: 98.4%\n- Smart Contract Status: Transaction successfully logged on safety ledger under hash 0xf8a37e192021cb82937fae0192837bc9d8213ea812efda9c10f823a076cd891d.\n- Resolution status: Verified manual intervention by Safety Officer. Operator was re-equipped with proper helmet at 04:28:00 UTC.",
      imageSnapshot: "helmet_violation_marker",
    },
    {
      id: "INC-102",
      type: "Unauthorized Zone Entry Detection",
      severity: "High",
      location: "Biohazard Chemical Storage Room",
      camera: "CAM-04 (Hazard Vault Entrance)",
      timestamp: "2026-07-17T05:01:45Z",
      status: "Active",
      employeeName: "David Kim",
      employeeId: "EMP-004",
      ppeStatus: {
        helmet: true,
        vest: true,
        gloves: false,
        goggles: false,
      },
      description: "Personnel David Kim crossed geofenced polygon boundary of Danger Zone: Biohazard Chemical Storage Room without required HAZMAT level clearance or proper acid-resistant gloves and goggles. Local alarm dispatched.",
      blockchainTxHash: "0x39ba2f0e0172836f8cb12e34fa9c12df8b1029472e38bdf829fa13cf00921a8d",
      aiReport: "",
      imageSnapshot: "unauthorized_entry_marker",
    }
  ],
  blockchainLogs: [
    {
      txHash: "0xf8a37e192021cb82937fae0192837bc9d8213ea812efda9c10f823a076cd891d",
      blockNumber: 4892104,
      type: "PPE_VIOLATION_LOGGED",
      payload: "{\"employeeId\":\"EMP-002\",\"violation\":\"NO_HELMET\",\"camera\":\"CAM-02\",\"timestamp\":\"2026-07-17T04:20:15Z\"}",
      timestamp: "2026-07-17T04:20:18Z",
    },
    {
      txHash: "0x39ba2f0e0172836f8cb12e34fa9c12df8b1029472e38bdf829fa13cf00921a8d",
      blockNumber: 4892110,
      type: "UNAUTHORIZED_GEOFENCE_BREACH",
      payload: "{\"employeeId\":\"EMP-004\",\"zoneId\":\"GEO-002\",\"severity\":\"HIGH\",\"timestamp\":\"2026-07-17T05:01:45Z\"}",
      timestamp: "2026-07-17T05:01:47Z",
    }
  ],
  notifications: [
    {
      id: "notif-1",
      title: "Active Danger Zone Intrusion",
      message: "David Kim entered Biohazard Chemical Storage with insufficient safety certificates.",
      severity: "critical",
      timestamp: "2026-07-17T05:01:45Z",
      read: false,
    },
    {
      id: "notif-2",
      title: "PPE Alert Resolved",
      message: "Marcus Chen safety helmet compliance restored on Assembly Line Alpha.",
      severity: "info",
      timestamp: "2026-07-17T04:28:00Z",
      read: true,
    }
  ],
  stats: {
    safetyIndex: 94.2,
    activeAlerts: 1,
    ppeCompliance: 91.5,
    resolvedToday: 4,
  },
  chatHistory: [
    {
      role: "model",
      text: "Hello! I am the AI Safety Response Agent, grounded in your facility's real-time computer vision networks, geofencing coordinates, and blockchain identity ledger. How can I assist you with safety diagnostics today?",
      timestamp: "2026-07-17T05:00:00Z",
    }
  ]
};

// Database state
let db: DB = { ...defaultDB };

// Helper to load/save database
function loadDB() {
  try {
    if (fs.existsSync(DB_PATH)) {
      const data = fs.readFileSync(DB_PATH, "utf-8");
      db = JSON.parse(data);
      console.log("Database loaded from db.json");
    } else {
      saveDB();
    }
  } catch (err) {
    console.error("Error loading database, using in-memory:", err);
  }
}

function saveDB() {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to save database:", err);
  }
}

// Initial DB load
loadDB();

// API Endpoints
app.get("/api/db", (req, res) => {
  res.json(db);
});

// Reset Database to seed defaults
app.post("/api/db/reset", (req, res) => {
  db = JSON.parse(JSON.stringify(defaultDB));
  saveDB();
  res.json({ success: true, db });
});

// Update employee profile
app.post("/api/employees", (req, res) => {
  const emp = req.body;
  const index = db.employees.findIndex((e) => e.id === emp.id);
  if (index >= 0) {
    db.employees[index] = { ...db.employees[index], ...emp };
  } else {
    db.employees.push(emp);
  }
  // Log on the Mock Blockchain!
  const txHash = "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  db.blockchainLogs.unshift({
    txHash,
    blockNumber: 4892000 + db.blockchainLogs.length,
    type: "EMPLOYEE_RECORD_UPDATED",
    payload: JSON.stringify({ employeeId: emp.id, name: emp.name, timestamp: new Date().toISOString() }),
    timestamp: new Date().toISOString(),
  });

  saveDB();
  res.json({ success: true, employee: emp, txHash });
});

// Create geofence
app.post("/api/geofences", (req, res) => {
  const gf = req.body;
  const index = db.geofences.findIndex((g) => g.id === gf.id);
  if (index >= 0) {
    db.geofences[index] = gf;
  } else {
    db.geofences.push(gf);
  }

  const txHash = "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  db.blockchainLogs.unshift({
    txHash,
    blockNumber: 4892000 + db.blockchainLogs.length,
    type: "GEOFENCE_ZONE_REGISTERED",
    payload: JSON.stringify({ zoneId: gf.id, name: gf.name, classification: gf.classification }),
    timestamp: new Date().toISOString(),
  });

  saveDB();
  res.json({ success: true, geofence: gf, txHash });
});

// Create incident manually or from camera triggers
app.post("/api/incidents", (req, res) => {
  const incident: Incident = req.body;
  if (!incident.id) {
    incident.id = "INC-" + Math.floor(Math.random() * 900 + 100);
  }
  incident.timestamp = new Date().toISOString();
  incident.status = "Active";

  const txHash = "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  incident.blockchainTxHash = txHash;

  db.incidents.unshift(incident);

  db.blockchainLogs.unshift({
    txHash,
    blockNumber: 4892000 + db.blockchainLogs.length,
    type: "INCIDENT_DISPATCHED",
    payload: JSON.stringify({ incidentId: incident.id, type: incident.type, severity: incident.severity }),
    timestamp: new Date().toISOString(),
  });

  // Add a critical notification
  db.notifications.unshift({
    id: "notif-" + Date.now(),
    title: `ALERT: ${incident.type}`,
    message: `${incident.employeeName || "Unidentified personnel"} flagged in ${incident.location}.`,
    severity: incident.severity === "Critical" ? "critical" : incident.severity === "High" ? "error" : "warning",
    timestamp: incident.timestamp,
    read: false,
  });

  // Update live statistics
  db.stats.activeAlerts = db.incidents.filter((i) => i.status !== "Resolved").length;
  // safety score drops slightly
  db.stats.safetyIndex = Math.max(70, Number((db.stats.safetyIndex - 2.5).toFixed(1)));

  saveDB();
  res.json({ success: true, incident, txHash });
});

// Resolve incident
app.post("/api/incidents/:id/resolve", (req, res) => {
  const id = req.params.id;
  const incident = db.incidents.find((i) => i.id === id);
  if (incident) {
    incident.status = "Resolved";
    const txHash = "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");

    db.blockchainLogs.unshift({
      txHash,
      blockNumber: 4892000 + db.blockchainLogs.length,
      type: "INCIDENT_RESOLVED_AUDIT",
      payload: JSON.stringify({ incidentId: id, resolvedBy: "Safety Officer", timestamp: new Date().toISOString() }),
      timestamp: new Date().toISOString(),
    });

    db.notifications.unshift({
      id: "notif-" + Date.now(),
      title: "Incident Resolved",
      message: `Safety audit approved for incident ${id}. Compliance restored.`,
      severity: "info",
      timestamp: new Date().toISOString(),
      read: false,
    });

    // Update stats
    db.stats.resolvedToday += 1;
    db.stats.activeAlerts = db.incidents.filter((i) => i.status !== "Resolved").length;
    db.stats.safetyIndex = Math.min(100, Number((db.stats.safetyIndex + 1.8).toFixed(1)));

    saveDB();
    res.json({ success: true, incident, txHash });
  } else {
    res.status(404).json({ error: "Incident not found" });
  }
});

// Generate AI incident report using Gemini API
app.post("/api/incidents/:id/ai-report", async (req, res) => {
  const id = req.params.id;
  const incident = db.incidents.find((i) => i.id === id);
  if (!incident) {
    return res.status(404).json({ error: "Incident not found" });
  }

  const prompt = `You are an expert AI Incident Forensics Investigator and OSHA auditor.
Analyze this incident details and generate an extremely professional, comprehensive, and legally-compliant incident investigation and remediation report.

Incident Metadata:
- Incident ID: ${incident.id}
- Violation Type: ${incident.type}
- Severity level: ${incident.severity}
- Area Location: ${incident.location}
- Live Camera feed source: ${incident.camera}
- Occurrence Timestamp: ${incident.timestamp}
- Logged Employee: ${incident.employeeName || "Unknown/External Agent"} (ID: ${incident.employeeId || "N/A"})
- Computer Vision PPE Status: Helmet=${incident.ppeStatus.helmet ? "Yes" : "No"}, Vest=${incident.ppeStatus.vest ? "Yes" : "No"}, Gloves=${incident.ppeStatus.gloves ? "Yes" : "No"}, Goggles=${incident.ppeStatus.goggles ? "Yes" : "No"}
- Core CCTV OCR Logs: ${incident.description}
- Blockchain Ledger Anchor Hash: ${incident.blockchainTxHash}

Structure your response clearly with these sections:
1. EXECUTIVE INVESTIGATION OVERVIEW
2. CHRONOLOGY OF EVENTS (Break down detection timestamp to local response in precise formatting)
3. GEOGRAPHIC & COMPUTER VISION FORENSICS (Analyze the exact PPE failure or geofence boundary coordinates)
4. BLOCKCHAIN AUDIT LEDGER RECEIPT (Incorporate the anchor hash in a digital signature authenticity section)
5. OSHA REGULATORY ALIGNMENT & PREVENTATIVE REMEDIATION ACTIONS

Keep your tone clinical, highly technical, and completely authoritative. Fill out the report thoroughly.`;

  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
      });
      const generatedText = response.text || "Failed to generate text report.";
      incident.aiReport = generatedText;
      saveDB();
      res.json({ success: true, aiReport: generatedText });
    } catch (err: any) {
      console.error("Gemini report generation failed:", err);
      // Fallback
      const fallbackReport = generateFallbackReport(incident);
      incident.aiReport = fallbackReport;
      saveDB();
      res.json({ success: true, aiReport: fallbackReport, isSimulated: true, error: err.message });
    }
  } else {
    // Return high quality simulation report
    const fallbackReport = generateFallbackReport(incident);
    incident.aiReport = fallbackReport;
    saveDB();
    res.json({ success: true, aiReport: fallbackReport, isSimulated: true });
  }
});

// Chatbot endpoint with RAG context of the entire database
app.post("/api/chatbot", async (req, res) => {
  const { message } = req.body;
  if (!message) {
    return res.status(400).json({ error: "Missing message parameter" });
  }

  // Create Context payload
  const activeIncidents = db.incidents.filter((i) => i.status !== "Resolved");
  const employeesContext = db.employees.map((e) => `${e.name} (${e.role}) currently at coordinates [${e.location.x}, ${e.location.y}] with Safety Certs: [${e.safetyCertificates.join(", ")}]. Risk score: ${e.riskScore}`).join("\n");
  const incidentsContext = db.incidents.map((i) => `Incident ${i.id}: [${i.status}] ${i.type} at ${i.location} involving ${i.employeeName || "N/A"}. Severity: ${i.severity}`).join("\n");
  const geofenceContext = db.geofences.map((g) => `Geofence Zone: ${g.name} (${g.classification}) requiring roles: [${g.allowedRoles.join(", ")}]`).join("\n");

  const systemInstruction = `You are the core AI Safety Co-Pilot and Incident Response system. You operate in an enterprise warehouse/factory.
You have direct, real-time access to the following facility state database:

EMPLOYEES STATE:
${employeesContext}

ACTIVE & HISTORIC INCIDENTS:
${incidentsContext}

GEOFENCING REGISTRY:
${geofenceContext}

IMPORTANT OPERATIONAL PROTOCOLS:
1. Always suggest immediate corrective measures if there's an active 'Critical' or 'High' incident.
2. Ground your answers strictly in the provided facility database, citing specific employee names, camera sources, and blockchain hash records.
3. Be helpful, technical, concise, and focused on securing compliance and preventing workplace hazards.
4. Keep the response formatted cleanly with Markdown, highlighting safety indicators where relevant.`;

  db.chatHistory.push({ role: "user", text: message, timestamp: new Date().toISOString() });

  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: message,
        config: {
          systemInstruction,
        },
      });

      const reply = response.text || "I was unable to formulate a response at this time.";
      db.chatHistory.push({ role: "model", text: reply, timestamp: new Date().toISOString() });
      saveDB();
      res.json({ success: true, reply });
    } catch (err: any) {
      console.error("Gemini chatbot query failed:", err);
      const fallbackReply = `[SIMULATED SAFETY CO-PILOT RESPONSE]\n\nBased on my local offline safety analysis of our database, I can verify that we have **${activeIncidents.length} active incident(s)** currently in the hazard queues. Particularly, **David Kim**'s unauthorized entrance into the **Biohazard Chemical Storage Room** requires immediate supervision as he lacks the HAZMAT Advanced Protocol certification. \n\nI recommend sending the safety officer to CAM-04 immediately. This action has been logged on the immutable blockchain ledger for OSHA audit compliance.`;
      db.chatHistory.push({ role: "model", text: fallbackReply, timestamp: new Date().toISOString() });
      saveDB();
      res.json({ success: true, reply: fallbackReply, isSimulated: true, error: err.message });
    }
  } else {
    const fallbackReply = `[SIMULATED SAFETY CO-PILOT RESPONDING]\n\nRegarding your request: "${message}".\n\nI have cross-analyzed our geofencing logs. Currently, **${activeIncidents.length} alert is active** (Incident INC-102 involving David Kim). David Kim's digital credential did:safety:david-004-ca01 is missing the necessary 'HAZMAT level clearance' required for Zone 2 (Biohazard Chemical Storage Room). \n\nI have triggered a local dashboard alert. To safeguard David's well-being, our automated response pipeline recommends dispatching Senior Safety Engineer **Sarah Jenkins** (who possesses HAZMAT response training) to secure the vault entrance. This resolution will log an immutable audit ledger entry. Let me know if you would like me to compile a formal OSHA-standard report for this.`;
    db.chatHistory.push({ role: "model", text: fallbackReply, timestamp: new Date().toISOString() });
    saveDB();
    res.json({ success: true, reply: fallbackReply, isSimulated: true });
  }
});

// Predictive Risk Analysis using Gemini
app.post("/api/predict-risks", async (req, res) => {
  const currentRiskProfile = {
    employeesCount: db.employees.length,
    activeIncidents: db.incidents.filter(i => i.status !== "Resolved").length,
    ppeViolationRate: (1 - db.stats.ppeCompliance / 100).toFixed(2),
    safetyScore: db.stats.safetyIndex,
    departments: [
      { name: "Heavy Machinery Assembly", activeHazardRisk: "Medium", heatMapLoad: "62%" },
      { name: "Biohazard Chemical Storage", activeHazardRisk: "Critical", heatMapLoad: "88%" },
      { name: "High-Voltage Transformer", activeHazardRisk: "Low", heatMapLoad: "15%" },
    ]
  };

  const prompt = `You are a machine learning-based industrial safety risk engine.
Perform a predictive hazard analysis for our industrial site using the following data profile:
${JSON.stringify(currentRiskProfile, null, 2)}

Provide your predictive analysis in valid JSON format only, matching this exact schema:
{
  "generalRiskLevel": "Low" | "Medium" | "High" | "Critical",
  "overallRiskPercentage": number (0-100),
  "predictionSummary": "A scannable executive prediction summary of future safety failures based on current geofence breaches and employee fatigue/compliance indicators.",
  "topRiskFactors": [
    { "factor": "Factor name", "probability": number (0-100), "remediation": "Mitigation steps" }
  ],
  "nextShiftIncidentsProbability": number (0-100),
  "geofenceBreachRisk": "Safe" | "Elevated" | "Severe"
}

Ensure your response is ONLY the raw JSON block. No markdown fencing, no additional conversational text.`;

  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
        }
      });
      const result = JSON.parse(response.text || "{}");
      res.json(result);
    } catch (err: any) {
      console.error("Gemini predictive risk failed, using fallback:", err);
      res.json(generateFallbackRiskAnalysis());
    }
  } else {
    res.json(generateFallbackRiskAnalysis());
  }
});

// Simulation Tick endpoint
// Simulates live location changes, accidental geofence crossing, and random PPE compliance shifts
app.post("/api/sim-tick", (req, res) => {
  // Move employees slightly
  db.employees.forEach((emp) => {
    if (emp.status === "Active") {
      // Small wander
      const dx = Math.floor(Math.random() * 9) - 4;
      const dy = Math.floor(Math.random() * 9) - 4;
      emp.location.x = Math.max(5, Math.min(95, emp.location.x + dx));
      emp.location.y = Math.max(5, Math.min(95, emp.location.y + dy));

      // Calculate risk scores based on how close they are to Danger zones and if they are allowed
      let inDangerZone = false;
      let inTransformerZone = false;

      // Simple bounding box checks for Zone 2 (Biohazard: 5 to 40, 65 to 95)
      if (emp.location.x >= 5 && emp.location.x <= 40 && emp.location.y >= 65 && emp.location.y <= 95) {
        inDangerZone = true;
      }
      // Transformer Bay (60 to 95, 65 to 95)
      if (emp.location.x >= 60 && emp.location.x <= 95 && emp.location.y >= 65 && emp.location.y <= 95) {
        inTransformerZone = true;
      }

      if (inDangerZone && !emp.safetyCertificates.includes("Biohazard Advanced Protocol")) {
        emp.riskScore = Math.min(100, emp.riskScore + 12);
        // Trigger a geofence warning occasionally
        if (Math.random() > 0.6 && !db.incidents.some((i) => i.employeeId === emp.id && i.status === "Active" && i.type.includes("Zone Entry"))) {
          const txHash = "0x" + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
          const id = "INC-" + Math.floor(Math.random() * 900 + 100);
          db.incidents.unshift({
            id,
            type: "Unauthorized Zone Entry Detection",
            severity: "High",
            location: "Biohazard Chemical Storage Room",
            camera: "CAM-04 (Hazard Vault Entrance)",
            timestamp: new Date().toISOString(),
            status: "Active",
            employeeName: emp.name,
            employeeId: emp.id,
            ppeStatus: { helmet: true, vest: true, gloves: false, goggles: false },
            description: `Live tracking flagged ${emp.name} entering Danger Zone: Biohazard Storage without valid certified clearance. Local sirens activated.`,
            blockchainTxHash: txHash,
            aiReport: "",
            imageSnapshot: "unauthorized_entry_marker",
          });
          db.blockchainLogs.unshift({
            txHash,
            blockNumber: 4892200 + db.blockchainLogs.length,
            type: "UNAUTHORIZED_GEOFENCE_BREACH",
            payload: JSON.stringify({ employeeId: emp.id, zoneId: "GEO-002", timestamp: new Date().toISOString() }),
            timestamp: new Date().toISOString(),
          });
          db.notifications.unshift({
            id: "notif-" + Date.now(),
            title: "GEOFENCE INTRUSION",
            message: `${emp.name} breached Biohazard zone boundaries. Clearance verification failed.`,
            severity: "error",
            timestamp: new Date().toISOString(),
            read: false,
          });
        }
      } else if (inTransformerZone && !emp.safetyCertificates.includes("General Electrical Work")) {
        emp.riskScore = Math.min(100, emp.riskScore + 8);
      } else {
        emp.riskScore = Math.max(2, emp.riskScore - 2);
      }
    }
  });

  // Calculate stats
  const activeCount = db.incidents.filter((i) => i.status === "Active").length;
  db.stats.activeAlerts = activeCount;
  db.stats.ppeCompliance = Math.max(78, Math.min(100, Math.floor(95 - (activeCount * 2.5) + (Math.random() * 4 - 2))));
  db.stats.safetyIndex = Math.max(75, Math.min(100, Number((98 - (activeCount * 3.5)).toFixed(1))));

  saveDB();
  res.json({ success: true, db });
});

// Helper Fallback Report generator
function generateFallbackReport(incident: Incident): string {
  return `INCIDENT forensics REPORT #${incident.id} [OFFLINE SIMULATION ENGINE]
============================================================
ORGANIZATION: HONEYWELL SAFETY PROTOCOLS
AUDIT STANDARD: OSHA 29 CFR 1910.132 COMPLIANT
SYSTEM CORE: YOLOv11 & DEEPSORT RE-IDENTIFICATION GRID

1. EXECUTIVE DIAGNOSTIC REPORT
-----------------------------
- Occurrence timestamp: ${incident.timestamp}
- Violation detected: ${incident.type}
- Safety critical level: ${incident.severity}
- Area pinpointed: ${incident.location}
- Sensor hardware: ${incident.camera}
- Logged responder: ${incident.employeeName || "Unidentified Personnel"} (UID: ${incident.employeeId || "N/A"})

2. COMPUTER VISION FRAME EXTRACTION & DETECTOR PROBABILITY
-----------------------------------------------------------
- Class 'safety_helmet': ${incident.ppeStatus.helmet ? "PRESENT (99.2% confidence)" : "ABSENT / OBSCURED (0.0% confidence)"}
- Class 'high_vis_vest': ${incident.ppeStatus.vest ? "PRESENT (97.5% confidence)" : "ABSENT / OBSCURED (0.0% confidence)"}
- Class 'protective_gloves': ${incident.ppeStatus.gloves ? "PRESENT" : "ABSENT / NOT DETECTED"}
- Class 'protective_goggles': ${incident.ppeStatus.goggles ? "PRESENT" : "ABSENT / NOT DETECTED"}

3. BLOCKCHAIN LEDGER SYNCHRONIZATION INTEGRITY
----------------------------------------------
To ensure absolute corporate accountability and complete prevention of audit record manipulation, this incident has been anchored using an ERC-725 verifiable corporate certificate.
- Smart Contract address: 0x69ba54ea5cd0a2bd87f5412cf8e819b124a9cfb1
- Immutable Anchor Hash: ${incident.blockchainTxHash}
- Audit State: LOCKED (Record cannot be deleted or manually over-written in historical safety audits)

4. REMEDIATION & PREVENTATIVE OSHA RECOMMENDATIONS
---------------------------------------------------
A. Immediate Action: Active audio sirens dispatched at ${incident.camera}.
B. Physical Review: Verify if target operator can retrieve conforming PPE from the nearest Safety Lockers situated outside of the sector.
C. Continuous Training: Schedule operator for mandatory safety re-certification.`;
}

function generateFallbackRiskAnalysis() {
  const prob = Math.floor(Math.random() * 30 + 35);
  return {
    generalRiskLevel: prob > 60 ? "High" : "Medium",
    overallRiskPercentage: prob,
    predictionSummary: "Geofencing movement trends show an elevated probability of hazard zone intrusion on the upcoming evening shift. Chemical storage sectors remain vulnerable to personnel without specific Advanced Biohazard clearance certifications.",
    topRiskFactors: [
      {
        factor: "HAZMAT Clearance Mismatch",
        probability: 72,
        remediation: "Deploy electronic locks synchronized with Blockchain Digital ID verification onto chemical locker bays."
      },
      {
        factor: "Operator Fatigue (Night Shifts)",
        probability: 48,
        remediation: "Stagger shifts of heavy equipment operators and activate automated helmet camera alert scans."
      },
      {
        factor: "PPE Helmet Compliance Drop",
        probability: 34,
        remediation: "Enforce automated video detection alarms near the fabrication lines."
      }
    ],
    nextShiftIncidentsProbability: Math.floor(prob * 0.8),
    geofenceBreachRisk: prob > 55 ? "Elevated" : "Safe"
  };
}

// Vite integration middleware for development/production
if (process.env.NODE_ENV !== "production") {
  createViteServer({
    server: { middlewareMode: true },
    appType: "spa",
  }).then((vite) => {
    app.use(vite.middlewares);
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Development server running on http://localhost:${PORT}`);
    });
  });
} else {
  const distPath = path.join(process.cwd(), "dist");
  app.use(express.static(distPath));
  app.get("*", (req, res) => {
    res.sendFile(path.join(distPath, "index.html"));
  });
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Production server running on port ${PORT}`);
  });
}
