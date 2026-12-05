import { useState, useEffect, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { ShieldCheck, KeyRound, Copy, Check, Download, Lock, RefreshCw, AlertTriangle } from "lucide-react";
import { toast } from "react-hot-toast";
import api from "../../api/axios";
import { updateSecurityState } from "../../features/auth/authSlice";

const AdminMfaGate = ({ children }) => {
  const dispatch = useDispatch();
  const { user } = useSelector((state) => state.auth);
  const security = user?.security || {};

  const isPrivileged = user?.role === "admin" || user?.role === "superadmin";
  const mfaEnabled = Boolean(security.mfaEnabled);
  const mfaVerified = Boolean(security.mfaVerified);

  const [setupData, setSetupData] = useState(null);
  const [loadingSetup, setLoadingSetup] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [code, setCode] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Recovery codes shown once immediately after enrollment
  const [issuedRecoveryCodes, setIssuedRecoveryCodes] = useState(null);
  const [pendingSecurity, setPendingSecurity] = useState(null);
  const [savedConfirmed, setSavedConfirmed] = useState(false);

  const needsSetup = isPrivileged && !mfaEnabled && !issuedRecoveryCodes;
  const needsVerification = isPrivileged && mfaEnabled && !mfaVerified;

  const initSetup = useCallback(async () => {
    try {
      setLoadingSetup(true);
      setErrorMsg("");
      const res = await api.post("/auth/mfa/setup");
      setSetupData(res.data);
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message ||
          "Unable to initialize MFA setup. Ensure server MFA_ENCRYPTION_KEY is configured."
      );
    } finally {
      setLoadingSetup(false);
    }
  }, []);

  useEffect(() => {
    if (!needsSetup || setupData) return undefined;
    let cancelled = false;
    api
      .post("/auth/mfa/setup")
      .then((res) => {
        if (!cancelled) {
          setSetupData(res.data);
          setErrorMsg("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err.response?.data?.message ||
              "Unable to initialize MFA setup. Ensure server MFA_ENCRYPTION_KEY is configured."
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [needsSetup, setupData]);

  if (!isPrivileged) {
    return children;
  }

  // After enrollment finishes showing one-time recovery codes, wait for admin confirmation
  if (issuedRecoveryCodes && pendingSecurity) {
    const allCodesText = issuedRecoveryCodes.join("\n");

    const copyAllCodes = async () => {
      try {
        await navigator.clipboard.writeText(allCodesText);
        toast.success("Recovery codes copied to clipboard");
      } catch {
        toast.error("Unable to copy automatically; please copy manually.");
      }
    };

    const downloadCodes = () => {
      const blob = new Blob(
        [
          `CVify Pro Admin Recovery Codes\nAccount: ${user.email}\nGenerated: ${new Date().toISOString()}\nKeep these single-use codes offline in a secure password manager.\n\n${allCodesText}\n`,
        ],
        { type: "text/plain;charset=utf-8" }
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `cvify-admin-recovery-codes.txt`;
      a.click();
      URL.revokeObjectURL(url);
    };

    return (
      <div className="min-h-screen bg-mesh flex items-center justify-center p-6">
        <div className="max-w-lg w-full premium-card p-8 border border-amber-500/30 bg-midground/95 shadow-2xl space-y-6">
          <div className="flex items-center gap-3 text-amber-400">
            <AlertTriangle className="w-7 h-7 shrink-0" />
            <div>
              <h2 className="text-xl font-black text-text-primary">Save Your Recovery Codes</h2>
              <p className="text-xs text-text-muted">
                These single-use backup codes are shown only once. Store them safely before continuing.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 p-4 rounded-2xl bg-background/80 border border-border-subtle font-mono text-sm">
            {issuedRecoveryCodes.map((rc) => (
              <div
                key={rc}
                className="px-3 py-2 rounded-xl bg-foreground/5 text-text-primary text-center font-bold tracking-wider"
              >
                {rc}
              </div>
            ))}
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={copyAllCodes}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-foreground/5 hover:bg-foreground/10 border border-border-subtle text-xs font-bold text-text-primary transition"
            >
              <Copy className="w-4 h-4" /> Copy Codes
            </button>
            <button
              type="button"
              onClick={downloadCodes}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-foreground/5 hover:bg-foreground/10 border border-border-subtle text-xs font-bold text-text-primary transition"
            >
              <Download className="w-4 h-4" /> Download .txt
            </button>
          </div>

          <label className="flex items-start gap-3 text-xs text-text-muted cursor-pointer select-none">
            <input
              type="checkbox"
              checked={savedConfirmed}
              onChange={(e) => setSavedConfirmed(e.target.checked)}
              className="mt-0.5 rounded accent-primary"
            />
            <span>I have securely saved these recovery codes and understand they will not be shown again.</span>
          </label>

          <button
            type="button"
            disabled={!savedConfirmed}
            onClick={() => {
              dispatch(updateSecurityState(pendingSecurity));
              setIssuedRecoveryCodes(null);
              setPendingSecurity(null);
            }}
            className="w-full py-3.5 rounded-2xl bg-primary text-white font-black uppercase tracking-widest text-xs disabled:opacity-40 transition"
          >
            Enter Admin Control Plane
          </button>
        </div>
      </div>
    );
  }

  if (mfaEnabled && mfaVerified) {
    return children;
  }

  const handleCopySecret = async () => {
    if (!setupData?.secret) return;
    try {
      await navigator.clipboard.writeText(setupData.secret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      toast.error("Copy failed");
    }
  };

  const handleConfirmSetup = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    try {
      setSubmitting(true);
      setErrorMsg("");
      const res = await api.post("/auth/mfa/verify-setup", { code: code.trim() });
      toast.success("Two-factor authentication activated");
      setIssuedRecoveryCodes(res.data?.recoveryCodes || []);
      setPendingSecurity(
        res.data?.user?.security || {
          mfaEnabled: true,
          mfaVerified: true,
          mfaEnrollmentRequired: false,
          mfaVerificationRequired: false,
          stepUpActive: true,
        }
      );
      setCode("");
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Invalid 6-digit verification code.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifySession = async (e) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setErrorMsg("");
      const payload = useRecovery
        ? { recoveryCode: recoveryInput.trim() }
        : { code: code.trim() };
      const res = await api.post("/auth/mfa/verify", payload);
      toast.success("Admin session verified");
      dispatch(
        updateSecurityState(
          res.data?.user?.security || {
            mfaEnabled: true,
            mfaVerified: true,
            mfaEnrollmentRequired: false,
            mfaVerificationRequired: false,
            stepUpActive: true,
          }
        )
      );
      setCode("");
      setRecoveryInput("");
    } catch (err) {
      setErrorMsg(err.response?.data?.message || "Verification failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-mesh flex items-center justify-center p-6">
      <div className="max-w-md w-full premium-card p-8 border border-primary/20 bg-midground/95 shadow-2xl space-y-6">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-primary/15 text-primary flex items-center justify-center">
            {needsSetup ? <ShieldCheck className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
          </div>
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary">
              Zero-Trust Admin Gate
            </p>
            <h1 className="text-xl font-black text-text-primary">
              {needsSetup ? "Mandatory MFA Enrollment" : "Verify Administrator Identity"}
            </h1>
          </div>
        </div>

        <p className="text-xs text-text-muted leading-relaxed">
          {needsSetup
            ? "Administrator and SuperAdmin accounts require TOTP multi-factor authentication. Scan this QR code in Google Authenticator, Authy, 1Password, or Bitwarden."
            : "Enter the 6-digit rotating code from your authenticator app to unlock the admin control plane."}
        </p>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        {needsSetup && (
          <div className="space-y-4">
            {loadingSetup ? (
              <div className="h-56 flex items-center justify-center rounded-2xl bg-foreground/5 text-xs text-text-muted">
                Generating encrypted TOTP secret...
              </div>
            ) : setupData ? (
              <div className="flex flex-col items-center gap-4 p-4 rounded-2xl bg-background/80 border border-border-subtle">
                {setupData.qrCodeDataUrl && (
                  <img
                    src={setupData.qrCodeDataUrl}
                    alt="Authenticator QR Code"
                    className="w-44 h-44 rounded-xl bg-white p-2"
                  />
                )}
                <div className="w-full space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-text-muted">
                    <span>Manual Setup Key</span>
                    <button
                      type="button"
                      onClick={initSetup}
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      <RefreshCw className="w-3 h-3" /> Rotate Key
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 text-xs font-mono bg-foreground/5 px-3 py-2 rounded-xl text-text-primary break-all">
                      {setupData.secret}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopySecret}
                      className="p-2 rounded-xl bg-foreground/5 hover:bg-foreground/10 text-text-primary transition"
                      title="Copy setup key"
                    >
                      {copiedSecret ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            <form onSubmit={handleConfirmSetup} className="space-y-4">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-text-muted mb-2">
                  Confirm 6-Digit Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  className="w-full px-4 py-3.5 rounded-2xl border-2 border-border-subtle bg-foreground/5 text-text-primary text-center text-2xl font-mono tracking-[0.4em] focus:border-primary outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submitting || code.length !== 6}
                className="w-full py-3.5 rounded-2xl bg-primary text-white font-black uppercase tracking-widest text-xs disabled:opacity-40 transition"
              >
                {submitting ? "Activating MFA..." : "Activate & Verify MFA"}
              </button>
            </form>
          </div>
        )}

        {needsVerification && (
          <form onSubmit={handleVerifySession} className="space-y-4">
            {!useRecovery ? (
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-text-muted mb-2">
                  6-Digit Authenticator Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="000000"
                  autoFocus
                  className="w-full px-4 py-3.5 rounded-2xl border-2 border-border-subtle bg-foreground/5 text-text-primary text-center text-2xl font-mono tracking-[0.4em] focus:border-primary outline-none"
                />
              </div>
            ) : (
              <div>
                <label className="block text-[10px] font-black uppercase tracking-widest text-text-muted mb-2">
                  Single-Use Recovery Code
                </label>
                <input
                  type="text"
                  value={recoveryInput}
                  onChange={(e) => setRecoveryInput(e.target.value.toUpperCase())}
                  placeholder="XXXX-XXXX"
                  autoFocus
                  className="w-full px-4 py-3.5 rounded-2xl border-2 border-border-subtle bg-foreground/5 text-text-primary text-center text-lg font-mono tracking-widest focus:border-primary outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={
                submitting ||
                (!useRecovery && code.length !== 6) ||
                (useRecovery && recoveryInput.trim().length < 6)
              }
              className="w-full py-3.5 rounded-2xl bg-primary text-white font-black uppercase tracking-widest text-xs disabled:opacity-40 transition"
            >
              {submitting ? "Verifying..." : "Unlock Admin Session"}
            </button>

            <button
              type="button"
              onClick={() => {
                setUseRecovery((prev) => !prev);
                setErrorMsg("");
              }}
              className="w-full flex items-center justify-center gap-2 text-xs font-bold text-text-muted hover:text-primary transition"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {useRecovery ? "Use authenticator code instead" : "Use a single-use recovery code"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default AdminMfaGate;
