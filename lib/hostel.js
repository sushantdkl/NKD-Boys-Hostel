/* ==========================================================================
   Hostel profile + public-site content.
   Single source of truth shared by the marketing site, the booking engine,
   the kiosk and the console's CMS module.
   ========================================================================== */

export const hostel = {
  name: "NKD Boys Hostel",
  shortName: "NKD",
  legalName: "NKD Boys Hostel Pvt. Ltd.",
  tagline: "हजुरहरुको दोस्रो घर",
  taglineEn: "Your second home",
  established: 2022,
  yearsOperating: "4+",
  address: "New Baneshwor, near Parliament Building Water Tank, Kathmandu",
  shortAddress: "Naya Baneshwor, Kathmandu",
  ward: "Ward 10, Kathmandu Metropolitan City",
  phone: "+977 984-8050046",
  phoneAlt: "+977 01-4790112",
  email: "gautamrojina778@gmail.com",
  timezone: "Asia/Kathmandu",
  panNo: "601234567",
  regNo: "KMC/HST/2022/0148",
  floors: 4,
  gateOpen: "05:30",
  gateClose: "22:00",
  quietHours: "22:00 – 06:00",
  googleMaps:
    "https://www.google.com/maps/place/NKD+Boys+Hostel/@27.6912963,85.3357402,91m/data=!3m1!1e3!4m6!3m5!1s0x39eb196427129baf:0x8b3318bc1a99b4e1!8m2!3d27.6912888!4d85.3358165!16s%2Fg%2F11vjtr5_wv",
  embedMap:
    "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d395.3703660843752!2d85.33574015342397!3d27.691296265624985!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x39eb196427129baf%3A0x8b3318bc1a99b4e1!2sNKD%20Boys%20Hostel!5e1!3m2!1sen!2snp!4v1778655496062!5m2!1sen!2snp",
  coords: { lat: 27.6912888, lng: 85.3358165 },
  bank: {
    name: "Nabil Bank Ltd.",
    branch: "New Baneshwor",
    account: "01234567890123",
    holder: "NKD Boys Hostel Pvt. Ltd.",
  },
  wallets: [
    { name: "eSewa", id: "9848050046" },
    { name: "Khalti", id: "9848050046" },
    { name: "FonePay", id: "NKDHOSTEL" },
  ],
};

export const heroStats = [
  { value: hostel.yearsOperating, label: "Years Operating" },
  { value: "100%", label: "Homely Kitchen Food" },
  { value: "5G", label: "Mesh WiFi Coverage" },
  { value: "NPR 11k", label: "Starting Monthly Rate" },
];

export const whatsappMessage = `Namaste, I want to know about room availability at ${hostel.name}.`;

export const whatsappLink = `https://wa.me/${hostel.phone.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(
  whatsappMessage
)}`;

/* ---- Facilities ---------------------------------------------------------- */
export const facilities = [
  {
    icon: "fa-wifi",
    title: "High-Speed 5G Mesh WiFi",
    text: "Dual-band mesh across all four floors. Zoom classes, code builds and 2 AM lecture replays without buffering.",
    tone: "info",
  },
  {
    icon: "fa-utensils",
    title: "Fresh Homely Meals",
    text: "Cooked three times daily in our own kitchen. Vegetables, lentils, chicken on fixed days, filtered drinking water.",
    tone: "warn",
  },
  {
    icon: "fa-shower",
    title: "24/7 Hot & Cold Water",
    text: "Geysers on every floor for winter, plus tank storage sized so the supply never runs dry mid-shower.",
    tone: "accent2",
  },
  {
    icon: "fa-shield-halved",
    title: "CCTV & Night Security",
    text: "Entrance and corridors monitored, night roll-call logged, guardian notified on any late return.",
    tone: "ok",
  },
  {
    icon: "fa-motorcycle",
    title: "Spacious Bike Parking",
    text: "Dedicated covered area inside the boundary wall for motorcycles and scooters.",
    tone: "violet",
  },
  {
    icon: "fa-sun",
    title: "Open From Every Side",
    text: "The building is free-standing on all four sides — real cross-ventilation and daylight in every room.",
    tone: "brand",
  },
  {
    icon: "fa-book-open",
    title: "Study-First Environment",
    text: "Strict 10 PM quiet hours, reading room on the top floor, and desks in every room.",
    tone: "info",
  },
  {
    icon: "fa-broom",
    title: "Daily Housekeeping",
    text: "Rooms swept daily, bedding changed weekly, washrooms deep-cleaned on a logged schedule.",
    tone: "accent2",
  },
];

