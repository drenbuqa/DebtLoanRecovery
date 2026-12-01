"use client";

import React, { useState, useEffect } from "react";
import Topbar from "@/components/layout/Topbar";
import { Lock, User, Mail, Shield, Building2, CheckCircle, Smartphone } from "lucide-react";
import { useFormErrors } from "@/lib/form";
import { AccessGuard } from "@/components/AccessGuard";
import { useAuth } from "@/lib/auth";
import { auth as authApi } from "@/lib/api";
import { ROLE_META } from "@/lib/permissions";

function SF({ label, error, children }: { label: string; error?: string | null; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-1.5 flex items-center gap-1">{label}</label>
      {children}
      {error && <p className="mt-1 text-[11px] text-red-500">↑ {error}</p>}
    </div>
  );
}

function SettingsInner() {
  const { user } = useAuth();
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw]         = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [saving, setSaving]       = useState(false);
  const [success, setSuccess]     = useState(false);
  const [submitError, setSubmitError] = useState("");
  const { touch, touchAll, fieldError, reset } = useFormErrors();

  const E = {
    currentPw: fieldError("currentPw", currentPw, { required: true }),
    newPw:     fieldError("newPw",     newPw,     { required: true, minLength: 8 }),
    confirmPw: fieldError("confirmPw", confirmPw, {
      required: true,
      custom: (v) => v !== newPw ? "Fjalëkalimet nuk përputhen" : null,
    }),
  };

  const inp = (hasErr: boolean) =>
    `w-full px-3 py-2 text-[13px] border rounded-lg focus:outline-none transition-colors ${hasErr ? "border-red-400 focus:border-red-400 bg-red-50/30" : "border-gray-200 focus:border-brand-400"}`;

  async function changePassword() {
    touchAll(["currentPw", "newPw", "confirmPw"]);
    if (E.currentPw || E.newPw || E.confirmPw) return;
    setSaving(true); setSubmitError(""); setSuccess(false);
    try {
      await authApi.changePassword(currentPw, newPw);
      setSuccess(true);
      setCurrentPw(""); setNewPw(""); setConfirmPw("");
      reset();
    } catch (e: any) {
      setSubmitError(e.message ?? "Përditësimi i fjalëkalimit dështoi.");
    } finally { setSaving(false); }
  }

  const roleMeta = user?.role ? ROLE_META[user.role] : null;
  const initials = user?.fullName
    ? user.fullName.split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()
    : "—";

  return (
    <div className="flex flex-col">
      <Topbar title="Cilësimet e Llogarisë" subtitle="Profili dhe cilësimet tuaja të sigurisë" />

      <div className="p-4 md:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">

          {/* Profile card */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
            <div className="px-5 py-3.5 border-b border-gray-100">
              <h3 className="text-[13px] font-semibold text-gray-900">Profili</h3>
            </div>
            <div className="px-5 py-5">
              <div className="flex items-center gap-4 mb-5">
                <div className="w-14 h-14 rounded-2xl bg-brand-100 flex items-center justify-center shrink-0">
                  <span className="text-brand-700 text-[18px] font-bold">{initials}</span>
                </div>
                <div>
                  <div className="text-[16px] font-semibold text-gray-900">{user?.fullName ?? "—"}</div>
                  {roleMeta && (
                    <span className={`inline-flex items-center mt-1 px-2 py-0.5 rounded text-[11px] font-semibold tracking-wide ${roleMeta.color}`}>
                      {roleMeta.label}
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                {[
                  { icon: User,      label: "Emri i Përdoruesit", value: user?.username },
                  { icon: Mail,      label: "Email",              value: user?.email },
                  { icon: Shield,    label: "Roli",               value: roleMeta?.label ?? user?.role },
                  ...(user?.officeId ? [{ icon: Building2, label: "Zyra", value: user?.office?.name ?? "E caktuar" }] : []),
                ].map(({ icon: Icon, label, value }) => (
                  <div key={label} className="flex items-center gap-3 px-3 py-2.5 bg-gray-50 rounded-lg">
                    <div className="w-7 h-7 rounded-lg bg-white border border-gray-200 flex items-center justify-center shrink-0">
                      <Icon size={13} className="text-gray-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[10px] font-medium text-gray-400 uppercase tracking-wide">{label}</div>
                      <div className="text-[13px] font-medium text-gray-900 truncate">{value ?? "—"}</div>
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-gray-400 mt-4">
                Për të ndryshuar emrin, emailin ose rolin tuaj, kontaktoni administratorin.
              </p>
            </div>
          </div>

          {/* Change password card */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden flex flex-col" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
            <div className="px-5 py-3.5 border-b border-gray-100 flex items-center gap-2">
              <Lock size={13} className="text-gray-400" />
              <h3 className="text-[13px] font-semibold text-gray-900">Ndrysho Fjalëkalimin</h3>
            </div>
            <div className="flex-1 flex items-center">
            <div className="w-full px-5 py-5 space-y-4">
              {success && (
                <div className="p-3 rounded-lg text-[13px] bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center gap-2">
                  <CheckCircle size={14} className="shrink-0" />
                  Fjalëkalimi u ndryshua me sukses.
                </div>
              )}
              {submitError && (
                <div className="p-3 rounded-lg text-[13px] bg-red-50 border border-red-200 text-red-700">{submitError}</div>
              )}
              <SF label="Fjalëkalimi Aktual" error={E.currentPw}>
                <input type="password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)}
                  onBlur={() => touch("currentPw")} className={inp(!!E.currentPw)}
                  placeholder="Shkruani fjalëkalimin tuaj aktual" />
              </SF>
              <SF label="Fjalëkalimi i Ri" error={E.newPw}>
                <input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)}
                  onBlur={() => touch("newPw")} className={inp(!!E.newPw)} placeholder="Min. 8 karaktere" />
              </SF>
              <SF label="Konfirmo Fjalëkalimin e Ri" error={E.confirmPw}>
                <input type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)}
                  onBlur={() => touch("confirmPw")} className={inp(!!E.confirmPw)} placeholder="Përsëriteni fjalëkalimin e ri" />
              </SF>
              <div className="flex justify-end pt-1">
                <button onClick={changePassword} disabled={saving}
                  className="px-5 py-2 bg-brand-600 text-white rounded-xl text-[13px] font-medium hover:bg-brand-700 disabled:opacity-50 transition-colors">
                  {saving ? "Duke ruajtur…" : "Përditëso Fjalëkalimin"}
                </button>
              </div>
            </div>
            </div>
          </div>

        </div>

        {/* MFA card */}
        <MfaCard />
      </div>
    </div>
  );
}

function MfaCard() {
  const [status, setStatus] = useState<boolean | null>(null);
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [disabling, setDisabling] = useState(false);

  useEffect(() => {
    authApi.mfaStatus().then((r) => setStatus(r.totpEnabled)).catch(() => setStatus(false));
  }, []);

  const codeInput = "px-3 py-2.5 text-[16px] font-semibold tracking-widest text-center border border-gray-200 rounded-lg focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 transition-all bg-gray-50 focus:bg-white w-40";

  async function startSetup() {
    setLoading(true); setErr(""); setMsg("");
    try {
      const r = await authApi.mfaSetup();
      setQrCode(r.qrCode);
    } catch (e: any) { setErr(e.message); }
    finally { setLoading(false); }
  }

  async function confirmEnable() {
    setLoading(true); setErr("");
    try {
      await authApi.mfaEnable(token.replace(/\s/g, ""));
      setStatus(true); setQrCode(null); setToken("");
      setMsg("MFA u aktivizua. Llogaria juaj është tani e mbrojtur me dy hapa.");
    } catch (e: any) { setErr(e.message); }
    finally { setLoading(false); }
  }

  async function disable() {
    setLoading(true); setErr("");
    try {
      await authApi.mfaDisable(token.replace(/\s/g, ""));
      setStatus(false); setToken(""); setDisabling(false);
      setMsg("MFA u çaktivizua.");
    } catch (e: any) { setErr(e.message); }
    finally { setLoading(false); }
  }

  return (
    <div className="mt-5 bg-white rounded-xl border border-gray-200 overflow-hidden" style={{ boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }}>
      {/* Header */}
      <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-brand-50 flex items-center justify-center shrink-0">
          <Smartphone size={15} className="text-brand-600" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-[13px] font-semibold text-gray-900">Autentifikimi me Dy Hapa (MFA)</h3>
          <p className="text-[11px] text-gray-400 mt-0.5">Shtresa shtesë e sigurisë për llogarinë tuaj</p>
        </div>
        {status !== null && (
          <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${status ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-gray-100 text-gray-500 border border-gray-200"}`}>
            {status ? "Aktiv" : "Joaktiv"}
          </span>
        )}
      </div>

      <div className="px-5 py-5">
        {msg && (
          <div className="mb-4 p-3 rounded-lg text-[13px] bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center gap-2">
            <CheckCircle size={14} className="shrink-0" />{msg}
          </div>
        )}
        {err && (
          <div className="mb-4 p-3 rounded-lg text-[13px] bg-red-50 border border-red-200 text-red-600 flex items-center gap-2">
            <Shield size={14} className="shrink-0" />{err}
          </div>
        )}

        {/* Not enabled — idle */}
        {status === false && !qrCode && (
          <div className="flex items-start gap-4">
            <p className="flex-1 text-[13px] text-gray-500 leading-relaxed">
              Pas aktivizimit, çdo herë që hyni do t&apos;ju kërkohet të shkruani një kod 6-shifror
              nga <strong className="text-gray-700">Google Authenticator</strong>. Kodi ndryshon çdo 30 sekonda.
            </p>
            <button onClick={startSetup} disabled={loading}
              className="shrink-0 px-4 py-2 bg-brand-600 text-white rounded-lg text-[13px] font-medium hover:bg-brand-700 disabled:opacity-50 transition-colors shadow-sm">
              {loading ? "Duke ngarkuar…" : "Aktivizo"}
            </button>
          </div>
        )}

        {/* QR setup flow */}
        {qrCode && (
          <div>
            <div className="space-y-6 mb-6">
              {/* Step 1 */}
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-brand-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">1</div>
                <div>
                  <p className="text-[13px] font-semibold text-gray-800">Shkarkoni aplikacionin</p>
                  <p className="text-[12px] text-gray-500 mt-1 leading-relaxed">
                    Nëse nuk e keni, shkarkoni <strong className="text-gray-700">Google Authenticator</strong> nga App Store ose Google Play falas.
                  </p>
                </div>
              </div>

              {/* Step 2 */}
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-brand-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">2</div>
                <div>
                  <p className="text-[13px] font-semibold text-gray-800">Skanoni kodin QR</p>
                  <p className="text-[12px] text-gray-500 mt-1 mb-3 leading-relaxed">
                    Hapni aplikacionin, shtypni <strong>+</strong> dhe zgjidhni &quot;Skano kod QR&quot;. Drejtojeni kamerën tek kodi i mëposhtëm.
                  </p>
                  <div className="inline-block p-3 bg-white border-2 border-gray-200 rounded-xl shadow-sm">
                    <img src={qrCode} alt="QR Code MFA" style={{ width: 160, height: 160, display: "block" }} />
                  </div>
                </div>
              </div>

              {/* Step 3 */}
              <div className="flex gap-3">
                <div className="w-6 h-6 rounded-full bg-brand-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">3</div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold text-gray-800">Konfirmoni me kodin e parë</p>
                  <p className="text-[12px] text-gray-500 mt-1 mb-3 leading-relaxed">
                    Pas skanimit, aplikacioni do të shfaqë një kod 6-shifror. Shkruajeni këtu për të aktivizuar MFA.
                  </p>
                  <input
                    type="text" inputMode="numeric" pattern="[0-9 ]*" maxLength={7}
                    value={token} onChange={(e) => setToken(e.target.value)}
                    className={codeInput} placeholder="000000"
                    autoComplete="one-time-code" autoFocus
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-2 pt-4 border-t border-gray-100">
              <button onClick={confirmEnable} disabled={loading || token.replace(/\s/g, "").length < 6}
                className="px-5 py-2 bg-brand-600 text-white rounded-lg text-[13px] font-medium hover:bg-brand-700 disabled:opacity-40 transition-colors shadow-sm">
                {loading ? "Duke verifikuar…" : "Konfirmo dhe Aktivizo"}
              </button>
              <button onClick={() => { setQrCode(null); setToken(""); setErr(""); }}
                className="px-4 py-2 border border-gray-200 text-gray-500 rounded-lg text-[13px] hover:bg-gray-50 transition-colors">
                Anulo
              </button>
            </div>
          </div>
        )}

        {/* Enabled — idle */}
        {status === true && !disabling && (
          <div className="flex items-start gap-4">
            <p className="flex-1 text-[13px] text-gray-500 leading-relaxed">
              Llogaria juaj është e mbrojtur. Çdo hyrje kërkon kodin nga{" "}
              <strong className="text-gray-700">Google Authenticator</strong>.
            </p>
            <button onClick={() => { setDisabling(true); setErr(""); setMsg(""); }}
              className="shrink-0 px-4 py-2 border border-red-200 text-red-600 rounded-lg text-[13px] font-medium hover:bg-red-50 transition-colors">
              Çaktivizo
            </button>
          </div>
        )}

        {/* Disable confirmation */}
        {status === true && disabling && (
          <div className="space-y-4">
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <p className="text-[13px] font-semibold text-amber-800 mb-1">Jeni i sigurt?</p>
              <p className="text-[12px] text-amber-700 leading-relaxed">
                Çaktivizimi i MFA e bën llogarinë tuaj më pak të sigurt.
                Shkruani kodin aktual nga aplikacioni për të konfirmuar.
              </p>
            </div>
            <div>
              <label className="text-[11px] font-medium text-gray-400 uppercase tracking-wide mb-2 block">Kodi MFA</label>
              <input type="text" inputMode="numeric" maxLength={7} value={token}
                onChange={(e) => setToken(e.target.value)} autoFocus
                className={codeInput} placeholder="000000" autoComplete="one-time-code" />
            </div>
            <div className="flex gap-2">
              <button onClick={disable} disabled={loading || token.replace(/\s/g, "").length < 6}
                className="px-5 py-2 bg-red-600 text-white rounded-lg text-[13px] font-medium hover:bg-red-700 disabled:opacity-40 transition-colors">
                {loading ? "Duke çaktivizuar…" : "Konfirmo Çaktivizimin"}
              </button>
              <button onClick={() => { setDisabling(false); setToken(""); setErr(""); }}
                className="px-4 py-2 border border-gray-200 text-gray-500 rounded-lg text-[13px] hover:bg-gray-50 transition-colors">
                Anulo
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function SystemPage() {
  return (
    <AccessGuard permission="page:settings">
      <SettingsInner />
    </AccessGuard>
  );
}
