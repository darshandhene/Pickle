// Built-in sample deck used when no Google Places / TMDB key is configured,
// or when the upstream API fails. Restaurants are fictional.

export const CUISINES = [
  'American', 'Burgers', 'Cafe', 'Chinese', 'Indian', 'Italian', 'Japanese', 'Korean',
  'Mediterranean', 'Mexican', 'Middle Eastern', 'Pizza', 'Thai', 'Vegan', 'Vietnamese',
];

export const DIETARY = ['vegetarian', 'vegan', 'gluten-free', 'halal'];

export const GENRES = {
  Action: 28, Adventure: 12, Animation: 16, Comedy: 35, Crime: 80, Documentary: 99,
  Drama: 18, Family: 10751, Fantasy: 14, Horror: 27, Mystery: 9648, Romance: 10749,
  'Science Fiction': 878, Thriller: 53,
};

const CUISINE_EMOJI = {
  American: '🥩', Burgers: '🍔', Cafe: '☕', Chinese: '🥟', Indian: '🍛', Italian: '🍝',
  Japanese: '🍣', Korean: '🍲', Mediterranean: '🥙', Mexican: '🌮', 'Middle Eastern': '🧆',
  Pizza: '🍕', Thai: '🍜', Vegan: '🥗', Vietnamese: '🍜',
};

const V = 'vegetarian', VG = 'vegan', GF = 'gluten-free', H = 'halal';

// [name, cuisine, price 1-4, rating, reviews, dietary tags, opens, closes (24h), km, blurb]
const R = [
  ['Little Basil', 'Thai', 2, 4.6, 812, [V, VG, GF], 11, 22, 0.8, 'Pad see ew, khao soi and a curry list that runs mild to "you were warned".'],
  ['Brick & Ember', 'Pizza', 2, 4.5, 1290, [V], 11, 23, 1.2, 'Wood-fired Neapolitan pies with a blistered, chewy crust.'],
  ['Taqueria Sol', 'Mexican', 1, 4.7, 2034, [V, GF], 10, 24, 0.5, 'Al pastor carved off the trompo and handmade corn tortillas.'],
  ['Saffron House', 'Indian', 2, 4.4, 967, [V, VG, H, GF], 11, 22, 2.1, 'Northern Indian classics, tandoori breads and a big vegetarian menu.'],
  ['Umi Hand Roll Bar', 'Japanese', 3, 4.8, 640, [GF], 17, 23, 1.6, 'Counter seating, hand rolls made to order, one at a time.'],
  ['Seoul Kitchen', 'Korean', 2, 4.5, 1102, [], 11, 23, 3.4, 'Tabletop barbecue, banchan refills and bubbling kimchi jjigae.'],
  ['Olive & Fig', 'Mediterranean', 2, 4.3, 488, [V, VG, H], 11, 21, 1.0, 'Mezze platters, charcoal skewers and warm pita from the oven.'],
  ['Pho Real', 'Vietnamese', 1, 4.4, 1530, [GF], 10, 22, 2.8, 'Slow-simmered brisket pho and crackly banh mi.'],
  ['The Daily Grind', 'Cafe', 1, 4.2, 356, [V, VG], 7, 18, 0.3, 'Single-origin pour-overs, avocado toast and big study tables.'],
  ['Stack Shack', 'Burgers', 1, 4.3, 2210, [V], 11, 24, 1.4, 'Smash burgers, crinkle fries and thick milkshakes.'],
  ['Nonna Lucia', 'Italian', 3, 4.7, 902, [V], 17, 22, 2.5, 'Fresh pasta rolled daily and a cozy candlelit dining room.'],
  ['Golden Dragon', 'Chinese', 2, 4.1, 1744, [V], 11, 23, 3.9, 'Family-style Cantonese: roast duck, salt-and-pepper squid, fried rice.'],
  ['Green Fork', 'Vegan', 2, 4.6, 701, [V, VG, GF], 10, 21, 1.1, 'Plant-based bowls, jackfruit tacos and cashew-cream desserts.'],
  ['Falafel Corner', 'Middle Eastern', 1, 4.6, 1888, [V, VG, H], 10, 23, 0.6, 'Crispy falafel, shawarma wraps and garlic toum to take home.'],
  ['Prime & Rye', 'American', 4, 4.5, 530, [GF], 17, 23, 4.8, 'Dry-aged steaks, classic cocktails and a long whiskey list.'],
  ['Dumpling Lab', 'Chinese', 1, 4.5, 1320, [V], 11, 22, 1.9, 'Soup dumplings, pan-fried potstickers and chili-oil wontons.'],
  ['Masa Verde', 'Mexican', 2, 4.4, 615, [V, VG, GF], 11, 22, 3.1, 'Modern Oaxacan plates, moles and a mezcal bar.'],
  ['Ramen Ichiban', 'Japanese', 2, 4.6, 2405, [], 11, 23, 2.2, 'Rich tonkotsu ramen, chashu pork and soft jammy eggs.'],
  ['Curry Leaf Express', 'Indian', 1, 4.2, 412, [V, VG, H, GF], 11, 21, 4.2, 'Fast South Indian: dosas, idli and filter coffee.'],
  ['Bowl & Bao', 'Korean', 1, 4.3, 590, [V], 11, 21, 0.9, 'Bibimbap bowls, Korean fried chicken and fluffy bao.'],
  ['Pizzeria Uno Mas', 'Pizza', 1, 4.0, 980, [V, VG], 11, 24, 1.7, 'Giant New York slices sold until late.'],
  ['Mezze Garden', 'Mediterranean', 3, 4.7, 388, [V, H, GF], 17, 23, 5.5, 'Patio dining under string lights with shared Levantine plates.'],
  ['Lemongrass', 'Vietnamese', 2, 4.5, 702, [V, VG, GF], 11, 22, 3.6, 'Fresh rolls, vermicelli bowls and Vietnamese iced coffee.'],
  ['Biscuit Barn', 'American', 2, 4.4, 1145, [V], 7, 15, 2.0, 'Southern brunch: buttermilk biscuits, fried chicken and grits.'],
  ['Sushi Zen', 'Japanese', 4, 4.9, 312, [GF], 18, 22, 6.3, 'Chef-led omakase, 14 courses, reservations recommended.'],
  ['Spice Route', 'Thai', 1, 4.2, 860, [V, VG], 11, 22, 4.5, 'Quick, cheap and spicy: drunken noodles and green curry.'],
  ['Trattoria Roma', 'Italian', 2, 4.3, 1024, [V], 11, 22, 1.3, 'Big portions of red-sauce favorites and tiramisu to share.'],
  ['Kebab Republic', 'Middle Eastern', 2, 4.5, 943, [H, GF], 11, 24, 2.7, 'Charcoal-grilled kebabs, rice pilaf and baklava.'],
  ['Plant Power', 'Vegan', 1, 4.4, 677, [V, VG], 10, 22, 3.3, 'Fully vegan fast food: burgers, nuggets and soft serve.'],
  ['Bean & Bloom', 'Cafe', 2, 4.5, 451, [V, VG, GF], 8, 17, 1.8, 'Flower-filled cafe with matcha lattes and pastries.'],
];

