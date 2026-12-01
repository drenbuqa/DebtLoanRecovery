"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { auth } from "@/lib/api";

const inputStyle = {
  width: "100%",
  padding: "10px 12px",
  border: "1px solid #d1d5db",
  borderRadius: 8,
  fontSize: 14,
  outline: "none",
  boxSizing: "border-box" as const,
};

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // MFA step
  const [mfaPending, setMfaPending] = useState(false);
  const [pendingToken, setPendingToken] = useState("");
  const [totpToken, setTotpToken] = useState("");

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
      if (typeof window !== "undefined") {
        localStorage.setItem("dlr_user", JSON.stringify(res.user));
      }
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message ?? "Login dështoi");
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
      if (typeof window !== "undefined") {
        localStorage.setItem("dlr_user", JSON.stringify(res.user));
      }
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message ?? "Kodi MFA është i pasaktë");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#F4F5F7",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <div
        style={{
          background: "#fff",
          borderRadius: 16,
          boxShadow: "0 4px 24px rgba(0,0,0,0.10)",
          padding: "48px 40px",
          width: 400,
          maxWidth: "90vw",
        }}
      >
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <img src="/logo.png" alt="DLR" style={{ height: 64, width: "auto", margin: "0 auto" }} />
        </div>

        {!mfaPending ? (
          <form onSubmit={handleSubmit}>
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>
                Emri i Përdoruesit
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
                style={inputStyle}
                onFocus={(e) => (e.target.style.borderColor = "#7c3aed")}
                onBlur={(e) => (e.target.style.borderColor = "#d1d5db")}
                placeholder="Shkruani emrin tuaj të përdoruesit"
              />
            </div>

            <div style={{ marginBottom: 24 }}>
              <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>
                Fjalëkalimi
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                style={inputStyle}
                onFocus={(e) => (e.target.style.borderColor = "#7c3aed")}
                onBlur={(e) => (e.target.style.borderColor = "#d1d5db")}
                placeholder="Shkruani fjalëkalimin tuaj"
              />
            </div>

            {error && <ErrorBox message={error} />}

            <button
              type="submit"
              disabled={loading}
              style={submitBtn(loading)}
            >
              {loading ? "Duke hyrë…" : "Hyni"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleMfaSubmit}>
            <div style={{ textAlign: "center", marginBottom: 24 }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>🔐</div>
              <p style={{ fontSize: 14, color: "#374151", fontWeight: 600, marginBottom: 4 }}>
                Verifikimi me dy hapa
              </p>
              <p style={{ fontSize: 13, color: "#6b7280", margin: 0 }}>
                Shkruani kodin 6-shifror nga aplikacioni tuaj authenticator.
              </p>
            </div>

            <div style={{ marginBottom: 24 }}>
              <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>
                Kodi MFA
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9 ]*"
                maxLength={7}
                value={totpToken}
                onChange={(e) => setTotpToken(e.target.value)}
                required
                autoFocus
                autoComplete="one-time-code"
                style={{ ...inputStyle, letterSpacing: "0.2em", textAlign: "center", fontSize: 20 }}
                onFocus={(e) => (e.target.style.borderColor = "#7c3aed")}
                onBlur={(e) => (e.target.style.borderColor = "#d1d5db")}
                placeholder="000000"
              />
            </div>

            {error && <ErrorBox message={error} />}

            <button type="submit" disabled={loading} style={submitBtn(loading)}>
              {loading ? "Duke verifikuar…" : "Verifikoni"}
            </button>

            <button
              type="button"
              onClick={() => { setMfaPending(false); setPendingToken(""); setTotpToken(""); setError(""); }}
              style={{ width: "100%", marginTop: 10, padding: "10px 0", background: "transparent", color: "#7c3aed", border: "1px solid #7c3aed", borderRadius: 8, fontSize: 14, cursor: "pointer" }}
            >
              Kthehu mbrapa
            </button>
          </form>
        )}

        {!mfaPending && (
          <div style={{ marginTop: 24, padding: "12px 16px", background: "#f9fafb", borderRadius: 8, fontSize: 12, color: "#6b7280", textAlign: "center" }}>
            Nëse keni harruar fjalëkalimin, kontaktoni menaxherin ose administratorin tuaj.
          </div>
        )}
      </div>
    </div>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 8, padding: "10px 12px", fontSize: 13, color: "#dc2626", marginBottom: 16 }}>
      {message}
    </div>
  );
}

function submitBtn(loading: boolean) {
  return {
    width: "100%",
    padding: "11px 0",
    background: loading ? "#a78bfa" : "#7c3aed",
    color: "#fff",
    border: "none",
    borderRadius: 8,
    fontSize: 14,
    fontWeight: 600,
    cursor: loading ? "not-allowed" : "pointer",
    transition: "background 0.15s",
  } as const;
}