/* ---- Gallery ------------------------------------------------------------- */
export const gallery = [
  {
    src: "https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=1500&q=88",
    label: "3-Bed Sharing Room",
    span: "wide",
  },
  {
    src: "https://images.unsplash.com/photo-1560448075-bb485b067938?auto=format&fit=crop&w=1200&q=85",
    label: "Study Corner",
  },
  {
    src: "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1200&q=85",
    label: "Clean Living",
  },
  {
    src: "https://images.unsplash.com/photo-1556911220-bff31c812dba?auto=format&fit=crop&w=1200&q=85",
    label: "Kitchen & Dining",
  },
  {
    src: "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?auto=format&fit=crop&w=1200&q=85",
    label: "Comfort Space",
  },
  {
    src: "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1200&q=85",
    label: "Homely Stay",
  },
];

/* ---- Testimonials ------------------------------------------------------- */
export const testimonials = [
  {
    name: "Aayush Sharma",
    role: "Engineering Student, IOE Pulchowk",
    review:
      "The food here is genuinely better than the other hostels I toured in Baneshwor. During semester exams the quiet hours are actually enforced, which matters more than anything else.",
    rating: 5,
  },
  {
    name: "Rohan Pokharel",
    role: "CA Aspirant",
    review:
      "Reliable WiFi and a warden who will arrange early breakfast if you have a 6 AM class. Small things, but they decide whether a hostel works for you.",
    rating: 5,
  },
  {
    name: "Suresh Thapa",
    role: "Parent, Butwal",
    review:
      "We visited six hostels before choosing NKD. The hygiene, the open ventilation and the family atmosphere gave us confidence immediately. Monthly attendance updates help too.",
    rating: 5,
  },
];

/* ---- FAQ ---------------------------------------------------------------- */
export const faqs = [
  {
    q: "What is included in the monthly rate?",
    a: "Lodging, three meals a day, 5G WiFi, electricity, hot and cold water, daily housekeeping and bike parking. Only laundry, café tabs and personal add-ons are billed separately.",
  },
  {
    q: "Is there a security deposit?",
    a: "Yes — one month's rent as a refundable deposit, returned at checkout after deducting any damage or unpaid dues. Every deduction is itemised on your settlement sheet.",
  },
  {
    q: "What are the gate and quiet hours?",
    a: `The gate is open ${hostel.gateOpen} to ${hostel.gateClose}. Quiet hours are ${hostel.quietHours}. Late returns need an approved outpass, and your guardian receives a notification.`,
  },
  {
    q: "Can I stay for a short period instead of a full year?",
    a: "Yes. The 6-bed dorm on floors 1 and 3 takes nightly and weekly stays, which is what most visiting students and short-course attendees use. Sharing rooms are minimum three months.",
  },
  {
    q: "How do I pay rent?",
    a: "eSewa, Khalti, FonePay QR, bank transfer to Nabil Bank, or cash at the desk. Every payment issues a numbered receipt the same day and posts to your ledger instantly.",
  },
  {
    q: "Do you allow guests and parents to visit?",
    a: "Parents and guardians are welcome any day between 7 AM and 8 PM. All visitors sign the gate register with ID; overnight guests need prior warden approval.",
  },
];

/* ---- Hostel rules (public + agreement annexure) -------------------------- */
export const houseRules = [
  "Gate closes at 10:00 PM. Late entry requires an approved outpass.",
  "Quiet hours 10:00 PM – 6:00 AM across all floors.",
  "Smoking, alcohol and any intoxicant are strictly prohibited inside the premises.",
  "Rent is due by the 7th of each Nepali month. Late fee applies after the 12th.",
  "Guests are not allowed in rooms without prior warden approval.",
  "Cooking with personal appliances inside rooms is not permitted.",
  "Damage to hostel property is charged at cost to the resident responsible.",
  "One month's written notice is required before vacating.",
];

/* ---- Neighbourhood ------------------------------------------------------ */
export const nearby = [
  { name: "Baneshwor Chowk", distance: "600 m", icon: "fa-location-dot" },
  { name: "Everest Hotel Bus Stop", distance: "450 m", icon: "fa-bus" },
  { name: "Norvic Hospital", distance: "1.4 km", icon: "fa-hospital" },
  { name: "Shanker Dev Campus", distance: "1.9 km", icon: "fa-graduation-cap" },
  { name: "IOE Pulchowk", distance: "4.2 km", icon: "fa-graduation-cap" },
  { name: "Bhatbhateni Supermarket", distance: "1.1 km", icon: "fa-cart-shopping" },
];

/* ---- Booking / distribution channels shown publicly --------------------- */
export const publicChannels = [
  { name: "Direct (this site)", commission: "0%", note: "Best rate guaranteed" },
  { name: "Hostelworld", commission: "12%", note: "Short-stay dorm beds" },
  { name: "Booking.com", commission: "15%", note: "Short-stay dorm beds" },
  { name: "Airbnb", commission: "14%", note: "Private rooms only" },
];
