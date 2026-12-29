export const hostel = {
  name: "NKD Boys Hostel",
  tagline: "हजुरहरुको दोस्रो घर",
  address: "New Baneshwor, near Parliament Building Water Tank, Kathmandu",
  shortAddress: "Naya Baneshwor, Kathmandu",
  phone: "+977 984-8050046",
  email: "gautamrojina778@gmail.com",
  yearsOperating: "4+",
  googleMaps:
    "https://www.google.com/maps/place/NKD+Boys+Hostel/@27.6912963,85.3357402,91m/data=!3m1!1e3!4m6!3m5!1s0x39eb196427129baf:0x8b3318bc1a99b4e1!8m2!3d27.6912888!4d85.3358165!16s%2Fg%2F11vjtr5_wv",
  embedMap:
    "https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d395.3703660843752!2d85.33574015342397!3d27.691296265624985!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x39eb196427129baf%3A0x8b3318bc1a99b4e1!2sNKD%20Boys%20Hostel!5e1!3m2!1sen!2snp!4v1778655496062!5m2!1sen!2snp",
};

export const whatsappMessage = `Namaste, I want to know about room availability at ${hostel.name}.`;

export const whatsappLink = `https://wa.me/${hostel.phone.replace(/[^0-9]/g, "")}?text=${encodeURIComponent(
  whatsappMessage
)}`;

/* ---- Facilities ---------------------------------------------------------- */
