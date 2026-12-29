import React from "react";

interface LogoProps {
  size?: number;
  variant?: "on-dark" | "on-light";
  showWordmark?: boolean;
  subtitle?: string;
}

/**
 * Original SecureHeal geometric mark representing software continuity,
 * service recovery, and a restored connection across an architectural gap.
 */
export const SecureHealSymbol: React.FC<{ size?: number; onDark?: boolean }> = ({
  size = 24,
  onDark = true,
}) => {
  const frameStroke = onDark ? "#E9EFEB" : "#173C35";
  const bridgeStroke = onDark ? "#65B69D" : "#176B5B";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M7.5 13V8.5C7.5 7.67 8.17 7 9 7H14.5"
        stroke={frameStroke}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M24.5 19V23.5C24.5 24.33 23.83 25 23 25H17.5"
        stroke={frameStroke}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M8.5 22.5L13.8 17.2M18.2 14.8L23.5 9.5"
        stroke={bridgeStroke}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <rect
        x="13.8"
        y="13.8"
        width="4.4"
        height="4.4"
        rx="1.1"
        transform="rotate(45 16 16)"
        fill={bridgeStroke}
      />
    </svg>
  );
};

export const SecureHealLogo: React.FC<LogoProps> = ({
  size = 24,
  variant = "on-dark",
  showWordmark = true,
  subtitle,
}) => {
  const onDark = variant === "on-dark";
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <SecureHealSymbol size={size} onDark={onDark} />
      {showWordmark && (
        <div className="leading-tight">
          <span
            className={`font-semibold tracking-tight text-[15px] ${
              onDark ? "text-[#E9EFEB]" : "text-[#242927] dark:text-[#E9EFEB]"
            }`}
          >
            SecureHeal
          </span>
          {subtitle && (
            <div
              className={`text-[11px] ${
                onDark ? "text-[#A4B1AA]" : "text-[#68736F] dark:text-[#A4B1AA]"
              }`}
            >
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const SecureHealLoader: React.FC<{ label?: string }> = ({ label = "Loading..." }) => (
  <div className="flex flex-col items-center justify-center py-12 gap-3 text-[#68736F] dark:text-[#A4B1AA]">
    <div className="animate-pulse">
      <SecureHealSymbol size={28} onDark={false} />
    </div>
    <span className="text-xs font-medium">{label}</span>
  </div>
);
