import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Banner, Button, Checkbox, Spinner, Tag, TextField, useToast } from "@kcom/ui";
import { useAuth } from "../auth/AuthProvider";
import * as api from "../auth/api";
import { AvatarUploadField } from "../editor";
import type { DeviceSession } from "../auth/api";
import { MIN_PASSWORD_LENGTH } from "../pages/ResetPasswordPage";
import { deviceLabel, lastActive } from "./device";
import "./profile.css";

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** Your own account: name, password and signed-in devices. Reached from the account menu. */
export function ProfilePage() {
  // Bumped after a password change, which can sign out other devices and replaces this one's session.
  const [devicesVersion, setDevicesVersion] = useState(0);
  return (
    <section className="kc-profile">
      <h1>Profile</h1>
      <div className="kc-profile__stack">
        <DetailsCard />
        <PasswordCard onChanged={() => setDevicesVersion((v) => v + 1)} />
        <SessionsCard refreshKey={devicesVersion} />
      </div>
    </section>
  );
}

export function DetailsCard() {
  const { user, updateName, setImage } = useAuth();
  const { toast } = useToast();
  const saved = user?.name ?? "";
  const [name, setName] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!user) return null;
  const dirty = name.trim() !== "" && name.trim() !== saved;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!dirty) return;
    setSaving(true);
    setFailed(false);
    try {
      await updateName(name.trim());
      setName(name.trim());
      toast({ variant: "success", title: "Profile saved" });
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="kc-profile__card"
      onSubmit={onSubmit}
      noValidate
      aria-labelledby="kc-profile-details"
    >
      <h2 id="kc-profile-details">Your details</h2>
      <AvatarUploadField
        name={user.name}
        src={user.image ?? null}
        upload={api.uploadProfilePhoto}
        remove={api.removeProfilePhoto}
        onChange={setImage}
      >
        <div className="kc-profile__who">
          <span className="kc-profile__name">{user.name}</span>
          <Tag className="kc-profile__role">{capitalise(user.role)}</Tag>
        </div>
      </AvatarUploadField>
      {failed && <Banner variant="danger">We couldn&rsquo;t save your details. Try again.</Banner>}
      <TextField
        label="Name"
        name="name"
        autoComplete="name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        help="Shown in the admin and on posts you write."
      />
      <div className="kc-field">
        <span className="kc-label">Email</span>
        <span className="kc-profile__static">{user.email}</span>
        <p className="kc-field__help">You sign in with this email.</p>
      </div>
      <div className="kc-profile__actions">
        <Button type="submit" disabled={!dirty} loading={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}

const PASSWORD_ERROR = "We couldn’t change your password. Check your entries and try again.";

export function PasswordCard({ onChanged }: { onChanged?: () => void }) {
  const { toast } = useToast();
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFailed(false);
    if (!currentPassword || newPassword.length < MIN_PASSWORD_LENGTH) {
      setFailed(true);
      return;
    }
    setBusy(true);
    const ok = await api.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: signOutOthers,
    });
    setBusy(false);
    if (!ok) {
      setFailed(true);
      return;
    }
    setCurrent("");
    setNew("");
    toast({ variant: "success", title: "Password changed" });
    onChanged?.();
  }

  return (
    <form
      className="kc-profile__card"
      onSubmit={onSubmit}
      noValidate
      aria-labelledby="kc-profile-password"
    >
      <h2 id="kc-profile-password">Password</h2>
      {failed && <Banner variant="danger">{PASSWORD_ERROR}</Banner>}
      <TextField
        label="Current password"
        name="currentPassword"
        type="password"
        autoComplete="current-password"
        value={currentPassword}
        onChange={(e) => setCurrent(e.target.value)}
      />
      <TextField
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        value={newPassword}
        onChange={(e) => setNew(e.target.value)}
        help={`At least ${MIN_PASSWORD_LENGTH} characters.`}
      />
      <Checkbox
        label="Sign out of my other devices"
        checked={signOutOthers}
        onChange={(e) => setSignOutOthers(e.target.checked)}
      />
      <div className="kc-profile__actions">
        <Button type="submit" loading={busy}>
          {busy ? "Changing…" : "Change password"}
        </Button>
      </div>
    </form>
  );
}

export function SessionsCard({ refreshKey = 0 }: { refreshKey?: number }) {
  const { toast } = useToast();
  const [sessions, setSessions] = useState<DeviceSession[] | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [list, id] = await Promise.all([api.listSessions(), api.currentSessionId()]);
      setSessions(
        [...list].sort((a, b) =>
          a.id === id ? -1 : b.id === id ? 1 : b.updatedAt.localeCompare(a.updatedAt),
        ),
      );
      setCurrentId(id);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  async function signOutOthers() {
    setBusy(true);
    try {
      await api.revokeOtherSessions();
      toast({ variant: "success", title: "Signed out of other devices" });
      await load();
    } catch {
      toast({
        variant: "error",
        title: "Couldn’t sign out other devices",
        description: "Try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  const others = sessions?.some((s) => s.id !== currentId) ?? false;

  return (
    <section className="kc-profile__card" aria-labelledby="kc-profile-sessions">
      <h2 id="kc-profile-sessions">Where you&rsquo;re signed in</h2>
      {failed ? (
        <Banner
          variant="danger"
          action={
            <Button variant="tertiary" onClick={() => void load()}>
              Retry
            </Button>
          }
        >
          Couldn&rsquo;t load your devices
        </Banner>
      ) : sessions === null ? (
        <Spinner label="Loading devices" showLabel />
      ) : (
        <ul className="kc-profile__sessions">
          {sessions.map((s) => (
            <li key={s.id}>
              <div>
                {deviceLabel(s.userAgent)}
                <div className="kc-profile__muted">{lastActive(s.updatedAt)}</div>
              </div>
              {s.id === currentId && <span className="kc-profile__this">This device</span>}
            </li>
          ))}
        </ul>
      )}
      {others && (
        <div className="kc-profile__actions">
          <Button variant="secondary" loading={busy} onClick={() => void signOutOthers()}>
            Sign out other devices
          </Button>
        </div>
      )}
    </section>
  );
}
