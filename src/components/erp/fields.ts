// Replace only the VF block in your components/erp/fields file with this.
export const VF = [
  { k: "plate", l: "Plate no.", unique: true }, { k: "make", l: "Make" }, { k: "model", l: "Model" }, { k: "year", l: "Year", t: "number", min: 1980, max: 2100 },
  { k: "category", l: "Category", o: ["Hatchback", "Sedan", "SUV", "MUV", "Luxury", "Tempo Traveller"] }, { k: "fuel", l: "Fuel", o: ["Petrol", "Diesel", "CNG", "Electric"] },
  { k: "transmission", l: "Transmission", o: ["Manual", "Automatic"], opt: true }, { k: "color", l: "Colour", opt: true, hide: true },
  { k: "seats", l: "Seats", t: "number", min: 1, max: 60 }, { k: "rate", l: "Rate ₹/day", t: "number", min: 0 }, { k: "deposit", l: "Security deposit ₹", t: "number", min: 0, opt: true, hide: true },
  { k: "odometer", l: "Odometer km", t: "number", min: 0, opt: true },
  { k: "chassisNo", l: "Chassis no.", opt: true, hide: true, unique: true }, { k: "engineNo", l: "Engine no.", opt: true, hide: true },
  { k: "insuranceExpiry", l: "Insurance expiry", t: "date", opt: true, expiry: true }, { k: "pucExpiry", l: "PUC/Fitness expiry", t: "date", opt: true, expiry: true },
  { k: "permitExpiry", l: "Permit expiry", t: "date", opt: true, hide: true, expiry: true }, { k: "taxExpiry", l: "Road tax expiry", t: "date", opt: true, hide: true, expiry: true },
  { k: "status", l: "Status", o: ["Available", "Maintenance"] },
  { k: "notes", l: "Notes", t: "textarea", opt: true, hide: true },
];