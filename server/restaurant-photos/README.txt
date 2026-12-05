Restaurant photos for Pickle
============================

Drop a photo in this folder and Pickle shows it on that restaurant's card.

Name the file after the restaurant: lowercase, spaces become dashes, no punctuation.
  Siam Terrace          ->  siam-terrace.jpg
  Mia Za's              ->  mia-zas.jpg
  Bangkok Thai & Pho 911 -> bangkok-thai-pho-911.jpg

.jpg, .jpeg, .png and .webp all work. No restart needed.
Restaurants without a photo here show a photo of their cuisine instead.

credits.json lists where each downloaded photo came from (the restaurant's own website).
To download again: node scripts/fetch-restaurant-photos.mjs

Restaurants marked "rejectedAll" in credits.json had only logos or flyers; the script skips them.
To give one of those restaurants a photo, just add your own file with its name.