const hourLabel = (h) => {
  const hh = h % 24;
  if (hh === 0) return '12 AM';
  if (hh === 12) return '12 PM';
  return hh < 12 ? `${hh} AM` : `${hh - 12} PM`;
};

export const SAMPLE_RESTAURANTS = R.map(([title, cuisine, price, rating, ratingCount, tags, open, close, distanceKm, overview], i) => ({
  id: `sample_r${i + 1}`,
  title,
  subtitle: cuisine,
  cuisine,
  emoji: CUISINE_EMOJI[cuisine] || '🍽️',
  price,
  rating,
  ratingCount,
  tags,
  open,
  close,
  hours: `${hourLabel(open)} – ${hourLabel(close)}`,
  distanceKm,
  overview,
  address: `${100 + i * 37} Sample St`,
}));

// [title, year, genres, rating, runtime, one-line summary]
const M = [
  ['Spider-Man: Into the Spider-Verse', 2018, ['Animation', 'Action', 'Adventure'], 8.4, 117, 'A Brooklyn teen gains spider powers and meets Spider-People from other dimensions.'],
  ['Knives Out', 2019, ['Mystery', 'Comedy', 'Crime'], 7.8, 130, 'A detective untangles a wealthy family\'s lies after their patriarch dies.'],
  ['Mad Max: Fury Road', 2015, ['Action', 'Adventure', 'Science Fiction'], 7.6, 120, 'A desert chase across a wasteland, almost entirely at full throttle.'],
  ['Paddington 2', 2017, ['Family', 'Comedy', 'Adventure'], 7.6, 104, 'A polite bear is framed for theft and sets out to clear his name.'],
  ['Get Out', 2017, ['Horror', 'Mystery', 'Thriller'], 7.6, 104, 'A weekend visit to meet the girlfriend\'s parents turns deeply unsettling.'],
  ['Everything Everywhere All at Once', 2022, ['Science Fiction', 'Comedy', 'Action'], 7.8, 140, 'A laundromat owner must connect with versions of herself across the multiverse.'],
  ['La La Land', 2016, ['Romance', 'Drama', 'Comedy'], 7.9, 129, 'A jazz pianist and an actress fall in love while chasing their dreams in LA.'],
  ['Parasite', 2019, ['Thriller', 'Drama', 'Comedy'], 8.5, 133, 'A struggling family schemes its way into a wealthy household.'],
  ['Inception', 2010, ['Science Fiction', 'Action', 'Adventure'], 8.4, 148, 'A thief who steals secrets through dreams takes on one last impossible job.'],
  ['The Grand Budapest Hotel', 2014, ['Comedy', 'Drama'], 8.0, 100, 'A legendary concierge and his lobby boy get caught up in a stolen-painting caper.'],
  ['Coco', 2017, ['Animation', 'Family', 'Fantasy'], 8.2, 105, 'A young musician crosses into the Land of the Dead to learn his family\'s history.'],
  ['A Quiet Place', 2018, ['Horror', 'Science Fiction', 'Drama'], 7.4, 91, 'A family survives in silence while creatures hunt by sound.'],
  ['Top Gun: Maverick', 2022, ['Action', 'Drama'], 8.2, 131, 'A veteran pilot trains a new class of graduates for a dangerous mission.'],
  ['Little Women', 2019, ['Drama', 'Romance'], 7.9, 135, 'Four sisters come of age and choose their own paths after the Civil War.'],
  ['Dune', 2021, ['Science Fiction', 'Adventure'], 7.8, 155, 'A noble family takes control of a desert planet everyone wants.'],
  ['The Princess Bride', 1987, ['Adventure', 'Fantasy', 'Comedy', 'Romance', 'Family'], 7.7, 98, 'A farmhand turned pirate sets out to rescue his true love.'],
  ['Spirited Away', 2001, ['Animation', 'Family', 'Fantasy'], 8.5, 125, 'A girl must work in a spirit bathhouse to save her parents.'],
  ['The Social Network', 2010, ['Drama'], 7.4, 121, 'The messy founding story of a social media giant.'],
  ['Crazy Rich Asians', 2018, ['Comedy', 'Romance'], 7.0, 121, 'A professor meets her boyfriend\'s extremely wealthy family in Singapore.'],
  ['The Dark Knight', 2008, ['Action', 'Crime', 'Drama'], 8.5, 152, 'Batman faces the Joker, who wants to watch Gotham fall into chaos.'],
  ['Arrival', 2016, ['Science Fiction', 'Drama', 'Mystery'], 7.6, 116, 'A linguist races to communicate with visitors before panic spreads.'],
  ['Back to the Future', 1985, ['Adventure', 'Comedy', 'Science Fiction'], 8.3, 116, 'A teen accidentally travels to 1955 and must get his parents together.'],
  ['Jurassic Park', 1993, ['Adventure', 'Science Fiction'], 7.9, 127, 'A theme park of cloned dinosaurs works fine until it very much does not.'],
  ['Hereditary', 2018, ['Horror', 'Mystery', 'Drama'], 7.3, 127, 'After a funeral, a family uncovers terrifying secrets about its ancestry.'],
  ['The Martian', 2015, ['Science Fiction', 'Drama', 'Adventure'], 7.7, 144, 'An astronaut stranded on Mars has to science his way home.'],
  ['Ratatouille', 2007, ['Animation', 'Comedy', 'Family'], 7.8, 111, 'A rat with a gifted palate secretly cooks at a Paris restaurant.'],
  ['When Harry Met Sally...', 1989, ['Comedy', 'Romance', 'Drama'], 7.4, 96, 'Two friends spend years debating whether men and women can just be friends.'],
  ['Spotlight', 2015, ['Drama', 'Crime'], 7.8, 129, 'Boston Globe reporters investigate a cover-up inside a powerful institution.'],
  ['John Wick', 2014, ['Action', 'Thriller'], 7.4, 101, 'A retired hitman returns to the underworld after a personal loss.'],
  ['Barbie', 2023, ['Comedy', 'Adventure', 'Fantasy'], 7.0, 114, 'Barbie leaves her perfect world and discovers the real one.'],
  ['Oppenheimer', 2023, ['Drama'], 8.1, 181, 'The story of the physicist who led the race to build the atomic bomb.'],
  ['Free Solo', 2018, ['Documentary'], 7.9, 100, 'A climber attempts El Capitan with no ropes at all.'],
  ['My Octopus Teacher', 2020, ['Documentary'], 7.9, 85, 'A filmmaker forms an unlikely bond with an octopus in a kelp forest.'],
  ['Shutter Island', 2010, ['Mystery', 'Thriller'], 8.2, 138, 'A U.S. marshal investigates a disappearance at an island asylum.'],
  ['The Lord of the Rings: The Fellowship of the Ring', 2001, ['Adventure', 'Fantasy', 'Action'], 8.4, 178, 'A hobbit and his companions set out to destroy a dangerous ring.'],
];

const GENRE_EMOJI = {
  Animation: '✨', Action: '💥', Mystery: '🔍', Family: '🧸', Horror: '👻', 'Science Fiction': '🚀',
  Romance: '💕', Thriller: '🔪', Comedy: '😂', Drama: '🎭', Adventure: '🗺️', Documentary: '🎥',
  Fantasy: '🐉', Crime: '🕵️',
};

const youtubeSearch = (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

export const SAMPLE_MOVIES = M.map(([title, year, genres, rating, runtime, overview], i) => ({
  id: `sample_m${i + 1}`,
  title,
  subtitle: genres.join(' · '),
  genres,
  emoji: GENRE_EMOJI[genres[0]] || '🎬',
  year,
  rating,
  runtime,
  overview,
  trailerUrl: youtubeSearch(`${title} ${year} official trailer`),
}));

export { youtubeSearch };
