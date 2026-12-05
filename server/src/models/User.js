import mongoose from 'mongoose';
import { AVATAR_PARTS, randomAvatar } from '../services/avatars.js';

const favoriteSchema = new mongoose.Schema(
  {
    optionId: { type: String, required: true },
    category: { type: String, enum: ['restaurants', 'movies'], required: true },
    title: { type: String, required: true, maxlength: 200 },
    subtitle: { type: String, maxlength: 200 },
    image: { type: String, maxlength: 1000 },
    emoji: { type: String, maxlength: 16 },
    url: { type: String, maxlength: 1000 },
  },
  { timestamps: { createdAt: 'savedAt', updatedAt: false } },
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String },
    googleId: { type: String, index: true, sparse: true },
    preferences: {
      dietary: { type: [String], default: [] },
      budget: { type: Number, min: 1, max: 4, default: 4 },
      cuisines: { type: [String], default: [] },
      genres: { type: [String], default: [] },
    },
    favorites: { type: [favoriteSchema], default: [] },
    // Drawn avatar: one choice number per part (see services/avatars.js). New accounts get a random one.
    avatar: {
      type: new mongoose.Schema(Object.fromEntries(Object.keys(AVATAR_PARTS).map((k) => [k, { type: Number, min: 0 }])), { _id: false }),
      default: randomAvatar,
    },
  },
  { timestamps: true },
);

userSchema.methods.toPublic = function toPublic() {
  return {
    id: this.id,
    name: this.name,
    email: this.email,
    preferences: this.preferences,
    avatar: this.avatar ? Object.fromEntries(Object.keys(AVATAR_PARTS).map((k) => [k, this.avatar[k]])) : null,
  };
};

export const User = mongoose.model('User', userSchema);
