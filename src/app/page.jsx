import InquirySection from "./_landing/InquirySection";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  Wifi,
  Soup,
  Droplets,
  House,
  Bike,
  Sun,
  BookOpen,
  BedDouble,
  MapPin,
  Phone,
  MessageCircle,
  Check,
} from "lucide-react";
import { hostel, whatsappLink } from "@/lib/public-hostel";
import { Navigation } from "./_landing/Navigation";
import { facilities, gallery, rooms, residentLife } from "./_landing/content";

const icons = {
  wifi: Wifi,
  food: Soup,
  water: Droplets,
  shield: House,
  parking: Bike,
  sun: Sun,
  book: BookOpen,
  bed: BedDouble,
};
const phone = `tel:${hostel.phone.replace(/[^+0-9]/g, "")}`;

export default function Home() {
  return (
    <>
      <a className="sr-only focus:not-sr-only" href="#home">
        Skip to content
      </a>
      <Navigation />
      <main id="home">
        <section className="site-width grid items-center gap-8 py-10 md:grid-cols-2 lg:gap-16 lg:py-16">
          <div>
            <p lang="ne" className="mb-4 font-medium text-brand">
              {hostel.tagline}
            </p>
            <h1 className="max-w-lg text-4xl font-semibold leading-[1.1] tracking-tight lg:text-5xl">
              A home for students in Naya Baneshwor
            </h1>
            <p className="mt-5 max-w-lg leading-relaxed text-muted">
              At NKD Boys Hostel, you’ll find shared rooms, home-cooked meals and quiet places to study near the
              Parliament Building in Kathmandu.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a className="site-action" href={whatsappLink} target="_blank" rel="noreferrer">
                <MessageCircle size={18} />
                Check availability
              </a>
              <a className="site-action secondary" href="#inquiry">
                Send an inquiry
              </a>
            </div>
            <p className="mt-6 text-sm text-muted">
              2, 3 and 4-bed rooms · {hostel.yearsOperating} years in operation
            </p>
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-panel">
            <Image
              fill
              preload
              src="/hostel/0.jpg"
              alt={gallery[0]}
              sizes="(max-width:767px) 100vw, (max-width:1200px) 50vw, 550px"
              className="object-cover"
            />
          </div>
        </section>
        <section id="facilities" className="border-y border-line bg-surface">
          <div className="site-width site-section">
            <h2>What’s included</h2>
            <div className="grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
              {facilities.map(([key, title, description]) => {
                const Icon = icons[key];
                return (
                  <article key={key}>
                    <Icon className="mb-3 text-brand" size={22} aria-hidden />
                    <h3>{title}</h3>
                    <p>{description}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
        <section id="rooms" className="site-width site-section">
          <h2>Find a room that suits you</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {rooms.map(([title, count, price, description, points]) => (
              <article key={title} className="rounded-panel border border-line bg-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3>{title}</h3>
                  <span className="text-caption text-muted">{count}</span>
                </div>
                <p>{description}</p>
                <ul className="my-4 flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted">
                  {points.map((point) => (
                    <li key={point} className="inline-flex items-center gap-1">
                      <Check size={14} className="text-brand" />
                      {point}
                    </li>
                  ))}
                </ul>
                <a
                  href="#inquiry"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-brand hover:underline"
                >
                  {price}
                  <ArrowUpRight size={16} />
                </a>
              </article>
            ))}
          </div>
        </section>
        <section id="gallery" className="site-width site-section border-t border-line">
          <h2>Gallery</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {gallery.map((alt, i) => (
              <div key={alt} className="relative aspect-[3/2] overflow-hidden rounded-card">
                <Image
                  fill
                  src={`/hostel/${i}.jpg`}
                  alt={alt}
                  sizes="(max-width:767px) 48vw, (max-width:1200px) 32vw, 380px"
                  className="object-cover"
                />
              </div>
            ))}
          </div>
          <p className="mt-3 text-caption text-muted">
            These photos illustrate room styles. Contact us for current photos of available rooms.
          </p>
        </section>
        <section id="reviews" className="site-width site-section border-t border-line">
          <h2>Resident life</h2>
          <div className="grid gap-6 md:grid-cols-3">
            {residentLife.map(([title, description]) => (
              <article key={title}>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="inquiry" className="border-t border-line bg-surface">
          <div className="site-width site-section grid gap-8 md:grid-cols-2 lg:gap-16">
            <div>
              <h2>Ask about a room</h2>
              <a className="mb-4 flex items-center gap-3 text-brand" href={phone}>
                <Phone size={18} />
                {hostel.phone}
              </a>
              <a className="flex items-start gap-3 text-sm text-muted hover:underline" href={hostel.googleMaps}>
                <MapPin size={18} className="shrink-0" />
                {hostel.address}
              </a>
              <iframe
                title="NKD Boys Hostel on Google Maps"
                src={hostel.embedMap}
                className="mt-6 h-56 w-full rounded-card border border-line"
                loading="lazy"
                allowFullScreen
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
            <InquirySection />
          </div>
        </section>
      </main>
      <footer className="site-width flex flex-wrap items-center justify-between gap-4 py-6 text-sm text-muted">
        <span>
          © {new Date().getFullYear()} {hostel.name}
        </span>
        <a href={phone}>{hostel.phone}</a>
        <a href={hostel.googleMaps}>Directions</a>
        <Link href="/admin">Staff login</Link>
      </footer>
    </>
  );
}
