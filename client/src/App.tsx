/** Clinical Precision reminder: light medical surfaces, 2px structural borders, direct copy, and high-contrast roles/status. */
import { useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { Toaster, toast } from "sonner";
import { ApiError, api } from "./lib/api";
import Home from "./pages/Home";

export type Role = "admin" | "pharmacist" | "cashier";
export type SessionUser = { id: number; name: string; username: string; role: Role; mustChangePassword: boolean };

function Login({ onLogin }: { onLogin: (user: SessionUser) => void }) {
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true);
    try { const response = await api<{ user: SessionUser }>("/api/auth/login", { method: "POST", body: JSON.stringify({ username, password }) }); onLogin(response.user); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Sign-in failed."); }
    finally { setBusy(false); }
  }
  return <main className="grid min-h-screen place-items-center bg-[#f5faf8] p-4"><section className="w-full max-w-md border-2 border-[#94a3b8] bg-white p-6 sm:p-9"><div className="flex items-center gap-3 border-b-2 border-[#dee4e1] pb-5"><img src="/assets/pharmaflow-clinical-mark.png" alt="PharmaFlow" className="h-12 w-12"/><div><p className="text-2xl font-extrabold tracking-tight text-[#00685f]">PharmaFlow</p><p className="font-mono text-xs font-semibold text-[#3d4947]">LOCAL PHARMACY TERMINAL</p></div></div><h1 className="mt-7 text-3xl font-bold tracking-tight">Staff sign in</h1><p className="mt-2 text-[#3d4947]">Use your local staff account to access this terminal.</p><form onSubmit={submit} className="mt-7 space-y-5"><label className="block text-lg font-semibold">Username<input autoFocus value={username} onChange={(event) => setUsername(event.target.value)} className="mt-2 h-14 w-full border-2 border-[#94a3b8] px-4 text-lg focus:border-[#00685f]" /></label><label className="block text-lg font-semibold">Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 h-14 w-full border-2 border-[#94a3b8] px-4 text-lg focus:border-[#00685f]" /></label><button disabled={busy} className="flex min-h-14 w-full items-center justify-center gap-2 border-2 border-[#00685f] bg-[#00685f] text-lg font-bold text-white hover:bg-[#008378] disabled:opacity-60"><LockKeyhole size={20}/>{busy ? "Signing in…" : "Sign in to terminal"}</button></form><p className="mt-6 border-t-2 border-[#dee4e1] pt-4 font-mono text-xs leading-5 text-[#3d4947]">First launch: read <strong>data/first-run-admin.txt</strong>, then sign in and immediately replace the temporary password.</p></section></main>;
}

function ChangePassword({ user, onComplete }: { user: SessionUser; onComplete: (user: SessionUser) => void }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) { event.preventDefault(); setBusy(true); try { await api<void>("/api/auth/change-password", { method: "POST", body: JSON.stringify({ currentPassword, nextPassword }) }); toast.success("Password changed. Your access is now active."); onComplete({ ...user, mustChangePassword: false }); } catch (error) { toast.error(error instanceof Error ? error.message : "Password update failed."); } finally { setBusy(false); } }
  return <main className="grid min-h-screen place-items-center bg-[#f5faf8] p-4"><section className="w-full max-w-lg border-2 border-[#d97706] bg-white p-6 sm:p-9"><div className="flex items-center gap-3"><LockKeyhole className="text-[#d97706]" size={30}/><div><p className="text-2xl font-bold">Replace temporary password</p><p className="font-mono text-xs font-semibold text-[#3d4947]">REQUIRED BEFORE TERMINAL ACCESS</p></div></div><p className="mt-5 text-[#3d4947]">{user.name}, choose a unique password of at least 12 characters. This security event will be recorded in the local audit trail.</p><form onSubmit={submit} className="mt-6 space-y-5"><label className="block font-semibold">Current temporary password<input required type="password" value={currentPassword} onChange={(event)=>setCurrentPassword(event.target.value)} className="mt-2 h-14 w-full border-2 border-[#94a3b8] px-4 text-lg focus:border-[#00685f]"/></label><label className="block font-semibold">New password<input required minLength={12} type="password" value={nextPassword} onChange={(event)=>setNextPassword(event.target.value)} className="mt-2 h-14 w-full border-2 border-[#94a3b8] px-4 text-lg focus:border-[#00685f]"/></label><button disabled={busy} className="min-h-14 w-full border-2 border-[#00685f] bg-[#00685f] text-lg font-bold text-white hover:bg-[#008378] disabled:opacity-60">{busy ? "Updating…" : "Save secure password"}</button></form></section></main>;
}

export default function App() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => { api<{ user: SessionUser }>("/api/auth/me").then((result) => setUser(result.user)).catch((error) => { if (!(error instanceof ApiError && error.status === 401)) toast.error("The local service is unavailable. Start PharmaFlow and refresh this page."); }).finally(() => setLoading(false)); }, []);
  async function logout() { try { await api<void>("/api/auth/logout", { method: "POST" }); } finally { setUser(null); } }
  return <>{loading ? <main className="grid min-h-screen place-items-center bg-[#f5faf8]"><p className="font-mono text-sm font-semibold text-[#00685f]">CONNECTING TO LOCAL TERMINAL…</p></main> : !user ? <Login onLogin={setUser}/> : user.mustChangePassword ? <ChangePassword user={user} onComplete={setUser}/> : <Home user={user} onLogout={logout}/>}<Toaster richColors position="bottom-center"/></>;
}
