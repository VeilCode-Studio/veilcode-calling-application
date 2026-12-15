export const siteConfig = {
  name: "VeilCall",
  company: "VeilCode Studio",
  title: "VeilCall | Browser calling with follow-up built in",
  description:
    "A private browser calling console for freelancers, agencies and small teams. Call UK, US, Canadian and Australian numbers from a number you control, then review calls and schedule follow-ups in one place.",
  url: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
} as const;
