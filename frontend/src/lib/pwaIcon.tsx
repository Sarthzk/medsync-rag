import { ImageResponse } from "next/og";

/** MedSync app icon: pink heart on brand green. `maskable` keeps the heart inside the 80% safe zone. */
export function pwaIcon(size: number, maskable = false) {
  const heart = Math.round(size * (maskable ? 0.46 : 0.58));
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, display: "flex", alignItems: "center", justifyContent: "center", background: "#1B4332" }}>
        <svg width={heart} height={heart} viewBox="0 0 24 24">
          <path d="M12 21s-7-4.35-9.5-8.5C.5 9 2.5 5 6.5 5c2 0 3.5 1 5.5 3 2-2 3.5-3 5.5-3 4 0 6 4 4 7.5C19 16.65 12 21 12 21z" fill="#FFB4A2" />
        </svg>
      </div>
    ),
    { width: size, height: size }
  );
}
