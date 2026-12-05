import axios from "axios";
import Swal from "sweetalert2";
import { cleanAiError } from "../utils/aiErrorHelper";
import { getCsrfToken, setCsrfToken } from "./csrfHelper";
import { promptStepUpVerification } from "../utils/adminStepUpHelper";

export const BASE_URL = "/api";

const api = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
});

const MUTATION_METHODS = new Set(["post", "put", "patch", "delete"]);
const ANON_CSRF_SKIP_PATHS = [
  "/auth/login",
  "/auth/signup",
  "/auth/verify-otp",
  "/auth/resend-otp",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/security-state",
  "/auth/captcha/",
  "/auth/csrf-token",
];

api.interceptors.request.use(async (config) => {
  const method = (config.method || "get").toLowerCase();
  if (MUTATION_METHODS.has(method)) {
    let csrfToken = getCsrfToken();
    const url = config.url || "";
    const skipFetch = ANON_CSRF_SKIP_PATHS.some((path) => url.includes(path));

    if (!csrfToken && !skipFetch) {
      try {
        const res = await axios.get(`${BASE_URL}/auth/csrf-token`, {
          withCredentials: true,
        });
        csrfToken = res.data?.csrfToken;
        if (csrfToken) setCsrfToken(csrfToken);
      } catch {
        // Proceed cleanly; server rejects missing token if authenticated cookie exists
      }
    }

    if (csrfToken) {
      config.headers = config.headers || {};
      config.headers["X-CSRF-Token"] = csrfToken;
    }
  }
  return config;
});

// Global response interceptor: capture rotated CSRF token, show alerts for errors and handle 401/403
api.interceptors.response.use(
  (response) => {
    if (response?.data?.csrfToken) {
      setCsrfToken(response.data.csrfToken);
    }
    return response;
  },
  async (error) => {
    const status = error.response?.status;

    // Clean AI / Gemini-specific errors globally
    if (error.response && error.response.data) {
      if (error.response.data.message) {
        error.response.data.message = cleanAiError(error.response.data.message);
      }
      if (error.response.data.error) {
        error.response.data.error = cleanAiError(error.response.data.error);
      }
    }
    if (error.message) {
      error.message = cleanAiError(error.message);
    }

    const data = error.response?.data;
    const message = data?.message || error.message || "An error occurred";

    if (status === 401) {
      localStorage.removeItem("token");

      const isPublicRoute =
        window.location.pathname.startsWith("/p/") ||
        window.location.pathname.startsWith("/share/");
      const isAuthEndpoint =
        error.config?.url?.includes("/auth/login") ||
        error.config?.url?.includes("/auth/signup") ||
        error.config?.url?.includes("/auth/verify-otp") ||
        error.config?.url?.includes("/auth/forgot-password") ||
        error.config?.url?.includes("/auth/reset-password") ||
        error.config?.url?.includes("/auth/security-state") ||
        error.config?.url?.includes("/auth/captcha/") ||
        error.config?.url?.includes("/auth/mfa/");
      const isAuthMe = error.config?.url?.includes("/auth/me");
      const isPublicApiCall = error.config?.url?.includes("/public/");
      const isHardRevoked =
        data?.code === "SESSION_REVOKED" || data?.code === "SESSION_ROLE_CHANGED";

      if (
        !isPublicRoute &&
        !isAuthMe &&
        !isPublicApiCall &&
        (isHardRevoked || !isAuthEndpoint)
      ) {
        Swal.fire({
          icon: "error",
          title: "Session Expired",
          text: message || "Please log in again.",
          confirmButtonText: "OK",
        }).then(() => {
          window.location.href = "/login";
        });
      }
    } else if (
      status === 403 &&
      data?.code === "STEP_UP_REQUIRED" &&
      error.config &&
      !error.config._stepUpRetried
    ) {
      const confirmed = await promptStepUpVerification(api);
      if (confirmed) {
        error.config._stepUpRetried = true;
        return api(error.config);
      }
      return Promise.reject(error);
    } else if (
      status === 403 &&
      (data?.code === "MFA_ENROLLMENT_REQUIRED" ||
        data?.code === "MFA_VERIFICATION_REQUIRED" ||
        data?.code === "STEP_UP_REQUIRED")
    ) {
      // Handled cleanly by AdminMfaGate / step-up verification prompts
      return Promise.reject(error);
    } else if (status === 403 && data?.code === "EMAIL_NOT_VERIFIED" && data?.email) {
      // Don't show generic toast - Login page will show verify prompt and redirect
      // Just reject so auth thunk can handle it
    } else if (
      status === 429 || 
      data?.code === "CAPTCHA_REQUIRED" || 
      data?.code === "BACKOFF_DELAY" || 
      data?.code === "ACCOUNT_LOCKED"
    ) {
      // Silently pass backoff and captcha errors to the Login page UI
      return Promise.reject(error);
    } else if (status === 503) {
      // Maintenance Mode Active
      window.location.href = "/maintenance";
    } else {
      // Silently reject errors on public share/resume routes — the page handles them
      const isPublicApiCall = error.config?.url?.includes("/public/");
      if (isPublicApiCall) {
        return Promise.reject(error);
      }
      // Non-blocking toast for other errors
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "error",
        title: message,
        showConfirmButton: false,
        timer: 4000,
      });
    }

    return Promise.reject(error);
  },
);

export default api;
