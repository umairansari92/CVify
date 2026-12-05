import Swal from "sweetalert2";

let activeStepUpPromise = null;

/**
 * Prompts an authenticated admin for a fresh 6-digit TOTP code to unlock
 * the 10-minute step-up authorization window. Deduplicates concurrent prompts.
 */
export const promptStepUpVerification = async (apiClient) => {
  if (activeStepUpPromise) {
    return activeStepUpPromise;
  }

  activeStepUpPromise = (async () => {
    const result = await Swal.fire({
      title: "Step-Up MFA Confirmation",
      text: "Enter your 6-digit authenticator code to authorize this high-privilege operation.",
      input: "text",
      inputPlaceholder: "000000",
      inputAttributes: {
        maxlength: 6,
        inputmode: "numeric",
        autocomplete: "one-time-code",
        style:
          "text-align:center;letter-spacing:0.35em;font-family:monospace;font-size:1.25rem;",
      },
      showCancelButton: true,
      confirmButtonText: "Confirm Action",
      background: "var(--midground)",
      color: "var(--text-main)",
      customClass: { popup: "glass" },
      preConfirm: async (rawCode) => {
        const clean = String(rawCode || "").replace(/\D/g, "");
        if (clean.length !== 6) {
          Swal.showValidationMessage("Please enter a valid 6-digit code.");
          return false;
        }
        try {
          const res = await apiClient.post("/auth/mfa/step-up", { code: clean });
          if (typeof window !== "undefined" && res.data?.user?.security) {
            window.dispatchEvent(
              new CustomEvent("cvify:security-update", {
                detail: res.data.user.security,
              })
            );
          }
          return true;
        } catch (err) {
          Swal.showValidationMessage(
            err.response?.data?.message || "Invalid or expired authenticator code."
          );
          return false;
        }
      },
    });

    return Boolean(result.isConfirmed);
  })();

  try {
    return await activeStepUpPromise;
  } finally {
    activeStepUpPromise = null;
  }
};
