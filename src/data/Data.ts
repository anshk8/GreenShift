export const hourlyData = Array.from({ length: 24 }, (_, i) => {
  const baseCarbon = i >= 6 && i <= 9 ? 70 + Math.random() * 40
    : i >= 16 && i <= 20 ? 90 + Math.random() * 50
    : 20 + Math.random() * 40;
  const price = i >= 7 && i <= 11 ? 13 + Math.random() * 5
    : i >= 11 && i <= 17 ? 10 + Math.random() * 4
    : i >= 17 && i <= 19 ? 15 + Math.random() * 6
    : 7 + Math.random() * 4;
  return {
    hour: i,
    label: `${i === 0 ? 12 : i > 12 ? i - 12 : i}${i < 12 ? 'AM' : 'PM'}`,
    carbon: Math.round(baseCarbon * 10) / 10,
    price: Math.round(price * 10) / 10,
  };
});


export const aiRoasts = [
  "Running your dishwasher right now is basically adopting a gas-powered polar bear.",
  "At 6 PM the grid is so dirty even your microwave feels guilty.",
  "This is the cleanest electricity since your dad said 'we have food at home.'",
  "A polar bear just filed a restraining order against your laundry machine.",
  "Run EVERYTHING right now. The grid is clean, the price is low, and this moment is fleeting. 🚨",
];

export const appliances = [
  { emoji: "🧺", name: "Laundry", duration: 1 },
  { emoji: "🍽️", name: "Dishwasher", duration: 1.5 },
  { emoji: "🚗", name: "EV Charging", duration: 4 },
  { emoji: "💻", name: "PC Workload", duration: 3 },
  { emoji: "♨️", name: "Water Heater", duration: 1 },
  { emoji: "🫧", name: "Pool Pump", duration: 2 },
];


export const savingsOverTime = Array.from({ length: 14 }, (_, i) => ({
  day: `Mar ${i + 1}`,
  moneySaved: Math.round((0.3 + Math.random() * 1.2) * 100) / 100,
  co2Avoided: Math.round((0.2 + Math.random() * 0.8) * 10) / 10,
}));

// cumulative
export const savingsOverTimeCumulative = savingsOverTime.reduce((acc, item, i) => {
  const prev = i > 0 ? acc[i - 1] : { moneySaved: 0, co2Avoided: 0 };
  acc.push({
    day: item.day,
    moneySaved: Math.round((prev.moneySaved + item.moneySaved) * 100) / 100,
    co2Avoided: Math.round((prev.co2Avoided + item.co2Avoided) * 10) / 10,
  });
  return acc;
}, [] as { day: string; moneySaved: number; co2Avoided: number }[]);
