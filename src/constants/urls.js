export const MARKETING_SITE_URL =
  import.meta.env.VITE_MARKETING_URL || "https://cvifypro.vercel.app";

export const DOCUMENTATION_URL = `${MARKETING_SITE_URL.replace(/\/+$/, "")}/documentation`;
