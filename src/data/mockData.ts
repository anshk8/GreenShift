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

export const fuelMix = [
  { name: "Nuclear", value: 56, color: "#16a34a" },
  { name: "Hydro", value: 24, color: "#0ea5e9" },
  { name: "Wind", value: 9, color: "#06b6d4" },
  { name: "Gas", value: 7, color: "#ef4444" },
  { name: "Solar", value: 3, color: "#eab308" },
  { name: "Biofuel", value: 1, color: "#f97316" },
];

export const weeklyCarbon = [
  { day: "Mon", carbon: 52 },
  { day: "Tue", carbon: 48 },
  { day: "Wed", carbon: 61 },
  { day: "Thu", carbon: 55 },
  { day: "Fri", carbon: 44 },
  { day: "Sat", carbon: 38 },
  { day: "Sun", carbon: 35 },
];

export const forecast48h = Array.from({ length: 48 }, (_, i) => {
  const hour = i;
  const isActual = i < 24;
  const base = 20 + Math.sin(i / 4) * 30 + Math.random() * 20;
  const val = Math.round(base * 10) / 10;
  return {
    hour: i,
    label: `${((i % 24) === 0 ? 12 : (i % 24) > 12 ? (i % 24) - 12 : (i % 24))}${(i % 24) < 12 ? 'AM' : 'PM'}`,
    actual: isActual ? val : undefined,
    predicted: !isActual ? val : undefined,
    upper: !isActual ? val + 7 + Math.random() * 5 : undefined,
    lower: !isActual ? Math.max(5, val - 7 - Math.random() * 5) : undefined,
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
  { emoji: "🌡️", name: "Thermostat Boost", duration: 2 },
  { emoji: "💻", name: "PC Workload", duration: 3 },
  { emoji: "♨️", name: "Water Heater", duration: 1 },
  { emoji: "🫧", name: "Pool Pump", duration: 2 },
  { emoji: "✏️", name: "Custom Task", duration: 1 },
];

export const recentActivity = [
  { task: "🧺 Laundry", time: "Today 2:00 PM", carbon: 28, price: "9.8¢", saved: "$0.34", co2Saved: "0.8 kg" },
  { task: "🍽️ Dishwasher", time: "Today 3:30 PM", carbon: 32, price: "9.8¢", saved: "$0.22", co2Saved: "0.5 kg" },
  { task: "🚗 EV Charging", time: "Yesterday 1:00 AM", carbon: 18, price: "7.4¢", saved: "$1.20", co2Saved: "2.1 kg" },
  { task: "🌡️ Thermostat", time: "Yesterday 2:00 PM", carbon: 35, price: "10.1¢", saved: "$0.18", co2Saved: "0.3 kg" },
  { task: "💻 PC Workload", time: "Mar 11 3:00 AM", carbon: 22, price: "7.4¢", saved: "$0.45", co2Saved: "1.2 kg" },
  { task: "♨️ Water Heater", time: "Mar 11 4:00 AM", carbon: 20, price: "7.4¢", saved: "$0.15", co2Saved: "0.4 kg" },
  { task: "🧺 Laundry", time: "Mar 10 2:30 PM", carbon: 30, price: "9.8¢", saved: "$0.28", co2Saved: "0.6 kg" },
  { task: "🫧 Pool Pump", time: "Mar 10 1:00 PM", carbon: 25, price: "9.8¢", saved: "$0.38", co2Saved: "0.9 kg" },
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
