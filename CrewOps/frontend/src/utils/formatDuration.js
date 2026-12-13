// Formats a duration given in minutes. Returns an em dash for null, NaN or Infinity.
export const formatDuration = (minutes) => {
  if (typeof minutes !== "number" || !Number.isFinite(minutes)) return "—";
  if (minutes < 60) return `${minutes.toFixed(1)} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = Math.round(minutes % 60);
  return `${hours}h ${remainder}m`;
};
