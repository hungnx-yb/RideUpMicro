import { useMemo } from "react";

const LIGHT_COLORS = ["#f59e0b", "#ef4444", "#10b981", "#fde68a", "#ef4444", "#22c55e"];

export function SnowfallOverlay({ count = 30 }) {
  const flakes = useMemo(() => {
    return Array.from({ length: count }, (_, i) => {
      const size = 2 + ((i * 3) % 5);
      const left = ((i * 37) % 100) + ((i % 3) * 0.4);
      const duration = 8 + ((i * 1.7) % 9);
      const delay = -((i * 1.3) % 12);
      const opacity = 0.25 + ((i * 11) % 55) / 100;
      const drift = i % 2 === 0 ? "18px" : "-18px";
      return { id: i, size, left, duration, delay, opacity, drift };
    });
  }, [count]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {flakes.map((f) => (
        <span
          key={f.id}
          className="noel-snowflake"
          style={{
            left: `${f.left}%`,
            width: `${f.size}px`,
            height: `${f.size}px`,
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            "--snow-drift": f.drift,
          }}
        />
      ))}
    </div>
  );
}

export function FairyLights() {
  const bulbs = useMemo(() => Array.from({ length: 18 }, (_, i) => i), []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 right-0 top-0 z-10 flex items-start justify-around overflow-hidden px-2"
    >
      <div className="pointer-events-none absolute left-0 right-0 top-0 h-3 border-b border-slate-700/60" />
      {bulbs.map((idx) => {
        const color = LIGHT_COLORS[idx % LIGHT_COLORS.length];
        const drop = idx % 2 === 0 ? "mt-2" : "mt-3";
        return (
          <div key={idx} className={`flex flex-col items-center ${drop}`}>
            <span className="h-1.5 w-1.5 rounded-t-sm bg-slate-700" />
            <span
              className="noel-bulb h-2.5 w-2.5 rounded-full"
              style={{
                backgroundColor: color,
                boxShadow: `0 0 10px 2px ${color}80`,
                animationDelay: `${(idx % 5) * 0.45}s`,
              }}
            />
          </div>
        );
      })}
    </div>
  );
}

export function SantaHat({ className = "" }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
    >
      {/* Red cap */}
      <path
        d="M10 42C12 22 28 10 48 16C44 21 44 28 49 34C36 32 22 36 10 42Z"
        fill="#DC2626"
      />
      <path
        d="M28 16C34 14 41 14 48 16C45 20 44 24 45 28C38 22 33 19 28 16Z"
        fill="#B91C1C"
        opacity="0.55"
      />
      {/* Fluffy white trim */}
      <rect x="7" y="37" width="44" height="11" rx="5.5" fill="#F8FAFC" />
      <rect x="7" y="42" width="44" height="6" rx="3" fill="#E2E8F0" opacity="0.6" />
      {/* Pom-pom */}
      <circle cx="51" cy="24" r="6.5" fill="#FFFFFF" />
      <circle cx="52" cy="26" r="5" fill="#E2E8F0" opacity="0.45" />
    </svg>
  );
}

export function SnowCap({ className = "" }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 400 22"
      preserveAspectRatio="none"
      className={className}
    >
      <path
        d="M0 10C22 10 34 19 56 18C78 17 92 8 118 9C144 10 158 20 186 19C214 18 226 8 254 9C282 10 296 19 324 18C352 17 372 9 400 10V0H0V10Z"
        fill="rgba(248, 250, 252, 0.92)"
      />
    </svg>
  );
}
