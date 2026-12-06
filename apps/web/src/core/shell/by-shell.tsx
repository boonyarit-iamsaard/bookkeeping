import { useIsDesktop } from "@/shared/hooks/use-is-desktop";

interface ByShellProps {
  phone: React.ReactNode;
  desktop: React.ReactNode;
}

/** Renders the phone or the desktop composition by shell (ADR 0017). */
export function ByShell({ phone, desktop }: Readonly<ByShellProps>) {
  return useIsDesktop() ? desktop : phone;
}
