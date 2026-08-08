import mongoose from 'mongoose';

export const PRIZE_TIERS = ['bumper', 'regular'];

const winnerSchema = new mongoose.Schema(
  {
    draw: { type: mongoose.Schema.Types.ObjectId, ref: 'Draw', required: true, index: true },

    // Digits-only form used for all matching.
    couponNormalized: { type: String, required: true, index: true },
    // Original formatting as published (grouped in 3s for readability).
    couponDisplay: { type: String, required: true },

    prizeTier: { type: String, enum: PRIZE_TIERS, required: true, index: true },
    prizeAmount: { type: Number, default: null },

    // Fields the source actually publishes today.
    winnerRank: { type: Number, default: null },
    fiscalYearCode: { type: String, default: '' },
  },
  { timestamps: true }
);

winnerSchema.index({ draw: 1, couponNormalized: 1 }, { unique: true });

export const Winner = mongoose.model('Winner', winnerSchema);
