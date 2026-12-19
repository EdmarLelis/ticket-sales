export type DependencyStatus = 'up' | 'down';

export interface HealthStatus {
  status: 'ok' | 'error';
  database: DependencyStatus;
  uptimeInSeconds: number;
  timestamp: string;
}
