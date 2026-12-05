import mongoose from 'mongoose';

const queryCacheSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  provider: { type: String, required: true },
  options: { type: [mongoose.Schema.Types.Mixed], required: true },
  expiresAt: { type: Date, required: true },
});

queryCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const QueryCache = mongoose.model('QueryCache', queryCacheSchema);
