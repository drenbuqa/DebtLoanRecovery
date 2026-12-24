"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { auth } from "@/lib/api";

const inputBase: React.CSSProperties = {
  width: "100%",
  padding: "11px 13px",
  border: "1.5px solid #e5e7eb",
  borderRadius: 10,
  fontSize: 14,
  outline: "none",
  boxSizing: "border-box",
  background: "#ffffff",
  color: "#111827",
  transition: "border-color 0.15s, box-shadow 0.15s",
  WebkitAppearance: "none",
};

function ShieldIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="40" height="40" rx="12" fill="#f5f3ff" />
      <path
        d="M20 9L10 13v7c0 5.55 4.27 10.74 10 12 5.73-1.26 10-6.45 10-12v-7L20 9z"
        fill="#7c3aed" fillOpacity="0.15" stroke="#7c3aed" strokeWidth="1.5" strokeLinejoin="round"
      />
      <path d="M16 20l2.5 2.5L24 17" stroke="#7c3aed" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function EyeIcon({ open }: { open: boolean }) {
  return open ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div style={{
      display: "flex", alignItems: "flex-start", gap: 8,
      background: "#fef2f2", border: "1.5px solid #fecaca", borderRadius: 10,
      padding: "11px 13px", fontSize: 13, color: "#dc2626", marginBottom: 16,
    }}>
      <svg width="15" height="15" viewBox="0 0 15 15" fill="none" style={{ marginTop: 1, flexShrink: 0 }}>
        <circle cx="7.5" cy="7.5" r="6.5" stroke="#dc2626" strokeWidth="1.4" />
        <path d="M7.5 4.5v3.5" stroke="#dc2626" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="7.5" cy="10" r="0.75" fill="#dc2626" />
      </svg>
      {message}
    </div>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [mfaPending, setMfaPending] = useState(false);
  const [pendingToken, setPendingToken] = useState("");
  const [totpToken, setTotpToken] = useState("");

  // Show a message when the session expired and auto-redirected here
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("reason") === "session") {
      setError("Sesioni juaj ka skaduar ose llogaria është joaktive. Ju lutem hyni përsëri.");
      window.history.replaceState({}, "", "/login");
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await auth.login(username, password);
      if (res.mfaRequired && res.pendingToken) {
        setPendingToken(res.pendingToken);
        setMfaPending(true);
        return;
      }
      if (typeof window !== "undefined") localStorage.setItem("dlr_user", JSON.stringify(res.user));
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message ?? "Hyrja dështoi");
    } finally {
      setLoading(false);
    }
  }

  async function handleMfaSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await auth.mfaVerify(pendingToken, totpToken.replace(/\s/g, ""));
      if (typeof window !== "undefined") localStorage.setItem("dlr_user", JSON.stringify(res.user));
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message ?? "Kodi MFA është i pasaktë");
      setTotpToken("");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {/* Override browser autofill yellow background globally for this page */}
      <style>{`
        input:-webkit-autofill,
        input:-webkit-autofill:hover,
        input:-webkit-autofill:focus,
        input:-webkit-autofill:active {
          -webkit-box-shadow: 0 0 0 1000px #ffffff inset !important;
          -webkit-text-fill-color: #111827 !important;
          caret-color: #111827;
          transition: background-color 9999s ease-in-out 0s;
        }
      `}</style>
      <div style={{
        minHeight: "100vh",
        background: "linear-gradient(135deg, #f5f3ff 0%, #eff6ff 50%, #f0fdf4 100%)",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "system-ui, -apple-system, sans-serif",
        padding: "24px 16px",
      }}>
        <div className="max-md:!px-6 max-md:!py-9" style={{
          background: "#ffffff",
          borderRadius: 20,
          boxShadow: "0 8px 40px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.04)",
          padding: "48px 44px",
          width: 420,
          maxWidth: "100%",
        }}>
          {/* Logo */}
          <div style={{ textAlign: "center", marginBottom: 36 }}>
            <img src="/logo.png" alt="DLR" style={{ height: 60, width: "auto", margin: "0 auto" }} />
          </div>

          {!mfaPending ? (
            <>
              <div style={{ marginBottom: 28 }}>
                <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: "#111827" }}>Mirë se vini</h1>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "#6b7280" }}>Hyni në llogarinë tuaj</p>
              </div>
              <form onSubmit={handleSubmit}>
                <div style={{ marginBottom: 14 }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6, letterSpacing: "0.02em" }}>
                    EMRI I PËRDORUESIT
                  </label>
                  <input
                    type="text" value={username} onChange={(e) => setUsername(e.target.value)}
                    required style={inputBase}
                    onFocus={(e) => { e.target.style.borderColor = "#7c3aed"; e.target.style.boxShadow = "0 0 0 3px rgba(124,58,237,0.08)"; }}
                    onBlur={(e) => { e.target.style.borderColor = "#e5e7eb"; e.target.style.boxShadow = "none"; }}
                    placeholder="Shkruani emrin tuaj"
                  />
                </div>
                <div style={{ marginBottom: 24, position: "relative" }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6, letterSpacing: "0.02em" }}>
                    FJALËKALIMI
                  </label>
                  <div style={{ position: "relative" }}>
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password} onChange={(e) => setPassword(e.target.value)}
                      required style={{ ...inputBase, paddingRight: 44 }}
                      onFocus={(e) => { e.target.style.borderColor = "#7c3aed"; e.target.style.boxShadow = "0 0 0 3px rgba(124,58,237,0.08)"; }}
                      onBlur={(e) => { e.target.style.borderColor = "#e5e7eb"; e.target.style.boxShadow = "none"; }}
                      placeholder="Shkruani fjalëkalimin tuaj"
                    />
                    <button
                      type="button"
                      className="max-md:!right-[3px] max-md:!p-[11px]"
                      onClick={() => setShowPassword((v) => !v)}
                      style={{
                        position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)",
                        background: "none", border: "none", cursor: "pointer", padding: 2,
                        color: "#9ca3af", display: "flex", alignItems: "center",
                        transition: "color 0.12s",
                      }}
                      onMouseOver={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "#6b7280"; }}
                      onMouseOut={(e) => { (e.currentTarget as HTMLButtonElement).style.color = "#9ca3af"; }}
                      tabIndex={-1}
                      aria-label={showPassword ? "Fshih fjalëkalimin" : "Shfaq fjalëkalimin"}
                    >
                      <EyeIcon open={showPassword} />
                    </button>
                  </div>
                </div>
                {error && <ErrorBox message={error} />}
                <button type="submit" disabled={loading} style={{
                  width: "100%", padding: "13px 0",
                  background: loading ? "#a78bfa" : "linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)",
                  color: "#fff", border: "none", borderRadius: 10,
                  fontSize: 14, fontWeight: 600, cursor: loading ? "not-allowed" : "pointer",
                  boxShadow: loading ? "none" : "0 4px 14px rgba(124,58,237,0.35)",
                  transition: "all 0.15s",
                }}>
                  {loading ? "Duke hyrë…" : "Hyr"}
                </button>
              </form>
              <p style={{ marginTop: 20, fontSize: 12, color: "#9ca3af", textAlign: "center", lineHeight: 1.5 }}>
                Nëse keni harruar fjalëkalimin, kontaktoni administratorin.
              </p>
            </>
          ) : (
            <>
              <div style={{ textAlign: "center", marginBottom: 28 }}>
                <div style={{ display: "inline-flex", marginBottom: 16 }}>
                  <ShieldIcon />
                </div>
                <h1 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#111827" }}>Verifikimi me dy hapa</h1>
                <p style={{ margin: "8px 0 0", fontSize: 13, color: "#6b7280", lineHeight: 1.6 }}>
                  Hapni aplikacionin <strong style={{ color: "#374151" }}>Google Authenticator</strong> dhe<br />
                  shkruani kodin 6-shifror të gjeneruar.
                </p>
              </div>

              <form onSubmit={handleMfaSubmit}>
                <div style={{ marginBottom: 24 }}>
                  <label style={{ display: "block", fontSize: 12, fontWeight: 600, color: "#374151", marginBottom: 6, letterSpacing: "0.02em" }}>
                    KODI I VERIFIKIMIT
                  </label>
                  <input
                    type="text" inputMode="numeric" pattern="[0-9 ]*" maxLength={7}
                    value={totpToken} onChange={(e) => setTotpToken(e.target.value)}
                    required autoFocus autoComplete="one-time-code"
                    style={{
                      ...inputBase,
                      letterSpacing: "0.35em", textAlign: "center",
                      fontSize: 22, fontWeight: 700, padding: "14px 13px",
                    }}
                    onFocus={(e) => { e.target.style.borderColor = "#7c3aed"; e.target.style.boxShadow = "0 0 0 3px rgba(124,58,237,0.08)"; }}
                    onBlur={(e) => { e.target.style.borderColor = "#e5e7eb"; e.target.style.boxShadow = "none"; }}
                    placeholder="000000"
                  />
                  <p style={{ margin: "8px 0 0", fontSize: 12, color: "#9ca3af", textAlign: "center" }}>
                    Kodi ndryshon çdo 30 sekonda
                  </p>
                </div>

                {error && <ErrorBox message={error} />}

                <button type="submit" disabled={loading} style={{
                  width: "100%", padding: "13px 0",
                  background: loading ? "#a78bfa" : "linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)",
                  color: "#fff", border: "none", borderRadius: 10,
                  fontSize: 14, fontWeight: 600, cursor: loading ? "not-allowed" : "pointer",
                  boxShadow: loading ? "none" : "0 4px 14px rgba(124,58,237,0.35)",
                  transition: "all 0.15s", marginBottom: 10,
                }}>
                  {loading ? "Duke verifikuar…" : "Konfirmo"}
                </button>

                <button type="button"
                  onClick={() => { setMfaPending(false); setPendingToken(""); setTotpToken(""); setError(""); setPassword(""); }}
                  style={{
                    width: "100%", padding: "12px 0",
                    background: "transparent", border: "1.5px solid #e5e7eb",
                    borderRadius: 10, fontSize: 13, fontWeight: 500,
                    color: "#6b7280", cursor: "pointer", transition: "all 0.15s",
                  }}
                  onMouseOver={(e) => { (e.target as HTMLButtonElement).style.borderColor = "#7c3aed"; (e.target as HTMLButtonElement).style.color = "#7c3aed"; }}
                  onMouseOut={(e) => { (e.target as HTMLButtonElement).style.borderColor = "#e5e7eb"; (e.target as HTMLButtonElement).style.color = "#6b7280"; }}
                >
                  Kthehu mbrapa
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </>
  );
}
