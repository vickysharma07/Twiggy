"use client";
import { useRef } from "react";

/** Six single-digit boxes with auto-advance, backspace and paste support. */
export default function OtpInput({ value, onChange, disabled, onComplete }: { value: string; onChange: (v: string) => void; disabled?: boolean; onComplete?: (v: string) => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const set = (v: string) => { const d = v.replace(/\D/g, "").slice(0, 6); onChange(d); if (d.length === 6) onComplete?.(d); };
  return (
    <div className="otp" onPaste={(e) => { e.preventDefault(); set(e.clipboardData.getData("text")); refs.current[5]?.focus(); }}>
      {Array.from({ length: 6 }, (_, i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} className="otp-box" inputMode="numeric" autoComplete={i === 0 ? "one-time-code" : "off"} maxLength={1}
          value={value[i] ?? ""} disabled={disabled} aria-label={`Digit ${i + 1}`}
          onChange={(e) => { const d = e.target.value.replace(/\D/g, ""); if (!d) return; set(value.slice(0, i) + d + value.slice(i + 1)); refs.current[Math.min(i + 1, 5)]?.focus(); }}
          onKeyDown={(e) => { if (e.key === "Backspace") { e.preventDefault(); set(value.slice(0, i > value.length - 1 ? value.length - 1 : i) + value.slice(i + 1)); refs.current[Math.max(i - 1, 0)]?.focus(); } }} />
      ))}
    </div>
  );
}
