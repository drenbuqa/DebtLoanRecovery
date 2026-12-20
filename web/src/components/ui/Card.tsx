import { cn } from "@/lib/utils";

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padding?: "none" | "sm" | "md";
}

export function Card({ children, className, padding = "md" }: CardProps) {
  return (
    <div
      className={cn(
        "bg-white rounded-xl border border-gray-200 shadow-[0_1px_3px_rgba(0,0,0,0.06)]",
        padding === "sm" && "p-4",
        padding === "md" && "p-5",
        padding === "none" && "",
        className
      )}
    >
      {children}
    </div>
  );
}
