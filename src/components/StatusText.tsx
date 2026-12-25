import type { TopicStatus } from "../types.ts";

interface StatusTextProps {
  status: TopicStatus;
}

export function StatusText({ status }: StatusTextProps) {
  let colorClass = "text-[#52504A]";
  if (status === "Weak") colorClass = "text-[#B91C1C]";
  else if (status === "Okay") colorClass = "text-[#B45309]";
  else if (status === "Strong") colorClass = "text-[#15803D]";

  return (
    <span className={`font-semibold whitespace-nowrap ${colorClass}`}>
      {status}
    </span>
  );
}
