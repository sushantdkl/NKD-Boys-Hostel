import "./globals.css";
import localFont from "next/font/local";

const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
});
import { ThemeProvider } from "@/components/ThemeProvider";

export const metadata = {
  title: {
    default: "NKD Boys Hostel — Naya Baneshwor, Kathmandu",
    template: "%s · NKD Boys Hostel",
  },
  description:
    "NKD Boys Hostel, Naya Baneshwor Kathmandu. Homely meals, 5G WiFi, 24/7 hot water, secure bike parking and a study-first environment. Ask about current room rates and availability.",
  keywords: [
    "boys hostel Kathmandu",
    "hostel Naya Baneshwor",
    "student hostel Nepal",
    "NKD Boys Hostel",
    "hostel management system",
  ],
  icons: { icon: "/favicon.svg" },
  openGraph: {
    title: "NKD Boys Hostel — हजुरहरुको दोस्रो घर",
    description:
      "A boys hostel in Naya Baneshwor, Kathmandu built around what residents actually ask for: food, internet, water, safety and quiet.",
    type: "website",
    locale: "en_NP",
  },
};

/* Applied before first paint so the correct theme is already on <html> when
   the browser paints — no flash of the wrong palette. Light is the default;
   we only honour the OS preference when the user has made no explicit choice.

   The console's collapsed sidebar rides along for the same reason: a rail user
   should never watch the sidebar slide shut after hydration. Both flags live
   on <html>, which React does not own, so neither can cause a mismatch. */
const themeBootstrap = `(function(){try{
var s=localStorage.getItem('nkd-theme');
var t=(s==='dark'||s==='light')?s:(window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');
var r=document.documentElement;
if(t==='dark')r.classList.add('dark');
r.dataset.theme=t;r.style.colorScheme=t;
r.dataset.rail=localStorage.getItem('nkd-console-rail')==='1'?'1':'0';
}catch(e){}})();`;

export default function RootLayout({ children }) {
  return (
    <html className={inter.variable} lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body className="min-h-screen antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
