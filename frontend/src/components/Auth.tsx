import { useState, type ReactNode, type FormEventHandler } from "react";
import { Eye, EyeOff, ArrowRight } from "lucide-react";

export function Password({
  name = "password",
  label = "Password",
  create = false,
}: {
  name?: string;
  label?: string;
  create?: boolean;
}) {
  const [show, set] = useState(false);
  return (
    <div className="password">
      <label>
        {label}
        <input
          type={show ? "text" : "password"}
          name={name}
          autoComplete={create ? "new-password" : "current-password"}
          minLength={create ? 12 : 1}
          required
        />
      </label>
      <button
        type="button"
        className="icon plain"
        aria-label={(show ? "Hide " : "Show ") + label.toLowerCase()}
        onClick={() => set(!show)}
      >
        {show ? <EyeOff /> : <Eye />}
      </button>
    </div>
  );
}

function LoginBrand() {
  return (
    <div className="login-brand">
      <svg
        width="36"
        height="38"
        viewBox="0 0 36 38"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M3 32V12L16 5V32M21 32V11L33 17V32"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path
          d="M9 17V20M9 24V27M27 21V24M27 28V31"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        <path
          d="M20 1 9 20h7l-1 16 12-21h-8z"
          fill="var(--mint)"
          stroke="var(--rail)"
          strokeWidth="1.4"
        />
      </svg>
      <div>
        EnerSense <span>AI</span>
        <small>Building energy management</small>
      </div>
    </div>
  );
}

function CampusDrawing() {
  return (
    <svg
      viewBox="0 0 680 375"
      className="drawing"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinejoin="round"
    >
      <defs>
        <g id="tower">
          <path fill="var(--rail)" d="M0 0l155 -45 88 34v192l-155 45-88-34Z" />
          <path d="M0 0l88 34 155-45M88 34v192M0 13l88 34 155-45" />
          {Array.from({ length: 7 }, (_, i) => (
            <path
              key={i}
              transform={"translate(0 " + i * 24 + ")"}
              d="M0 24l88 34 155-45M0 39l88 34 155-45"
            />
          ))}
          {Array.from({ length: 5 }, (_, i) => (
            <path
              key={i}
              d={"M" + (i * 16 + 10) + " " + (18 + i * 6.18) + "v166"}
            />
          ))}
          {Array.from({ length: 9 }, (_, i) => (
            <path
              key={i}
              d={"M" + (i * 16 + 102) + " " + (45 - i * 4.65) + "v166"}
            />
          ))}
          <path d="m86-5 41-12 28 11-41 12zM86-5v8l28 11 41-12v-8M114 6v8" />
        </g>
        <g id="tree">
          <path
            d="M0 0v-36m0 27c-19 1-8-42 0-43s18 43 0 43z"
            fill="var(--rail)"
          />
          <path d="M0 0v-36m0 22-6-10m6 4 6-10" />
        </g>
      </defs>
      <g opacity=".38">
        {Array.from({ length: 14 }, (_, i) => (
          <path
            key={i}
            d={"M-60 " + (100 + i * 24) + "l760-221 M0 " + i * 24 + "l680 263"}
          />
        ))}
      </g>
      <use href="#tower" transform="translate(319 61)" />
      <use href="#tower" transform="translate(84 162) scale(.87 .72)" />
      <use href="#tower" transform="translate(294 231) scale(.76 .48)" />
      <g strokeWidth="1.4">
        {[
          [80, 316],
          [116, 333],
          [477, 324],
          [508, 315],
          [540, 305],
          [570, 295],
          [594, 235],
          [623, 228],
        ].map(([x, y]) => (
          <use href="#tree" key={x} x={x} y={y} />
        ))}
      </g>
      <g stroke="var(--mint)" strokeWidth="2">
        <path d="M18 356l224-65 112 43 279-81" />
        {[
          [242, 291],
          [354, 334],
          [570, 271],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="4" fill="var(--rail)" />
        ))}
      </g>
    </svg>
  );
}
export default function Auth({
  setup,
  alert,
  submit,
  theme,
}: {
  setup?: boolean;
  alert: ReactNode;
  submit: FormEventHandler<HTMLFormElement>;
  theme: ReactNode;
}) {
  return (
    <main className="welcome">
      <div className="cover">
        <LoginBrand />
        <div className="intro">
          <h2>Building energy monitoring</h2>
          <p>
            Track electricity demand, review forecasts and coordinate equipment
            maintenance.
          </p>
        </div>
        <CampusDrawing />
      </div>
      <div className="access">
        {theme}
        <form className="login" onSubmit={submit}>
          <h1>
            {setup === undefined
              ? "Connecting…"
              : setup
                ? "Create administrator"
                : "Welcome back"}
          </h1>
          <p>
            {setup
              ? "Set up the first account for this installation."
              : "Sign in to your EnerSense AI workspace."}
          </p>
          <label>
            Username
            <input
              name="username"
              autoComplete="username"
              required
              maxLength={100}
            />
          </label>
          <Password create={setup} />
          {setup && (
            <p className="help">
              Use at least 12 characters for your password.
            </p>
          )}
          {alert}
          <button disabled={setup === undefined}>
            {setup ? "Create account" : "Sign in"} <ArrowRight />
          </button>
          {alert && (
            <button
              type="button"
              className="secondary"
              onClick={() => location.reload()}
            >
              Retry
            </button>
          )}
        </form>
      </div>
    </main>
  );
}
