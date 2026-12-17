// Ρυθμίσεις του παιχνιδιού.
export const CONFIG = {
  // Θέσεις των 3 λωρίδων (άξονας x)
  LANES: [-2.4, 0, 2.4],

  // Ταχύτητα: ξεκινά από START και πλησιάζει γρήγορα το MAX.
  // Με SPEED_TAU 60: ~22 στο μισό λεπτό, ~27 στο 1 λεπτό, ~31 στα 2 λεπτά.
  // Όσο πιο γρήγορα, τόσο πιο πυκνά και τα εμπόδια (spawner.js).
  START_SPEED: 14,
  MAX_SPEED: 34,
  SPEED_TAU: 60,

  // Φυσική
  GRAVITY: 48,
  JUMP_V: 14.9,
  SPRING_JUMP_V: 23,
  FAST_DROP_V: -34,
  ROLL_TIME: 0.62,
  LANE_SWITCH_RATE: 16,

  // Διαστάσεις παίκτη
  PLAYER_H: 1.5,
  PLAYER_ROLL_H: 0.75,
  PLAYER_HW: 0.32,
  PLAYER_HD: 0.3,
  STEP_UP: 0.45,

  // Κόσμος
  SPAWN_AHEAD: 165,
  DECOR_AHEAD: 190,
  DECOR_BEHIND: 90,
  DESPAWN_BEHIND: 25,
  FOG_NEAR: 70,
  FOG_FAR: 175,

  // Γιαγιά: πόσα δευτερόλεπτα μένει κοντά μετά από σκόνταμμα
  DANGER_TIME: 8,

  // Διάρκεια power-ups (δευτερόλεπτα)
  POWER_TIME: { magnet: 12, fire: 8, spring: 12, x2: 15 },

  // Μπάλα
  BALL_SPEED: 34,
  BALL_RANGE: 42,

  // Κοινές βαθμολογίες (Firebase Realtime Database).
  // Βάλε εδώ τη διεύθυνση της βάσης, π.χ.
  // 'https://trexa-giagia-default-rtdb.europe-west1.firebasedatabase.app'
  // Αν μείνει κενό, κάθε συσκευή κρατάει μόνο το δικό της ρεκόρ.
  FIREBASE_DB_URL: 'https://runner-88a3c-default-rtdb.europe-west1.firebasedatabase.app',
};
