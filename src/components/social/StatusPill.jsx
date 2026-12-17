import { STATUS_TONE_CLASS } from "@/lib/content-meta";

/** Small status badge shared by connection and publishing surfaces. */
export default function StatusPill({ tone = "gray", children, className = "" }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${
        STATUS_TONE_CLASS[tone] ?? STATUS_TONE_CLASS.gray
      } ${className}`}
    >
      {children}
    </span>
  );
}