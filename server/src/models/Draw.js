import mongoose from 'mongoose';

const drawSchema = new mongoose.Schema(
  {
    // Stable identifier from the IRD API (draw_id). Used for idempotent upserts.
    sourceDrawId: { type: String, required: true, unique: true, index: true },

    // Eligibility period exactly as published (BS labels) and converted to AD.
    periodStartBS: { type: String, required: true },
    periodEndBS: { type: String, required: true },
    periodStartAD: { type: Date, required: true, index: true },
    periodEndAD: { type: Date, required: true, index: true },

    announcedDateBS: { type: String, default: '' },
    announcedDateAD: { type: Date, default: null, index: true },

    // Fields the source actually publishes.
    titleEn: { type: String, default: '' },
    titleNe: { type: String, default: '' },
    categoryTitleEn: { type: String, default: '' },
    categoryTitleNe: { type: String, default: '' },
    drawType: { type: String, default: '' },
    fiscalYearCode: { type: String, default: '', index: true },
    claimDeadlineAD: { type: Date, default: null },
    claimDeadlineBS: { type: String, default: '' },
    claimOpen: { type: Boolean, default: false },

    sourceUrl: { type: String, required: true },
    scrapedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: true }
);

drawSchema.index({ periodStartAD: 1, periodEndAD: 1 });

export const Draw = mongoose.model('Draw', drawSchema);
