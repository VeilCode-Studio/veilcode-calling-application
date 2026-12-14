export const launchFeatures=['self_service','trials','new_numbers'] as const;
export type LaunchFeature=typeof launchFeatures[number];
export interface LaunchControls {revision:number;self_service:boolean;trials:boolean;new_numbers:boolean}
