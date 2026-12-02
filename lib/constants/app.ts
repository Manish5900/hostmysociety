export const INDIAN_STATES = [
  { label: "Andhra Pradesh", value: "AP" },
  { label: "Arunachal Pradesh", value: "AR" },
  { label: "Assam", value: "AS" },
  { label: "Bihar", value: "BR" },
  { label: "Chhattisgarh", value: "CG" },
  { label: "Goa", value: "GA" },
  { label: "Gujarat", value: "GJ" },
  { label: "Haryana", value: "HR" },
  { label: "Himachal Pradesh", value: "HP" },
  { label: "Jharkhand", value: "JH" },
  { label: "Karnataka", value: "KA" },
  { label: "Kerala", value: "KL" },
  { label: "Madhya Pradesh", value: "MP" },
  { label: "Maharashtra", value: "MH" },
  { label: "Manipur", value: "MN" },
  { label: "Meghalaya", value: "ML" },
  { label: "Mizoram", value: "MZ" },
  { label: "Nagaland", value: "NL" },
  { label: "Odisha", value: "OD" },
  { label: "Punjab", value: "PB" },
  { label: "Rajasthan", value: "RJ" },
  { label: "Sikkim", value: "SK" },
  { label: "Tamil Nadu", value: "TN" },
  { label: "Telangana", value: "TS" },
  { label: "Tripura", value: "TR" },
  { label: "Uttar Pradesh", value: "UP" },
  { label: "Uttarakhand", value: "UK" },
  { label: "West Bengal", value: "WB" },
];

export const INDIAN_UNION_TERRITORIES = [
  { label: "Andaman and Nicobar Islands", value: "AN" },
  { label: "Chandigarh", value: "CH" },
  {
    label: "Dadra and Nagar Haveli and Daman and Diu",
    value: "DH",
  },
  { label: "Delhi", value: "DL" },
  { label: "Jammu and Kashmir", value: "JK" },
  { label: "Ladakh", value: "LA" },
  { label: "Lakshadweep", value: "LD" },
  { label: "Puducherry", value: "PY" },
];

export const INDIAN_STATES_AND_UTS = [
  ...INDIAN_STATES,
  ...INDIAN_UNION_TERRITORIES,
].sort((a, b) => a.label.localeCompare(b.label));

/** Display name for a stored state code; falls back to the stored value (older records kept the full name). */
export const getStateLabel = (value: string) => INDIAN_STATES.find((state) => state.value === value)?.label ?? value

/** Normalises a stored state (code, or a full name from older records) to its code, or "" if unknown. */
export const toStateCode = (value: string) =>
  INDIAN_STATES.find((state) => state.value === value || state.label.toLowerCase() === value.toLowerCase())?.value ?? ""

/** The app only serves India: every date and time is shown in IST, whatever the server or browser time zone. */
export const APP_TIME_ZONE = "Asia/Kolkata"
