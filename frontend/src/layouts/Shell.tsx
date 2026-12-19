import { useEffect, useRef, useState, type ReactNode } from "react";
import { ist } from "../services/time";
import {
  Bell,
  Blocks,
  FlaskConical,
  LogOut,
  MapPinned,
  Moon,
  Sun,
  Wrench,
  ChevronDown,
  Settings2,
} from "lucide-react";
const pages = [
  "Dashboard",
  "Buildings",
  "Devices",
  "Live monitoring",
  "Simulator",
  "Account",
  "Data Engineering",
  "Energy Forecast",
  "Fault Detection",
  "Maintenance",
  "Validation",
  "Meter CSV",
];
const groups = [
  { name: "Campus", icon: MapPinned, views: [0, 3, 4] },
  { name: "Operations", icon: Wrench, views: [8, 9] },
  { name: "Research", icon: FlaskConical, views: [7, 10, 6, 11] },
  { name: "Inventory", icon: Blocks, views: [1, 2] },
];
export function Brand() {
  return (
    <div className="brand">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        aria-hidden="true"
        fill="currentColor"
      >
        <path d="M1 10 9 6v22H1zm11-5 8-4v27h-8zm11 9 8-4v18h-8z" />
      </svg>
      <span>
        EnerSense <em>AI</em>
      </span>
    </div>
  );
}
function Clock() {
  const [now, set] = useState(new Date());
  useEffect(() => {
    const timer = window.setInterval(() => set(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <time dateTime={now.toISOString()} title="India Standard Time (UTC+05:30)">
      {ist(now).replace(" ", " · ")} IST
    </time>
  );
}
export function useTheme() {
  const [dark, toggle] = useState(
    localStorage.getItem("energy-theme") === "dark",
  );
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("energy-theme", dark ? "dark" : "light");
  }, [dark]);
  return (
    <button
      type="button"
      className="icon plain"
      aria-label={dark ? "Use light theme" : "Use dark theme"}
      title={dark ? "Light mode" : "Dark mode"}
      onClick={() => toggle(!dark)}
    >
      {dark ? <Sun /> : <Moon />}
    </button>
  );
}
type Props = {
  page: number;
  navigate: (page: number) => void;
  connected: boolean;
  reconnect: () => void;
  team: string;
  count: number;
  signout: () => void;
  theme: ReactNode;
  children: ReactNode;
};
export default function Shell({
  page,
  navigate,
  connected,
  reconnect,
  team,
  count,
  signout,
  theme,
  children,
}: Props) {
  const [profileOpen, setProfileOpen] = useState(false);
  const profile = useRef<HTMLButtonElement>(null),
    main = useRef<HTMLElement>(null);
  const { username, role } = sessionStorage;
  function visit(i: number) {
    setProfileOpen(false);
    navigate(i);
    requestAnimationFrame(() => main.current?.focus({ preventScroll: true }));
  }
  return (
    <div className="shell">
      <a href="#workspace" className="skip">
        Skip to content
      </a>
      <div className="mast">
        <header className="topbar">
          <Brand />
          <nav aria-label="Workspaces" className="workspaces">
            {groups.map(({ name, views, icon: Icon }) => (
              <button
                key={name}
                aria-pressed={views.includes(page)}
                onClick={() => visit(views[0])}
              >
                <Icon />
                {name}
              </button>
            ))}
          </nav>
          <div className="tools">
            <span
              className={"connection " + (connected ? "good" : "")}
              role="status"
            >
              <i />
              {connected ? "Connected" : "Reconnecting"}
            </span>
            {theme}
            <button
              className="icon plain bell"
              onClick={() => visit(9)}
              aria-label={count + " active detections, open maintenance"}
              title="Maintenance"
            >
              <Bell />
              {count > 0 && <em>{count}</em>}
            </button>
            <div
              className="profile"
              onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget))
                  setProfileOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setProfileOpen(false);
                  profile.current?.focus();
                }
              }}
            >
              <button
                ref={profile}
                aria-label="Account menu"
                className="account-toggle"
                aria-expanded={profileOpen}
                aria-controls="profile-actions"
                onClick={() => setProfileOpen(!profileOpen)}
              >
                <span>{username?.slice(0, 2).toUpperCase()}</span>
                <ChevronDown />
              </button>
              <div hidden={!profileOpen} id="profile-actions">
                <strong>{username}</strong>
                <p>
                  {role} · {team}
                </p>
                <button onClick={() => visit(5)}>
                  <Settings2 />
                  Account
                </button>
                <button onClick={signout}>
                  <LogOut />
                  Sign out
                </button>
              </div>
            </div>
          </div>
        </header>
        <div className="subbar">
          {groups.map(({ name, views }) => (
            <nav
              aria-label={name + " views"}
              key={name}
              hidden={!views.includes(page)}
            >
              {views
                .filter((i) => i !== 11 || role !== "Viewer")
                .map((i) => (
                  <button
                    key={i}
                    aria-current={page === i ? "page" : undefined}
                    onClick={() => visit(i)}
                  >
                    {pages[i]}
                  </button>
                ))}
            </nav>
          ))}
          {page === 5 && <strong>Account settings</strong>}
          <span className="team">{team}</span>
          <Clock />
        </div>
      </div>
      <main id="workspace" tabIndex={-1}>
        {!connected && (
          <div role="status" className="notice">
            Waiting for the dashboard stream. Stored readings may be stale.
            <button className="link" onClick={reconnect}>
              Reconnect now
            </button>
          </div>
        )}
        {page !== 0 && (
          <div className="page-heading">
            <h1>{pages[page]}</h1>
            <span className="context">
              {[6, 7].includes(page)
                ? "UCI Research · 374 / Household"
                : page === 10
                  ? "UCI Research · 235 / Synthetic stress"
                  : page === 11
                    ? "Meter CSV · Request only"
                    : page === 5
                      ? role
                      : "Campus Sim · IST"}
            </span>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}
