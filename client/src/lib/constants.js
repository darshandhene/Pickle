// Keep in sync with server/src/services/sampleData.js
export const CUISINES = [
  'American', 'Burgers', 'Cafe', 'Chinese', 'Indian', 'Italian', 'Japanese', 'Korean',
  'Mediterranean', 'Mexican', 'Middle Eastern', 'Pizza', 'Thai', 'Vegan', 'Vietnamese',
];

export const DIETARY = [
  { value: 'vegetarian', label: 'Vegetarian' },
  { value: 'vegan', label: 'Vegan' },
  { value: 'gluten-free', label: 'Gluten-free' },
  { value: 'halal', label: 'Halal' },
];

export const GENRES = [
  'Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family',
  'Fantasy', 'Horror', 'Mystery', 'Romance', 'Science Fiction', 'Thriller',
];

export const CATEGORY = {
  restaurants: { label: 'Restaurants', emoji: '🍽️', noun: 'place' },
  movies: { label: 'Movies', emoji: '🎬', noun: 'movie' },
};

// Places a group can pick instead of typing a location.
// Keep in sync with server/src/services/areas.js.
export const AREAS = [
  { id: 'champaign', label: 'Champaign', hint: 'Places in Champaign, measured from downtown.', radiusMi: 3 },
  { id: 'urbana', label: 'Urbana', hint: 'Places in Urbana, measured from downtown.', radiusMi: 3 },
  { id: 'campustown', label: 'Campustown', hint: 'Around Green & Wright.', radiusMi: 1 },
  { id: 'downtown-champaign', label: 'Downtown Champaign', hint: 'Around Neil & Main.', radiusMi: 1 },
  { id: 'downtown-urbana', label: 'Downtown Urbana', hint: 'Around Main & Race.', radiusMi: 1 },
  { id: 'uiuc-campus', label: 'UIUC Campus', hint: 'Around the Main Quad.', radiusMi: 1 },
  { id: 'savoy', label: 'Savoy', hint: 'Places in Savoy.', radiusMi: 3 },
];
