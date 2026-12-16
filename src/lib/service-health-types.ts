export interface ServiceCheck {key:string;title:string;status:'ok'|'warning'|'unknown';detail:string;href:string;due?:string}
export interface ServiceSnapshot {
  incomingUnavailable?:number;
  automationConfigured?:boolean;
  smsWebhook?:{state:'ok'|'elsewhere'|'missing'|'unknown';numbers:string[];currentHost:string|null;expected:string|null}|null;
  balance:number|null;currency:string|null;settlementReview:number;staleSettlements:number;
  settlementCheck:string|null;settlementFailure:string|null;reminderCheck:string|null;reminderFailure:string|null;
  reminderFailures:number;staleReminders:number;retentionCheck:string|null;retentionFailure:string|null;
  overdueDeletions:number;paymentFailures:number;
}
export interface OwnerAlertPreference {emailEnabled:boolean;thresholdCents:number}
export interface ServiceHealthReport {
  checkedAt:string;checks:ServiceCheck[];preference:OwnerAlertPreference;
  balance:{amount:number;currency:string}|null;emailConfigured:boolean;recipient:string|null;
  deliveryStatus:string|null;
}
