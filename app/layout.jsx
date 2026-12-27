import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";

export const metadata = {
  title: {
    default: "NKD Boys Hostel — Naya Baneshwor, Kathmandu",
    template: "%s · NKD Boys Hostel",
  },
  description:
    "NKD Boys Hostel, Naya Baneshwor Kathmandu. Homely meals, 5G WiFi, 24/7 hot water, secure bike parking and a study-first environment. Rooms from NPR 11,000/month.",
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
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Noto+Sans+Devanagari:wght@400;600;700;800&family=Playfair+Display:ital,wght@0,600;0,700;0,800;0,900;1,600;1,700&family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.0/css/all.min.css"
        />
      </head>
      <body className="min-h-screen antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
