let memoryCsrfToken = null;

export const setCsrfToken = (token) => {
  if (typeof token === "string" && token.trim()) {
    memoryCsrfToken = token.trim();
  }
};

export const clearCsrfToken = () => {
  memoryCsrfToken = null;
};

export const getCsrfToken = () => {
  if (typeof document !== "undefined" && document.cookie) {
    const match = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith("csrf_token="));
    if (match) {
      const value = decodeURIComponent(match.split("=").slice(1).join("="));
      if (value) {
        memoryCsrfToken = value;
        return value;
      }
    }
  }
  return memoryCsrfToken;
};
