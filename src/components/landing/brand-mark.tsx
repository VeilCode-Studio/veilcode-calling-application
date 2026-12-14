import Link from "next/link";
import {AudioLines} from "lucide-react";

export function BrandMark({calling=false}:{calling?:boolean}) {
  return (
    <Link href="/" className="brand" aria-label="VeilCall homepage">
      <span className="brand-symbol" aria-hidden="true">
        <svg viewBox="0 0 38 38" fill="none" role="presentation">
          <path d="M8.5 10.25 18.9 28 29.5 10.25" stroke="currentColor" strokeWidth="4.5" strokeLinecap="square" strokeLinejoin="round" />
          <circle cx="29.5" cy="27.75" r="3" fill="#FB6B4C" />
        </svg>
      </span>
      {calling&&<AudioLines className="brand-calling-wave" aria-hidden="true"/>}
      <span className="brand-wordmark">{calling?'Veil':'veil'}<span>{calling?'Call':'call'}</span><span className="brand-period">.</span></span>
    </Link>
  );
}
