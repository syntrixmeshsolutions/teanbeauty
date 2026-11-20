interface SteamCurlProps {
  className?: string;
  tone?: "pink" | "cream" | "charcoal";
  size?: "sm" | "md";
}

/**
 * Understated S-curve line detail echoing the steam curl in the Tea N Beauty logo.
 */
export function SteamCurl({
  className,
  tone = "pink",
  size = "sm",
}: SteamCurlProps) {
  const strokeColor =
    tone === "cream"
      ? "#EAE8D9"
      : tone === "charcoal"
        ? "#373839"
        : "#CB6AA5";

  const width = size === "md" ? 28 : 20;
  const height = size === "md" ? 38 : 28;

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 24 34"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M14.5 32C15.5 25.5 11.5 21 8.5 16.5C5.2 11.5 6.8 4.8 13.8 2"
        stroke={strokeColor}
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <path
        d="M17.2 12.2C18.8 9.2 17.6 5.6 14.5 4.4"
        stroke={strokeColor}
        strokeWidth="1"
        strokeLinecap="round"
      />
    </svg>
  );
}

