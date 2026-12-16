import mongoose from 'mongoose';

const { Schema } = mongoose;

// One card in the deck. Snapshotted into the room so results stay stable
// even if the upstream API changes later.
const optionSchema = new Schema(
  {
    id: { type: String, required: true },
    title: String,
    subtitle: String,
    image: String,
    emoji: String,
    rating: Number,
    ratingCount: Number,
    price: Number,
    distanceKm: Number,
    openNow: Boolean,
    hours: String,
    address: String,
    tags: [String],
    mapsUrl: String,
    menuUrl: String,
    trailerUrl: String,
    detailsUrl: String,
    year: Number,
    runtime: Number,
    overview: String,
    services: [String],
    closeMatch: Boolean,
    releaseDate: String,
    showtimesUrl: String,
  },
  { _id: false },
);

const memberSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    nickname: { type: String, required: true, maxlength: 24 },
    avatar: { type: Object }, // copied from the account when a signed-in person joins; guests have none
    ready: { type: Boolean, default: false },
    pick: { type: String, default: null }, // lobby vote: a cuisine or genre, '' = Anything, null = not voted
    left: { type: Boolean, default: false },
    // Swiped left on everything: they get one look at what the others liked before the result.
    secondLookDone: { type: Boolean, default: false },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const swipeSchema = new Schema(
  {
    voteId: String,
    originalValue: String,
    memberId: { type: String, required: true },
    optionId: { type: String, required: true },
    value: { type: String, enum: ['like', 'dislike', 'super', 'veto'], required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const roomSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    category: { type: String, enum: ['restaurants', 'movies'], required: true },
    filters: { type: Schema.Types.Mixed, default: {} },
    source: { type: String, enum: ['google', 'openstreetmap', 'tmdb', 'wikipedia', 'sample'], default: 'sample' },
    // "Watch out" rooms: cinemas near the group.
    theatresNear: String,
    theatres: [{ _id: false, name: String, address: String, distanceKm: Number, mapsUrl: String }],
    notice: String,
    hostMemberId: String,
    status: {
      type: String,
      enum: ['lobby', 'swiping', 'results', 'tiebreak', 'matched', 'closed'],
      default: 'lobby',
    },
    options: [optionSchema],
    members: [memberSchema],
    swipes: [swipeSchema],
    undoneSwipes: [{ _id: false, memberId: String, voteId: String, optionId: String, value: String }],
    winner: {
      optionId: String,
      reason: { type: String, enum: ['unanimous', 'majority', 'top-pick', 'tiebreak', 'pickle'] },
      // When Pickle picked: the tied finalists, and why this one won (open, closer, rating, coin).
      between: { type: [String], default: undefined },
      why: String,
    },
    tiebreak: {
      optionIds: [String],
      round: Number,
      endsAt: Date,
      votes: [{ _id: false, memberId: String, optionId: String }],
      noVotes: Boolean,
      awaitingChoice: Boolean,
      swipeSummary: {
        type: new Schema({
          noSharedPick: Boolean,
          memberCount: Number,
          score: Number,
          finalists: [{ _id: false, optionId: String, likedBy: Number }],
          otherOptions: [{ _id: false, optionId: String, score: Number, likedBy: Number }],
        }, { _id: false }),
        default: undefined,
      },
      // Still tied after a revote: the timer stops and the group chooses "Revote again" or "Let Pickle pick".
      stalled: Boolean,
    },
    // While someone takes their second look, the result waits until this time at most.
    secondLookEndsAt: Date,
    startedAt: Date,
    endedAt: Date,
    nextRoomCode: String,
    previousRoomCode: String,
    needsFilterEdit: { type: Boolean, default: false },
    // What the lobby vote chose: one cuisine/genre, or several when tied ('' = Anything).
    groupPick: { _id: false, choices: [String], votes: Number, voted: Number },
    revision: { type: Number, default: 0 },
  },
  { timestamps: true, minimize: false },
);

// Room mutations are serialized by the room lock. Persist an ordering key for reconnects.
roomSchema.pre('save', function () {
  if (this.isModified()) this.revision += 1;
});

roomSchema.index({ 'members.userId': 1, createdAt: -1 });

export const Room = mongoose.model('Room', roomSchema);
