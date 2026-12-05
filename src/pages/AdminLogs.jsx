import { useState, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import api from "../api/axios";
import { logout } from "../features/auth/authSlice";
import {
  FaUser,
  FaShieldAlt,
  FaTerminal,
  FaBug,
  FaInfoCircle,
  FaSearchPlus,
  FaCheckCircle,
  FaLaptop,
  FaTrashAlt,
} from "react-icons/fa";
import AuditViewerModal from "../components/admin/AuditViewerModal";
import { AnimatePresence } from "framer-motion";
import Swal from "sweetalert2";

const SEVERITY_BADGE = {
  critical: "bg-red-500/15 text-red-400 border-red-500/30",
  high: "bg-orange-500/15 text-orange-400 border-orange-500/30",
  medium: "bg-amber-500/15 text-amber-400 border-amber-500/30",
  low: "bg-blue-500/15 text-blue-400 border-blue-500/30",
};

const AdminLogs = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const isSuperAdmin = user?.role === "superadmin";

  const [activeTab, setActiveTab] = useState("activity");
  const [logs, setLogs] = useState([]);
  const [securityEvents, setSecurityEvents] = useState([]);
  const [openHighSeverity, setOpenHighSeverity] = useState(0);
  const [sessions, setSessions] = useState([]);

  const [loading, setLoading] = useState(true);
  const [verifying, setVerifying] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({});
  const [selectedLog, setSelectedLog] = useState(null);
  const [severityFilter, setSeverityFilter] = useState("all");

  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const loadTabData = async () => {
      try {
        if (activeTab === "activity") {
          const res = await api.get(`/admin/logs?page=${page}&limit=30`);
          if (!cancelled) {
            setLogs(res.data.activities || []);
            setPagination(res.data.pagination || {});
          }
        } else if (activeTab === "security") {
          const res = await api.get(
            `/admin/security-events?page=${page}&limit=30&severity=${severityFilter}`
          );
          if (!cancelled) {
            setSecurityEvents(res.data.events || []);
            setOpenHighSeverity(res.data.openHighSeverity || 0);
            setPagination(res.data.pagination || {});
          }
        } else if (activeTab === "sessions") {
          const res = await api.get("/auth/sessions");
          if (!cancelled) {
            setSessions(res.data.sessions || []);
          }
        }
      } catch (err) {
        console.error("Failed to fetch admin telemetry:", err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadTabData();
    return () => {
      cancelled = true;
    };
  }, [activeTab, page, severityFilter, refreshTick]);

  const handleUpdateEventStatus = async (eventId, status) => {
    try {
      await api.patch(`/admin/security-events/${eventId}`, { status });
      setLoading(true);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      Swal.fire(
        "Update Failed",
        err.response?.data?.message || "Could not update security event.",
        "error"
      );
    }
  };

  const handleRevokeSession = async (sessionId, isCurrent) => {
    try {
      await api.delete(`/auth/sessions/${sessionId}`);
      if (isCurrent) {
        dispatch(logout());
        navigate("/login", { replace: true });
        return;
      }
      setLoading(true);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      Swal.fire(
        "Revoke Failed",
        err.response?.data?.message || "Could not revoke session.",
        "error"
      );
    }
  };

  const handleVerifyIntegrity = async () => {
    setVerifying(true);
    try {
      const res = await api.get("/admin/logs/verify");
      if (res.data.isValid) {
        Swal.fire({
          icon: "success",
          title: "Chain Verified",
          text: res.data.message,
          background: "var(--midground)",
          color: "var(--text-main)",
          customClass: { popup: "glass" },
        });
      } else {
        Swal.fire({
          icon: "error",
          title: "TAMPERING DETECTED",
          text: res.data.message,
          footer:
            "Investigate immediately: Logs have been modified or deleted manually.",
          background: "var(--midground)",
          color: "var(--text-main)",
          customClass: { popup: "glass" },
        });
      }
    } catch (err) {
      Swal.fire(
        "Scan Failed",
        err.response?.data?.message || "Integrity scan could not be completed.",
        "error"
      );
    } finally {
      setVerifying(false);
    }
  };

  const getLogIcon = (action = "") => {
    if (action.includes("admin") || action.includes("ROLE") || action.includes("BULK")) {
      return <FaShieldAlt className="text-amber-400" />;
    }
    if (action.includes("error")) return <FaBug className="text-red-400" />;
    return <FaInfoCircle className="text-blue-400" />;
  };

  const switchTab = (tab) => {
    setLoading(true);
    setPage(1);
    setActiveTab(tab);
  };

  return (
    <div className="min-h-screen bg-mesh p-6 md:p-12 animate-fadeIn">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-8">
          <div>
            <h1 className="text-4xl font-black text-text-primary tracking-tight">
              Security & Audit Center
            </h1>
            <p className="text-text-muted font-bold mt-1">
              Forensic activity chain, deduplicated threat events, and active admin sessions
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {isSuperAdmin && (
              <button
                onClick={handleVerifyIntegrity}
                disabled={verifying}
                className="flex items-center gap-3 px-5 py-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl hover:bg-amber-500 hover:text-white transition-all disabled:opacity-50 group"
              >
                <FaShieldAlt
                  className={`text-amber-400 group-hover:text-white ${verifying ? "animate-spin" : ""}`}
                />
                <span className="text-amber-400 group-hover:text-white font-black uppercase tracking-widest text-xs">
                  {verifying ? "Scanning Chain..." : "Verify Integrity"}
                </span>
              </button>
            )}
            <div className="flex items-center gap-2 px-4 py-3 bg-blue-500/10 border border-blue-500/20 rounded-2xl">
              <FaTerminal className="text-blue-400" />
              <span className="text-blue-400 font-black uppercase tracking-widest text-xs">
                Open High-Severity: {openHighSeverity}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="inline-flex p-1.5 rounded-2xl bg-white/5 border border-white/10 gap-1">
            {[
              { id: "activity", label: "Activity Chain" },
              { id: "security", label: "Security Events" },
              { id: "sessions", label: "My Active Sessions" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => switchTab(tab.id)}
                className={`px-5 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest transition ${
                  activeTab === tab.id
                    ? "bg-primary text-white shadow-lg shadow-primary/25"
                    : "text-text-muted hover:text-text-primary"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === "security" && (
            <select
              value={severityFilter}
              onChange={(e) => {
                setLoading(true);
                setPage(1);
                setSeverityFilter(e.target.value);
              }}
              className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-text-primary outline-none"
            >
              <option value="all">All Severities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          )}
        </div>

        {activeTab === "activity" && (
          <div className="premium-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/5 bg-white/5">
                    <th className="px-6 py-5 text-[10px] font-black uppercase tracking-widest text-text-muted">
                      Audit
                    </th>
                    <th className="px-6 py-5 text-[10px] font-black uppercase tracking-widest text-text-muted">
                      Action
                    </th>
                    <th className="px-6 py-5 text-[10px] font-black uppercase tracking-widest text-text-muted">
                      User / Subject
                    </th>
                    <th className="px-6 py-5 text-[10px] font-black uppercase tracking-widest text-text-muted">
                      Details
                    </th>
                    <th className="px-6 py-5 text-[10px] font-black uppercase tracking-widest text-text-muted">
                      Performed By
                    </th>
                    <th className="px-6 py-5 text-[10px] font-black uppercase tracking-widest text-text-muted text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {loading ? (
                    [1, 2, 3, 4, 5].map((i) => (
                      <tr key={i} className="animate-pulse">
                        <td colSpan="6" className="px-6 py-8">
                          <div className="h-4 bg-white/5 rounded w-full" />
                        </td>
                      </tr>
                    ))
                  ) : (
                    logs.map((log) => (
                      <tr key={log._id} className="hover:bg-white/5 transition-colors">
                        <td className="px-6 py-5">
                          <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center">
                            {getLogIcon(log.action)}
                          </div>
                        </td>
                        <td className="px-6 py-5">
                          <span className="px-3 py-1 bg-white/5 border border-white/10 rounded-lg text-[10px] font-black text-text-primary uppercase tracking-widest">
                            {log.action.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="px-6 py-5">
                          {log.targetUser ? (
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-full bg-primary/20 flex items-center justify-center text-[9px] text-primary">
                                <FaUser />
                              </div>
                              <div className="flex flex-col">
                                <span className="text-xs font-black text-text-primary truncate max-w-[150px]">
                                  {log.targetUser.firstName} {log.targetUser.lastName}
                                </span>
                                <span className="text-[9px] text-text-muted font-bold opacity-40">
                                  @{log.targetUser.username || "user"}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs text-text-muted opacity-30">SYSTEM_ENTITY</span>
                          )}
                        </td>
                        <td className="px-6 py-5">
                          <p className="text-xs font-bold text-text-muted max-w-sm">
                            {log.reason || log.details || "Administrative state transition triggered."}
                          </p>
                          {(log.previousState || log.newState) && (
                            <div className="flex gap-2 mt-1">
                              <span className="text-[8px] font-black uppercase text-amber-500/60 bg-amber-500/5 px-2 py-0.5 rounded border border-amber-500/10">
                                Diff Captured
                              </span>
                              <span className="text-[8px] font-black uppercase text-blue-500/60 bg-blue-500/5 px-2 py-0.5 rounded border border-blue-500/10">
                                Forensic ID: {log._id.slice(-6)}
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-5">
                          {log.performedBy ? (
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-full bg-amber-500/20 flex items-center justify-center text-[9px] text-amber-500">
                                <FaShieldAlt />
                              </div>
                              <span className="text-xs font-black text-amber-500 truncate max-w-[150px]">
                                {log.performedBy.firstName}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-text-muted">—</span>
                          )}
                        </td>
                        <td className="px-6 py-5 text-right">
                          <button
                            onClick={() => setSelectedLog(log)}
                            className="p-2 hover:bg-primary/20 hover:text-primary rounded-xl transition-all text-text-muted group"
                          >
                            <FaSearchPlus className="group-hover:scale-110 transition-transform" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "security" && (
          <div className="premium-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/5 bg-white/5">
                    <th className="px-6 py-5 text-[10px] font-black uppercase tracking-widest text-text-muted">
                      Event
                    </th>
                    <th className="px-6 py-5 text-[10px] font-black uppercase tracking-widest text-text-muted">
                      Severity
                    </th>
                    <th className="px-6 py-5 text-[10px] font-black uppercase tracking-widest text-text-muted">
                      Hits
                    </th>
                    <th className="px-6 py-5 text-[10px] font-black uppercase tracking-widest text-text-muted">
                      Route & Context
                    </th>
                    <th className="px-6 py-5 text-[10px] font-black uppercase tracking-widest text-text-muted">
                      Last Seen
                    </th>
                    <th className="px-6 py-5 text-[10px] font-black uppercase tracking-widest text-text-muted text-right">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {loading ? (
                    [1, 2, 3].map((i) => (
                      <tr key={i} className="animate-pulse">
                        <td colSpan="6" className="px-6 py-8">
                          <div className="h-4 bg-white/5 rounded w-full" />
                        </td>
                      </tr>
                    ))
                  ) : securityEvents.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="px-6 py-12 text-center text-xs text-text-muted font-bold">
                        No security threat events recorded for this filter.
                      </td>
                    </tr>
                  ) : (
                    securityEvents.map((ev) => (
                      <tr key={ev._id} className="hover:bg-white/5 transition-colors">
                        <td className="px-6 py-5">
                          <div className="text-xs font-black text-text-primary">
                            {ev.eventType}
                          </div>
                          {ev.actor && (
                            <div className="text-[10px] text-text-muted">
                              {ev.actor.email} ({ev.actor.role})
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-5">
                          <span
                            className={`px-3 py-1 rounded-lg border text-[10px] font-black uppercase tracking-widest ${
                              SEVERITY_BADGE[ev.severity] || SEVERITY_BADGE.medium
                            }`}
                          >
                            {ev.severity}
                          </span>
                        </td>
                        <td className="px-6 py-5 font-mono text-xs font-bold text-text-primary">
                          {ev.occurrences}x
                        </td>
                        <td className="px-6 py-5 text-xs text-text-muted font-mono">
                          <div>{ev.method} {ev.route}</div>
                        </td>
                        <td className="px-6 py-5 text-xs text-text-muted">
                          {ev.lastSeenAt ? new Date(ev.lastSeenAt).toLocaleString() : "—"}
                        </td>
                        <td className="px-6 py-5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <span className="text-[10px] font-black uppercase text-text-muted">
                              {ev.status}
                            </span>
                            {isSuperAdmin && ev.status !== "resolved" && (
                              <button
                                onClick={() => handleUpdateEventStatus(ev._id, "resolved")}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-white text-[10px] font-black uppercase transition"
                              >
                                <FaCheckCircle /> Resolve
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "sessions" && (
          <div className="grid gap-4 md:grid-cols-2">
            {loading ? (
              <div className="p-8 text-xs text-text-muted">Loading active sessions...</div>
            ) : sessions.length === 0 ? (
              <div className="p-8 text-xs text-text-muted">No active sessions found.</div>
            ) : (
              sessions.map((s) => (
                <div
                  key={s._id}
                  className="premium-card p-6 border border-white/10 flex items-start justify-between gap-4"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-11 h-11 rounded-2xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
                      <FaLaptop className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-black text-text-primary">
                          {s.deviceLabel}
                        </span>
                        {s.isCurrent && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 text-[10px] font-black uppercase">
                            Current Session
                          </span>
                        )}
                        {s.mfaVerified && (
                          <span className="px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-400 text-[10px] font-black uppercase">
                            MFA Verified
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-text-muted">
                        Role: {s.roleAtIssue} · IP Ref: {s.ipPrefix}
                      </p>
                      <p className="text-[11px] text-text-muted opacity-70">
                        Last Seen: {new Date(s.lastSeenAt).toLocaleString()} · Expires:{" "}
                        {new Date(s.expiresAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleRevokeSession(s._id, s.isCurrent)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white text-xs font-black transition shrink-0"
                  >
                    <FaTrashAlt className="w-3 h-3" />
                    {s.isCurrent ? "Sign Out" : "Revoke"}
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {(activeTab === "activity" || activeTab === "security") &&
          pagination.totalPages > 1 && (
            <div className="mt-8 flex justify-center gap-2">
              {Array.from({ length: pagination.totalPages }).map((_, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setLoading(true);
                    setPage(i + 1);
                  }}
                  className={`w-10 h-10 rounded-xl font-black text-xs transition-all ${
                    page === i + 1
                      ? "bg-primary text-white shadow-lg shadow-primary/30"
                      : "bg-white/5 text-text-muted hover:bg-white/10"
                  }`}
                >
                  {i + 1}
                </button>
              ))}
            </div>
          )}

        <AnimatePresence>
          {selectedLog && (
            <AuditViewerModal log={selectedLog} onClose={() => setSelectedLog(null)} />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default AdminLogs;
