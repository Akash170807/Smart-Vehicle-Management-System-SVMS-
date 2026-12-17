import { AlertTriangle, CheckCircle2, Clock, Wrench, XCircle } from 'lucide-react';

export function SemanticStatus({
  label,
  tone,
}: {
  label: string;
  tone: 'good' | 'warning' | 'critical' | 'neutral' | 'info';
}) {
  const styles: Record<typeof tone, string> = {
    good: 'text-emerald-700 dark:text-emerald-400',
    warning: 'text-amber-700 dark:text-amber-400',
    critical: 'text-red-700 dark:text-red-400',
    info: 'text-cyan-700 dark:text-cyan-400',
    neutral: 'text-slate-600 dark:text-slate-400',
  };

  const Icon =
    tone === 'good'
      ? CheckCircle2
      : tone === 'warning'
        ? AlertTriangle
        : tone === 'critical'
          ? XCircle
          : tone === 'info'
            ? Clock
            : Wrench;

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${styles[tone]}`}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function getVehicleStatusTone(status: string): 'good' | 'warning' | 'critical' | 'neutral' {
  if (status === 'Active') return 'good';
  if (status === 'Maintenance') return 'warning';
  if (status === 'Retired') return 'critical';
  return 'neutral';
}

export function getHealthTone(health: string): 'good' | 'warning' | 'critical' {
  if (health === 'Good') return 'good';
  if (health === 'Average') return 'warning';
  return 'critical';
}

export function getExpiryTone(status: string): 'good' | 'warning' | 'critical' {
  if (status === 'Valid') return 'good';
  if (status === 'Expiring Soon') return 'warning';
  return 'critical';
}
