export function qualityWarningMessage(warnings:string[]):string {
  if(warnings.some(value=>['high-rtt','high-jitter','high-packet-loss','low-mos'].includes(value)))return 'Your connection may cause delays or choppy audio. Move closer to Wi-Fi, use a wired connection or pause large downloads.';
  if(warnings.some(value=>['constant-audio-input-level','low-bytes-sent'].includes(value)))return 'Your microphone may be quiet, muted or unable to send audio. Check mute, your selected microphone and your connection.';
  if(warnings.some(value=>['constant-audio-output-level','low-bytes-received'].includes(value)))return 'Incoming audio may be quiet or interrupted. Check your speaker volume and connection.';
  return 'Audio quality needs attention. Check your connection and headset.';
}
