// ============================================================
// Real-world Solar EPC Project Execution Stages (PM Surya Ghar Standard)
// Project lifecycle stages; legacy storage names remain compatible.
// ============================================================

export const STAGES = [
  "Order Closed",
  "DISCOM Application",
  "Pre-Install Inspection",
  "Procurement",
  "Installation In Progress",
  "Commissioning",
  "Final Check",
  "Handover",
  "Subsidy Applied",
  "Subsidy Received",
  "Warranty Period",
];

export const STAGE_CONFIG = {
 "Final Check":{label:"Final Check",shortLabel:"Final Check",step:7,color:"#0D9488",bg:"#F0FDFA",border:"#99F6E4",dot:"#14B8A6",description:"Final checks before handover"},
 "Handover":{label:"Handover",shortLabel:"Handover",step:8,color:"#EA580C",bg:"#FFF7ED",border:"#FED7AA",dot:"#F97316",description:"Training, app demo, papers and full payment"},
  "Order Closed": {
    label: "Order Closed",
    shortLabel: "Order Closed",
    step: 1,
    color: "#2563EB",
    bg: "#EFF6FF",
    border: "#BFDBFE",
    dot: "#3B82F6",
    description: "Deal won & advance payment confirmed from customer",
  },
  "DISCOM Application": {
    label: "DISCOM Application",
    shortLabel: "DISCOM App",
    step: 2,
    color: "#0284C7",
    bg: "#F0F9FF",
    border: "#BAE6FD",
    dot: "#0EA5E9",
    description: "DISCOM registration, net meter application & feasibility approval",
  },
  "Pre-Install Inspection": {
    label: "Site Check",
    shortLabel: "Site Check",
    step: 3,
    color: "#7C3AED",
    bg: "#F5F3FF",
    border: "#DDD6FE",
    dot: "#8B5CF6",
    description: "Site survey verification, shadow analysis & final Bill of Materials (BOM)",
  },
  "Procurement": {
    label: "Procurement",
    shortLabel: "Procurement",
    step: 4,
    color: "#D97706",
    bg: "#FFFBEB",
    border: "#FDE68A",
    dot: "#F59E0B",
    description: "Panels, inverter, structure & BOS dispatch from inventory",
  },
  "Installation In Progress": {
    label: "Installation",
    shortLabel: "Installation",
    step: 5,
    color: "#EA580C",
    bg: "#FFF7ED",
    border: "#FFEDD5",
    dot: "#F97316",
    description: "Structure erection, solar modules mounting, inverter & AC/DC wiring",
  },
  "Commissioning": {
    label: "Start-Up",
    shortLabel: "Start-Up",
    step: 6,
    color: "#4F46E5",
    bg: "#EEF2FF",
    border: "#C7D2FE",
    dot: "#6366F1",
    description: "Net meter, DISCOM check and plant start",
  },
  "Subsidy Applied": {
    label: "Subsidy Applied",
    shortLabel: "Subsidy Filed",
    step: 9,
    color: "#0891B2",
    bg: "#ECFEFF",
    border: "#A5F3FC",
    dot: "#06B6D4",
    description: "Subsidy claim sent on the PM Surya Ghar portal",
  },
  "Subsidy Received": {
    label: "Subsidy Received",
    shortLabel: "Subsidy Credited",
    step: 10,
    color: "#16A34A",
    bg: "#F0FDF4",
    border: "#BBF7D0",
    dot: "#22C55E",
    description: "Subsidy credited to the customer's bank. Receipt details stay in the Subsidy tracker",
  },
  "Warranty Period": {
    label: "Warranty and Service",
    shortLabel: "Warranty and Service",
    step: 11,
    color: "#0D9488",
    bg: "#F0FDFA",
    border: "#99F6E4",
    dot: "#14B8A6",
    description: "Warranty starts at handover. Service plan and visits continue on their own",
  },
};

export const getStageIndex = (stageName) => {
  const idx = STAGES.indexOf(stageName === "Handover Done" ? "Handover" : stageName);
  return idx !== -1 ? idx : 0;
};

export const getProgressPercent = (stageName) => {
  const idx = getStageIndex(stageName);
  return Math.min(100, Math.round(((idx + 1) / STAGES.length) * 100));
};

export const getStageConfig = (stageName) => {
  return STAGE_CONFIG[stageName === "Handover Done" ? "Handover" : stageName] || {
    label: stageName || "Order Closed",
    shortLabel: stageName || "Order Closed",
    step: 1,
    color: "#64748B",
    bg: "#F1F5F9",
    border: "#CBD5E1",
    dot: "#94A3B8",
    description: "Project execution stage",
  };
};
